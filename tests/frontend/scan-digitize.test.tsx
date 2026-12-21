import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ScanDigitizeWorkspace } from "@/features/ocr/ScanDigitizeWorkspace";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

describe("Scan & Digitize workspace", () => {
  it("shows the local upload workflow and configured file limits", () => {
    render(<ScanDigitizeWorkspace />);
    expect(screen.getByRole("heading", { name: "Scan & Digitize" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Choose file" })).toBeInTheDocument();
    expect(screen.getByText(/15 MB/)).toBeInTheDocument();
  });

  it("validates and previews a supported image before processing", async () => {
    const user = userEvent.setup();
    render(<ScanDigitizeWorkspace />);
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const png = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "page.png", { type: "image/png" });
    await user.upload(input, png);
    expect(await screen.findByText("page.png")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Extract text" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Uploaded document preview" })).toBeInTheDocument();
  });
});
