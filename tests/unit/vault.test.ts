import { describe, expect, it } from "vitest";
import {
  createKdfMetadata,
  decryptJson,
  derivePasswordKey,
  encryptJson,
  generateRecoveryKey,
  generateVaultDataKey,
  importWorkingDataKey,
  keyFromRecoveryKey,
  wrapRawDataKey,
  unwrapRawDataKey,
  validateKdfMetadata,
} from "@/lib/vault/crypto";
import { createMemoryEncryptedDocumentStorage } from "@/lib/vault/encrypted-storage";
import { createDocumentService } from "@/lib/document-service";

describe("encrypted local vault primitives", () => {
  it("uses authenticated AES-GCM payloads with fresh IVs and exact AAD", async () => {
    const generated = await generateVaultDataKey();
    const first = await encryptJson(generated.key, { title: "Synthetic private note" }, "vault:test:record:1");
    const second = await encryptJson(generated.key, { title: "Synthetic private note" }, "vault:test:record:1");
    expect(first.iv).not.toBe(second.iv);
    expect(first.ciphertext).not.toContain("Synthetic private note");
    await expect(decryptJson(generated.key, first)).resolves.toEqual({ title: "Synthetic private note" });
    await expect(decryptJson(generated.key, { ...first, aad: "vault:test:record:other" })).rejects.toThrow();
    await expect(decryptJson(generated.key, { ...first, ciphertext: `${first.ciphertext.startsWith("A") ? "B" : "A"}${first.ciphertext.slice(1)}` })).rejects.toThrow();
  });

  it("rejects weak KDF metadata and rejects an incorrect password", async () => {
    const kdf = createKdfMetadata();
    expect(() => validateKdfMetadata({ ...kdf, iterations: 599_999 })).toThrow();
    const passwordKey = await derivePasswordKey("correct synthetic password", kdf);
    const generated = await generateVaultDataKey();
    const wrapper = await wrapRawDataKey(generated.raw, passwordKey, "vault:test:password-wrapper");
    const wrongKey = await derivePasswordKey("wrong synthetic password", kdf);
    await expect(unwrapRawDataKey(wrapper, wrongKey)).rejects.toThrow();
    await expect(unwrapRawDataKey(wrapper, passwordKey)).resolves.toEqual(generated.raw);
  });

  it("authenticates recovery material and supports re-wrapping without changing the data key", async () => {
    const generated = await generateVaultDataKey();
    const recovery = generateRecoveryKey();
    const recoveryKey = await keyFromRecoveryKey(recovery);
    const wrapper = await wrapRawDataKey(generated.raw, recoveryKey, "vault:test:recovery-wrapper");
    const recoveredRaw = await unwrapRawDataKey(wrapper, recoveryKey);
    const workingKey = await importWorkingDataKey(recoveredRaw);
    expect(recoveredRaw).toEqual(generated.raw);
    await expect(decryptJson(workingKey, await encryptJson(generated.key, { ok: true }, "vault:test:payload"))).resolves.toEqual({ ok: true });
  });

  it("changes password wrappers without changing the underlying document key", async () => {
    const generated = await generateVaultDataKey();
    const oldKdf = createKdfMetadata();
    const nextKdf = createKdfMetadata();
    const oldPasswordKey = await derivePasswordKey("old synthetic password", oldKdf);
    const nextPasswordKey = await derivePasswordKey("new synthetic password", nextKdf);
    const oldWrapper = await wrapRawDataKey(generated.raw, oldPasswordKey, "vault:test:password-wrapper");
    const rawBefore = await unwrapRawDataKey(oldWrapper, oldPasswordKey);
    const nextWrapper = await wrapRawDataKey(rawBefore, nextPasswordKey, "vault:test:password-wrapper");
    expect(await unwrapRawDataKey(nextWrapper, nextPasswordKey)).toEqual(generated.raw);
  });

  it("keeps document-service reads normal while the adapter encrypts state between operations", async () => {
    const generated = await generateVaultDataKey();
    const storage = createMemoryEncryptedDocumentStorage("test-vault", generated.key);
    const service = createDocumentService({ storage, idFactory: (prefix) => `${prefix}-synthetic` });
    const document = await service.createDocument({ title: "Encrypted title", content: "Encrypted body", fileType: "MD" });
    expect((await service.getDocument(document.id))?.content).toBe("Encrypted body");
    const state = await storage.readState();
    expect(state.documents.get(document.id)?.title).toBe("Encrypted title");
  });
});
