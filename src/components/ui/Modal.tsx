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
      <button type="button" aria-label="Close dialog" className="absolute inset-0 cursor-default bg-black/60" onClick={onClose} />
      <section role="dialog" aria-modal="true" aria-labelledby={titleId} className={`relative z-10 w-full ${size === "lg" ? "max-w-2xl" : "max-w-md"} rounded-md border border-line bg-panel shadow-xl`}>
        <header className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 id={titleId} className="text-sm font-semibold text-ink">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close dialog" className="rounded-md p-2 text-ink-muted transition-colors hover:bg-panel-hover hover:text-ink">
            <X className="size-4" aria-hidden="true" />
          </button>
        </header>
        <div className="p-4">{children}</div>
      </section>
    </div>
  );
}
