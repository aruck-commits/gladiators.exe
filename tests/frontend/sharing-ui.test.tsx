import "@testing-library/jest-dom/vitest";
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ShareDialog } from "@/features/sharing/ShareDialog";
import { LoginWorkspace } from "@/features/sharing/LoginWorkspace";
import type { DocumentRecord } from "@/lib/document-service";

const { createShare, getSession } = vi.hoisted(() => ({
  createShare: vi.fn(),
  getSession: vi.fn(),
}));

vi.mock("@/lib/sharing/client", () => ({ createShare }));
vi.mock("@/lib/sharing/auth-client", () => ({
  getSession,
  login: vi.fn(),
  signUp: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

const document: DocumentRecord = {
  id: "doc-ui",
  title: "Local contract",
  content: "Private local text",
  fileType: "MD",
  folderId: null,
  createdAt: "2026-12-21T00:00:00.000Z",
  updatedAt: "2026-12-21T00:00:00.000Z",
  deletedAt: null,
  revision: 1,
  version: 1,
};

describe("sharing UI", () => {
  it("creates a configured share from the selected document and shows the link", async () => {
    const user = userEvent.setup();
    createShare.mockResolvedValue({ shareId: "share-ui", link: "https://example.test/shared/share-ui#key=fragment" });
    render(<ShareDialog document={document} open onClose={vi.fn()} />);

    await user.type(screen.getByLabelText(/Recipient emails/), "recipient@example.test");
    await user.click(screen.getByRole("button", { name: "Create encrypted share" }));

    await waitFor(() => expect(createShare).toHaveBeenCalledWith(document, expect.objectContaining({
      accessMode: "secret-link",
      recipients: [{ email: "recipient@example.test", permission: "VIEWER" }],
    })));
    expect(await screen.findByDisplayValue("https://example.test/shared/share-ui#key=fragment")).toBeInTheDocument();
    expect(screen.getByText(/original local document was not modified/i)).toBeInTheDocument();
  });

  it("requires a password before submitting password-protected sharing", async () => {
    const user = userEvent.setup();
    createShare.mockClear();
    render(<ShareDialog document={document} open onClose={vi.fn()} />);
    await user.selectOptions(screen.getByLabelText("Access protection"), "password");
    await user.click(screen.getByRole("button", { name: "Create encrypted share" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("at least 8 characters");
    expect(createShare).not.toHaveBeenCalled();
  });

  it("shows a configuration-required account state without fake authentication", async () => {
    getSession.mockResolvedValue({ configured: false, user: null });
    render(<LoginWorkspace />);

    await waitFor(() => expect(screen.getByText(/secure sharing is not configured/i)).toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Sign in" })).toBeDisabled();
  });
});
