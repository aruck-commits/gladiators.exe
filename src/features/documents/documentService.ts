import { createDocumentService, type DocumentService } from "@/lib/document-service";
import { createRuntimeDocumentStorage } from "@/lib/vault/runtime";

let service: DocumentService | null = null;

export function getDocumentService(): DocumentService {
  service ??= createDocumentService({ storage: createRuntimeDocumentStorage() });
  return service;
}

export function formatDocumentDate(value: string): string {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

export function getDocumentErrorMessage(error: unknown, fallback = "The local document store could not complete that action."): string {
  if (error && typeof error === "object" && "code" in error) {
    const code = String(error.code);
    if (code === "CONFLICT") return "This document changed elsewhere. Reload it before saving again.";
    if (code === "STORAGE_UNAVAILABLE") return "Local storage is unavailable in this browser context.";
    if (code === "UNSUPPORTED_FILE_TYPE") return "Only TXT and Markdown files are supported here.";
    if (code === "INVALID_FILE") return "That file could not be read as a supported text document.";
    if (code === "DOCUMENT_NOT_FOUND" || code === "FOLDER_NOT_FOUND") return "That item no longer exists.";
    if (code === "VERSION_NOT_FOUND") return "That version is no longer available.";
    if (code === "VAULT_LOCKED") return "Unlock the local vault before accessing documents.";
    if (code === "VAULT_NOT_CONFIGURED") return "Set up the local vault before using encrypted storage.";
    if (code === "VAULT_ERROR") return "The vault could not complete that operation.";
  }
  return fallback;
}
