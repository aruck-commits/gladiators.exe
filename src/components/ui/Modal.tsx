"use client";

import { useEffect, useId, type ReactNode } from "react";
import { X } from "lucide-react";

export function Modal({
  open,
  title,
  onClose,
  children,
  size = "md",
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  size?: "md" | "lg";
}) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose, open]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="presentation">
      <button type="button" aria-label="Dismiss dialog" className="absolute inset-0 cursor-default bg-black/70" onClick={onClose} />
      <section role="dialog" aria-modal="true" aria-labelledby={titleId} className={`dialog-in relative z-10 w-full ${size === "lg" ? "max-w-lg" : "max-w-md"} rounded-xl border border-line bg-panel shadow-xl`}>
        <header className="flex items-start justify-between gap-3 px-5 pb-2 pt-4">
          <h2 id={titleId} className="text-[15px] font-semibold text-ink">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close dialog" className="rounded-md p-2 text-ink-muted transition-colors hover:bg-panel-hover hover:text-ink">
            <X className="size-4" aria-hidden="true" />
          </button>
        </header>
        <div className="px-5 pb-5">{children}</div>
      </section>
    </div>
  );
}
