import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeSupabase } from "../helpers/fake-supabase";
import type { FakeSupabase } from "../helpers/types";
import { SharingServerError } from "@/lib/sharing/errors";
import {
  actorLabelFor,
  authorizeShare,
  ensureShareActive,
  loadPasswordWrapper,
  loadRecipients,
  loadShare,
  logShareEvent,
  objectForShare,
  recordVersion,
  requireOwner,
  requirePermission,
} from "@/lib/sharing/share-server";
import {
  assertShareObjectPath,
  downloadEncryptedObject,
  getCurrentUser,
  uploadEncryptedObject,
} from "@/lib/sharing/server";

const holder = vi.hoisted(() => ({ fake: null as FakeSupabase | null }));

vi.mock("@/lib/sharing/supabase", () => ({
  getAdminClient: () => holder.fake!.client,
  getAuthClient: async () => holder.fake!.client,
}));

const OWNER_ID = "11111111-1111-4111-8111-111111111111";
const SHARE_ID = "share-0000000000000001";
const OBJECT_PATH = `${SHARE_ID}/1.json`;
const CONFIRMED = "2026-12-21T00:00:00.000Z";

const owner = { id: OWNER_ID, email: "owner@example.test", email_confirmed_at: CONFIRMED };

function fake(): FakeSupabase {
  return holder.fake as FakeSupabase;
}

function shareRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: SHARE_ID,
    owner_id: OWNER_ID,
    document_reference: "doc-synthetic",
    document_version: 2,
    object_path: OBJECT_PATH,
    encrypted_metadata: { algorithm: "AES-256-GCM", iv: "meta-iv", ciphertext: "meta-ciphertext", aad: "meta-aad" },
    access_mode: "secret-link",
    status: "active",
    expires_at: null,
    watermark: true,
    classification: "Confidential",
    revision: 1,
    created_at: "2026-12-21T00:00:00.000Z",
    ...overrides,
  };
}

function recipientRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: `recipient-${Math.random().toString(36).slice(2)}`,
    share_id: SHARE_ID,
    recipient_email: "recipient@example.test",
    permission: "VIEWER",
    invitation_status: "invited",
    created_at: "2026-12-21T00:00:00.000Z",
    ...overrides,
  };
}

function seed(share: Record<string, unknown> = {}, recipients: Record<string, unknown>[] = []): FakeSupabase {
  const fake = createFakeSupabase({
    shares: [shareRow(share)],
    share_recipients: recipients,
    share_key_wrappers: [],
    share_events: [],
    share_versions: [],
    share_comments: [],
  });
  fake.objects.set(OBJECT_PATH, JSON.stringify({ algorithm: "AES-256-GCM", iv: "obj-iv", ciphertext: "obj-ciphertext", aad: "obj-aad", contentType: "text/plain" }));
  holder.fake = fake;
  return fake;
}

async function expectSharingError(promise: Promise<unknown>, code: string, status: number): Promise<SharingServerError> {
  const error = await promise.then(() => null, (reason: unknown) => reason);
  expect(error).toBeInstanceOf(SharingServerError);
  expect((error as SharingServerError).code).toBe(code);
  expect((error as SharingServerError).status).toBe(status);
  return error as SharingServerError;
}

beforeEach(() => {
  holder.fake = null;
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://sharing-test.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-anon-key";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key";
});

afterAll(() => {
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
});

describe("share lookup and object retrieval", () => {
  it("returns SHARE_NOT_FOUND for an unknown share id", async () => {
    seed();
    await expectSharingError(loadShare("share-missing-0000000000"), "SHARE_NOT_FOUND", 404);
  });

  it("downloads only ciphertext from the private object store after authorization", async () => {
    seed({}, []);
    fake().setUser(null);
    const share = await loadShare(SHARE_ID);
    const access = await authorizeShare(share);
    expect(access.permission).toBe("VIEWER");
    const object = await objectForShare(share) as Record<string, unknown>;
    expect(object).toMatchObject({ algorithm: "AES-256-GCM", ciphertext: "obj-ciphertext", contentType: "text/plain" });
    expect(JSON.stringify(object)).not.toContain("Synthetic document content");
  });

  it("rejects a stored object that is not encrypted JSON", async () => {
    seed();
    fake().objects.set(OBJECT_PATH, "plaintext that should never be accepted");
    const share = await loadShare(SHARE_ID);
    await expectSharingError(objectForShare(share), "INVALID_OBJECT", 502);
  });

  it("loads password wrappers only when present", async () => {
    seed();
    await expect(loadPasswordWrapper(SHARE_ID)).resolves.toBeNull();
    const wrapper = { algorithm: "AES-256-GCM", iv: "w-iv", ciphertext: "w-cipher", aad: "w-aad", kdf: { algorithm: "PBKDF2-HMAC-SHA-256", iterations: 600_000, salt: "c2FsdA" } };
    fake().tables.get("share_key_wrappers")!.push({ id: "wrapper-1", share_id: SHARE_ID, wrapping_method: "password", wrapper });
    await expect(loadPasswordWrapper(SHARE_ID)).resolves.toEqual(wrapper);
  });
});

