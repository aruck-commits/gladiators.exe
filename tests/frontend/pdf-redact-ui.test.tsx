import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PdfRedactWorkspace } from "@/features/pdf-redact/PdfRedactWorkspace";
import type { RedactPdfDocument } from "@/lib/pdf-redaction";

/**
 * UI-state tests. The redaction engine is mocked locally (test-only) so the
 * React state machine, upload validation, region list interactions and error
 * surfaces can be verified without a real PDF. jsdom cannot rasterize, so the
 * preview surface is expected to show its honest "cannot render" fallback
 * when the fake source cannot render — which is also asserted below.
 */
const engineMocks = vi.hoisted(() => ({
  openRedactPdf: vi.fn(),
  runRedactionExport: vi.fn(),
}));

vi.mock("@/lib/pdf-redaction", () => engineMocks);

const REGION_1 = { id: "p1-r0", pageNumber: 1, x: 100, y: 200, width: 300, height: 150, source: "detected" as const, kind: "image" as const };

const FAKE_DOC: RedactPdfDocument = {
  fileName: "scan-report.pdf",
  pageCount: 2,
  pages: [
    {
      pageNumber: 1,
      width: 612,
      height: 792,
      thumbnailUrl: "data:image/jpeg;base64,AAAA",
      regions: [REGION_1],
      imageXObjectNames: ["Im1"],
      imagePlacements: [
        { rect: REGION_1, name: "Im1", inline: false, matrix: [1, 0, 0, 1, 0, 0] },
      ],
      hasInlineImages: false,
    },
    {
      pageNumber: 2,
      width: 612,
      height: 792,
      thumbnailUrl: null,
      regions: [],
      imageXObjectNames: [],
      imagePlacements: [],
      hasInlineImages: false,
    },
  ],
  originalBytes: new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]),
  // A source that cannot render in jsdom exercises the honest preview fallback.
  source: {
    numPages: 2,
    getPage: async () => {
      throw new Error("no rasterizer in tests");
    },
  },
};

function failingSourceDoc(): RedactPdfDocument {
  return FAKE_DOC;
}

beforeEach(() => {
  engineMocks.openRedactPdf.mockReset();
  engineMocks.runRedactionExport.mockReset();
  // jsdom has no object URL implementation; stub for the download path.
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    writable: true,
    value: vi.fn(() => "blob:fake-url"),
  });
  Object.defineProperty(URL, "revokeObjectURL", {
    configurable: true,
    writable: true,
    value: vi.fn(),
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

async function uploadPdf(user: ReturnType<typeof userEvent.setup>, doc: RedactPdfDocument = FAKE_DOC) {
  engineMocks.openRedactPdf.mockResolvedValue(doc);
  render(<PdfRedactWorkspace />);
  const input = document.querySelector('input[type="file"]') as HTMLInputElement;
  const pdf = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], "scan-report.pdf", {
    type: "application/pdf",
  });
  await user.upload(input, pdf);
  await screen.findByRole("button", { name: "Apply redaction & export" });
}

describe("PdfRedactWorkspace — empty state", () => {
  it("shows the dropzone, file limits and every mandatory limitation", () => {
    render(<PdfRedactWorkspace />);
    expect(screen.getByRole("button", { name: "Choose file" })).toBeInTheDocument();
    expect(screen.getByText("25 MB")).toBeInTheDocument();
    expect(screen.getByText("≤ 30 pages")).toBeInTheDocument();

    const panel = screen.getByRole("region", { name: "Known limitations" });
    expect(within(panel).getByText(/flattened to images/)).toBeInTheDocument();
    expect(within(panel).getByText(/permanently removed/)).toBeInTheDocument();
    expect(within(panel).getByText(/heuristic/)).toBeInTheDocument();
    expect(within(panel).getByText(/encrypted PDFs may fail/)).toBeInTheDocument();
    expect(within(panel).getByText(/keep their text layer/)).toBeInTheDocument();
  });
});

