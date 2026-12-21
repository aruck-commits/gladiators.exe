import {
  ArrowLeft,
  Copy,
  Download,
  RefreshCw,
  ScanSearch,
  Trash2,
} from "lucide-react";
import type { RedactionResult } from "@/lib/privacy-engine";
import { Button } from "@/components/ui/Button";
import { InlineNotice } from "@/components/ui/InlineNotice";
import { StatusBadge } from "@/components/ui/StatusBadge";

export type TransferState = "idle" | "done" | "failed";

export interface RedactedOutputProps {
  originalText: string;
  result: RedactionResult;
  copyState: TransferState;
  downloadState: TransferState;
  onCopy: () => void;
  onDownload: () => void;
  onBackToResults: () => void;
  onScanAgain: () => void;
  onClear: () => void;
}

function countByCategory(
  findings: RedactionResult["redactedFindings"],
  category: "EMAIL" | "PHONE"
): number {
  return findings.filter((finding) => finding.category === category).length;
}

/** Final output stage: redacted text, original/redacted comparison,
 *  redacted vs remaining counts, copy and local .txt download. */
export function RedactedOutput({
  originalText,
  result,
  copyState,
  downloadState,
  onCopy,
  onDownload,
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

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-[17px] font-semibold text-ink">
            Redacted output
          </h2>
          <StatusBadge tone="success">Redaction complete</StatusBadge>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" leadingIcon={<ArrowLeft className="size-4" />} onClick={onBackToResults}>
            Back to results
          </Button>
          <Button variant="ghost" leadingIcon={<RefreshCw className="size-4" />} onClick={onScanAgain}>
            Scan again
          </Button>
          <Button variant="danger-ghost" leadingIcon={<Trash2 className="size-4" />} onClick={onClear}>
            Clear
          </Button>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2" data-testid="redaction-counts">
        <StatusBadge tone="success">{redactedCount} redacted</StatusBadge>
        <StatusBadge tone={remainingCount > 0 ? "warning" : "neutral"}>
          {remainingCount} still in text
        </StatusBadge>
        <StatusBadge tone={result.verification?.verified === false ? "warning" : "success"}>
          {result.verification?.verified === false ? "Review output" : "Output checked"}
        </StatusBadge>
        <span className="text-xs text-ink-muted">
          EMAIL: {redactedEmails} redacted · {remainingEmails} remaining — PHONE:{" "}
          {redactedPhones} redacted · {remainingPhones} remaining
        </span>
      </div>

      {result.verification?.verified === false && <div className="mt-3"><InlineNotice tone="warning">Some selected values still appear in the output. Review the comparison before using it.</InlineNotice></div>}

      {remainingCount > 0 && (
        <div className="mt-3">
          <InlineNotice tone="warning">
            {remainingCount} finding{remainingCount === 1 ? " was" : "s were"}{" "}
            left in the text because {remainingCount === 1 ? "it was" : "they were"}{" "}
            not selected. Return to results to change your selection.
          </InlineNotice>
        </div>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section
          className="flex min-w-0 flex-col rounded-md border border-line bg-panel"
          aria-labelledby="original-heading"
        >
          <div className="border-b border-line px-4 py-2.5">
            <h3 id="original-heading" className="text-sm font-semibold text-ink">
              Original text <span className="font-normal text-ink-muted">(unchanged)</span>
            </h3>
          </div>
          <div className="max-h-[360px] min-h-[180px] overflow-y-auto whitespace-pre-wrap break-words px-4 py-3 text-sm leading-6 text-ink-secondary">
            {originalText}
          </div>
        </section>

        <section
          className="flex min-w-0 flex-col rounded-md border border-success/40 bg-panel"
          aria-labelledby="redacted-heading"
        >
          <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
            <h3 id="redacted-heading" className="text-sm font-semibold text-ink">
              Redacted text
            </h3>
            <span className="text-xs text-ink-muted">
              Replacement: <code className="text-success">{result.replacement}</code>
            </span>
          </div>
          <div
            id="redacted-text"
            data-testid="redacted-text"
            className="max-h-[360px] min-h-[180px] overflow-y-auto whitespace-pre-wrap break-words px-4 py-3 text-sm leading-6 text-ink"
          >
            {result.redactedText}
          </div>
        </section>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <Button
          variant="primary"
          leadingIcon={<Copy className="size-4" />}
          onClick={onCopy}
        >
          Copy redacted text
        </Button>
        <Button
          variant="secondary"
          leadingIcon={<Download className="size-4" />}
          onClick={onDownload}
        >
          Download .txt
        </Button>
        <span className="ml-auto inline-flex items-center gap-1.5 text-xs text-ink-muted">
          <ScanSearch className="size-3.5" aria-hidden="true" />
          Download stays on this device — the file is never uploaded.
        </span>
      </div>

      <div className="mt-3 flex min-h-10 flex-col gap-2" aria-live="polite">
        {copyState === "done" && (
          <InlineNotice tone="success" role="status">
            Redacted text copied to the clipboard.
          </InlineNotice>
        )}
        {copyState === "failed" && (
          <InlineNotice tone="danger" role="alert">
            Could not access the clipboard. Select the redacted text above and
            copy it manually.
          </InlineNotice>
        )}
        {downloadState === "done" && (
          <InlineNotice tone="success" role="status">
            Downloaded dpriv-redacted.txt (UTF-8 text file, saved locally).
          </InlineNotice>
        )}
        {downloadState === "failed" && (
          <InlineNotice tone="danger" role="alert">
            Could not create the download file. Try again or copy the text
            instead.
          </InlineNotice>
        )}
      </div>
    </div>
  );
}
