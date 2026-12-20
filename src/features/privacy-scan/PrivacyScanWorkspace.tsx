"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshCw, ScanSearch, Trash2, X } from "lucide-react";
import { redactText, scanText } from "@/lib/privacy-engine";
import type { RedactionResult, ScanResult } from "@/lib/privacy-engine";
import { Button } from "@/components/ui/Button";
import { InlineNotice } from "@/components/ui/InlineNotice";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { FindingsPanel } from "./FindingsPanel";
import { HighlightedText } from "./HighlightedText";
import { RedactedOutput, type TransferState } from "./RedactedOutput";
import { describeEngineError } from "./engineErrors";

type Stage = "input" | "scanning" | "results" | "output";

interface Notice {
  tone: "danger" | "warning";
  message: string;
}

const PLACEHOLDER =
  "Paste or type the document text you want to review. Synthetic sample: “Please forward the invoice to priya.sharma@example.com or call +91 98765 43210 before Friday.” — placeholder text only, no real data.";

export function PrivacyScanWorkspace() {
  const [stage, setStage] = useState<Stage>("input");
  const [inputText, setInputText] = useState("");
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [redactionResult, setRedactionResult] = useState<RedactionResult | null>(
    null
  );
  const [notice, setNotice] = useState<Notice | null>(null);
  const [copyState, setCopyState] = useState<TransferState>("idle");
  const [downloadState, setDownloadState] = useState<TransferState>("idle");

  const timerRef = useRef<number | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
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
        const result = scanText(inputText);
        setScanResult(result);
        setSelectedIds(result.findings.map((finding) => finding.id));
        setRedactionResult(null);
        setStage("results");
      } catch (error) {
        setScanResult(null);
        setSelectedIds([]);
        setNotice({ tone: "danger", message: describeEngineError(error, "scan") });
        setStage("input");
      }
    }, 0);
  }, [inputText]);

  const handleToggleFinding = useCallback(
    (findingId: string) => {
      if (!scanResult) return;
      // Only accept IDs that exist in the current scan result.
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
      });
      setRedactionResult(result);
      setCopyState("idle");
      setDownloadState("idle");
      setStage("output");
    } catch (error) {
      setNotice({ tone: "danger", message: describeEngineError(error, "redact") });
    }
  }, [scanResult, selectedIds]);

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
      // Any edit invalidates previous findings — clear stale state.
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

  const handleBackToResults = useCallback(() => {
    setNotice(null);
    setCopyState("idle");
    setDownloadState("idle");
    setStage("results");
  }, []);

  const showInputPanel = stage === "input" || stage === "scanning";
  const findings = scanResult?.findings ?? [];
  const hasFindings = findings.length > 0;

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-5">
        <h1 className="text-[22px] font-semibold leading-7 text-ink">
          Privacy Scan
        </h1>
        <p className="mt-1 max-w-3xl text-sm leading-6 text-ink-secondary">
          Detect email addresses and phone numbers in pasted text, choose which
          findings to hide, and export the redacted result. Everything is
          processed locally in this browser — nothing is uploaded.
        </p>
      </div>

      {notice && (
        <div className="mb-4">
          <InlineNotice tone={notice.tone} role="alert">
            {notice.message}
          </InlineNotice>
        </div>
      )}

      {showInputPanel && (
        <section
          className="rounded-md border border-line bg-panel"
          aria-labelledby="input-heading"
          aria-busy={stage === "scanning"}
        >
          <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5">
            <h2 id="input-heading" className="text-sm font-semibold text-ink">
              Document text
            </h2>
            <Button
              variant="ghost"
              leadingIcon={<X className="size-4" />}
              onClick={handleClearInput}
              disabled={inputText.length === 0 || stage === "scanning"}
            >
              Clear input
            </Button>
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
              className="min-h-[300px] w-full resize-y rounded-md border border-line bg-app-bg px-3.5 py-3 text-sm leading-6 text-ink placeholder:text-ink-muted"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
            <span
              aria-live="polite"
              className="text-xs text-ink-muted"
              data-testid="char-count"
            >
              {inputText.length.toLocaleString("en-US")} characters
            </span>
            <div className="flex items-center gap-2">
              {stage === "scanning" && (
                <span role="status" className="text-[13px] text-ink-secondary">
                  Scanning text…
                </span>
              )}
              <Button
                variant="primary"
                leadingIcon={<ScanSearch className="size-4" />}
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
        <div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-[17px] font-semibold text-ink">
                Scan results
              </h2>
              {hasFindings ? (
                <StatusBadge tone="primary">
                  {findings.length} finding{findings.length === 1 ? "" : "s"}
                </StatusBadge>
              ) : (
                <StatusBadge tone="neutral">No findings</StatusBadge>
              )}
              <span className="text-xs text-ink-muted">
                Source: {inputText.length.toLocaleString("en-US")} characters
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                leadingIcon={<RefreshCw className="size-4" />}
                onClick={handleScanAgain}
              >
                Scan again
              </Button>
              <Button
                variant="danger-ghost"
                leadingIcon={<Trash2 className="size-4" />}
                onClick={handleClear}
              >
                Clear
              </Button>
            </div>
          </div>

          {scanResult.warnings.length > 0 && (
            <div className="mt-3">
              <InlineNotice tone="warning" role="note">
                {scanResult.warnings.join(" ")}
              </InlineNotice>
            </div>
          )}

          {hasFindings ? (
            <div className="mt-4 grid gap-4 lg:grid-cols-[1.5fr_1fr]">
              <section
                className="flex min-w-0 flex-col rounded-md border border-line bg-panel"
                aria-labelledby="original-text-heading"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
                  <h2
                    id="original-text-heading"
                    className="text-sm font-semibold text-ink"
                  >
                    Original text
                  </h2>
                  <div className="flex items-center gap-3 text-[11px] text-ink-muted">
                    <span className="flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className="inline-block size-2.5 rounded-[2px] bg-primary-soft ring-1 ring-primary/50"
                      />
                      EMAIL
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className="inline-block size-2.5 rounded-[2px] bg-success-soft ring-1 ring-success/50"
                      />
                      PHONE
                    </span>
                  </div>
                </div>
                <div className="min-h-[300px] flex-1 px-4 py-3">
                  <HighlightedText
                    sourceText={scanResult.sourceText}
                    findings={findings}
                  />
                </div>
              </section>

              <FindingsPanel
                findings={findings}
                counts={scanResult.counts}
                selectedIds={selectedIds}
                onToggle={handleToggleFinding}
                onRedact={handleRedact}
              />
            </div>
          ) : (
            <section className="mt-4 rounded-md border border-line bg-panel px-6 py-8 text-center">
              <h3 className="text-[15px] font-semibold text-ink">
                No findings detected
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-ink-secondary">
                The scan did not find any email addresses or phone numbers in
                this text. Detection is not exhaustive — please review the
                content yourself before sharing it.
              </p>
              <div className="mt-4 flex justify-center gap-2">
                <Button
                  variant="secondary"
                  leadingIcon={<RefreshCw className="size-4" />}
                  onClick={handleScanAgain}
                >
                  Edit text
                </Button>
                <Button
                  variant="ghost"
                  leadingIcon={<Trash2 className="size-4" />}
                  onClick={handleClear}
                >
                  Clear
                </Button>
              </div>
            </section>
          )}

          <div className="mt-4">
            <InlineNotice tone="warning">
              Findings are <strong className="font-semibold text-ink">not
              exhaustive</strong>. Detection covers email addresses and phone
              numbers only and may miss or misclassify text — review every
              finding and the final output yourself.
            </InlineNotice>
          </div>
        </div>
      )}

      {stage === "output" && redactionResult && scanResult && (
        <div>
          <RedactedOutput
            originalText={scanResult.sourceText}
            result={redactionResult}
            copyState={copyState}
            downloadState={downloadState}
            onCopy={handleCopy}
            onDownload={handleDownload}
            onBackToResults={handleBackToResults}
            onScanAgain={handleScanAgain}
            onClear={handleClear}
          />
          <div className="mt-4">
            <InlineNotice tone="warning">
              Redaction only affects the findings you selected. Detection is not
              exhaustive — review the original and redacted text side by side
              before sharing.
            </InlineNotice>
          </div>
        </div>
      )}
    </div>
  );
}
