import { describe, expect, it, vi } from "vitest";
import {
  DocumentServiceError,
  createDocumentService,
  createMemoryDocumentStorage,
} from "@/lib/document-service";

function makeService() {
  let sequence = 0;
  let timestamp = 0;
  return createDocumentService({
    storage: createMemoryDocumentStorage(),
    idFactory: (prefix) => `${prefix}-${++sequence}`,
    now: () => new Date(`2026-01-01T00:00:${String(++timestamp).padStart(2, "0")}Z`),
  });
}

describe("document service", () => {
  it("creates documents and folders, rejects duplicate IDs, and supports edits", async () => {
    const service = makeService();
    const folder = await service.createFolder("Research", "folder-fixed");
    const document = await service.createDocument({
      id: "document-fixed",
      title: "Notes",
      content: "",
      fileType: "MD",
      folderId: folder.id,
    });

    expect(document).toMatchObject({
      id: "document-fixed",
      title: "Notes",
      content: "",
      fileType: "MD",
      folderId: folder.id,
      revision: 1,
      version: 1,
    });
    await expect(
      service.createDocument({ id: "document-fixed", title: "Duplicate" })
    ).rejects.toMatchObject({ code: "DUPLICATE_ID" });

    const edited = await service.updateDocument(document.id, document.revision, {
      title: "Edited notes",
      content: "A local draft",
    });
    expect(edited.revision).toBe(2);
    expect(edited.version).toBe(2);
    expect(edited.content).toBe("A local draft");
    expect((await service.listVersions(document.id)).map((item) => item.version)).toEqual([2, 1]);
  });

  it("prevents stale writes instead of silently overwriting concurrent edits", async () => {
    const service = makeService();
    const document = await service.createDocument({ title: "Shared", content: "one" });
    const first = await service.updateDocument(document.id, document.revision, { content: "two" });

    await expect(
      service.updateDocument(document.id, document.revision, { content: "stale" })
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect((await service.getDocument(document.id))?.content).toBe("two");
    expect(first.revision).toBe(2);
  });

  it("supports folder moves, soft deletion, restoration, and search filters", async () => {
    const service = makeService();
    const folder = await service.createFolder("Archive");
    const first = await service.createDocument({ title: "Alpha report", content: "a", fileType: "TXT" });
    const second = await service.createDocument({ title: "Beta notes", content: "b", fileType: "MD", folderId: folder.id });

    const moved = await service.moveDocument(first.id, folder.id, first.revision);
    expect(moved.folderId).toBe(folder.id);
    expect((await service.listDocuments({ search: "REPORT", fileType: "TXT" }))).toHaveLength(1);
    expect((await service.listDocuments({ folderId: folder.id }))).toHaveLength(2);
    expect(
      (await service.listDocuments({ dateFrom: "2025-12-31T23:59:59.000Z", dateTo: "2026-01-01T00:00:10.000Z" }))
    ).toHaveLength(2);

    const deleted = await service.deleteDocument(second.id, second.revision);
    expect(deleted.deletedAt).not.toBeNull();
    expect(await service.listDocuments()).toHaveLength(1);
    expect(await service.listDocuments({ includeDeleted: true })).toHaveLength(2);
    const restored = await service.restoreDocument(second.id, deleted.revision);
    expect(restored.deletedAt).toBeNull();

    const deletedFolder = await service.deleteFolder(folder.id, folder.revision);
    expect(deletedFolder.deletedAt).not.toBeNull();
    await expect(service.moveDocument(first.id, folder.id, moved.revision)).rejects.toMatchObject({ code: "FOLDER_NOT_FOUND" });
    const restoredFolder = await service.restoreFolder(folder.id, deletedFolder.revision);
    expect(restoredFolder.deletedAt).toBeNull();
  });

  it("permanently deletes only trashed records", async () => {
    const service = makeService();
    const folder = await service.createFolder("To delete");
    const document = await service.createDocument({ title: "To delete", folderId: folder.id });

    await expect(service.permanentlyDeleteDocument(document.id)).rejects.toMatchObject({ code: "INVALID_INPUT" });
    const deletedDocument = await service.deleteDocument(document.id, document.revision);
    await service.permanentlyDeleteDocument(deletedDocument.id);
    expect(await service.getDocument(document.id)).toBeNull();

    const deletedFolder = await service.deleteFolder(folder.id, folder.revision);
    await service.permanentlyDeleteFolder(deletedFolder.id);
    expect((await service.listFolders({ includeDeleted: true }))).toHaveLength(0);
  });

  it("restores an earlier snapshot as a new version", async () => {
    const service = makeService();
    const original = await service.createDocument({ title: "Draft", content: "v1" });
    const second = await service.updateDocument(original.id, original.revision, { content: "v2" });
    const versions = await service.listVersions(original.id);

    const restored = await service.restoreDocumentVersion(original.id, versions[1].id, second.revision);
    expect(restored.content).toBe("v1");
    expect(restored.version).toBe(3);
    expect((await service.listVersions(original.id))).toHaveLength(3);
  });

  it("imports TXT/Markdown and refuses unsupported binary conversions", async () => {
    const service = makeService();
    const markdown = await service.importDocument({
      name: "readme.md",
      type: "text/markdown",
      text: async () => "# Local document",
    });
    expect(markdown.fileType).toBe("MD");
    expect(markdown.title).toBe("readme");

    const exported = await service.exportDocument(markdown.id, "TXT");
    expect(exported).toMatchObject({ filename: "readme.txt", content: "# Local document" });
    await expect(
      service.importDocument({ name: "scan.pdf", type: "application/pdf", text: async () => "" })
    ).rejects.toMatchObject({ code: "UNSUPPORTED_FILE_TYPE" });
    await expect(service.exportDocument(markdown.id, "PDF")).rejects.toMatchObject({
      code: "UNSUPPORTED_FILE_TYPE",
    });
  });

  it("debounces autosaves and reports cancellation/errors", async () => {
    vi.useFakeTimers();
    try {
      const service = makeService();
      const document = await service.createDocument({ title: "Autosave", content: "initial" });
      const onError = vi.fn();
      const autosave = service.createAutosave(document.id, document.revision, { debounceMs: 100, onError });
      const first = autosave.schedule({ content: "intermediate" });
      const final = autosave.schedule({ content: "final" });
      await vi.advanceTimersByTimeAsync(99);
      expect((await service.getDocument(document.id))?.content).toBe("initial");
      await vi.advanceTimersByTimeAsync(1);
      expect((await final).content).toBe("final");
      expect((await first).content).toBe("final");
      expect(onError).not.toHaveBeenCalled();

      const cancelled = service.createAutosave(document.id, 2, { debounceMs: 100 });
      const pending = cancelled.schedule({ content: "never saved" });
      cancelled.cancel();
      await expect(pending).rejects.toMatchObject({ code: "INVALID_INPUT" });
    } finally {
      vi.useRealTimers();
    }
  });

  it("rejects invalid files and invalid date ranges with typed errors", async () => {
    const service = makeService();
    await expect(
      service.importDocument({ name: "photo.png", type: "image/png", text: async () => "" })
    ).rejects.toBeInstanceOf(DocumentServiceError);
    await expect(
      service.listDocuments({ dateFrom: "2026-02-01", dateTo: "2026-01-01" })
    ).rejects.toMatchObject({ code: "INVALID_INPUT" });
  });
});
