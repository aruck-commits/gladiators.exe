import type { EncryptedKeyWrapper, EncryptedPayload, KdfMetadata } from "@/lib/vault";

export type SharePermission = "VIEWER" | "COMMENTER" | "EDITOR" | "DOWNLOADER" | "OWNER";
export type ShareAccessMode = "secret-link" | "password";
export type ShareStatus = "uploading" | "active" | "revoked" | "expired";
export type InvitationStatus = "pending" | "invited" | "accepted" | "revoked";

export interface ShareSnapshot {
  schemaVersion: 1;
  title: string;
  content: string;
  fileType: "TXT" | "MD";
  documentVersion: number;
  revision: number;
  contentType: string;
}

export interface EncryptedShareObject extends EncryptedPayload {
  contentType: "text/plain" | "text/markdown";
}

export interface ShareCreationInput {
  shareId: string;
  documentId: string;
  documentVersion: number;
  encryptedObject: EncryptedShareObject;
  encryptedMetadata: EncryptedPayload;
  recipients: Array<{ email: string; permission: Exclude<SharePermission, "OWNER"> }>;
  accessMode: ShareAccessMode;
  passwordWrapper?: EncryptedKeyWrapper & { kdf: KdfMetadata };
  expiresAt: string | null;
  watermark: boolean;
  classification?: string;
}

export interface ShareSummary {
  id: string;
  ownerId: string;
  encryptedMetadata: EncryptedPayload;
  status: ShareStatus;
  accessMode: ShareAccessMode;
  expiresAt: string | null;
  revision: number;
  createdAt: string;
  recipients: Array<{ email: string; permission: SharePermission; invitationStatus: InvitationStatus }>;
}

export interface SharedAccess {
  share: ShareSummary;
  encryptedObject: EncryptedShareObject;
  passwordWrapper: (EncryptedKeyWrapper & { kdf: KdfMetadata }) | null;
  permission: SharePermission;
  recipientEmail: string | null;
  watermark: boolean;
  classification: string | null;
}

export interface ShareEvent {
  id: string;
  eventType: string;
  actorLabel: string | null;
  createdAt: string;
}

export interface EncryptedComment {
  id: string;
  shareId: string;
  encryptedContent: EncryptedPayload;
  authorLabel: string | null;
  revision: number;
  createdAt: string;
}
