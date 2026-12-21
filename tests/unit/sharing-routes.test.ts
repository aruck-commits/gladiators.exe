import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";
import { createFakeSupabase } from "../helpers/fake-supabase";
import type { FakeSupabase } from "../helpers/types";
import { resetRateLimits } from "@/lib/sharing/rate-limit";

const holder = vi.hoisted(() => ({ fake: null as FakeSupabase | null }));

vi.mock("@/lib/sharing/supabase", () => ({
  getAdminClient: () => holder.fake!.client,
  getAuthClient: async () => holder.fake!.client,
}));

import { PUT as putContent } from "@/app/api/shares/[id]/content/route";
import { PATCH as patchSettings } from "@/app/api/shares/[id]/settings/route";
import { POST as postRevoke } from "@/app/api/shares/[id]/revoke/route";
import { GET as getComments, POST as postComment } from "@/app/api/shares/[id]/comments/route";
import { POST as postAccess } from "@/app/api/shares/[id]/access/route";
import { POST as postEvent } from "@/app/api/shares/[id]/event/route";
import { GET as getActivity } from "@/app/api/shares/[id]/activity/route";
import { GET as listShares, POST as postShare } from "@/app/api/shares/route";
import { GET as getReceived } from "@/app/api/shares/received/route";
import { GET as getSession } from "@/app/api/auth/session/route";
import { POST as postLogout } from "@/app/api/auth/logout/route";

const OWNER_ID = "11111111-1111-4111-8111-111111111111";
const RECIPIENT_ID = "22222222-2222-4222-8222-222222222222";
const SHARE_ID = "share-0000000000000001";
const OBJECT_PATH = `${SHARE_ID}/1.json`;
const CONFIRMED = "2026-12-21T00:00:00.000Z";

const owner = { id: OWNER_ID, email: "owner@example.test", email_confirmed_at: CONFIRMED };
const recipient = { id: RECIPIENT_ID, email: "recipient@example.test", email_confirmed_at: CONFIRMED };

function fake(): FakeSupabase {
  return holder.fake as FakeSupabase;
}

function envelope(aad: string) {
  return { algorithm: "AES-256-GCM", iv: "iv-0123456789ab", ciphertext: "Y2lwaGVydGV4dC1vbmx5", aad };
}

function shareRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: SHARE_ID,
    owner_id: OWNER_ID,
    document_reference: "doc-synthetic",
    document_version: 2,
    object_path: OBJECT_PATH,
    encrypted_metadata: envelope(`dpriv:share:${SHARE_ID}:metadata:1`),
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
    invitation_status: "accepted",
    created_at: "2026-12-21T00:00:00.000Z",
    ...overrides,
  };
}

function seed(share: Record<string, unknown> = {}, recipients: Record<string, unknown>[] = []): FakeSupabase {
  const seeded = createFakeSupabase({
    shares: [shareRow(share)],
    share_recipients: recipients,
    share_key_wrappers: [],
    share_events: [],
    share_versions: [],
    share_comments: [],
  });
  seeded.objects.set(OBJECT_PATH, JSON.stringify({ ...envelope(`dpriv:share:${SHARE_ID}:document:2:text/plain:1`), contentType: "text/plain" }));
  holder.fake = seeded;
  return seeded;
}

function request(method: string, path: string, body: unknown): NextRequest {
  return {
    method,
    nextUrl: new URL(`http://localhost${path}`),
    headers: { get: () => null },
    json: async () => body,
  } as unknown as NextRequest;
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  return await response.json() as Record<string, unknown>;
}

beforeEach(() => {
  holder.fake = null;
  resetRateLimits();
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://sharing-test.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-anon-key";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key";
});

afterAll(() => {
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
});

