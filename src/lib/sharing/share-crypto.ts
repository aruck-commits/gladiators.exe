import {
  decodeBase64Url,
  decryptJson,
  derivePasswordKey,
  encryptJson,
  encodeBase64Url,
  generateVaultDataKey,
  importWorkingDataKey,
  type EncryptedKeyWrapper,
  type EncryptedPayload,
  type KdfMetadata,
  createKdfMetadata,
  unwrapRawDataKey,
  wrapRawDataKey,
} from "@/lib/vault";
import type { DocumentRecord } from "@/lib/document-service";
import type { EncryptedShareObject, ShareSnapshot } from "./types";
import { maskedEmail } from "./identity";

export { maskedEmail } from "./identity";

function aad(shareId: string, version: number, contentType: string): string {
  return `dpriv:share:${shareId}:document:${version}:${contentType}:1`;
}

export async function createEncryptedShareSnapshot(shareId: string, document: DocumentRecord): Promise<{ rawKey: Uint8Array; encryptedObject: EncryptedShareObject; encryptedMetadata: EncryptedPayload }> {
  const generated = await generateVaultDataKey();
  const contentType = document.fileType === "MD" ? "text/markdown" : "text/plain";
  const snapshot: ShareSnapshot = { schemaVersion: 1, title: document.title, content: document.content, fileType: document.fileType, documentVersion: document.version, revision: document.revision, contentType };
  const payload = await encryptJson(generated.key, snapshot, aad(shareId, document.version, contentType));
  return { rawKey: generated.raw, encryptedObject: { ...payload, contentType }, encryptedMetadata: await encryptJson(generated.key, { title: document.title, fileType: document.fileType, documentVersion: document.version }, `dpriv:share:${shareId}:metadata:1`) };
}

export async function decryptShareSnapshot(shareId: string, key: CryptoKey, encrypted: EncryptedShareObject): Promise<ShareSnapshot> {
  const snapshot = await decryptJson<ShareSnapshot>(key, encrypted);
  if (encrypted.aad !== aad(shareId, snapshot.documentVersion, snapshot.contentType)) throw new Error("The shared document binding is invalid.");
  return snapshot;
}

export async function encryptEditedShareSnapshot(shareId: string, key: CryptoKey, snapshot: ShareSnapshot): Promise<EncryptedShareObject> {
  const payload = await encryptJson(key, snapshot, aad(shareId, snapshot.documentVersion, snapshot.contentType));
  return { ...payload, contentType: snapshot.contentType as EncryptedShareObject["contentType"] };
}

export async function wrapShareKeyForPassword(shareId: string, rawKey: Uint8Array, password: string): Promise<EncryptedKeyWrapper & { kdf: KdfMetadata }> {
  const kdf = createKdfMetadata();
  const passwordKey = await derivePasswordKey(password, kdf);
  return { ...(await wrapRawDataKey(rawKey, passwordKey, `dpriv:share:${shareId}:key-wrapper:password:1`)), kdf };
}

export async function unwrapShareKeyFromPassword(shareId: string, wrapper: EncryptedKeyWrapper & { kdf: KdfMetadata }, password: string): Promise<CryptoKey> {
  if (wrapper.aad !== `dpriv:share:${shareId}:key-wrapper:password:1`) throw new Error("The share password wrapper binding is invalid.");
  const passwordKey = await derivePasswordKey(password, wrapper.kdf);
  return importWorkingDataKey(await unwrapRawDataKey(wrapper, passwordKey));
}

export function shareKeyFragment(rawKey: Uint8Array): string {
  return `#key=${encodeBase64Url(rawKey)}`;
}

export function extractShareKeyFromFragment(hash: string): Uint8Array | null {
  const match = hash.replace(/^#/u, "").match(/(?:^|&)key=([^&]+)/u);
  if (!match) return null;
  try {
    const raw = decodeBase64Url(decodeURIComponent(match[1]));
    return raw.length === 32 ? raw : null;
  } catch {
    return null;
  }
}

export function buildWatermark(email: string | null, classification?: string): string {
  const parts = [maskedEmail(email), new Date().toLocaleString()];
  if (classification?.trim()) parts.push(classification.trim());
  return parts.join(" · ");
}
