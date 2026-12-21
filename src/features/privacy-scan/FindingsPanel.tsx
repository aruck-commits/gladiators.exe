import type { CategoryCounts, FindingCategory, SensitiveFinding } from "@/lib/privacy-engine";
import { Button } from "@/components/ui/Button";
import { StatusBadge } from "@/components/ui/StatusBadge";

export interface FindingsPanelProps {
  findings: SensitiveFinding[];
  counts: CategoryCounts;
  selectedIds: string[];
  onToggle: (findingId: string) => void;
  onRedact: () => void;
  activeCategory?: FindingCategory | "ALL";
  onCategoryChange?: (category: FindingCategory | "ALL") => void;
  onSelectVisible?: (findingIds: string[]) => void;
  onDismiss?: (findingId: string) => void;
  replacementLabels?: Partial<Record<FindingCategory, string>>;
  onReplacementLabelChange?: (category: FindingCategory, value: string) => void;
}

/** Category counts + individually selectable finding rows + redact action. */
export function FindingsPanel({
  findings,
  counts,
  selectedIds,
  onToggle,
  onRedact,
  activeCategory = "ALL",
  onCategoryChange,
  onSelectVisible,
  onDismiss,
  replacementLabels = {},
  onReplacementLabelChange,
}: FindingsPanelProps) {
  const categories = [...new Set(findings.map((finding) => finding.category))];
  const visibleFindings =
    activeCategory === "ALL"
      ? findings
      : findings.filter((finding) => finding.category === activeCategory);
  const selectedCount = selectedIds.length;

  return (
    <section
      className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-line bg-panel shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]"
      aria-labelledby="findings-heading"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-panel-raised/60 px-3.5 py-2.5">
        <h2 id="findings-heading" className="text-[13px] font-semibold text-ink">
          Findings
        </h2>
        <div className="flex flex-wrap items-center gap-1.5">
          {categories.map((category) => (
            <StatusBadge
              key={category}
              tone={category === "PHONE" ? "success" : category === "EMAIL" ? "primary" : "neutral"}
            >
              {category} {counts[category] ?? 0}
            </StatusBadge>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-b border-line-subtle bg-sidebar-bg/40 px-3.5 py-2">
        <label htmlFor="finding-category-filter" className="text-[12px] text-ink-muted">
          Filter
        </label>
        <select
          id="finding-category-filter"
          value={activeCategory}
          onChange={(event) => onCategoryChange?.(event.target.value as FindingCategory | "ALL")}
          className="h-8 rounded-lg border border-line bg-sidebar-bg px-2 text-[12px] text-ink hover:border-line-strong"
        >
          <option value="ALL">All categories</option>
          {categories.map((category) => (
            <option key={category} value={category}>
              {category} ({counts[category] ?? 0})
            </option>
          ))}
        </select>
        <button
          type="button"
          className="rounded-md px-2 py-1 text-[12px] font-medium text-focus-ring hover:bg-primary-soft"
          onClick={() => onSelectVisible?.(visibleFindings.map((finding) => finding.id))}
        >
          Select visible
        </button>
        <button
          type="button"
          className="rounded-md px-2 py-1 text-[12px] text-ink-secondary hover:bg-panel-hover hover:text-ink"
          onClick={() => onSelectVisible?.([])}
        >
          Clear visible
        </button>
      </div>

      <ul
        role="list"
        aria-label="Detected findings"
        className="max-h-[420px] min-h-[240px] flex-1 divide-y divide-line-subtle overflow-y-auto"
      >
        {visibleFindings.map((finding) => {
          const checked = selectedIds.includes(finding.id);
          return (
            <li key={finding.id}>
              <div
                className={`flex items-start gap-3 px-3.5 py-3 ${
                  checked ? "bg-panel-raised/70" : "hover:bg-panel-hover/60"
                }`}
              >
                <input
                  aria-label={`Select ${finding.category} finding`}
                  type="checkbox"
                  checked={checked}
                  onChange={() => onToggle(finding.id)}
                  className="mt-1 size-4 shrink-0 cursor-pointer accent-primary"
                />
                <span className="min-w-0 flex-1">
                  <StatusBadge
                    tone={
                      finding.category === "EMAIL"
                        ? "primary"
                        : finding.category === "PHONE"
                          ? "success"
                          : "neutral"
                    }
                  >
                    {finding.category}
                  </StatusBadge>
                  <span className="mt-1.5 block break-all font-mono text-[12.5px] leading-5 text-ink">
                    {finding.value}
                  </span>
                  {finding.confidence !== undefined && (
                    <span
                      className={`mt-1 block text-[11px] tabular-nums ${
                        finding.confidence < 0.75 ? "text-warning" : "text-ink-muted"
                      }`}
                    >
                      {Math.round(finding.confidence * 100)}% confidence · {finding.detector}
                    </span>
                  )}
                </span>
                {onDismiss && (
                  <button
                    type="button"
                    className="min-h-8 shrink-0 rounded-md px-2 text-[11.5px] text-ink-muted hover:bg-warning-soft hover:text-warning"
                    onClick={(event) => {
                      event.preventDefault();
                      onDismiss(finding.id);
                    }}
                  >
                    Review later
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {onReplacementLabelChange && categories.length > 0 && (
        <div className="border-t border-line-subtle bg-sidebar-bg/35 px-3.5 py-3">
          <p className="text-[12px] font-medium text-ink">Replacement labels</p>
          <p className="mt-0.5 text-[11px] text-ink-muted">
            Optional labels apply by category. Leave blank to use [REDACTED].
          </p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {categories.map((category) => (
              <label key={category} htmlFor={`replacement-${category}`} className="text-[11px] text-ink-muted">
                {category}
                <input
                  id={`replacement-${category}`}
                  value={replacementLabels[category] ?? ""}
                  onChange={(event) => onReplacementLabelChange(category, event.target.value)}
                  placeholder="[REDACTED]"
                  className="mt-1 h-8 w-full rounded-lg border border-line bg-sidebar-bg px-2.5 text-[12px] text-ink placeholder:text-ink-muted"
                />
              </label>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-panel-raised/50 px-3.5 py-2.5">
        <span
          aria-live="polite"
          className="text-[12.5px] tabular-nums text-ink-secondary"
          data-testid="selected-count"
        >
          {selectedCount} of {findings.length} selected
        </span>
        <Button variant="primary" size="sm" onClick={onRedact} disabled={selectedCount === 0}>
          Redact selected
        </Button>
      </div>
    </section>
  );
}
