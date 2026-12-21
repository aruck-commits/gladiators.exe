import type { EncryptedKeyWrapper, EncryptedPayload, KdfMetadata } from "./types";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function bufferSource(value: Uint8Array): BufferSource {
  return value as unknown as BufferSource;
}

export class VaultCryptoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "VaultCryptoError";
  }
}

function subtleCrypto(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new VaultCryptoError("Web Crypto is unavailable in this browser.");
  return subtle;
}

function randomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  if (!globalThis.crypto?.getRandomValues) throw new VaultCryptoError("Secure random values are unavailable.");
  globalThis.crypto.getRandomValues(bytes);
  return bytes;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/u, "");
}

function base64UrlToBytes(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return bytes;
  } catch {
    throw new VaultCryptoError("Vault cryptographic metadata is malformed.");
  }
}

export function encodeBase64Url(bytes: Uint8Array): string {
  return bytesToBase64Url(bytes);
}

export function decodeBase64Url(value: string): Uint8Array {
  return base64UrlToBytes(value);
}

export function generateVaultId(): string {
  const uuid = globalThis.crypto?.randomUUID?.();
  return uuid ?? bytesToBase64Url(randomBytes(16));
}

export function generateRecoveryKey(): string {
  return bytesToBase64Url(randomBytes(32));
}

export function formatRecoveryKey(value: string): string {
  const normalized = value.replace(/\s+/g, "");
  return normalized.match(/.{1,8}/g)?.join(" ") ?? normalized;
}

export function normalizeRecoveryKey(value: string): string {
  const normalized = value.replace(/\s+/g, "");
  const bytes = base64UrlToBytes(normalized);
  if (bytes.length !== 32) throw new VaultCryptoError("The recovery key is invalid.");
  return normalized;
}

export function createKdfMetadata(): KdfMetadata {
  return {
    algorithm: "PBKDF2-HMAC-SHA-256",
    iterations: 600_000,
    salt: bytesToBase64Url(randomBytes(16)),
  };
}

export function validateKdfMetadata(kdf: KdfMetadata): void {
  if (kdf.algorithm !== "PBKDF2-HMAC-SHA-256") throw new VaultCryptoError("This vault uses an unsupported password KDF.");
  if (!Number.isInteger(kdf.iterations) || kdf.iterations < 600_000 || kdf.iterations > 2_000_000) {
    throw new VaultCryptoError("The vault KDF parameters are unsupported.");
  }
  if (base64UrlToBytes(kdf.salt).length < 16) throw new VaultCryptoError("The vault KDF salt is invalid.");
}

export async function derivePasswordKey(password: string, kdf: KdfMetadata): Promise<CryptoKey> {
  validateKdfMetadata(kdf);
  if (!password) throw new VaultCryptoError("A password is required.");
  const subtle = subtleCrypto();
  const material = await subtle.importKey("raw", bufferSource(encoder.encode(password)), "PBKDF2", false, ["deriveKey"]);
  return subtle.deriveKey(
    { name: "PBKDF2", salt: bufferSource(base64UrlToBytes(kdf.salt)), iterations: kdf.iterations, hash: "SHA-256" },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function generateVaultDataKey(): Promise<{ key: CryptoKey; raw: Uint8Array }> {
  const subtle = subtleCrypto();
  const generated = await subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
  const raw = new Uint8Array(await subtle.exportKey("raw", generated));
  const key = await subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
  return { key, raw };
}

export async function importWorkingDataKey(raw: Uint8Array): Promise<CryptoKey> {
  if (raw.length !== 32) throw new VaultCryptoError("The vault key has an invalid length.");
  return subtleCrypto().importKey("raw", bufferSource(raw), { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

function newIv(): Uint8Array {
  return randomBytes(12);
}

async function encryptBytes(key: CryptoKey, data: Uint8Array, aad: string): Promise<EncryptedPayload> {
  const iv = newIv();
  const ciphertext = await subtleCrypto().encrypt(
    { name: "AES-GCM", iv: bufferSource(iv), additionalData: bufferSource(encoder.encode(aad)) },
    key,
    bufferSource(data),
  );
  return { algorithm: "AES-256-GCM", iv: bytesToBase64Url(iv), ciphertext: bytesToBase64Url(new Uint8Array(ciphertext)), aad };
}

async function decryptBytes(key: CryptoKey, payload: EncryptedPayload | EncryptedKeyWrapper): Promise<Uint8Array> {
  try {
    const plaintext = await subtleCrypto().decrypt(
      { name: "AES-GCM", iv: bufferSource(base64UrlToBytes(payload.iv)), additionalData: bufferSource(encoder.encode(payload.aad)) },
      key,
      bufferSource(base64UrlToBytes(payload.ciphertext)),
    );
    return new Uint8Array(plaintext);
  } catch {
    throw new VaultCryptoError("Vault authentication failed. The password, recovery key or ciphertext is incorrect.");
  }
}

export async function wrapRawDataKey(rawDataKey: Uint8Array, wrappingKey: CryptoKey, aad: string): Promise<EncryptedKeyWrapper> {
  return encryptBytes(wrappingKey, rawDataKey, aad);
}

export async function unwrapDataKey(wrapper: EncryptedKeyWrapper, wrappingKey: CryptoKey): Promise<CryptoKey> {
  const raw = await unwrapRawDataKey(wrapper, wrappingKey);
  return importWorkingDataKey(raw);
}

export async function unwrapRawDataKey(wrapper: EncryptedKeyWrapper, wrappingKey: CryptoKey): Promise<Uint8Array> {
  return decryptBytes(wrappingKey, wrapper);
}

export async function keyFromRecoveryKey(recoveryKey: string): Promise<CryptoKey> {
  const normalized = normalizeRecoveryKey(recoveryKey);
  return importWorkingDataKey(base64UrlToBytes(normalized));
}

export async function encryptJson(key: CryptoKey, value: unknown, aad: string): Promise<EncryptedPayload> {
  return encryptBytes(key, encoder.encode(JSON.stringify(value)), aad);
}

export async function decryptJson<T>(key: CryptoKey, payload: EncryptedPayload): Promise<T> {
  const bytes = await decryptBytes(key, payload);
  try {
    return JSON.parse(decoder.decode(bytes)) as T;
  } catch {
    throw new VaultCryptoError("The authenticated vault payload is not valid JSON.");
  }
}
