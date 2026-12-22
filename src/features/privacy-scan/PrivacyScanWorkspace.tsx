"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Filter, RefreshCw, ScanSearch, ShieldCheck, SquareDashed, Trash2, Upload, X } from "lucide-react";
import { redactText, scanText } from "@/lib/privacy-engine";
import { interpretPrivacyInstruction } from "@/lib/privacy-engine";
import type { FindingCategory, RedactionResult, ScanResult } from "@/lib/privacy-engine";
import { OcrError } from "@/lib/ocr/ocr-errors";
import { extractPdfText } from "@/lib/ocr/pdf-extractor";
import { OCR_FILE_LIMITS } from "@/lib/ocr/types";
import { buildRedactedPdfBytes } from "./pdf-export";
import { Button } from "@/components/ui/Button";
import { InlineNotice } from "@/components/ui/InlineNotice";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { FindingsPanel } from "./FindingsPanel";
import { HighlightedText } from "./HighlightedText";
import { RedactedOutput, type TransferState } from "./RedactedOutput";
import { describeEngineError } from "./engineErrors";
import { consumePrivacyScanDraft } from "./scanHandoff";

type Stage = "input" | "scanning" | "results" | "output";

interface Notice {
  tone: "danger" | "warning" | "info";
  message: string;
}

const PLACEHOLDER =
  "Paste or type the document text you want to review. Synthetic sample: “Please forward the invoice to priya.sharma@example.com or call +91 98765 43210 before Friday.” — placeholder text only, no real data.";

/** File types accepted by the local Upload file affordance. */
const UPLOAD_ACCEPT = ".txt,.md,.markdown,.pdf";
const UPLOAD_FILE_LABEL = "Choose a .txt, .md, .markdown or .pdf file to read locally";
const TEXT_UPLOAD_EXTENSIONS = new Set(["txt", "md", "markdown"]);

function extensionOf(fileName: string): string {
  const index = fileName.lastIndexOf(".");
  return index === -1 ? "" : fileName.slice(index + 1).toLowerCase();
}

/** Fixed, content-free messages for file-read failures. Never embeds the
 *  file name or its content, matching the engine error-message policy. */
function describeFileError(error: unknown): string {
  if (error instanceof OcrError) {
    switch (error.code) {
      case "PAGE_LIMIT":
        return "That PDF has more pages than Privacy Scan supports (30 pages maximum). Try a shorter PDF or paste the text.";
      case "PDF_INVALID":
        return "That PDF could not be opened. It may be damaged or password-protected — try another PDF or paste the text.";
      default:
        break;
    }
  }
  return "The file could not be read locally. Try a smaller text-based PDF, a .txt file, or paste the text directly.";
}

function extensionNotice(): Notice {
  return {
    tone: "danger",
    message:
      "Unsupported file type. Choose a .txt, .md, .markdown or .pdf file — the file is only read in this browser and is never uploaded.",
  };
}