describe("PUT /api/shares/[id]/content — encrypted revisions", () => {
  it("lets an EDITOR save an encrypted revision and advances the revision atomically", async () => {
    seed({}, [recipientRow({ permission: "EDITOR" })]);
    fake().setUser(recipient);
    const response = await putContent(request("PUT", `/api/shares/${SHARE_ID}/content`, {
      encryptedObject: { ...envelope(`dpriv:share:${SHARE_ID}:document:2:text/plain:1`), contentType: "text/plain" },
      expectedRevision: 1,
    }));
    expect(response.status).toBe(200);
    await expect(readJson(response)).resolves.toEqual({ revision: 2 });
    expect(fake().tables.get("shares")![0]).toMatchObject({ revision: 2, object_path: `${SHARE_ID}/2.json` });
    expect(fake().objects.get(`${SHARE_ID}/2.json`)).toContain("Y2lwaGVydGV4dC1vbmx5");
    expect(fake().tables.get("share_versions")![0]).toMatchObject({ share_id: SHARE_ID, revision: 2 });
    expect(fake().tables.get("share_events")![0]).toMatchObject({ event_type: "recipient_edited", actor_label: "r•••@example.test", actor_id: RECIPIENT_ID });
  });

  it("rejects a stale expectedRevision with 409 and writes nothing", async () => {
    seed({}, [recipientRow({ permission: "EDITOR" })]);
    fake().setUser(recipient);
    const response = await putContent(request("PUT", `/api/shares/${SHARE_ID}/content`, {
      encryptedObject: { ...envelope("aad"), contentType: "text/plain" },
      expectedRevision: 7,
    }));
    expect(response.status).toBe(409);
    await expect(readJson(response)).resolves.toMatchObject({ code: "SHARE_CONFLICT" });
    expect(fake().tables.get("shares")![0].revision).toBe(1);
    expect(fake().objects.has(`${SHARE_ID}/2.json`)).toBe(false);
  });

  it("denies VIEWER and COMMENTER edits server-side", async () => {
    for (const permission of ["VIEWER", "COMMENTER", "DOWNLOADER"]) {
      const current = createFakeSupabase({
        shares: [shareRow()],
        share_recipients: [recipientRow({ permission })],
        share_events: [],
        share_versions: [],
      });
      current.objects.set(OBJECT_PATH, "{}");
      holder.fake = current;
      current.setUser(recipient);
      const response = await putContent(request("PUT", `/api/shares/${SHARE_ID}/content`, {
        encryptedObject: { ...envelope("aad"), contentType: "text/plain" },
        expectedRevision: 1,
      }));
      expect(response.status).toBe(403);
      await expect(readJson(response)).resolves.toMatchObject({ code: "PERMISSION_DENIED" });
      expect(current.tables.get("shares")![0].revision).toBe(1);
    }
  });

  it("lets the OWNER save a revision and rejects malformed encrypted objects", async () => {
    seed({}, []);
    fake().setUser(owner);
    const invalid = await putContent(request("PUT", `/api/shares/${SHARE_ID}/content`, {
      encryptedObject: { algorithm: "AES-256-GCM", iv: "", ciphertext: "x", aad: "a", contentType: "text/plain" },
      expectedRevision: 1,
    }));
    expect(invalid.status).toBe(400);
    await expect(readJson(invalid)).resolves.toMatchObject({ code: "INVALID_SHARE_OBJECT" });

    const valid = await putContent(request("PUT", `/api/shares/${SHARE_ID}/content`, {
      encryptedObject: { ...envelope("aad"), contentType: "text/markdown" },
      expectedRevision: 1,
    }));
    expect(valid.status).toBe(200);
  });
});

