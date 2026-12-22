import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PrivacyScanWorkspace } from "@/features/privacy-scan/PrivacyScanWorkspace";
import type { SensitiveFinding } from "@/lib/privacy-engine";

/**
 * UI-state tests. The privacy engine is mocked locally (test-only) so the
 * React state machine, selection handling, counts, copy/download controls and
 * error surfaces can be verified independently of engine internals.
 * Real-engine integration coverage lives in privacy-scan-integration.test.tsx.
 */
const engineMocks = vi.hoisted(() => ({
  scanText: vi.fn(),
  redactText: vi.fn(),
  getHighlightedSegments: vi.fn(),
}));

vi.mock("@/lib/privacy-engine", () => engineMocks);

const EMAIL_1 = "ada@example.com";
const EMAIL_2 = "grace@example.com";
const PHONE = "+91 98765 43210";
const SOURCE = `Invoice contact: ${EMAIL_1} or call ${PHONE} today. Repeat: ${EMAIL_2}.`;

function makeFinding(
  id: string,
  category: "EMAIL" | "PHONE",
  value: string,
  start: number
): SensitiveFinding {
  return { id, category, value, start, end: start + value.length, detector: "REGEX" };
}

const FINDINGS: SensitiveFinding[] = [
  makeFinding("f-email-1", "EMAIL", EMAIL_1, SOURCE.indexOf(EMAIL_1)),
  makeFinding("f-phone-1", "PHONE", PHONE, SOURCE.indexOf(PHONE)),
  makeFinding("f-email-2", "EMAIL", EMAIL_2, SOURCE.indexOf(EMAIL_2)),
];
const COUNTS = { EMAIL: 2, PHONE: 1 };

function highlightedSegments(
  sourceText: string,
  findings: SensitiveFinding[]
): Array<{ text: string; findingId?: string; category?: SensitiveFinding["category"] }> {
  const sorted = [...findings].sort((a, b) => a.start - b.start);
  const segments: Array<{
    text: string;
    findingId?: string;
  category?: SensitiveFinding["category"];
  }> = [];
  let position = 0;
  for (const finding of sorted) {
    if (finding.start < position) continue;
    if (finding.start > position) {
      segments.push({ text: sourceText.slice(position, finding.start) });
    }
    segments.push({
      text: sourceText.slice(finding.start, finding.end),
      findingId: finding.id,
      category: finding.category,
    });
    position = finding.end;
  }
  if (position < sourceText.length) {
    segments.push({ text: sourceText.slice(position) });
  }
  return segments;
}

function stubEngineBehaviour() {
  engineMocks.scanText.mockImplementation((input: string) => {
    if (input.includes("TOO_LARGE")) {
      const error = new Error("input exceeds limit");
      (error as Error & { code: string }).code = "INPUT_TOO_LARGE";
      throw error;
    }
    if (input.includes("EXPLODE")) {
      throw new Error("unexpected boom with sensitive detail");
    }
    if (input.includes("CLEAN TEXT")) {
      return { sourceText: input, findings: [], counts: { EMAIL: 0, PHONE: 0 }, warnings: [] };
    }
    return { sourceText: input, findings: FINDINGS, counts: COUNTS, warnings: [] };
  });

  engineMocks.redactText.mockImplementation(
    (request: {
      sourceText: string;
      findings: SensitiveFinding[];
      selectedFindingIds: string[];
    }) => {
      const selected = request.findings.filter((finding) =>
        request.selectedFindingIds.includes(finding.id)
      );
      const remaining = request.findings.filter(
        (finding) => !request.selectedFindingIds.includes(finding.id)
      );
      let redactedText = request.sourceText;
      for (const finding of [...selected].sort((a, b) => b.start - a.start)) {
        redactedText =
          redactedText.slice(0, finding.start) +
          "[REDACTED]" +
          redactedText.slice(finding.end);
      }
      return {
        redactedText,
        redactedFindings: selected,
        remainingFindings: remaining,
        counts: {
          EMAIL: selected.filter((f) => f.category === "EMAIL").length,
          PHONE: selected.filter((f) => f.category === "PHONE").length,
        },
        replacement: "[REDACTED]",
      };
    }
  );

  engineMocks.getHighlightedSegments.mockImplementation(highlightedSegments);
}

async function typeSourceAndScan(user: ReturnType<typeof userEvent.setup>) {
  const textarea = screen.getByLabelText("Document text to scan");
  fireEvent.change(textarea, { target: { value: SOURCE } });
  await user.click(screen.getByRole("button", { name: "Scan text" }));
}

