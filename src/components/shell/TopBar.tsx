import Link from "next/link";
import { ChevronRight, LockKeyhole, LockOpen, Menu } from "lucide-react";

export type TopBarVaultState = "unconfigured" | "locked" | "unlocked";

export interface TopBarProps {
  pathname: string;
  onMenuClick: () => void;
  vaultState?: TopBarVaultState;
}

function currentLabels(pathname: string): { section: string; current: string } {
  if (pathname.startsWith("/scan-and-digitize")) return { section: "Privacy", current: "Scan & Digitize" };
  if (pathname.startsWith("/privacy-scan")) return { section: "Privacy", current: "Privacy Scan" };
  if (pathname.startsWith("/documents/")) return { section: "Workspace", current: "Editor" };
  if (pathname.startsWith("/documents")) return { section: "Workspace", current: "Documents" };
  if (pathname.startsWith("/trash")) return { section: "Storage", current: "Trash" };
  if (pathname.startsWith("/vault")) return { section: "Storage", current: "Vault" };
  if (pathname.startsWith("/shared-with-me")) return { section: "Sharing", current: "Shared with Me" };
  if (pathname.startsWith("/sharing")) {
    return {
      section: "Sharing",
      current: pathname.startsWith("/sharing/activity") ? "Activity" : "Shared by Me",
    };
  }
  if (pathname.startsWith("/shared/")) return { section: "Sharing", current: "Shared document" };
  if (pathname.startsWith("/login")) return { section: "Sharing", current: "Account" };
  return { section: "Workspace", current: "Overview" };
}

export function TopBar({ pathname, onMenuClick, vaultState = "unconfigured" }: TopBarProps) {
  const labels = currentLabels(pathname);

  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line-subtle bg-app-bg/80 px-4 backdrop-blur-sm md:px-7">
      <button
        type="button"
        onClick={onMenuClick}
        aria-label="Open navigation menu"
        className="rounded-lg p-2 text-ink-secondary hover:bg-panel-hover hover:text-ink lg:hidden"
      >
        <Menu className="size-5" aria-hidden="true" />
      </button>

      <nav aria-label="Breadcrumb" className="min-w-0">
        <ol className="flex items-center gap-1.5 text-[13px]">
          <li className="text-ink-muted">{labels.section}</li>
          <li aria-hidden="true">
            <ChevronRight className="size-3.5 text-ink-muted/70" />
          </li>
          <li className="truncate font-medium text-ink" aria-current="page">
            {labels.current}
          </li>
        </ol>
      </nav>

      <div className="ml-auto flex items-center gap-2">
        {vaultState === "unlocked" && (
          <Link
            href="/vault"
            className="hidden items-center gap-1.5 rounded-lg border border-success/35 bg-success-soft px-2.5 py-1.5 text-[12px] font-medium text-success hover:border-success/60 md:inline-flex"
          >
            <LockOpen className="size-3.5" aria-hidden="true" />
            Vault unlocked
          </Link>
        )}
        {vaultState === "locked" && (
          <Link
            href="/vault"
            className="hidden items-center gap-1.5 rounded-lg border border-warning/35 bg-warning-soft px-2.5 py-1.5 text-[12px] font-medium text-warning hover:border-warning/60 md:inline-flex"
          >
            <LockKeyhole className="size-3.5" aria-hidden="true" />
            Vault locked
          </Link>
        )}
        <div className="hidden items-center gap-2 rounded-full border border-line bg-panel px-3 py-1.5 text-[12px] font-medium text-ink-secondary sm:inline-flex">
          <span className="relative flex size-2" aria-hidden="true">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-50 motion-reduce:hidden" />
            <span className="relative inline-flex size-2 rounded-full bg-success" />
          </span>
          Local device workspace
        </div>
      </div>
    </header>
  );
}