describe("comments API — encrypted comments with permission checks", () => {
  const COMMENT_ID = "comment-00000000000001";
  const commentAad = `dpriv:share:${SHARE_ID}:comment:${COMMENT_ID}:1`;

  it("allows COMMENTER to add an encrypted comment and read it back", async () => {
    seed({}, [recipientRow({ permission: "COMMENTER" })]);
    fake().setUser(recipient);
    const response = await postComment(request("POST", `/api/shares/${SHARE_ID}/comments`, {
      id: COMMENT_ID,
      encryptedContent: envelope(commentAad),
    }));
    expect(response.status).toBe(200);
    expect(fake().tables.get("share_comments")![0]).toMatchObject({ id: COMMENT_ID, author_id: RECIPIENT_ID, author_label: "r•••@example.test" });
    expect(fake().tables.get("share_comments")![0].encrypted_content).toMatchObject({ ciphertext: "Y2lwaGVydGV4dC1vbmx5" });
    expect(fake().tables.get("share_events")![0]).toMatchObject({ event_type: "comment_added", actor_label: "r•••@example.test" });

    const list = await getComments(request("GET", `/api/shares/${SHARE_ID}/comments`, null));
    expect(list.status).toBe(200);
    const body = await readJson(list) as { comments: Array<Record<string, unknown>> };
    expect(body.comments).toHaveLength(1);
  });

  it("denies VIEWER and DOWNLOADER commenting", async () => {
    for (const permission of ["VIEWER", "DOWNLOADER"]) {
      holder.fake = createFakeSupabase({
        shares: [shareRow()],
        share_recipients: [recipientRow({ permission })],
        share_comments: [],
        share_events: [],
      });
      fake().setUser(recipient);
      const response = await postComment(request("POST", `/api/shares/${SHARE_ID}/comments`, { id: COMMENT_ID, encryptedContent: envelope(commentAad) }));
      expect(response.status).toBe(403);
      await expect(readJson(response)).resolves.toMatchObject({ code: "PERMISSION_DENIED" });
      expect(fake().tables.get("share_comments")!).toHaveLength(0);
    }
  });

  it("rejects a comment whose encrypted binding does not match the share and comment id", async () => {
    seed({}, [recipientRow({ permission: "COMMENTER" })]);
    fake().setUser(recipient);
    const response = await postComment(request("POST", `/api/shares/${SHARE_ID}/comments`, { id: COMMENT_ID, encryptedContent: envelope("dpriv:share:other:comment:x:1") }));
    expect(response.status).toBe(400);
    await expect(readJson(response)).resolves.toMatchObject({ code: "INVALID_COMMENT" });
    expect(fake().tables.get("share_comments")!).toHaveLength(0);
  });

  it("denies unauthenticated callers on an email-restricted share", async () => {
    seed({}, [recipientRow({ permission: "COMMENTER" })]);
    fake().setUser(null);
    const response = await postComment(request("POST", `/api/shares/${SHARE_ID}/comments`, { id: COMMENT_ID, encryptedContent: envelope(commentAad) }));
    expect(response.status).toBe(401);
    await expect(readJson(response)).resolves.toMatchObject({ code: "AUTH_REQUIRED" });
  });
});