export function PrivacyScanWorkspace() {
  const [stage, setStage] = useState<Stage>("input");
  const [inputText, setInputText] = useState(() => consumePrivacyScanDraft() ?? "");
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [redactionResult, setRedactionResult] = useState<RedactionResult | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [copyState, setCopyState] = useState<TransferState>("idle");
  const [downloadState, setDownloadState] = useState<TransferState>("idle");
  const [pdfState, setPdfState] = useState<TransferState>("idle");
  const [activeCategory, setActiveCategory] = useState<FindingCategory | "ALL">("ALL");
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [replacementLabels, setReplacementLabels] = useState<Partial<Record<FindingCategory, string>>>({});
  const [customRuleText, setCustomRuleText] = useState("");
  const [customRules, setCustomRules] = useState<
    Array<{ value: string; category: "CUSTOM_PHRASE"; caseSensitive?: boolean }>
  >([]);
  const [instruction, setInstruction] = useState("");
  const [policyMessage, setPolicyMessage] = useState<string | null>(null);

  const timerRef = useRef<number | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const focusInputRef = useRef(false);

  // Never leave a pending scan running after unmount.
  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  // After "Scan again", return keyboard focus to the textarea.
  useEffect(() => {
    if (stage === "input" && focusInputRef.current) {
      focusInputRef.current = false;
      textareaRef.current?.focus();
    }
  }, [stage]);

  const handleScan = useCallback(() => {
    setNotice(null);
    setCopyState("idle");
    setDownloadState("idle");
    setPdfState("idle");

    if (inputText.trim().length === 0) {
      setNotice({
        tone: "danger",
        message: "Enter or paste some text before scanning.",
      });
      return;
    }

    setStage("scanning");
    // Yield one frame so the scanning state paints before the synchronous
    // engine call runs; the engine itself is pure and instantaneous.
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      try {
        const result = scanText(inputText, { includeAdvanced: true, customRules });
        setScanResult(result);
        setSelectedIds(
          result.findings
            .filter((finding) => finding.confidence === undefined || finding.confidence >= 0.75)
            .map((finding) => finding.id)
        );
        setDismissedIds([]);
        setActiveCategory("ALL");
        setRedactionResult(null);
        setStage("results");
      } catch (error) {
        setScanResult(null);
        setSelectedIds([]);
        setNotice({ tone: "danger", message: describeEngineError(error, "scan") });
        setStage("input");
      }
    }, 0);
  }, [customRules, inputText]);

  const handleToggleFinding = useCallback(
    (findingId: string) => {
      if (!scanResult) return;
      if (!scanResult.findings.some((finding) => finding.id === findingId)) {
        return;
      }
      setSelectedIds((previous) =>
        previous.includes(findingId)
          ? previous.filter((id) => id !== findingId)
          : [...previous, findingId]
      );
      setNotice(null);
    },
    [scanResult]
  );

  /** One-click redaction of manually selected text, reusing the engine's
   * custom-phrase rule so the redaction is a real replacement. */
  const handleRedactSelection = useCallback(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const start = textarea.selectionStart ?? 0;
    const end = textarea.selectionEnd ?? 0;
    if (start === end) {
      setNotice({
        tone: "warning",
        message: "Select some text in the document first, then press Redact selection.",
      });
      return;
    }
    const value = inputText.slice(start, end).trim();
    if (!value) {
      setNotice({
        tone: "warning",
        message: "The selected text is only whitespace — select the characters to hide.",
      });
      return;
    }
    // Already detected? Just select those findings and open results.
    if (scanResult) {
      const existing = scanResult.findings.filter(
        (finding) => finding.value.toLowerCase() === value.toLowerCase()
      );
      if (existing.length > 0) {
        setSelectedIds((previous) => [
          ...new Set([...previous, ...existing.map((finding) => finding.id)]),
        ]);
        setStage("results");
        setNotice(null);
        return;
      }
    }
    const rule = { value, category: "CUSTOM_PHRASE" as const };
    const nextRules = customRules.some((existing) => existing.value.toLowerCase() === value.toLowerCase())
      ? customRules
      : [...customRules, rule];
    setCustomRules(nextRules);
    setNotice(null);
    setCopyState("idle");
    setDownloadState("idle");
    setPdfState("idle");
    setStage("scanning");
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      try {
        const result = scanText(inputText, { includeAdvanced: true, customRules: nextRules });
        const manualHits = result.findings.filter(
          (finding) => finding.value.toLowerCase() === value.toLowerCase()
        );
        setScanResult(result);
        setSelectedIds(
          result.findings
            .filter((finding) => finding.confidence === undefined || finding.confidence >= 0.75)
            .map((finding) => finding.id)
        );
        setDismissedIds([]);
        setActiveCategory("ALL");
        setRedactionResult(null);
        setStage("results");
        setNotice({
          tone: "info",
          message:
            manualHits.length > 0
              ? `Manual redaction added — ${manualHits.length} occurrence${manualHits.length === 1 ? "" : "s"} selected.`
              : "Manual redaction rule added.",
        });
      } catch (error) {
        setScanResult(null);
        setSelectedIds([]);
        setNotice({ tone: "danger", message: describeEngineError(error, "scan") });
        setStage("input");
      }
    }, 0);
  }, [customRules, inputText, scanResult]);

  const handleRedact = useCallback(() => {
    if (!scanResult) return;
    setNotice(null);
    if (selectedIds.length === 0) {
      setNotice({
        tone: "warning",
        message: "Select at least one finding to redact.",
      });
      return;
    }
    try {
      const result = redactText({
        sourceText: scanResult.sourceText,
        findings: scanResult.findings,
        selectedFindingIds: selectedIds,
        replacementLabels,
      });
      setRedactionResult(result);
      setCopyState("idle");
      setDownloadState("idle");
      setPdfState("idle");
      setStage("output");
    } catch (error) {
      setNotice({ tone: "danger", message: describeEngineError(error, "redact") });
    }
  }, [replacementLabels, scanResult, selectedIds]);

  const handleSelectVisible = useCallback(
    (visibleIds: string[]) => {
      if (!scanResult) return;
      const ids = scanResult.findings
        .filter((finding) => activeCategory === "ALL" || finding.category === activeCategory)
        .map((finding) => finding.id);
      if (visibleIds.length === 0) {
        setSelectedIds((previous) => previous.filter((id) => !ids.includes(id)));
      } else {
        setSelectedIds((previous) => [...new Set([...previous, ...visibleIds])]);
      }
    },
    [activeCategory, scanResult]
  );

  const handleDismiss = useCallback((findingId: string) => {
    setDismissedIds((previous) => [...new Set([...previous, findingId])]);
    setSelectedIds((previous) => previous.filter((id) => id !== findingId));
  }, []);

  const handleInterpretInstruction = useCallback(() => {
    try {
      const policy = interpretPrivacyInstruction(instruction);
      setPolicyMessage(policy.explanation);
      if (scanResult) {
        setSelectedIds(
          scanResult.findings
            .filter(
              (finding) =>
                policy.selectCategories.includes(finding.category) &&
                !policy.excludeCategories.includes(finding.category)
            )
            .map((finding) => finding.id)
        );
      }
    } catch (error) {
      setPolicyMessage(
        error instanceof Error ? error.message : "That instruction could not be interpreted."
      );
    }
  }, [instruction, scanResult]);

  const addCustomRule = useCallback(() => {
    const value = customRuleText.trim();
    if (!value || value.length > 120) return;
    setCustomRules((previous) =>
      previous.some((rule) => rule.value.toLowerCase() === value.toLowerCase())
        ? previous
        : [...previous, { value, category: "CUSTOM_PHRASE" }]
    );
    setCustomRuleText("");
  }, [customRuleText]);

  const removeCustomRule = useCallback((value: string) => {
    setCustomRules((previous) => previous.filter((rule) => rule.value !== value));
  }, []);

  const handleScanAgain = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setScanResult(null);
    setSelectedIds([]);
    setRedactionResult(null);
    setNotice(null);
    setCopyState("idle");
    setDownloadState("idle");
    setPdfState("idle");
    focusInputRef.current = true;
    setStage("input");
  }, []);

  const handleClear = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setInputText("");
    setScanResult(null);
    setSelectedIds([]);
    setRedactionResult(null);
    setNotice(null);
    setCopyState("idle");
    setDownloadState("idle");
    setPdfState("idle");
    focusInputRef.current = true;
    setStage("input");
  }, []);

  const handleClearInput = useCallback(() => {
    setInputText("");
    setScanResult(null);
    setRedactionResult(null);
    setNotice(null);
    textareaRef.current?.focus();
  }, []);

  const handleTextChange = useCallback(
    (value: string) => {
      setInputText(value);
      if (scanResult) {
        setScanResult(null);
        setSelectedIds([]);
        setRedactionResult(null);
        setStage("input");
      }
      if (notice) setNotice(null);
    },
    [scanResult, notice]
  );

  /** Local file upload: reads the file in the browser and fills the input
   *  textarea. Nothing is ever uploaded — .txt/.md/.markdown use File.text();
   *  .pdf uses the shared pdf.js text extractor (text layer only, no OCR). */
  const handleFileSelected = useCallback(
    async (selected: File | null | undefined) => {
      const input = fileInputRef.current;
      const resetInput = () => {
        if (input) input.value = "";
      };
      if (!selected) return;
      const extension = extensionOf(selected.name);
      const isText = TEXT_UPLOAD_EXTENSIONS.has(extension);
      const isPdf = extension === "pdf";
      if (!isText && !isPdf) {
        setNotice(extensionNotice());
        resetInput();
        return;
      }
      try {
        if (isPdf) {
          if (selected.size > OCR_FILE_LIMITS.maxPdfBytes) {
            setNotice({
              tone: "danger",
              message: "PDFs must be smaller than 25 MB. Try a smaller PDF or paste the text.",
            });
            return;
          }
          const extraction = await extractPdfText(selected);
          if (!extraction.text) {
            setNotice({
              tone: "warning",
              message:
                "No selectable text was found in that PDF — it may be a scanned or image-only document. Privacy Scan reads the text layer only; paste the text or choose a text-based PDF.",
            });
            return;
          }
          handleTextChange(extraction.text);
          setNotice(
            extraction.pagesWithoutText > 0
              ? {
                  tone: "warning",
                  message: `Loaded the PDF locally — ${extraction.pagesWithoutText} of ${extraction.pageCount} page${extraction.pageCount === 1 ? "" : "s"} had no selectable text (likely scanned images) and ${extraction.pagesWithoutText === 1 ? "was" : "were"} skipped.`,
                }
              : {
                  tone: "info",
                  message: `Loaded ${extraction.pageCount} page${extraction.pageCount === 1 ? "" : "s"} from the PDF locally — text layer only, no OCR, and nothing was uploaded.`,
                }
          );
          return;
        }
        const text = await selected.text();
        if (!text.trim()) {
          setNotice({
            tone: "warning",
            message: "That file appears to contain no text. Choose a non-empty file or paste the text.",
          });
          return;
        }
        handleTextChange(text);
        setNotice({
          tone: "info",
          message: `Loaded ${selected.name} locally — the file was never uploaded.`,
        });
      } catch (error) {
        setNotice({ tone: "danger", message: describeFileError(error) });
      } finally {
        resetInput();
      }
    },
    [handleTextChange]
  );

  const handleCopy = useCallback(async () => {
    if (!redactionResult) return;
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("clipboard unavailable");
      }
      await navigator.clipboard.writeText(redactionResult.redactedText);
      setCopyState("done");
    } catch {
      setCopyState("failed");
    }
  }, [redactionResult]);

  const handleDownload = useCallback(() => {
    if (!redactionResult) return;
    try {
      const blob = new Blob([redactionResult.redactedText], {
        type: "text/plain;charset=utf-8",
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "dpriv-redacted.txt";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
      setDownloadState("done");
    } catch {
      setDownloadState("failed");
    }
  }, [redactionResult]);

  /** Local text-only PDF export built with pdf-lib in the browser. */
  const handleDownloadPdf = useCallback(async () => {
    if (!redactionResult) return;
    try {
      const bytes = await buildRedactedPdfBytes(redactionResult.redactedText);
      // pdf-lib returns a plain Uint8Array; BlobPart typing differs across
      // TS lib versions, so the view is copied into a fresh ArrayBuffer view.
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const blob = new Blob([copy], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "dpriv-redacted.pdf";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
      setPdfState("done");
    } catch {
      setPdfState("failed");
    }
  }, [redactionResult]);

  const handleBackToResults = useCallback(() => {
    setNotice(null);
    setCopyState("idle");
    setDownloadState("idle");
    setPdfState("idle");
    setStage("results");
  }, []);

  const showInputPanel = stage === "input" || stage === "scanning";
  const findings = scanResult?.findings ?? [];
  const visibleFindings = findings.filter((finding) => !dismissedIds.includes(finding.id));
  const hasFindings = findings.length > 0;

  return (
    <div className="dpriv-rise mx-auto max-w-6xl space-y-5">
      <PageHeader
        eyebrow="Privacy"
        title="Privacy Scan"
        description="Detect sensitive values in pasted text, choose which findings to hide, and export the redacted result. Processed locally in this browser — nothing is uploaded."
        badge={
          <StatusBadge tone="success">
            <ShieldCheck className="size-3" aria-hidden="true" />
            On-device
          </StatusBadge>
        }
      />

      {notice && (
        <InlineNotice tone={notice.tone} role="alert">
          {notice.message}
        </InlineNotice>
      )}

      <section
        className="overflow-hidden rounded-xl border border-line bg-panel shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]"
        aria-labelledby="privacy-controls-heading"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-panel-raised/60 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <Filter className="size-4 text-primary" aria-hidden="true" />
            <h2 id="privacy-controls-heading" className="text-[13px] font-semibold text-ink">
              Detection controls
            </h2>
          </div>
          <span className="text-[11.5px] text-ink-muted">Local rules · manual review required</span>
        </div>

        <div className="grid gap-4 p-4 lg:grid-cols-2">
          <fieldset>
            <legend className="text-[12px] font-medium text-ink">Custom redaction values — add your own</legend>
            <div className="mt-2 flex gap-2">
              <label htmlFor="custom-privacy-rule" className="sr-only">
                Custom value to redact
              </label>
              <input
                id="custom-privacy-rule"
                value={customRuleText}
                onChange={(event) => setCustomRuleText(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    addCustomRule();
                  }
                }}
                placeholder="e.g. rahul@gmail.com · 9876543210 · Project Falcon"
                maxLength={120}
                className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-sidebar-bg px-3 text-[13px] text-ink placeholder:text-ink-muted hover:border-line-strong"
              />
              <Button variant="secondary" size="sm" onClick={addCustomRule} disabled={!customRuleText.trim()}>
                Add rule
              </Button>
            </div>
            {customRules.length > 0 && (
              <ul className="mt-2.5 flex flex-wrap gap-1.5" aria-label="Custom privacy rules">
                {customRules.map((rule) => (
                  <li
                    key={rule.value}
                    className="inline-flex items-center gap-1 rounded-full border border-primary/35 bg-primary-soft px-2.5 py-0.5 text-[11.5px] font-medium text-focus-ring"
                  >
                    <span>{rule.value}</span>
                    <button
                      type="button"
                      onClick={() => removeCustomRule(rule.value)}
                      aria-label={`Remove rule ${rule.value}`}
                      className="rounded-full p-0.5 hover:bg-primary/20 hover:text-ink"
                    >
                      <X className="size-3" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-2 text-[11px] leading-4 text-ink-muted">
              Type any email, phone number, ID or phrase you want gone — matched exactly,
              case-insensitively, and it never leaves this device.
            </p>
          </fieldset>

          <fieldset>
            <legend className="text-[12px] font-medium text-ink">Instruction policy</legend>
            <div className="mt-2 flex gap-2">
              <label htmlFor="privacy-instruction" className="sr-only">
                Privacy instruction
              </label>
              <input
                id="privacy-instruction"
                value={instruction}
                onChange={(event) => setInstruction(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && instruction.trim()) {
                    event.preventDefault();
                    handleInterpretInstruction();
                  }
                }}
                placeholder="Hide names, emails and phone numbers"
                className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-sidebar-bg px-3 text-[13px] text-ink placeholder:text-ink-muted hover:border-line-strong"
              />
              <Button
                variant="secondary"
                size="sm"
                onClick={handleInterpretInstruction}
                disabled={!instruction.trim()}
              >
                Interpret
              </Button>
            </div>
            <p className="mt-2 text-[11px] leading-4 text-ink-muted">
              Uses a deterministic local rules parser. No WebLLM model or cloud AI is enabled.
            </p>
            {policyMessage && (
              <p
                className="mt-2.5 rounded-lg border border-primary/35 bg-primary-soft px-3 py-2 text-[12px] text-ink-secondary"
                role="status"
              >
                {policyMessage}
              </p>
            )}
          </fieldset>
        </div>
      </section>

      {showInputPanel && (
        <section
          className="overflow-hidden rounded-xl border border-line bg-panel shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]"
          aria-labelledby="input-heading"
          aria-busy={stage === "scanning"}
        >
          <div className="flex items-center justify-between gap-2 border-b border-line bg-panel-raised/60 px-4 py-2.5">
            <h2 id="input-heading" className="text-[13px] font-semibold text-ink">
              Document text
            </h2>
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                id="privacy-scan-file"
                type="file"
                accept={UPLOAD_ACCEPT}
                aria-label={UPLOAD_FILE_LABEL}
                className="sr-only"
                onChange={(event) => {
                  void handleFileSelected(event.target.files?.[0]);
                }}
              />
              <Button
                variant="ghost"
                size="sm"
                leadingIcon={<Upload className="size-3.5" aria-hidden="true" />}
                onClick={() => fileInputRef.current?.click()}
                disabled={stage === "scanning"}
                title="Reads the file in this browser and never uploads it"
              >
                Upload file
              </Button>
              <Button
                variant="ghost"
                size="sm"
                leadingIcon={<X className="size-3.5" aria-hidden="true" />}
                onClick={handleClearInput}
                disabled={inputText.length === 0 || stage === "scanning"}
              >
                Clear input
              </Button>
            </div>
          </div>

          <div className="p-4">
            <label htmlFor="privacy-scan-input" className="sr-only">
              Document text to scan
            </label>
            <textarea
              id="privacy-scan-input"
              ref={textareaRef}
              value={inputText}
              onChange={(event) => handleTextChange(event.target.value)}
              placeholder={PLACEHOLDER}
              spellCheck={false}
              className="min-h-[300px] w-full resize-y rounded-lg border border-line bg-sidebar-bg px-4 py-3 text-[13.5px] leading-6 text-ink placeholder:text-ink-muted hover:border-line-strong"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-subtle bg-sidebar-bg/50 px-4 py-3">
            <span
              aria-live="polite"
              className="text-[12px] tabular-nums text-ink-muted"
              data-testid="char-count"
            >
              {inputText.length.toLocaleString("en-US")} characters
            </span>
            <div className="flex items-center gap-3">
              {stage === "scanning" && (
                <span role="status" className="text-[13px] text-ink-secondary">
                  Scanning text…
                </span>
              )}
              <Button
                variant="secondary"
                size="sm"
                leadingIcon={<SquareDashed className="size-3.5" aria-hidden="true" />}
                onClick={handleRedactSelection}
                disabled={stage === "scanning" || inputText.length === 0}
                title="Select text in the document above, then press this to redact it immediately"
              >
                Redact selection
              </Button>
              <Button
                variant="primary"
                leadingIcon={<ScanSearch className="size-4" aria-hidden="true" />}
                onClick={handleScan}
                disabled={stage === "scanning"}
              >
                {stage === "scanning" ? "Scanning…" : "Scan text"}
              </Button>
            </div>
          </div>
        </section>
      )}

      {stage === "results" && scanResult && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-[17px] font-semibold tracking-[-0.01em] text-ink">
                Scan results
              </h2>
              {hasFindings ? (
                <StatusBadge tone="primary">
                  {findings.length} finding{findings.length === 1 ? "" : "s"}
                </StatusBadge>
              ) : (
                <StatusBadge tone="neutral">No findings</StatusBadge>
              )}
              <span className="text-[12px] tabular-nums text-ink-muted">
                Source: {inputText.length.toLocaleString("en-US")} characters
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                leadingIcon={<RefreshCw className="size-3.5" aria-hidden="true" />}
                onClick={handleScanAgain}
              >
                Scan again
              </Button>
              <Button
                variant="danger-ghost"
                size="sm"
                leadingIcon={<Trash2 className="size-3.5" aria-hidden="true" />}
                onClick={handleClear}
              >
                Clear
              </Button>
            </div>
          </div>

          {scanResult.warnings.length > 0 && (
            <InlineNotice tone="warning" role="note">
              {scanResult.warnings.join(" ")}
            </InlineNotice>
          )}

          {hasFindings ? (
            <div className="grid gap-4 lg:grid-cols-[1.45fr_1fr]">
              <section
                className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-line bg-panel shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]"
                aria-labelledby="original-text-heading"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-panel-raised/60 px-4 py-2.5">
                  <h2 id="original-text-heading" className="text-[13px] font-semibold text-ink">
                    Original text
                  </h2>
                  <div className="flex items-center gap-3 text-[11px] font-medium text-ink-muted">
                    <span className="flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className="inline-block size-2.5 rounded-[3px] border border-primary/50 bg-primary-soft"
                      />
                      EMAIL
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className="inline-block size-2.5 rounded-[3px] border border-success/50 bg-success-soft"
                      />
                      PHONE
                    </span>
                  </div>
                </div>
                <div className="min-h-[320px] flex-1 px-4 py-3.5">
                  <HighlightedText
                  sourceText={scanResult.sourceText}
                  findings={findings}
                  selectedIds={selectedIds}
                  onFindingToggle={handleToggleFinding}
                />
                </div>
              </section>

              <FindingsPanel
                findings={visibleFindings}
                counts={scanResult.counts}
                selectedIds={selectedIds}
                onToggle={handleToggleFinding}
                onRedact={handleRedact}
                activeCategory={activeCategory}
                onCategoryChange={setActiveCategory}
                onSelectVisible={handleSelectVisible}
                onDismiss={handleDismiss}
                replacementLabels={replacementLabels}
                onReplacementLabelChange={(category, value) =>
                  setReplacementLabels((previous) => ({ ...previous, [category]: value }))
                }
              />
            </div>
          ) : (
            <section className="rounded-xl border border-dashed border-line bg-panel px-6 py-10 text-center">
              <h3 className="text-[15px] font-semibold text-ink">No findings detected</h3>
              <p className="mx-auto mt-2 max-w-md text-[13px] leading-6 text-ink-secondary">
                Nothing matched the current detectors in this text. Detection is a smart first
                pass and remains not exhaustive — a quick read-through before sharing is always
                good practice.
              </p>
              <div className="mt-5 flex justify-center gap-2">
                <Button
                  variant="secondary"
                  leadingIcon={<RefreshCw className="size-4" aria-hidden="true" />}
                  onClick={handleScanAgain}
                >
                  Edit text
                </Button>
                <Button
                  variant="ghost"
                  leadingIcon={<Trash2 className="size-4" aria-hidden="true" />}
                  onClick={handleClear}
                >
                  Clear
                </Button>
              </div>
            </section>
          )}

          <InlineNotice tone="warning">
            Detection is a smart first pass and is <strong className="font-semibold text-ink">not
            exhaustive</strong> — a quick look over the findings and the final output before
            sharing keeps everything fully in your control.
          </InlineNotice>
        </div>
      )}

      {stage === "output" && redactionResult && scanResult && (
        <div className="space-y-4">
          <RedactedOutput
            originalText={scanResult.sourceText}
            result={redactionResult}
            copyState={copyState}
            downloadState={downloadState}
            pdfState={pdfState}
            onCopy={handleCopy}
            onDownload={handleDownload}
            onDownloadPdf={() => {
              void handleDownloadPdf();
            }}
            onBackToResults={handleBackToResults}
            onScanAgain={handleScanAgain}
            onClear={handleClear}
          />
          <InlineNotice tone="warning">
            Only the values you selected were replaced. Since detection is not exhaustive, a
            short side-by-side check of the original and redacted text is recommended before
            sharing.
          </InlineNotice>
        </div>
      )}
    </div>
  );
}
