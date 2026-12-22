"use client";

import type { ReactNode } from "react";
import { InlineNotice, type NoticeTone } from "@/components/ui/InlineNotice";
import type { ButtonProps } from "@/components/ui/Button";
import { Button } from "@/components/ui/Button";

/**
 * Compact settings primitives. Rows are slim, separated by subtle dividers â€”
 * these are control rows, not marketing cards.
 */

const controlClass =
  "h-9 min-w-0 rounded-lg border border-line bg-sidebar-bg px-2.5 text-[13px] text-ink hover:border-line-strong disabled:cursor-not-allowed disabled:opacity-45";

export function SettingsSection({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section id={`settings-${id}`} aria-labelledby={`settings-${id}-heading`}>
      <h2 id={`settings-${id}-heading`} className="text-[15px] font-semibold tracking-[-0.01em] text-ink">
        {title}
      </h2>
      {description && <p className="mt-1 max-w-2xl text-[12.5px] leading-5 text-ink-muted break-words">{description}</p>}
      <div className="mt-3 rounded-xl border border-line bg-panel">
        <dl className="divide-y divide-line-subtle">{children}</dl>
      </div>
    </section>
  );
}

export function SettingsRow({
  label,
  description,
  htmlFor,
  children,
}: {
  label: string;
  description?: string;
  htmlFor?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0 sm:max-w-md">
        <dt className="text-[13px] font-medium text-ink">
          {htmlFor ? <label htmlFor={htmlFor}>{label}</label> : label}
        </dt>
        {description && <dd className="mt-0.5 text-[12px] leading-5 text-ink-muted break-words">{description}</dd>}
      </div>
      {/* flex-1 keeps controls right-aligned while letting long read-only values wrap in place. */}
      <dd className="flex min-h-9 min-w-0 items-center gap-2 sm:flex-1 sm:justify-end">{children}</dd>
    </div>
  );
}

export interface SettingsSelectProps {
  label: string;
  description?: string;
  value: string;
  onChange: (value: string) => void;
  options: ReadonlyArray<{ value: string; label: string }>;
  id?: string;
  disabled?: boolean;
  disabledReason?: string;
}

export function SettingsSelect({
  label,
  description,
  value,
  onChange,
  options,
  id,
  disabled = false,
  disabledReason,
}: SettingsSelectProps) {
  const selectId = id ?? `setting-${label.toLowerCase().replace(/[^a-z0-9]+/gu, "-")}`;
  return (
    <SettingsRow label={label} description={disabled && disabledReason ? `${description ?? ""}${description ? " " : ""}${disabledReason}` : description} htmlFor={selectId}>
      <select
        id={selectId}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className={`${controlClass} w-full sm:w-52`}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </SettingsRow>
  );
}

export function SettingsToggle({
  label,
  description,
  checked,
  onChange,
  disabled = false,
  disabledReason,
}: {
  label: string;
  description?: string;
  checked: boolean;
  /** Optional so honestly-unsupported toggles can render disabled with a reason. */
  onChange?: (checked: boolean) => void;
  disabled?: boolean;
  disabledReason?: string;
}) {
  const inputId = `setting-${label.toLowerCase().replace(/[^a-z0-9]+/gu, "-")}`;
  return (
    <SettingsRow label={label} description={disabled && disabledReason ? `${description ?? ""}${description ? " " : ""}${disabledReason}` : description} htmlFor={inputId}>
      <input
        id={inputId}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange?.(event.target.checked)}
        className="size-4 accent-primary"
      />
    </SettingsRow>
  );
}

export interface SettingsActionProps {
  label: string;
  description?: string;
  actionLabel: string;
  onAction: () => void;
  variant?: ButtonProps["variant"];
  disabled?: boolean;
  disabledReason?: string;
}

export function SettingsAction({
  label,
  description,
  actionLabel,
  onAction,
  variant = "secondary",
  disabled = false,
  disabledReason,
}: SettingsActionProps) {
  const buttonId = `setting-action-${label.toLowerCase().replace(/[^a-z0-9]+/gu, "-")}`;
  return (
    <SettingsRow label={label} description={disabled && disabledReason ? `${description ?? ""}${description ? " " : ""}${disabledReason}` : description}>
      <Button
        id={buttonId}
        variant={variant}
        size="sm"
        onClick={onAction}
        disabled={disabled}
        aria-describedby={disabled && disabledReason ? `${buttonId}-reason` : undefined}
      >
        {actionLabel}
      </Button>
    </SettingsRow>
  );
}

export function SettingsStatus({
  items,
}: {
  items: ReadonlyArray<{ label: string; value: string; tone?: "success" | "warning" | "danger" | "muted" }>;
}) {
  const toneClass: Record<string, string> = {
    success: "text-success",
    warning: "text-warning",
    danger: "text-danger",
    muted: "text-ink-muted",
  };
  return (
    <div className="px-4 py-3">
      <dl className="grid gap-x-8 gap-y-2 text-[12.5px] sm:grid-cols-2">
        {items.map((item) => (
          <div key={item.label} className="flex items-baseline justify-between gap-3 sm:justify-start">
            <dt className="shrink-0 text-ink-muted">{item.label}</dt>
            <dd className={`min-w-0 break-words font-medium ${item.tone ? toneClass[item.tone] : "text-ink"}`}>
              {item.value}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Read-only informational rows (autosave info, unsupported features). */
export function SettingsInfoRow({
  label,
  description,
  value,
}: {
  label: string;
  description?: string;
  value: string;
}) {
  return (
    <SettingsRow label={label} description={description}>
      <span className="min-w-0 text-right text-[12.5px] leading-5 text-ink-secondary break-words">{value}</span>
    </SettingsRow>
  );
}

export function SettingsNotice({ tone = "info", children }: { tone?: NoticeTone; children: ReactNode }) {
  return <InlineNotice tone={tone}>{children}</InlineNotice>;
}

export function SettingsTextField({
  label,
  description,
  value,
  onChange,
  maxLength,
  placeholder,
  id,
}: {
  label: string;
  description?: string;
  value: string;
  onChange: (value: string) => void;
  maxLength?: number;
  placeholder?: string;
  id?: string;
}) {
  const inputId = id ?? `setting-${label.toLowerCase().replace(/[^a-z0-9]+/gu, "-")}`;
  return (
    <SettingsRow label={label} description={description} htmlFor={inputId}>
      <input
        id={inputId}
        type="text"
        value={value}
        maxLength={maxLength}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className={`${controlClass} w-full sm:w-64`}
      />
    </SettingsRow>
  );
}
