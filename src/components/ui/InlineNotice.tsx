import type { ReactNode } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  XCircle,
} from "lucide-react";

export type NoticeTone = "info" | "success" | "warning" | "danger";

const tones: Record<
  NoticeTone,
  { classes: string; icon: ReactNode }
> = {
  info: {
    classes: "border-info/35 bg-primary-soft/85 text-ink-secondary",
    icon: <Info className="mt-0.5 size-4 shrink-0 text-info" aria-hidden="true" />,
  },
  success: {
    classes: "border-success/35 bg-success-soft/90 text-ink-secondary",
    icon: (
      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
    ),
  },
  warning: {
    classes: "border-warning/35 bg-warning-soft/90 text-ink-secondary",
    icon: (
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
    ),
  },
  danger: {
    classes: "border-danger/35 bg-danger-soft/90 text-ink-secondary",
    icon: <XCircle className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" />,
  },
};

export interface InlineNoticeProps {
  tone?: NoticeTone;
  /** Use role="alert" for errors that must interrupt; role="status" for confirmations. */
  role?: "alert" | "status" | "note";
  children: ReactNode;
}

export function InlineNotice({
  tone = "info",
  role = "note",
  children,
}: InlineNoticeProps) {
  const { classes, icon } = tones[tone];
  return (
    <div
      role={role === "note" ? undefined : role}
      className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-[13px] leading-5 ${classes}`}
    >
      {icon}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