describe("owner link management — settings and revocation", () => {
  it("updates expiry, watermark and recipients, logs changes and sends invitations", async () => {
    seed({}, []);
    fake().setUser(owner);
    const response = await patchSettings(request("PATCH", `/api/shares/${SHARE_ID}/settings`, {
      expiresAt: "2099-01-01T00:00:00.000Z",
      watermark: false,
      recipients: [{ email: "NewPerson@Example.test", permission: "EDITOR" }],
    }));
    expect(response.status).toBe(200);
    expect(fake().tables.get("shares")![0]).toMatchObject({ expires_at: "2099-01-01T00:00:00.000Z", watermark: false, status: "active" });
    expect(fake().tables.get("share_recipients")![0]).toMatchObject({ recipient_email: "newperson@example.test", permission: "EDITOR", invitation_status: "invited" });
    expect(fake().invited).toEqual(["newperson@example.test"]);
    expect(fake().tables.get("share_events")!.map((event) => event.event_type)).toEqual(["invitation_sent", "permissions_changed"]);
  });

  it("rejects past expiry values and non-owner changes", async () => {
    seed({}, [recipientRow({ permission: "VIEWER" })]);
    fake().setUser(owner);
    const past = await patchSettings(request("PATCH", `/api/shares/${SHARE_ID}/settings`, { expiresAt: "2020-01-01T00:00:00.000Z" }));
    expect(past.status).toBe(400);
    await expect(readJson(past)).resolves.toMatchObject({ code: "INVALID_EXPIRY" });

    fake().setUser(recipient);
    const forbidden = await patchSettings(request("PATCH", `/api/shares/${SHARE_ID}/settings`, { watermark: false }));
    expect(forbidden.status).toBe(403);
    await expect(readJson(forbidden)).resolves.toMatchObject({ code: "OWNER_REQUIRED" });
  });

  it("re-activates an expired share when the owner extends its expiry, but never a revoked one", async () => {
    seed({ status: "expired", expires_at: "2020-01-01T00:00:00.000Z" }, []);
    fake().setUser(owner);
    const extended = await patchSettings(request("PATCH", `/api/shares/${SHARE_ID}/settings`, { expiresAt: "2099-01-01T00:00:00.000Z" }));
    expect(extended.status).toBe(200);
    expect(fake().tables.get("shares")![0].status).toBe("active");

    holder.fake = createFakeSupabase({ shares: [shareRow({ status: "revoked" })], share_events: [] });
    fake().setUser(owner);
    const revoked = await patchSettings(request("PATCH", `/api/shares/${SHARE_ID}/settings`, { expiresAt: "2099-01-01T00:00:00.000Z" }));
    expect(revoked.status).toBe(200);
    expect(fake().tables.get("shares")![0].status).toBe("revoked");
  });

  it("revokes immediately, records the event, and denies subsequent access", async () => {
    seed({}, [recipientRow({ permission: "VIEWER" })]);
    fake().setUser(owner);
    const revoked = await postRevoke(request("POST", `/api/shares/${SHARE_ID}/revoke`, {}));
    expect(revoked.status).toBe(200);
    expect(fake().tables.get("shares")![0].status).toBe("revoked");
    expect(fake().tables.get("share_events")![0]).toMatchObject({ event_type: "share_revoked", actor_label: "Owner" });

    const access = await postAccess(request("POST", `/api/shares/${SHARE_ID}/access`, {}));
    expect(access.status).toBe(410);
    await expect(readJson(access)).resolves.toMatchObject({ code: "SHARE_REVOKED" });
  });

  it("denies a non-owner revocation", async () => {
    seed({}, [recipientRow({ permission: "EDITOR" })]);
    fake().setUser(recipient);
    const response = await postRevoke(request("POST", `/api/shares/${SHARE_ID}/revoke`, {}));
    expect(response.status).toBe(403);
    await expect(readJson(response)).resolves.toMatchObject({ code: "OWNER_REQUIRED" });
  });
});

describe("access, event and activity endpoints", () => {
  it("returns ciphertext plus wrapper metadata for a password share and never reads a key from the request", async () => {
    const wrapper = { algorithm: "AES-256-GCM", iv: "w-iv", ciphertext: "w-cipher", aad: `dpriv:share:${SHARE_ID}:key-wrapper:password:1`, kdf: { algorithm: "PBKDF2-HMAC-SHA-256", iterations: 600_000, salt: "c2FsdA" } };
    const seeded = seed({ access_mode: "password" }, []);
    seeded.tables.get("share_key_wrappers")!.push({ id: "wrapper-1", share_id: SHARE_ID, wrapping_method: "password", wrapper });
    seeded.setUser(null);
    const response = await postAccess(request("POST", `/api/shares/${SHARE_ID}/access`, {}));
    expect(response.status).toBe(200);
    const body = await readJson(response);
    expect(body).toMatchObject({ permission: "VIEWER", passwordWrapper: wrapper, watermark: true, classification: "Confidential" });
    expect(JSON.stringify(body)).not.toContain("document content");
    expect(seeded.tables.get("share_events")![0]).toMatchObject({ event_type: "recipient_accessed", actor_label: "Recipient" });
  });

  it("only records activity for authorized callers and exposes the timeline to the owner only", async () => {
    seed({}, [recipientRow({ permission: "VIEWER" })]);
    fake().setUser(null);
    const denied = await postEvent(request("POST", `/api/shares/${SHARE_ID}/event`, { eventType: "recipient_viewed" }));
    expect(denied.status).toBe(401);

    fake().setUser(recipient);
    const viewed = await postEvent(request("POST", `/api/shares/${SHARE_ID}/event`, { eventType: "recipient_viewed" }));
    expect(viewed.status).toBe(200);
    const unsupported = await postEvent(request("POST", `/api/shares/${SHARE_ID}/event`, { eventType: "share_revoked" }));
    expect(unsupported.status).toBe(400);

    const forbiddenTimeline = await getActivity(request("GET", `/api/shares/${SHARE_ID}/activity`, null));
    expect(forbiddenTimeline.status).toBe(403);

    fake().setUser(owner);
    const timeline = await getActivity(request("GET", `/api/shares/${SHARE_ID}/activity`, null));
    expect(timeline.status).toBe(200);
    const body = await readJson(timeline) as { events: Array<Record<string, unknown>> };
    expect(body.events[0]).toMatchObject({ eventType: "recipient_viewed", actorLabel: "r•••@example.test" });
  });
});