describe("expiry and revocation enforcement", () => {
  it("denies a revoked share to the owner and recipients", async () => {
    seed({ status: "revoked" }, [recipientRow()]);
    fake().setUser(owner);
    const share = await loadShare(SHARE_ID);
    await expectSharingError(authorizeShare(share), "SHARE_REVOKED", 410);
  });

  it("denies an expired share and marks it expired server-side", async () => {
    seed({ expires_at: "2020-01-01T00:00:00.000Z" }, [recipientRow()]);
    fake().setUser(owner);
    const share = await loadShare(SHARE_ID);
    await expectSharingError(authorizeShare(share), "SHARE_EXPIRED", 410);
    expect(fake().tables.get("shares")![0].status).toBe("expired");
  });

  it("treats a stored expired status as expired and never active", async () => {
    seed({ status: "expired" });
    const share = await loadShare(SHARE_ID);
    await expectSharingError(ensureShareActive(share), "SHARE_EXPIRED", 410);
  });

  it("keeps an unfinished uploading share unavailable", async () => {
    seed({ status: "uploading" });
    const share = await loadShare(SHARE_ID);
    await expectSharingError(ensureShareActive(share), "SHARE_UNAVAILABLE", 410);
  });

  it("allows a share whose expiry is still in the future", async () => {
    seed({ expires_at: "2099-01-01T00:00:00.000Z" });
    const share = await loadShare(SHARE_ID);
    await expect(ensureShareActive(share)).resolves.toBeUndefined();
  });
});

describe("recipient authentication and email allowlist", () => {
  it("denies anonymous access to an email-restricted share even with the link", async () => {
    seed({}, [recipientRow()]);
    fake().setUser(null);
    const share = await loadShare(SHARE_ID);
    await expectSharingError(authorizeShare(share), "AUTH_REQUIRED", 401);
  });

  it("denies an authenticated recipient whose email is not verified", async () => {
    seed({}, [recipientRow()]);
    fake().setUser({ id: "22222222-2222-4222-8222-222222222222", email: "recipient@example.test", email_confirmed_at: null });
    const share = await loadShare(SHARE_ID);
    await expectSharingError(authorizeShare(share), "EMAIL_NOT_VERIFIED", 403);
  });

  it("denies a verified account that is not on the allowlist", async () => {
    seed({}, [recipientRow()]);
    fake().setUser({ id: "33333333-3333-4333-8333-333333333333", email: "stranger@example.test", email_confirmed_at: CONFIRMED });
    const share = await loadShare(SHARE_ID);
    await expectSharingError(authorizeShare(share), "RECIPIENT_NOT_ALLOWED", 403);
  });

  it("denies a recipient whose invitation was revoked", async () => {
    seed({}, [recipientRow({ recipient_email: "recipient@example.test", invitation_status: "revoked" })]);
    fake().setUser({ id: "22222222-2222-4222-8222-222222222222", email: "recipient@example.test", email_confirmed_at: CONFIRMED });
    const share = await loadShare(SHARE_ID);
    await expectSharingError(authorizeShare(share), "RECIPIENT_NOT_ALLOWED", 403);
  });

  it("allows a verified invited recipient (case-insensitive) and records acceptance", async () => {
    seed({}, [recipientRow({ recipient_email: "recipient@example.test", permission: "COMMENTER" })]);
    fake().setUser({ id: "22222222-2222-4222-8222-222222222222", email: "Recipient@Example.Test", email_confirmed_at: CONFIRMED });
    const share = await loadShare(SHARE_ID);
    const access = await authorizeShare(share);
    expect(access).toMatchObject({ permission: "COMMENTER", recipientEmail: "recipient@example.test" });
    expect(access.user?.email).toBe("recipient@example.test");
    expect(fake().tables.get("share_recipients")![0].invitation_status).toBe("accepted");
  });

  it("gives the owner OWNER access without consulting the allowlist", async () => {
    seed({}, [recipientRow({ recipient_email: "someone@example.test" })]);
    fake().setUser(owner);
    const share = await loadShare(SHARE_ID);
    await expect(authorizeShare(share)).resolves.toMatchObject({ permission: "OWNER", recipientEmail: owner.email });
  });

  it("requires the owner to be verified for owner-only actions", async () => {
    seed();
    fake().setUser({ ...owner, email_confirmed_at: null });
    const share = await loadShare(SHARE_ID);
    await expectSharingError(requireOwner(share), "EMAIL_NOT_VERIFIED", 403);
    await expectSharingError(authorizeShare(share), "EMAIL_NOT_VERIFIED", 403);
  });

  it("behaves as a bearer link when no recipients are configured", async () => {
    seed({}, []);
    fake().setUser(null);
    const share = await loadShare(SHARE_ID);
    await expect(authorizeShare(share)).resolves.toMatchObject({ permission: "VIEWER", recipientEmail: null });
  });

  it("never treats a non-owner as the owner", async () => {
    seed({}, []);
    fake().setUser({ id: "33333333-3333-4333-8333-333333333333", email: "other@example.test", email_confirmed_at: CONFIRMED });
    const share = await loadShare(SHARE_ID);
    await expectSharingError(requireOwner(share), "OWNER_REQUIRED", 403);
  });
});

