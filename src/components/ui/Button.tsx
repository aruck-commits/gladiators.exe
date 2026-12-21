import type { ButtonHTMLAttributes, ReactNode } from "react";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger-ghost";

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "bg-primary text-[#12171c] hover:bg-primary-hover border border-transparent font-semibold shadow-sm shadow-black/25",
  secondary:
    "bg-panel-raised text-ink border border-line hover:bg-panel-hover",
  ghost: "bg-transparent text-ink-secondary border border-transparent hover:bg-panel-hover hover:text-ink",
  "danger-ghost":
    "bg-transparent text-danger border border-transparent hover:bg-danger-soft",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  leadingIcon?: ReactNode;
}

export function Button({
  variant = "secondary",
  leadingIcon,
  className = "",
  children,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-sm leading-5 disabled:cursor-not-allowed disabled:opacity-50 ${variantClasses[variant]} ${className}`}
      {...props}
    >
      {leadingIcon}
      {children}
    </button>
  );
}