describe("share creation and listing", () => {
  const NEW_SHARE = "share-0000000000000002";
  const creation = {
    shareId: NEW_SHARE,
    documentId: "doc-synthetic",
    documentVersion: 1,
    encryptedObject: { ...envelope(`dpriv:share:${NEW_SHARE}:document:1:text/plain:1`), contentType: "text/plain" },
    encryptedMetadata: envelope(`dpriv:share:${NEW_SHARE}:metadata:1`),
    recipients: [{ email: "Recipient@Example.test", permission: "VIEWER" }],
    accessMode: "secret-link",
    expiresAt: null,
    watermark: true,
    classification: "Confidential",
  };

  it("creates an active share with encrypted object, recipients, invitations and events", async () => {
    holder.fake = createFakeSupabase({ shares: [], share_recipients: [], share_key_wrappers: [], share_events: [] });
    fake().setUser(owner);
    const response = await postShare(request("POST", "/api/shares", creation));
    expect(response.status).toBe(200);
    const body = await readJson(response) as { share: Record<string, unknown> };
    expect(body.share).toMatchObject({ id: NEW_SHARE, status: "active", accessMode: "secret-link" });
    expect(fake().tables.get("shares")![0]).toMatchObject({ id: NEW_SHARE, owner_id: OWNER_ID, status: "active", classification: "Confidential", object_path: `${NEW_SHARE}/1.json` });
    expect(fake().objects.get(`${NEW_SHARE}/1.json`)).toContain("Y2lwaGVydGV4dC1vbmx5");
    expect(fake().tables.get("share_recipients")![0]).toMatchObject({ recipient_email: "recipient@example.test", invitation_status: "invited" });
    expect(fake().invited).toEqual(["recipient@example.test"]);
    expect(fake().tables.get("share_events")!.map((event) => event.event_type)).toEqual(["share_created", "invitation_sent"]);
    expect(JSON.stringify(body)).not.toContain("rawKey");
  });

  it("requires password shares to include a valid key wrapper", async () => {
    holder.fake = createFakeSupabase({ shares: [], share_recipients: [], share_key_wrappers: [], share_events: [] });
    fake().setUser(owner);
    const response = await postShare(request("POST", "/api/shares", { ...creation, accessMode: "password" }));
    expect(response.status).toBe(400);
    await expect(readJson(response)).resolves.toMatchObject({ code: "MISSING_PASSWORD_WRAPPER" });
    expect(fake().tables.get("shares")!).toHaveLength(0);
  });

  it("denies unverified accounts and lists shares for the owner", async () => {
    seed({}, [recipientRow()]);
    fake().setUser({ ...owner, email_confirmed_at: null });
    const unverified = await postShare(request("POST", "/api/shares", creation));
    expect(unverified.status).toBe(403);
    await expect(readJson(unverified)).resolves.toMatchObject({ code: "EMAIL_NOT_VERIFIED" });

    fake().setUser(owner);
    const listed = await listShares();
    expect(listed.status).toBe(200);
    const body = await readJson(listed) as { shares: Array<Record<string, unknown>> };
    expect(body.shares).toHaveLength(1);
    expect(body.shares[0]).toMatchObject({ id: SHARE_ID, status: "active" });
  });

  it("lists shares received by email and exposes only the caller's own recipient entry", async () => {
    seed({}, [recipientRow({ permission: "COMMENTER" }), recipientRow({ recipient_email: "other@example.test", permission: "EDITOR" })]);
    fake().setUser(recipient);
    const received = await getReceived();
    expect(received.status).toBe(200);
    const body = await readJson(received) as { shares: Array<Record<string, unknown>> };
    expect(body.shares).toHaveLength(1);
    expect(body.shares[0]).toMatchObject({ id: SHARE_ID, recipients: [{ email: "recipient@example.test", permission: "COMMENTER", invitationStatus: "accepted" }] });
    expect(JSON.stringify(body)).not.toContain("other@example.test");
  });

  it("collapses duplicate recipient emails in one creation request", async () => {
    holder.fake = createFakeSupabase({ shares: [], share_recipients: [], share_key_wrappers: [], share_events: [] });
    fake().setUser(owner);
    const response = await postShare(request("POST", "/api/shares", {
      ...creation,
      shareId: "share-0000000000000003",
      encryptedObject: { ...envelope("dpriv:share:share-0000000000000003:document:1:text/plain:1"), contentType: "text/plain" },
      encryptedMetadata: envelope("dpriv:share:share-0000000000000003:metadata:1"),
      recipients: [
        { email: "Dup@Example.test", permission: "VIEWER" },
        { email: "dup@example.test", permission: "EDITOR" },
      ],
    }));
    expect(response.status).toBe(200);
    expect(fake().tables.get("share_recipients")).toHaveLength(1);
    expect(fake().tables.get("share_recipients")![0]).toMatchObject({ recipient_email: "dup@example.test", permission: "EDITOR" });
  });

  it("rate limits repeated access attempts with 429 and Retry-After", async () => {
    seed({ access_mode: "password" }, []);
    fake().setUser(null);
    const sameClient = () => ({
      ...request("POST", `/api/shares/${SHARE_ID}/access`, {}),
      headers: { get: (name: string) => (name.toLowerCase() === "x-forwarded-for" ? "198.51.100.4" : null) },
    }) as unknown as NextRequest;
    for (let attempt = 0; attempt < 60; attempt += 1) {
      const ok = await postAccess(sameClient());
      expect(ok.status).toBe(200);
    }
    const limited = await postAccess(sameClient());
    expect(limited.status).toBe(429);
    await expect(readJson(limited)).resolves.toMatchObject({ code: "RATE_LIMITED" });
    expect(Number(limited.headers.get("retry-after"))).toBeGreaterThan(0);
  });
});

describe("session endpoint in unconfigured and configured deployments", () => {
  it("reports configured=false without Supabase environment variables and never fakes a user", async () => {
    const savedUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const savedAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    try {
      const response = await getSession();
      expect(response.status).toBe(200);
      await expect(readJson(response)).resolves.toEqual({ configured: false, user: null });
    } finally {
      process.env.NEXT_PUBLIC_SUPABASE_URL = savedUrl;
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = savedAnon;
    }
  });

  it("reports the verified session for a signed-in user and supports sign-out", async () => {
    holder.fake = createFakeSupabase({});
    fake().setUser(owner);
    const response = await getSession();
    await expect(readJson(response)).resolves.toEqual({ configured: true, user: { id: OWNER_ID, email: "owner@example.test", emailConfirmed: true } });
    const logout = await postLogout();
    expect(logout.status).toBe(200);
    expect(logout.headers.get("set-cookie")).toContain("dpriv_access_token");
  });
});