beforeEach(() => {
  vi.clearAllMocks();
  stubEngineBehaviour();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Privacy Scan — input state", () => {
  it("shows character count and a synthetic-only placeholder", () => {
    render(<PrivacyScanWorkspace />);
    expect(screen.getByTestId("char-count")).toHaveTextContent("0 characters");
    const textarea = screen.getByLabelText("Document text to scan");
    expect(textarea.getAttribute("placeholder")).toContain("Synthetic sample");
  });

  it("blocks an empty scan with a clear validation error", async () => {
    const user = userEvent.setup();
    render(<PrivacyScanWorkspace />);
    await user.click(screen.getByRole("button", { name: "Scan text" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Enter or paste some text before scanning."
    );
    expect(engineMocks.scanText).not.toHaveBeenCalled();
  });

  it("updates the character count while typing and clears input", async () => {
    const user = userEvent.setup();
    render(<PrivacyScanWorkspace />);
    const textarea = screen.getByLabelText("Document text to scan");
    await user.type(textarea, "hello");
    expect(screen.getByTestId("char-count")).toHaveTextContent("5 characters");
    await user.click(screen.getByRole("button", { name: "Clear input" }));
    expect(textarea).toHaveValue("");
    expect(screen.getByTestId("char-count")).toHaveTextContent("0 characters");
  });

  it("shows a scanning state before results appear", async () => {
    render(<PrivacyScanWorkspace />);
    const textarea = screen.getByLabelText("Document text to scan");
    fireEvent.change(textarea, { target: { value: SOURCE } });
    // Synchronous dispatch: React commits the scanning state before the
    // scheduled scan timer runs, making this assertion deterministic.
    fireEvent.click(screen.getByRole("button", { name: "Scan text" }));
    expect(screen.getByRole("status")).toHaveTextContent("Scanning");
    expect(
      await screen.findByRole("heading", { name: "Scan results" })
    ).toBeInTheDocument();
  });
});

describe("Privacy Scan — results state", () => {
  it("renders category counts, selectable finding rows and selection count", async () => {
    const user = userEvent.setup();
    render(<PrivacyScanWorkspace />);
    await typeSourceAndScan(user);

    expect(
      await screen.findByRole("heading", { name: "Scan results" })
    ).toBeInTheDocument();
    expect(screen.getByText("3 findings")).toBeInTheDocument();

    const findingsSection = screen.getByRole("region", { name: "Findings" });
    expect(within(findingsSection).getByText("EMAIL 2")).toBeInTheDocument();
    expect(within(findingsSection).getByText("PHONE 1")).toBeInTheDocument();

    const checkboxes = within(findingsSection).getAllByRole("checkbox");
    expect(checkboxes).toHaveLength(3);
    for (const checkbox of checkboxes) expect(checkbox).toBeChecked();
    expect(screen.getByTestId("selected-count")).toHaveTextContent(
      "3 of 3 selected"
    );

    // Individual values are listed for review.
    expect(within(findingsSection).getAllByText(EMAIL_1)).toHaveLength(1);
    expect(within(findingsSection).getAllByText(EMAIL_2)).toHaveLength(1);
    expect(within(findingsSection).getByText(PHONE)).toBeInTheDocument();

    // Honest disclaimer is always present.
    expect(screen.getAllByText(/not exhaustive/i).length).toBeGreaterThan(0);
  });

  it("highlights findings at exact offsets as safe text segments", async () => {
    const user = userEvent.setup();
    render(<PrivacyScanWorkspace />);
    await typeSourceAndScan(user);
    await screen.findByRole("heading", { name: "Scan results" });

    const container = screen.getByTestId("highlighted-text");
    const marks = container.querySelectorAll("mark");
    expect(marks).toHaveLength(3);
    expect(marks[0]).toHaveTextContent(EMAIL_1);
    expect(marks[1]).toHaveTextContent(PHONE);
    expect(marks[2]).toHaveTextContent(EMAIL_2);
    // Reconstructed text must equal the original source exactly.
    expect(container.textContent).toBe(SOURCE);
    expect(container.querySelector("script")).toBeNull();
    expect(container.innerHTML).not.toContain("<script");
  });

  it("toggles individual findings and updates the selected count", async () => {
    const user = userEvent.setup();
    render(<PrivacyScanWorkspace />);
    await typeSourceAndScan(user);
    await screen.findByRole("heading", { name: "Scan results" });

    const findingsSection = screen.getByRole("region", { name: "Findings" });
    const checkboxes = within(findingsSection).getAllByRole("checkbox");

    await user.click(checkboxes[2]);
    expect(screen.getByTestId("selected-count")).toHaveTextContent(
      "2 of 3 selected"
    );
    expect(checkboxes[2]).not.toBeChecked();

    await user.click(checkboxes[2]);
    expect(screen.getByTestId("selected-count")).toHaveTextContent(
      "3 of 3 selected"
    );
  });

  it("reports the no-findings state honestly", async () => {
    const user = userEvent.setup();
    render(<PrivacyScanWorkspace />);
    const textarea = screen.getByLabelText("Document text to scan");
    fireEvent.change(textarea, { target: { value: "CLEAN TEXT nothing here" } });
    await user.click(screen.getByRole("button", { name: "Scan text" }));

    expect(
      await screen.findByRole("heading", { name: "No findings detected" })
    ).toBeInTheDocument();
    expect(screen.getByText("No findings")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit text" })).toBeInTheDocument();
    expect(screen.getAllByText(/not exhaustive/i).length).toBeGreaterThan(0);
  });
});

describe("Privacy Scan — redacted output state", () => {
  async function reachOutput(user: ReturnType<typeof userEvent.setup>) {
    render(<PrivacyScanWorkspace />);
    await typeSourceAndScan(user);
    await screen.findByRole("heading", { name: "Scan results" });
    const findingsSection = screen.getByRole("region", { name: "Findings" });
    const checkboxes = within(findingsSection).getAllByRole("checkbox");
    // Leave the second email unredacted to verify remaining counts.
    await user.click(checkboxes[2]);
    await user.click(screen.getByRole("button", { name: "Redact selected" }));
    await screen.findByRole("heading", { name: "Redacted output" });
  }

  it("shows redacted text, comparison and redacted vs remaining counts", async () => {
    const user = userEvent.setup();
    await reachOutput(user);

    const redacted = screen.getByTestId("redacted-text");
    expect(redacted.textContent).toContain("[REDACTED]");
    expect(redacted.textContent).not.toContain(PHONE);
    expect(redacted.textContent).not.toContain(EMAIL_1);
    expect(redacted.textContent).toContain(EMAIL_2);

    expect(screen.getByTestId("redaction-counts")).toHaveTextContent(
      "2 redacted"
    );
    expect(screen.getByTestId("redaction-counts")).toHaveTextContent(
      "1 still in text"
    );
    expect(screen.getByRole("heading", { name: /Original text/ })).toBeInTheDocument();
    expect(screen.getByText(/left in the text because/)).toBeInTheDocument();
  });

  it("returns to results with the selection intact, then back to input with the text intact", async () => {
    const user = userEvent.setup();
    await reachOutput(user);

    await user.click(screen.getByRole("button", { name: "Back to results" }));
    expect(screen.getByTestId("selected-count")).toHaveTextContent(
      "2 of 3 selected"
    );

    await user.click(screen.getByRole("button", { name: "Scan again" }));
    const textarea = screen.getByLabelText("Document text to scan");
    expect(textarea).toHaveValue(SOURCE);
    expect(screen.getByTestId("char-count")).toHaveTextContent(
      `${SOURCE.length} characters`
    );
  });

  it("clears everything with Clear", async () => {
    const user = userEvent.setup();
    render(<PrivacyScanWorkspace />);
    await typeSourceAndScan(user);
    await screen.findByRole("heading", { name: "Scan results" });
    await user.click(screen.getByRole("button", { name: "Clear" }));

    const textarea = screen.getByLabelText("Document text to scan");
    expect(textarea).toHaveValue("");
    expect(screen.getByTestId("char-count")).toHaveTextContent("0 characters");
    expect(engineMocks.scanText).toHaveBeenCalledTimes(1);
  });
});

describe("Privacy Scan — copy and download controls", () => {
  async function reachOutput(user: ReturnType<typeof userEvent.setup>) {
    render(<PrivacyScanWorkspace />);
    await typeSourceAndScan(user);
    await screen.findByRole("heading", { name: "Scan results" });
    await user.click(screen.getByRole("button", { name: "Redact selected" }));
    await screen.findByRole("heading", { name: "Redacted output" });
  }

  it("copies the redacted text to the clipboard with success feedback", async () => {
    const user = userEvent.setup();
    // Define the clipboard AFTER userEvent.setup(), which installs its own stub.
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
      writable: true,
    });

    await reachOutput(user);
    await user.click(screen.getByRole("button", { name: "Copy redacted text" }));

    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText.mock.calls[0][0]).toContain("[REDACTED]");
    expect(await screen.findByRole("status")).toHaveTextContent(
      "copied to the clipboard"
    );
  });

  it("shows a safe error when the clipboard is unavailable", async () => {
    const user = userEvent.setup();
    // Define the clipboard AFTER userEvent.setup(), which installs its own stub.
    const writeText = vi.fn().mockRejectedValue(new Error("denied by browser"));
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
      writable: true,
    });

    await reachOutput(user);
    await user.click(screen.getByRole("button", { name: "Copy redacted text" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not access the clipboard"
    );
    expect(screen.queryByText(/denied by browser/)).toBeNull();
  });

  it("downloads a local UTF-8 .txt file without uploading anything", async () => {
    const created: Blob[] = [];
    const clicked: Array<{ download: string; href: string }> = [];
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const createObjectURL = vi.fn((blob: Blob) => {
      created.push(blob);
      return "blob:dpriv-test";
    });
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, "createObjectURL", {
      value: createObjectURL,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      value: revokeObjectURL,
      configurable: true,
      writable: true,
    });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement
    ) {
      clicked.push({ download: this.download, href: this.href });
    });

    const user = userEvent.setup();
    await reachOutput(user);
    await user.click(screen.getByRole("button", { name: "Download .txt" }));

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(clicked).toHaveLength(1);
    expect(clicked[0].download).toBe("dpriv-redacted.txt");
    expect(clicked[0].href).toBe("blob:dpriv-test");
    expect(created[0].type).toBe("text/plain;charset=utf-8");
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Downloaded dpriv-redacted.txt"
    );
    // Local Blob download only — nothing was sent over the network.
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

