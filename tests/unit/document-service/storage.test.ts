import { describe, expect, it } from "vitest";
import { DocumentServiceError, createMemoryDocumentStorage } from "@/lib/document-service";

describe("document storage adapter", () => {
  it("does not commit a transaction when the operation fails", async () => {
    const storage = createMemoryDocumentStorage();

    await expect(
      storage.transact((state) => {
        state.documents.set("temporary", {
          id: "temporary",
          title: "Not committed",
          content: "",
          fileType: "TXT",
          folderId: null,
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
          deletedAt: null,
          revision: 1,
          version: 1,
        });
        throw new DocumentServiceError("STORAGE_ERROR", "simulated storage failure");
      })
    ).rejects.toMatchObject({ code: "STORAGE_ERROR" });

    const state = await storage.transact((current) => current);
    expect(state.documents.has("temporary")).toBe(false);
  });
});
