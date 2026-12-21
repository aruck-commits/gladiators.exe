import { describe, expect, it } from "vitest";
import {
  buildWatermark,
  createEncryptedShareSnapshot,
  decryptShareSnapshot,
  encryptEditedShareSnapshot,
  extractShareKeyFromFragment,
  maskedEmail,
  shareKeyFragment,
  unwrapShareKeyFromPassword,
  wrapShareKeyForPassword,
} from "@/lib/sharing/share-crypto";
import { importWorkingDataKey } from "@/lib/vault";
import type { DocumentRecord } from "@/lib/document-service";

const document: DocumentRecord = {
  id: "doc-synthetic",
  title: "Synthetic private note",
  content: "Synthetic document content that must remain encrypted.",
  fileType: "MD",
  folderId: null,
  createdAt: "2026-12-21T00:00:00.000Z",
  updatedAt: "2026-12-21T00:00:00.000Z",
  deletedAt: null,
  revision: 3,
  version: 2,
};

describe("secure sharing primitives", () => {
  it("creates a separate AES-GCM share key and decrypts the bound snapshot", async () => {
    const first = await createEncryptedShareSnapshot("share-one", document);
    const second = await createEncryptedShareSnapshot("share-two", document);

    expect(first.rawKey).not.toEqual(second.rawKey);
    expect(first.encryptedObject.iv).not.toBe(second.encryptedObject.iv);
    expect(first.encryptedObject.ciphertext).not.toContain(document.content);

    const key = await importWorkingDataKey(first.rawKey);
    await expect(decryptShareSnapshot("share-one", key, first.encryptedObject)).resolves.toMatchObject({
      title: document.title,
      content: document.content,
      documentVersion: document.version,
    });
    await expect(decryptShareSnapshot("wrong-share", key, first.encryptedObject)).rejects.toThrow();
  });

  it("rejects tampered share ciphertext and AAD", async () => {
    const result = await createEncryptedShareSnapshot("share-tamper", document);
    const key = await importWorkingDataKey(result.rawKey);
    const firstByte = result.encryptedObject.ciphertext[0] === "A" ? "B" : "A";

    await expect(decryptShareSnapshot("share-tamper", key, {
      ...result.encryptedObject,
      ciphertext: `${firstByte}${result.encryptedObject.ciphertext.slice(1)}`,
    })).rejects.toThrow();
    await expect(decryptShareSnapshot("share-tamper", key, {
      ...result.encryptedObject,
      aad: "dpriv:share:other:document:2:text/markdown:1",
    })).rejects.toThrow();
  });

  it("wraps the share key with the password KDF and rejects the wrong password", async () => {
    const result = await createEncryptedShareSnapshot("share-password", document);
    const wrapper = await wrapShareKeyForPassword("share-password", result.rawKey, "synthetic share password");

    await expect(unwrapShareKeyFromPassword("share-password", wrapper, "wrong password")).rejects.toThrow();
    const unwrapped = await unwrapShareKeyFromPassword("share-password", wrapper, "synthetic share password");
    await expect(decryptShareSnapshot("share-password", unwrapped, result.encryptedObject)).resolves.toMatchObject({ content: document.content });
  });

  it("keeps secret-link keys in URL fragments and validates their length", async () => {
    const result = await createEncryptedShareSnapshot("share-fragment", document);
    const fragment = shareKeyFragment(result.rawKey);

    expect(fragment.startsWith("#key=")).toBe(true);
    expect(extractShareKeyFromFragment(fragment)).toEqual(result.rawKey);
    expect(extractShareKeyFromFragment("#key=not-a-key")).toBeNull();
    expect(extractShareKeyFromFragment("#other=value")).toBeNull();
  });

  it("encrypts an edited revision with the same share key and fresh IV, bound to the new version", async () => {
    const first = await createEncryptedShareSnapshot("share-edit", document);
    const key = await importWorkingDataKey(first.rawKey);
    const original = await decryptShareSnapshot("share-edit", key, first.encryptedObject);
    const edited = await encryptEditedShareSnapshot("share-edit", key, { ...original, content: "Edited synthetic content.", documentVersion: 3, revision: 4 });

    expect(edited.iv).not.toBe(first.encryptedObject.iv);
    expect(edited.ciphertext).not.toBe(first.encryptedObject.ciphertext);
    expect(edited.ciphertext).not.toContain("Edited synthetic content.");
    await expect(decryptShareSnapshot("share-edit", key, edited)).resolves.toMatchObject({
      content: "Edited synthetic content.",
      documentVersion: 3,
      revision: 4,
    });
    // A revision bound to one version cannot be replayed under another share id.
    await expect(decryptShareSnapshot("other-share", key, edited)).rejects.toThrow();
  });

  it("masks recipient identity in watermarks", () => {
    expect(maskedEmail("recipient@example.test")).toBe("r•••@example.test");
    expect(buildWatermark("recipient@example.test", "Confidential")).toContain("Confidential");
    expect(buildWatermark(null)).toContain("Verified recipient");
  });
});
