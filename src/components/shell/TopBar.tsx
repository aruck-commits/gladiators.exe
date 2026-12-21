import { ChevronRight, Menu, ShieldCheck } from "lucide-react";

export interface TopBarProps {
  pathname: string;
  onMenuClick: () => void;
}

function currentLabels(pathname: string): { section: string; current: string } {
  if (pathname.startsWith("/scan-and-digitize")) return { section: "Privacy", current: "Scan & Digitize" };
  if (pathname.startsWith("/privacy-scan")) return { section: "Privacy", current: "Privacy Scan" };
  if (pathname.startsWith("/documents")) return { section: "Workspace", current: "Documents" };
  if (pathname.startsWith("/trash")) return { section: "Storage", current: "Trash" };
  if (pathname.startsWith("/vault")) return { section: "Storage", current: "Vault" };
  if (pathname.startsWith("/shared-with-me")) return { section: "Sharing", current: "Shared with Me" };
  if (pathname.startsWith("/sharing")) return { section: "Sharing", current: pathname.startsWith("/sharing/activity") ? "Activity" : "Shared by Me" };
  if (pathname.startsWith("/shared/")) return { section: "Sharing", current: "Shared document" };
  if (pathname.startsWith("/login")) return { section: "Sharing", current: "Account" };
  return { section: "Workspace", current: "Overview" };
}

export function TopBar({ pathname, onMenuClick }: TopBarProps) {
  const labels = currentLabels(pathname);
  return (
    <header className="flex h-[60px] shrink-0 items-center gap-3 border-b border-line bg-app-bg px-4 md:px-6">
      <button type="button" onClick={onMenuClick} aria-label="Open navigation menu" className="rounded-md p-2 text-ink-secondary transition-colors hover:bg-panel-hover hover:text-ink lg:hidden">
        <Menu className="size-5" aria-hidden="true" />
      </button>
      <nav aria-label="Breadcrumb">
        <ol className="flex items-center gap-1.5 text-sm">
          <li className="text-ink-muted">{labels.section}</li>
          <li aria-hidden="true"><ChevronRight className="size-3.5 text-ink-muted" /></li>
          <li className="font-medium text-ink" aria-current="page">{labels.current}</li>
        </ol>
      </nav>
      <div className="ml-auto hidden items-center gap-1.5 rounded-full border border-line bg-panel px-2.5 py-1 text-xs text-ink-secondary sm:inline-flex">
        <ShieldCheck className="size-3.5 text-success" aria-hidden="true" />
        Local device workspace
      </div>
    </header>
  );
}
