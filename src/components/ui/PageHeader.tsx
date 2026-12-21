import type { ReactNode } from "react";

export interface PageHeaderProps {
  eyebrow?: string;
  title: string;
  description?: string;
  badge?: ReactNode;
  actions?: ReactNode;
  bordered?: boolean;
}

/** Consistent workspace page header matching the compact DPRIV layout system. */
export function PageHeader({
  eyebrow,
  title,
  description,
  badge,
  actions,
  bordered = true,
}: PageHeaderProps) {
  return (
    <header
      className={`flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between ${
        bordered ? "border-b border-line pb-4" : "pb-2"
      }`}
    >
      <div className="min-w-0">
        {eyebrow && (
          <p className="text-[12px] font-medium text-ink-muted">{eyebrow}</p>
        )}
        <div className="mt-0.5 flex flex-wrap items-center gap-2.5">
          <h1 className="text-[22px] font-semibold leading-7 tracking-[-0.015em] text-ink">
            {title}
          </h1>
          {badge}
        </div>
        {description && (
          <p className="mt-1 max-w-2xl text-[13px] leading-5 text-ink-secondary">
            {description}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {actions}
        </div>
      )}
    </header>
  );
}
