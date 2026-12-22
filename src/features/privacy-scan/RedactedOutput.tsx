import {
  ArrowLeft,
  Copy,
  Download,
  FileDown,
  RefreshCw,
  ScanSearch,
  Trash2,
} from "lucide-react";
import type { FindingCategory, RedactionResult } from "@/lib/privacy-engine";
import { Button } from "@/components/ui/Button";
import { InlineNotice } from "@/components/ui/InlineNotice";
import { StatusBadge } from "@/components/ui/StatusBadge";

export type TransferState = "idle" | "done" | "failed";

export interface RedactedOutputProps {
  originalText: string;
  result: RedactionResult;
  copyState: TransferState;
  downloadState: TransferState;
  pdfState: TransferState;
  onCopy: () => void;
  onDownload: () => void;
  onDownloadPdf: () => void;
  onBackToResults: () => void;
  onScanAgain: () => void;
  onClear: () => void;
}

function countByCategory(
  findings: RedactionResult["redactedFindings"],
  category: FindingCategory
): number {
  return findings.filter((finding) => finding.category === category).length;
}

/** Per-category counts of the values that were actually redacted,
 *  aggregated from the engine result — no duplicated detection logic. */
function redactedCategorySummary(
  findings: RedactionResult["redactedFindings"]
): Array<{ category: FindingCategory; count: number }> {
  const counts = new Map<FindingCategory, number>();
  for (const finding of findings) {
    counts.set(finding.category, (counts.get(finding.category) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count || a.category.localeCompare(b.category));
}

/** Final output stage: redaction summary, redacted text, original/redacted
 *  comparison, redacted vs remaining counts, copy and local .txt/.pdf download. */
export function RedactedOutput({
  originalText,
  result,
  copyState,
  downloadState,
  pdfState,
  onCopy,
  onDownload,
  onDownloadPdf,
  onBackToResults,
  onScanAgain,
  onClear,
}: RedactedOutputProps) {
  const redactedCount = result.redactedFindings.length;
  const remainingCount = result.remainingFindings.length;
  const redactedEmails = countByCategory(result.redactedFindings, "EMAIL");
  const redactedPhones = countByCategory(result.redactedFindings, "PHONE");
  const remainingEmails = countByCategory(result.remainingFindings, "EMAIL");
  const remainingPhones = countByCategory(result.remainingFindings, "PHONE");
  const summary = redactedCategorySummary(result.redactedFindings);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-[17px] font-semibold tracking-[-0.01em] text-ink">
            Redacted output
          </h2>
          <StatusBadge tone="success">Redaction complete</StatusBadge>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sm"
            leadingIcon={<ArrowLeft className="size-3.5" aria-hidden="true" />}
            onClick={onBackToResults}
          >
            Back to results
          </Button>
          <Button
            variant="ghost"
            size="sm"
            leadingIcon={<RefreshCw className="size-3.5" aria-hidden="true" />}
            onClick={onScanAgain}
          >
            Scan again
          </Button>
          <Button
            variant="danger-ghost"
            size="sm"
            leadingIcon={<Trash2 className="size-3.5" aria-hidden="true" />}
            onClick={onClear}
          >
            Clear
          </Button>
        </div>
      </div>

      <div
        className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-panel px-3.5 py-2.5"
        data-testid="redaction-counts"
      >
        <StatusBadge tone="success">{redactedCount} redacted</StatusBadge>
        <StatusBadge tone={remainingCount > 0 ? "warning" : "neutral"}>
          {remainingCount} still in text
        </StatusBadge>
        <StatusBadge tone={result.verification?.verified === false ? "warning" : "success"}>
          {result.verification?.verified === false ? "Review output" : "Output checked"}
        </StatusBadge>
        <span className="ml-auto text-[12px] tabular-nums text-ink-muted">
          EMAIL: {redactedEmails} redacted · {remainingEmails} remaining — PHONE:{" "}
          {redactedPhones} redacted · {remainingPhones} remaining
        </span>
      </div>

      <section
        className="rounded-xl border border-line bg-panel px-3.5 py-3"
        data-testid="redaction-summary"
        aria-labelledby="redaction-summary-heading"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="redaction-summary-heading" className="text-[12px] font-semibold text-ink">
            Redaction summary
          </h3>
          <span className="text-[11.5px] text-ink-muted">
            Replacement label: <code className="font-mono text-success">{result.replacement}</code>
          </span>
        </div>
        {summary.length > 0 ? (
          <>
            <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Values redacted per category">
              {summary.map((entry) => (
                <li
                  key={entry.category}
                  className="inline-flex items-center gap-1 rounded-full border border-line bg-panel-raised/60 px-2.5 py-0.5 text-[11.5px] text-ink-secondary"
                >
                  {entry.category}
                  <span className="font-semibold tabular-nums text-ink">{entry.count}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[11px] leading-4 text-ink-muted">
              {redactedCount} value{redactedCount === 1 ? "" : "s"} replaced across{" "}
              {summary.length} categor{summary.length === 1 ? "y" : "ies"}.{" "}
              {remainingCount > 0
                ? `${remainingCount} finding${remainingCount === 1 ? "" : "s"} you did not select remain in the text.`
                : "No selected values remain in the output."}
            </p>
          </>
        ) : (
          <p className="mt-2 text-[11.5px] leading-4 text-ink-muted">
            No values were replaced — nothing was redacted from the text.
          </p>
        )}
      </section>

      {result.verification?.verified === false && (
        <InlineNotice tone="warning">
          Some selected values still appear in the output. Review the comparison before using it.
        </InlineNotice>
      )}

      {remainingCount > 0 && (
        <InlineNotice tone="warning">
          {remainingCount} finding{remainingCount === 1 ? " was" : "s were"} left in the text
          because {remainingCount === 1 ? "it was" : "they were"} not selected. Return to results to
          change your selection.
        </InlineNotice>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <section
          className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-line bg-panel"
          aria-labelledby="original-heading"
        >
          <div className="border-b border-line bg-panel-raised/60 px-4 py-2.5">
            <h3 id="original-heading" className="text-[13px] font-semibold text-ink">
              Original text <span className="font-normal text-ink-muted">(unchanged)</span>
            </h3>
          </div>
          <div className="max-h-[380px] min-h-[200px] overflow-y-auto whitespace-pre-wrap break-words px-4 py-3.5 text-[13.5px] leading-6 text-ink-secondary">
            {originalText}
          </div>
        </section>

        <section
          className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-success/40 bg-panel shadow-[inset_0_1px_0_rgba(54,168,121,0.12)]"
          aria-labelledby="redacted-heading"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-success-soft/35 px-4 py-2.5">
            <h3 id="redacted-heading" className="text-[13px] font-semibold text-ink">
              Redacted text
            </h3>
            <span className="text-[12px] text-ink-muted">
              Replacement: <code className="font-mono text-success">{result.replacement}</code>
            </span>
          </div>
          <div
            id="redacted-text"
            data-testid="redacted-text"
            className="max-h-[380px] min-h-[200px] overflow-y-auto whitespace-pre-wrap break-words px-4 py-3.5 text-[13.5px] leading-6 text-ink"
          >
            {result.redactedText}
          </div>
        </section>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="primary"
          leadingIcon={<Copy className="size-4" aria-hidden="true" />}
          onClick={onCopy}
        >
          Copy redacted text
        </Button>
        <Button
          variant="secondary"
          leadingIcon={<Download className="size-4" aria-hidden="true" />}
          onClick={onDownload}
        >
          Download .txt
        </Button>
        <Button
          variant="secondary"
          leadingIcon={<FileDown className="size-4" aria-hidden="true" />}
          onClick={onDownloadPdf}
          title="Generates a text-only PDF locally — not a raster of any original file"
        >
          Download PDF
        </Button>
        <span className="ml-auto inline-flex items-center gap-1.5 text-[12px] text-ink-muted">
          <ScanSearch className="size-3.5" aria-hidden="true" />
          Downloads stay on this device — the file is never uploaded.
        </span>
      </div>

      <div className="flex min-h-10 flex-col gap-2" aria-live="polite">
        {copyState === "done" && (
          <InlineNotice tone="success" role="status">
            Redacted text copied to the clipboard.
          </InlineNotice>
        )}
        {copyState === "failed" && (
          <InlineNotice tone="danger" role="alert">
            Could not access the clipboard. Select the redacted text above and copy it manually.
          </InlineNotice>
        )}
        {downloadState === "done" && (
          <InlineNotice tone="success" role="status">
            Downloaded dpriv-redacted.txt (UTF-8 text file, saved locally).
          </InlineNotice>
        )}
        {downloadState === "failed" && (
          <InlineNotice tone="danger" role="alert">
            Could not create the download file. Try again or copy the text instead.
          </InlineNotice>
        )}
        {pdfState === "done" && (
          <InlineNotice tone="success" role="status">
            Downloaded dpriv-redacted.pdf (text-only PDF, saved locally). It is a plain-text
            rendering of the redacted text — not a raster of any original file.
          </InlineNotice>
        )}
        {pdfState === "failed" && (
          <InlineNotice tone="danger" role="alert">
            Could not generate the PDF. Try again or use Download .txt instead.
          </InlineNotice>
        )}
      </div>
    </div>
  );
}