describe("permission matrix enforced server-side", () => {
  const EDIT_ROLES = ["OWNER", "EDITOR"] as const;
  const COMMENT_ROLES = ["OWNER", "COMMENTER", "EDITOR"] as const;
  const DOWNLOAD_ROLES = ["OWNER", "DOWNLOADER"] as const;

  async function accessFor(permission: string) {
    seed({}, [recipientRow({ permission, invitation_status: "accepted" })]);
    fake().setUser({ id: "22222222-2222-4222-8222-222222222222", email: "recipient@example.test", email_confirmed_at: CONFIRMED });
    return loadShare(SHARE_ID);
  }

  it("VIEWER can read but cannot edit, comment or download", async () => {
    const share = await accessFor("VIEWER");
    await expectSharingError(requirePermission(share, [...EDIT_ROLES]), "PERMISSION_DENIED", 403);
    await expectSharingError(requirePermission(share, [...COMMENT_ROLES]), "PERMISSION_DENIED", 403);
    await expectSharingError(requirePermission(share, [...DOWNLOAD_ROLES]), "PERMISSION_DENIED", 403);
  });

  it("COMMENTER can comment but cannot edit or download", async () => {
    const share = await accessFor("COMMENTER");
    await expect(requirePermission(share, [...COMMENT_ROLES])).resolves.toMatchObject({ permission: "COMMENTER" });
    await expectSharingError(requirePermission(share, [...EDIT_ROLES]), "PERMISSION_DENIED", 403);
    await expectSharingError(requirePermission(share, [...DOWNLOAD_ROLES]), "PERMISSION_DENIED", 403);
  });

  it("EDITOR can edit and comment but not download unless separately granted", async () => {
    const share = await accessFor("EDITOR");
    await expect(requirePermission(share, [...EDIT_ROLES])).resolves.toMatchObject({ permission: "EDITOR" });
    await expect(requirePermission(share, [...COMMENT_ROLES])).resolves.toMatchObject({ permission: "EDITOR" });
    await expectSharingError(requirePermission(share, [...DOWNLOAD_ROLES]), "PERMISSION_DENIED", 403);
  });

  it("DOWNLOADER can download but cannot edit or comment", async () => {
    const share = await accessFor("DOWNLOADER");
    await expect(requirePermission(share, [...DOWNLOAD_ROLES])).resolves.toMatchObject({ permission: "DOWNLOADER" });
    await expectSharingError(requirePermission(share, [...EDIT_ROLES]), "PERMISSION_DENIED", 403);
    await expectSharingError(requirePermission(share, [...COMMENT_ROLES]), "PERMISSION_DENIED", 403);
  });

  it("OWNER can perform every operation", async () => {
    seed();
    fake().setUser(owner);
    const share = await loadShare(SHARE_ID);
    for (const roles of [EDIT_ROLES, COMMENT_ROLES, DOWNLOAD_ROLES]) {
      await expect(requirePermission(share, [...roles])).resolves.toMatchObject({ permission: "OWNER" });
    }
  });

  it("applies a changed recipient permission on the very next request", async () => {
    seed({}, [recipientRow({ permission: "VIEWER", invitation_status: "accepted" })]);
    fake().setUser({ id: "22222222-2222-4222-8222-222222222222", email: "recipient@example.test", email_confirmed_at: CONFIRMED });
    const before = await loadShare(SHARE_ID);
    await expectSharingError(requirePermission(before, [...EDIT_ROLES]), "PERMISSION_DENIED", 403);

    fake().tables.get("share_recipients")![0].permission = "EDITOR";

    const after = await loadShare(SHARE_ID);
    await expect(requirePermission(after, [...EDIT_ROLES])).resolves.toMatchObject({ permission: "EDITOR" });
  });

  it("loads recipients for owner views", async () => {
    seed({}, [recipientRow({ recipient_email: "a@example.test" }), recipientRow({ recipient_email: "b@example.test" })]);
    await expect(loadRecipients(SHARE_ID)).resolves.toHaveLength(2);
  });
});

