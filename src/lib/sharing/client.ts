import type { DocumentRecord } from "@/lib/document-service";
import { vaultRuntime } from "@/lib/vault";
import { loadOwnerShareKey, loadOwnerShareKeyBytes, storeOwnerShareKey } from "./local-key-store";
import { createEncryptedShareSnapshot, shareKeyFragment, wrapShareKeyForPassword } from "./share-crypto";
import type { ShareCreationInput, SharePermission, ShareSummary } from "./types";

export interface ShareCreateOptions {
  recipients: Array<{ email: string; permission: Exclude<SharePermission, "OWNER"> }>;
  accessMode: "secret-link" | "password";
  password?: string;
  expiresAt: string | null;
  watermark: boolean;
  classification?: string;
}

export async function sharingRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(path, { ...init, headers: { "Content-Type": "application/json", ...(init.headers ?? {}) }, cache: "no-store" });
  const body = await response.json().catch(() => null) as { error?: string; code?: string } & T;
  if (!response.ok) throw new Error(body?.error ?? "The sharing service is unavailable.");
  return body as T;
}

export async function createShare(document: DocumentRecord, options: ShareCreateOptions): Promise<{ shareId: string; link: string }> {
  const snapshot = vaultRuntime.getSnapshot();
  if (!snapshot.unlocked) throw new Error("Unlock the local vault before creating a share.");
  const shareId = crypto.randomUUID().replace(/-/g, "");
  const encrypted = await createEncryptedShareSnapshot(shareId, document);
  const passwordWrapper = options.accessMode === "password"
    ? options.password ? await wrapShareKeyForPassword(shareId, encrypted.rawKey, options.password) : (() => { throw new Error("Enter a share password."); })()
    : undefined;
  const input: ShareCreationInput = { shareId, documentId: document.id, documentVersion: document.version, encryptedObject: encrypted.encryptedObject, encryptedMetadata: encrypted.encryptedMetadata, recipients: options.recipients, accessMode: options.accessMode, passwordWrapper, expiresAt: options.expiresAt, watermark: options.watermark, classification: options.classification };
  await sharingRequest("/api/shares", { method: "POST", body: JSON.stringify(input) });
  await storeOwnerShareKey(shareId, encrypted.rawKey);
  const fragment = options.accessMode === "secret-link" ? shareKeyFragment(encrypted.rawKey) : "";
  return { shareId, link: `${window.location.origin}/shared/${shareId}${fragment}` };
}

export async function listSharesCreated(): Promise<ShareSummary[]> {
  const response = await sharingRequest<{ shares: ShareSummary[] }>("/api/shares");
  return response.shares;
}

export async function listSharesReceived(): Promise<ShareSummary[]> {
  const response = await sharingRequest<{ shares: ShareSummary[] }>("/api/shares/received");
  return response.shares;
}

export async function revokeShare(shareId: string): Promise<void> {
  await sharingRequest(`/api/shares/${shareId}/revoke`, { method: "POST" });
}

export async function updateShareSettings(shareId: string, input: { expiresAt: string | null; watermark: boolean; recipients: Array<{ email: string; permission: Exclude<SharePermission, "OWNER"> }> }): Promise<void> {
  await sharingRequest(`/api/shares/${shareId}/settings`, { method: "PATCH", body: JSON.stringify(input) });
}

export async function loadActivity(shareId: string) {
  return sharingRequest<{ events: import("./types").ShareEvent[] }>(`/api/shares/${shareId}/activity`);
}

export async function loadOwnerKey(shareId: string): Promise<CryptoKey> {
  const key = await loadOwnerShareKey(shareId);
  if (!key) throw new Error("This browser does not have the local share key. The share must be recreated from the owner device.");
  return key;
}

/** Raw share-key bytes used to rebuild a complete secret link (fragment only). */
export async function loadOwnerRawShareKey(shareId: string): Promise<Uint8Array> {
  const rawKey = await loadOwnerShareKeyBytes(shareId);
  if (!rawKey) throw new Error("This browser does not have the local share key. The share must be recreated from the owner device.");
  return rawKey;
}
