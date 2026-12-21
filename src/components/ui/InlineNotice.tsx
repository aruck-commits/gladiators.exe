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
    classes: "border-info/40 bg-primary-soft text-ink-secondary",
    icon: <Info className="size-4 shrink-0 text-info" aria-hidden="true" />,
  },
  success: {
    classes: "border-success/40 bg-success-soft text-ink-secondary",
    icon: (
      <CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden="true" />
    ),
  },
  warning: {
    classes: "border-warning/40 bg-warning-soft text-ink-secondary",
    icon: (
      <AlertTriangle className="size-4 shrink-0 text-warning" aria-hidden="true" />
    ),
  },
  danger: {
    classes: "border-danger/40 bg-danger-soft text-ink-secondary",
    icon: <XCircle className="size-4 shrink-0 text-danger" aria-hidden="true" />,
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
      className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-sm ${classes}`}
    >
      {icon}
      <div className="min-w-0">{children}</div>
    </div>
  );
}