describe("current user resolution", () => {
  it("returns null without a session and normalizes a signed-in email", async () => {
    seed();
    fake().setUser(null);
    await expect(getCurrentUser()).resolves.toBeNull();
    fake().setUser({ id: "u-1", email: "Mixed@Example.Test", email_confirmed_at: CONFIRMED });
    await expect(getCurrentUser()).resolves.toEqual({ id: "u-1", email: "mixed@example.test", email_confirmed_at: CONFIRMED });
  });
});

describe("object storage boundary and event metadata", () => {
  it("validates object references and refuses path traversal", async () => {
    expect(() => assertShareObjectPath(OBJECT_PATH)).not.toThrow();
    expect(() => assertShareObjectPath("../other-bucket/1.json")).toThrow(SharingServerError);
    expect(() => assertShareObjectPath("short/1.json")).toThrow(SharingServerError);
    expect(() => assertShareObjectPath(`${SHARE_ID}/1.json?download=1`)).toThrow(SharingServerError);
  });

  it("uploads immutable encrypted objects and rejects overwriting an existing revision path", async () => {
    seed();
    const objectPath = `${SHARE_ID}/2.json`;
    await uploadEncryptedObject(objectPath, JSON.stringify({ ciphertext: "new" }));
    await expect(downloadEncryptedObject(objectPath)).resolves.toBe(JSON.stringify({ ciphertext: "new" }));
    await expectSharingError(uploadEncryptedObject(objectPath, JSON.stringify({ ciphertext: "overwrite" })), "SHARE_CONFLICT", 409);
    expect(fake().objects.get(objectPath)).toBe(JSON.stringify({ ciphertext: "new" }));
  });

  it("records only minimal activity metadata and revision references", async () => {
    seed();
    await logShareEvent(SHARE_ID, "recipient_viewed", "actor-1", "r•••@example.test");
    const event = fake().tables.get("share_events")![0];
    expect(Object.keys(event).sort()).toEqual(["actor_id", "actor_label", "event_type", "id", "share_id"]);
    expect(event).toMatchObject({ share_id: SHARE_ID, actor_id: "actor-1", event_type: "recipient_viewed", actor_label: "r•••@example.test" });

    await recordVersion(SHARE_ID, `${SHARE_ID}/2.json`, 2);
    expect(fake().tables.get("share_versions")![0]).toMatchObject({ share_id: SHARE_ID, object_path: `${SHARE_ID}/2.json`, revision: 2 });
  });

  it("derives non-sensitive actor labels", () => {
    expect(actorLabelFor({ user: owner, permission: "OWNER", recipientEmail: owner.email })).toBe("Owner");
    expect(actorLabelFor({ user: null, permission: "VIEWER", recipientEmail: "recipient@example.test" })).toBe("r•••@example.test");
    expect(actorLabelFor({ user: null, permission: "VIEWER", recipientEmail: null })).toBe("Recipient");
  });
});
