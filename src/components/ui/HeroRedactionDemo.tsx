import { CheckCircle2, LockKeyhole, ScanSearch, ShieldCheck } from "lucide-react";

const previewRows = [
  {
    category: "EMAIL",
    value: "priya.sharma@example.com",
    tone: "border-primary/35 bg-primary-soft text-focus-ring",
  },
  {
    category: "PHONE",
    value: "+91 98765 43210",
    tone: "border-success/35 bg-success-soft text-success",
  },
  {
    category: "PAN",
    value: "ABCDE1234F",
    tone: "border-warning/35 bg-warning-soft text-warning",
  },
] as const;

/**
 * Static, synthetic scan preview for the overview hero. Showing a calm
 * before/after state makes the workflow readable at a glance and avoids
 * looping motion competing with the primary actions.
 */
export function HeroRedactionDemo() {
  return (
    <figure className="relative mx-auto w-full max-w-[468px]">
      <figcaption className="sr-only">
        Synthetic privacy scan preview: an email address, phone number and PAN are selected and
        replaced with [REDACTED] on this device.
      </figcaption>

      <div className="overflow-hidden rounded-2xl border border-line bg-sidebar-bg shadow-[0_18px_40px_rgba(0,0,0,0.32),inset_0_1px_0_rgba(255,255,255,0.05)]">
        <div className="flex items-center justify-between gap-3 border-b border-line-subtle bg-panel px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-primary/35 bg-primary-soft text-focus-ring">
              <ScanSearch className="size-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 leading-tight">
              <p className="truncate font-mono text-[12px] font-medium text-ink">client-brief.txt</p>
              <p className="mt-0.5 text-[10.5px] text-ink-muted">Synthetic preview</p>
            </div>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-success/30 bg-success-soft px-2.5 py-1 text-[10.5px] font-medium text-success">
            <ShieldCheck className="size-3" aria-hidden="true" />
            On-device
          </span>
        </div>

        <div className="p-4">
          <div className="mb-2.5 flex items-center justify-between gap-2 text-[11px]">
            <span className="font-medium text-ink-secondary">Sensitive findings</span>
            <span className="text-ink-muted">3 selected</span>
          </div>

          <ul className="space-y-1.5">
            {previewRows.map((row) => (
              <li
                key={row.category}
                className="flex items-center gap-2 rounded-lg border border-line-subtle bg-panel/70 px-2.5 py-2"
              >
                <span
                  className={`inline-flex w-[52px] shrink-0 justify-center rounded-md border px-1.5 py-0.5 font-mono text-[9.5px] font-semibold ${row.tone}`}
                >
                  {row.category}
                </span>
                <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-ink-secondary line-through decoration-ink-muted/60">
                  {row.value}
                </span>
                <span className="shrink-0 rounded-md border border-success/25 bg-success-soft px-1.5 py-0.5 font-mono text-[9.5px] font-medium text-success">
                  [REDACTED]
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-3 flex items-center gap-2 rounded-lg border border-success/25 bg-success-soft/55 px-3 py-2.5 text-[11.5px] text-success">
            <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="font-medium">3 values replaced in local text</span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-line-subtle bg-panel/55 px-4 py-2.5 text-[10.5px] text-ink-muted">
          <span className="inline-flex items-center gap-1.5">
            <LockKeyhole className="size-3 text-success" aria-hidden="true" />
            Nothing left this tab
          </span>
          <span className="font-mono tabular-nums">0 bytes uploaded</span>
        </div>
      </div>
    </figure>
  );
}
