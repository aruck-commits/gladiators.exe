import type { CategoryCounts, SensitiveFinding } from "@/lib/privacy-engine";
import { Button } from "@/components/ui/Button";
import { StatusBadge } from "@/components/ui/StatusBadge";

export interface FindingsPanelProps {
  findings: SensitiveFinding[];
  counts: CategoryCounts;
  selectedIds: string[];
  onToggle: (findingId: string) => void;
  onRedact: () => void;
}

/** Category counts + individually selectable finding rows + redact action. */
export function FindingsPanel({
  findings,
  counts,
  selectedIds,
  onToggle,
  onRedact,
}: FindingsPanelProps) {
  const selectedCount = selectedIds.length;

  return (
    <section
      className="flex min-w-0 flex-col rounded-md border border-line bg-panel"
      aria-labelledby="findings-heading"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2.5">
        <h2 id="findings-heading" className="text-sm font-semibold text-ink">
          Findings
        </h2>
        <div className="flex items-center gap-1.5">
          <StatusBadge tone="primary">EMAIL {counts.EMAIL}</StatusBadge>
          <StatusBadge tone="success">PHONE {counts.PHONE}</StatusBadge>
        </div>
      </div>

      <ul
        role="list"
        aria-label="Detected findings"
        className="max-h-[420px] min-h-[240px] flex-1 divide-y divide-line-subtle overflow-y-auto"
      >
        {findings.map((finding) => {
          const checked = selectedIds.includes(finding.id);
          return (
            <li key={finding.id}>
              <label
                className={`flex cursor-pointer items-start gap-3 px-3 py-2.5 transition-colors ${
                  checked ? "bg-panel-raised/60" : "hover:bg-panel-hover"
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => onToggle(finding.id)}
                  className="mt-1 size-4 shrink-0 cursor-pointer accent-[#4b8bd8]"
                />
                <span className="min-w-0 flex-1">
                  <StatusBadge
                    tone={finding.category === "EMAIL" ? "primary" : "success"}
                  >
                    {finding.category}
                  </StatusBadge>
                  <span className="mt-1 block break-all font-mono text-[13px] leading-5 text-ink">
                    {finding.value}
                  </span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-3 py-2.5">
        <span
          aria-live="polite"
          className="text-[13px] text-ink-secondary"
          data-testid="selected-count"
        >
          {selectedCount} of {findings.length} selected
        </span>
        <Button
          variant="primary"
          onClick={onRedact}
          disabled={selectedCount === 0}
        >
          Redact selected
        </Button>
      </div>
    </section>
  );
}
