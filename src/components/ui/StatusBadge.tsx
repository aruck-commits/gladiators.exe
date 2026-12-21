import type { ReactNode } from "react";

export type BadgeTone = "primary" | "success" | "warning" | "danger" | "neutral";

const toneClasses: Record<BadgeTone, string> = {
  primary: "border-primary/35 bg-primary-soft text-focus-ring",
  success: "border-success/35 bg-success-soft text-success",
  warning: "border-warning/35 bg-warning-soft text-warning",
  danger: "border-danger/35 bg-danger-soft text-danger",
  neutral: "border-line bg-panel-raised text-ink-secondary",
};

export interface StatusBadgeProps {
  tone?: BadgeTone;
  children: ReactNode;
}

/** Compact status/category pill used consistently across screens. */
export function StatusBadge({ tone = "neutral", children }: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-4 tabular-nums ${toneClasses[tone]}`}
    >
      {children}
    </span>
  );
}
