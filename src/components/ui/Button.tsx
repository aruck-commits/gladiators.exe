import type { ButtonHTMLAttributes, ReactNode } from "react";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger-ghost";
type ButtonSize = "md" | "sm";

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "border border-primary bg-primary text-white font-semibold shadow-[0_1px_2px_rgba(16,31,71,0.25)] hover:border-primary-hover hover:bg-primary-hover active:translate-y-px",
  secondary:
    "border border-line bg-panel text-ink font-medium shadow-[0_1px_2px_rgba(52,36,12,0.06)] hover:border-line-strong hover:bg-panel-raised active:translate-y-px",
  ghost:
    "border border-transparent bg-transparent text-ink-secondary font-medium hover:bg-panel-hover/70 hover:text-ink",
  "danger-ghost":
    "border border-transparent bg-transparent text-danger font-medium hover:bg-danger-soft hover:border-danger/30",
};

const sizeClasses: Record<ButtonSize, string> = {
  md: "min-h-10 px-3.5 py-2 text-[13px]",
  sm: "min-h-9 px-3 py-1.5 text-xs",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  leadingIcon?: ReactNode;
}

export function Button({
  variant = "secondary",
  size = "md",
  leadingIcon,
  className = "",
  children,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 rounded-lg leading-5 disabled:cursor-not-allowed disabled:opacity-45 disabled:active:translate-y-0 ${sizeClasses[size]} ${variantClasses[variant]} ${className}`}
      {...props}
    >
      {leadingIcon}
      {children}
    </button>
  );
}
