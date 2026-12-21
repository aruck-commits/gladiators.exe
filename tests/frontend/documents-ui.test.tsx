import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createDocumentService, createMemoryDocumentStorage } from "@/lib/document-service";
import type { DocumentService } from "@/lib/document-service";
import { DocumentsWorkspace } from "@/features/documents/DocumentsWorkspace";
import { DocumentEditor } from "@/features/documents/DocumentEditor";
import { TrashWorkspace } from "@/features/documents/TrashWorkspace";

const mocks = vi.hoisted(() => ({
  service: null as DocumentService | null,
  push: vi.fn(),
}));

vi.mock("@/features/documents/documentService", () => ({
  getDocumentService: () => mocks.service,
  formatDocumentDate: (value: string) => value,
  getDocumentErrorMessage: (_error: unknown, fallback: string) => fallback,
}));

vi.mock("next/link", () => ({
  default: (props: { href: string; children?: React.ReactNode; className?: string; "aria-label"?: string }) => <a href={props.href} className={props.className} aria-label={props["aria-label"]}>{props.children}</a>,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push }),
}));

function makeService() {
  let sequence = 0;
  return createDocumentService({
    storage: createMemoryDocumentStorage(),
    idFactory: (prefix) => `${prefix}-${++sequence}`,
    now: () => new Date("2026-01-01T00:00:00.000Z"),
  });
}

describe("P1-A document UI", () => {
  beforeEach(() => {
    mocks.service = makeService();
    mocks.push.mockReset();
  });

  it("creates a document through the real service and routes to its editor", async () => {
    const user = userEvent.setup();
    render(<DocumentsWorkspace />);

    await user.click(await screen.findByRole("button", { name: "New document" }));
    await waitFor(async () => {
      expect(mocks.push).toHaveBeenCalledWith(expect.stringMatching(/^\/documents\/document-/));
      expect(await mocks.service?.listDocuments()).toHaveLength(1);
    });
  });

  it("supports folder creation, title search and file-type filtering", async () => {
    const service = mocks.service!;
    const folder = await service.createFolder("College");
    await service.createDocument({ title: "Alpha notes", content: "alpha", fileType: "MD", folderId: folder.id });
    await service.createDocument({ title: "Beta text", content: "beta", fileType: "TXT" });
    const user = userEvent.setup();
    render(<DocumentsWorkspace />);

    expect(await screen.findByText("Alpha notes")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Search documents by title"), "Beta");
    expect(await screen.findByText("Beta text")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText("Alpha notes")).not.toBeInTheDocument());
    await user.selectOptions(screen.getByLabelText("File type"), "MD");
    await waitFor(() => expect(screen.queryByText("Beta text")).not.toBeInTheDocument());

    await user.click(screen.getByRole("button", { name: "Create folder" }));
    await user.type(screen.getByLabelText("Folder name"), "Personal");
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Create folder" }));
    expect(await screen.findByText("Personal")).toBeInTheDocument();
  });

  it("autosaves editor changes and restores a confirmed earlier version", async () => {
    const service = mocks.service!;
    const created = await service.createDocument({ title: "Draft", content: "v1", fileType: "MD" });
    const updated = await service.updateDocument(created.id, created.revision, { content: "v2" });
    const user = userEvent.setup();
    render(<DocumentEditor documentId={created.id} />);

    const editor = await screen.findByLabelText("Document content");
    expect(editor).toHaveValue("v2");
    fireEvent.change(editor, { target: { value: "v3" } });
    await waitFor(async () => expect((await service.getDocument(created.id))?.content).toBe("v3"), { timeout: 2000 });

    await user.click(screen.getByRole("button", { name: "View versions" }));
    expect(await screen.findByText("Version 1")).toBeInTheDocument();
    const versionOne = screen.getByText("Version 1").parentElement?.parentElement;
    expect(versionOne).not.toBeNull();
    await user.click(within(versionOne!).getByRole("button", { name: "Restore" }));
    await user.click(screen.getByRole("button", { name: "Restore version" }));
    await waitFor(async () => expect((await service.getDocument(created.id))?.content).toBe("v1"));
    expect(updated.version).toBe(2);
  });

  it("restores a trashed document from the Trash page", async () => {
    const service = mocks.service!;
    const created = await service.createDocument({ title: "Recover me", content: "local" });
    await service.deleteDocument(created.id, created.revision);
    const user = userEvent.setup();
    render(<TrashWorkspace />);

    expect(await screen.findByText("Recover me")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Restore" }));
    await waitFor(() => expect(screen.getByText("Trash is empty")).toBeInTheDocument());
    expect((await service.getDocument(created.id))?.deletedAt).toBeNull();
  });

  it("exports through the format menu in markdown, text, HTML and JSON", async () => {
    const service = mocks.service!;
    const created = await service.createDocument({
      title: "Quarterly report",
      content: "# Heading\n- item one",
      fileType: "MD",
    });
    const user = userEvent.setup();
    const blobTypes: string[] = [];
    const originalCreateObjectUrl = URL.createObjectURL;
    const originalRevokeObjectUrl = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn((blob: Blob) => {
      blobTypes.push(blob.type);
      return "blob:mock-url";
    }) as typeof URL.createObjectURL;
    URL.revokeObjectURL = vi.fn() as typeof URL.revokeObjectURL;
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    try {
      render(<DocumentEditor documentId={created.id} />);
      await screen.findByLabelText("Document content");

      await user.click(screen.getByRole("button", { name: "Export" }));
      const menu = screen.getByRole("menu", { name: "Export format" });
      const items = within(menu).getAllByRole("menuitem");
      expect(items.map((item) => item.textContent)).toEqual([
        "Markdown.md",
        "Plain text.txt",
        "Web page.html",
        "Data (JSON).json",
      ]);

      await user.click(within(menu).getByRole("menuitem", { name: /Web page/ }));
      await waitFor(() => expect(blobTypes).toContain("text/html;charset=utf-8"));
      expect(screen.queryByRole("menu", { name: "Export format" })).not.toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "Export" }));
      const reopened = screen.getByRole("menu", { name: "Export format" });
      await user.click(within(reopened).getByRole("menuitem", { name: /Data \(JSON\)/ }));
      await waitFor(() => expect(blobTypes).toContain("application/json;charset=utf-8"));
    } finally {
      URL.createObjectURL = originalCreateObjectUrl;
      URL.revokeObjectURL = originalRevokeObjectUrl;
      clickSpy.mockRestore();
    }
  });
});