describe("Privacy Scan — local file upload", () => {
  const FILE_INPUT_LABEL = "Choose a .txt, .md, .markdown or .pdf file to read locally";

  function setInputFiles(input: HTMLElement, file: File) {
    Object.defineProperty(input, "files", { value: [file], configurable: true });
    fireEvent.change(input);
  }

  it("rejects unsupported file extensions with a helpful local-only notice", async () => {
    render(<PrivacyScanWorkspace />);
    const input = screen.getByLabelText(FILE_INPUT_LABEL);
    const file = new File(["unused"], "notes.docx", { type: "application/octet-stream" });
    setInputFiles(input, file);

    expect(await screen.findByRole("alert")).toHaveTextContent("Unsupported file type");
    expect(screen.getByLabelText("Document text to scan")).toHaveValue("");
    expect(engineMocks.scanText).not.toHaveBeenCalled();
  });

  it("fills the textarea from a .txt file read locally via File.text()", async () => {
    render(<PrivacyScanWorkspace />);
    const input = screen.getByLabelText(FILE_INPUT_LABEL);
    const file = new File(["ignored"], "invoice-notes.txt", { type: "text/plain" });
    // Pin the read behaviour instead of relying on jsdom Blob support.
    Object.defineProperty(file, "text", {
      value: () => Promise.resolve("Invoice notes to redact."),
      configurable: true,
      writable: true,
    });
    setInputFiles(input, file);

    const textarea = screen.getByLabelText("Document text to scan");
    await waitFor(() => expect(textarea).toHaveValue("Invoice notes to redact."));
    expect(screen.getByTestId("char-count")).toHaveTextContent("24 characters");
    expect(await screen.findByRole("alert")).toHaveTextContent("never uploaded");
    expect(engineMocks.scanText).not.toHaveBeenCalled();
  });

  it("accepts the same extension list the affordance advertises", () => {
    render(<PrivacyScanWorkspace />);
    const input = screen.getByLabelText(FILE_INPUT_LABEL) as HTMLInputElement;
    expect(input.getAttribute("accept")).toBe(".txt,.md,.markdown,.pdf");
  });
});

