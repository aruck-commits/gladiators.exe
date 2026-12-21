import { describe, expect, it } from "vitest";
import {
  createDocumentService,
  createMemoryDocumentStorage,
} from "@/lib/document-service";

describe("document management integration", () => {
  it("persists the complete local workflow across service instances", async () => {
    const storage = createMemoryDocumentStorage();
    const firstService = createDocumentService({ storage });
    const folder = await firstService.createFolder("College");
    const document = await firstService.importDocument({
      name: "handover.txt",
      type: "text/plain",
      text: async () => "Local-only content",
    }, { folderId: folder.id });

    const secondService = createDocumentService({ storage });
    const loaded = await secondService.getDocument(document.id);
    expect(loaded).toMatchObject({
      id: document.id,
      content: "Local-only content",
      folderId: folder.id,
      deletedAt: null,
    });

    const edited = await secondService.updateDocument(document.id, loaded!.revision, {
      content: "Edited locally",
    });
    const output = await firstService.exportDocument(edited.id, "TXT");
    expect(output.content).toBe("Edited locally");

    const htmlOutput = await firstService.exportDocument(edited.id, "HTML");
    expect(htmlOutput.filename).toBe("handover.html");
    expect(htmlOutput.mimeType).toBe("text/html;charset=utf-8");
    expect(htmlOutput.content).toContain("Edited locally");
    expect(htmlOutput.content).not.toContain("<script");

    const jsonOutput = await firstService.exportDocument(edited.id, "JSON");
    const parsedJson = JSON.parse(jsonOutput.content) as {
      format: string;
      document: { title: string; content: string; fileType: string };
    };
    expect(parsedJson.format).toBe("dpriv-document-export");
    expect(parsedJson.document.title).toBe("handover");
    expect(parsedJson.document.content).toBe("Edited locally");
    expect(parsedJson.document.fileType).toBe("TXT");

    const trashed = await firstService.deleteDocument(edited.id, edited.revision);
    expect((await secondService.listDocuments()).some((item) => item.id === trashed.id)).toBe(false);
    await secondService.restoreDocument(trashed.id, trashed.revision);
    expect((await firstService.listDocuments()).some((item) => item.id === trashed.id)).toBe(true);
  });
});