describe("PdfRedactWorkspace — upload validation", () => {
  it("surfaces a danger notice when the engine rejects the file", async () => {
    const user = userEvent.setup();
    const rejection = Object.assign(new Error("too large"), { code: "FILE_TOO_LARGE" });
    engineMocks.openRedactPdf.mockRejectedValue(rejection);
    render(<PdfRedactWorkspace />);
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const pdf = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], "big.pdf", {
      type: "application/pdf",
    });
    await user.upload(input, pdf);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "larger than the 25 MB local-processing limit"
    );
    // The workspace returns to the empty stage so another file can be chosen.
    expect(screen.getByRole("button", { name: "Choose file" })).toBeInTheDocument();
    expect(engineMocks.openRedactPdf).toHaveBeenCalledTimes(1);
  });

  it("surfaces a danger notice for a corrupted PDF", async () => {
    const user = userEvent.setup();
    engineMocks.openRedactPdf.mockRejectedValue(
      Object.assign(new Error("bad"), { code: "PDF_INVALID" })
    );
    render(<PdfRedactWorkspace />);
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    await user.upload(input, new File([new Uint8Array([1])], "broken.pdf", { type: "application/pdf" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("could not be opened");
  });
});

describe("PdfRedactWorkspace — region review", () => {
  it("lists pages, auto-includes detected regions and warns about unreviewed pages", async () => {
    const user = userEvent.setup();
    await uploadPdf(user, failingSourceDoc());

    expect(screen.getByText("scan-report.pdf")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Page 1/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Page 2/ })).toBeInTheDocument();

    const regionList = screen.getByRole("list", { name: "Redaction regions on page 1" });
    const checkbox = within(regionList).getByRole("checkbox", { name: /Include Detected image/ });
    expect(checkbox).toBeChecked();

    // Preview cannot rasterize in jsdom; the honest fallback must be shown.
    expect(screen.getByText("Page preview could not be rendered.")).toBeInTheDocument();
    expect(
      screen.getByText(/Region editing and export still work/)
    ).toBeInTheDocument();

    // Page 2 has no selected regions → heuristic review warning.
    expect(screen.getByText(/1 of 2 pages have no redactions selected/)).toBeInTheDocument();
  });

  it("toggles region inclusion and disables export at zero selection", async () => {
    const user = userEvent.setup();
    await uploadPdf(user, failingSourceDoc());

    const checkbox = screen.getByRole("checkbox", { name: /Include Detected image/ });
    await user.click(checkbox);
    expect(checkbox).not.toBeChecked();
    expect(screen.getByText("Skipped")).toBeInTheDocument();

    const exportButton = screen.getByRole("button", { name: "Apply redaction & export" });
    expect(exportButton).toBeDisabled();
    expect(engineMocks.runRedactionExport).not.toHaveBeenCalled();
  });

  it("adds a manual box through the keyboard-accessible composer", async () => {
    const user = userEvent.setup();
    await uploadPdf(user, failingSourceDoc());

    await user.clear(screen.getByLabelText("Box x in points"));
    await user.type(screen.getByLabelText("Box x in points"), "40");
    await user.clear(screen.getByLabelText("Box y in points"));
    await user.type(screen.getByLabelText("Box y in points"), "60");
    await user.clear(screen.getByLabelText("Box width in points"));
    await user.type(screen.getByLabelText("Box width in points"), "120");
    await user.clear(screen.getByLabelText("Box height in points"));
    await user.type(screen.getByLabelText("Box height in points"), "80");
    await user.click(screen.getByRole("button", { name: "Add box to page 1" }));

    const regionList = screen.getByRole("list", { name: "Redaction regions on page 1" });
    expect(within(regionList).getByText(/Drawn box · 120×80 pt at 40,60/)).toBeInTheDocument();
    expect(
      screen.getByText((_, element) => element?.textContent === "2 pages · 2 regions · 2 included")
    ).toBeInTheDocument();
  });

  it("deletes regions from the list", async () => {
    const user = userEvent.setup();
    await uploadPdf(user, failingSourceDoc());

    await user.click(screen.getByRole("button", { name: "Delete detected region on page 1" }));
    expect(
      screen.queryByRole("checkbox", { name: /Include Detected image/ })
    ).not.toBeInTheDocument();    expect(screen.getByText(/No regions on this page yet/)).toBeInTheDocument();
  });

  it("switches to page 2 and shows its empty region state", async () => {
    const user = userEvent.setup();
    await uploadPdf(user, failingSourceDoc());

    await user.click(screen.getByRole("button", { name: /Page 2/ }));
    expect(
      screen.getByRole("list", { name: "Redaction regions on page 2" })
    ).toBeInTheDocument();
    expect(screen.getByText(/No regions on this page yet/)).toBeInTheDocument();
  });
});

describe("PdfRedactWorkspace — export", () => {
  it("runs the engine with the included regions and reports counts", async () => {
    const user = userEvent.setup();
    await uploadPdf(user, failingSourceDoc());

    engineMocks.runRedactionExport.mockImplementation(
      async (_doc: unknown, _regions: unknown, options: { onProgress?: (p: unknown) => void }) => {
        options.onProgress?.({ phase: "rendering", current: 1, total: 2, message: "Redacting page 1…" });
        return {
          blob: new Blob(["%PDF-fake"], { type: "application/pdf" }),
          fileName: "scan-report-redacted.pdf",
          pageCount: 2,
          flattenedRegions: [{ pageNumber: 1, regionCount: 1 }],
        };
      }
    );

    await user.click(screen.getByRole("button", { name: "Apply redaction & export" }));

    expect(engineMocks.runRedactionExport).toHaveBeenCalledTimes(1);
    const [docArg, regionsArg] = engineMocks.runRedactionExport.mock.calls[0] as unknown as [
      RedactPdfDocument,
      Array<{ id: string }>,
    ];
    expect(docArg).toBe(FAKE_DOC);
    expect(regionsArg).toEqual([REGION_1]);

    expect(
      await screen.findByText(
        "Redacted PDF downloaded — 2 pages flattened and 1 regions destroyed."
      )
    ).toBeInTheDocument();
    expect(URL.createObjectURL).toHaveBeenCalled();
    await vi.waitFor(() => expect(URL.revokeObjectURL).toHaveBeenCalled(), { timeout: 2000 });
  });

  it("blocks export when nothing is selected", async () => {
    const user = userEvent.setup();
    await uploadPdf(user, failingSourceDoc());

    await user.click(screen.getByRole("checkbox", { name: /Include Detected image/ }));
    const exportButton = screen.getByRole("button", { name: "Apply redaction & export" });
    expect(exportButton).toBeDisabled();
    await user.click(exportButton);
    expect(engineMocks.runRedactionExport).not.toHaveBeenCalled();
  });

  it("surfaces export failures as a danger notice without losing state", async () => {
    const user = userEvent.setup();
    await uploadPdf(user, failingSourceDoc());

    engineMocks.runRedactionExport.mockRejectedValue(
      Object.assign(new Error("render"), { code: "RENDER_FAILED" })
    );
    await user.click(screen.getByRole("button", { name: "Apply redaction & export" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "A page could not be rasterized."
    );
    // Still in review mode with regions intact.
    expect(
      screen.getByRole("checkbox", { name: /Include Detected image/ })
    ).toBeInTheDocument();
  });
});