describe("Privacy Scan — error states", () => {
  it("surfaces oversized input with a safe, actionable message", async () => {
    const user = userEvent.setup();
    render(<PrivacyScanWorkspace />);
    const textarea = screen.getByLabelText("Document text to scan");
    fireEvent.change(textarea, { target: { value: "TOO_LARGE payload" } });
    await user.click(screen.getByRole("button", { name: "Scan text" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "too large for a single scan"
    );
    expect(screen.getByRole("heading", { name: /Privacy Scan/ })).toBeInTheDocument();
  });

  it("hides unexpected engine errors behind a generic safe message", async () => {
    const user = userEvent.setup();
    render(<PrivacyScanWorkspace />);
    const textarea = screen.getByLabelText("Document text to scan");
    fireEvent.change(textarea, { target: { value: "EXPLODE payload" } });
    await user.click(screen.getByRole("button", { name: "Scan text" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Something went wrong while scanning");
    expect(alert.textContent).not.toContain("boom");
    expect(alert.textContent).not.toContain("sensitive detail");
    expect(alert.textContent).not.toContain("at Object");
  });

  it("keeps the user in results with a safe message when redaction fails", async () => {
    engineMocks.redactText.mockImplementation(() => {
      const error = new Error("stale selection detail ada@example.com");
      (error as Error & { code: string }).code = "SOURCE_MISMATCH";
      throw error;
    });

    const user = userEvent.setup();
    render(<PrivacyScanWorkspace />);
    await typeSourceAndScan(user);
    await screen.findByRole("heading", { name: "Scan results" });
    await user.click(screen.getByRole("button", { name: "Redact selected" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("no longer match the original text");
    expect(alert.textContent).not.toContain("ada@example.com");
    expect(
      screen.getByRole("heading", { name: "Scan results" })
    ).toBeInTheDocument();
  });
});
