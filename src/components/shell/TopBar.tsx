import { ChevronRight, Menu, ShieldCheck } from "lucide-react";

export interface TopBarProps {
  pathname: string;
  onMenuClick: () => void;
}

function currentLabel(pathname: string): string {
  if (pathname.startsWith("/privacy-scan")) return "Privacy Scan";
  return "Overview";
}

export function TopBar({ pathname, onMenuClick }: TopBarProps) {
  const current = currentLabel(pathname);
  return (
    <header className="flex h-[60px] shrink-0 items-center gap-3 border-b border-line bg-app-bg px-4 md:px-6">
      <button
        type="button"
        onClick={onMenuClick}
        aria-label="Open navigation menu"
        className="rounded-md p-1.5 text-ink-secondary transition-colors hover:bg-panel-hover hover:text-ink lg:hidden"
      >
        <Menu className="size-5" aria-hidden="true" />
      </button>

      <nav aria-label="Breadcrumb">
        <ol className="flex items-center gap-1.5 text-sm">
          <li className="text-ink-muted">Workspace</li>
          <li aria-hidden="true">
            <ChevronRight className="size-3.5 text-ink-muted" />
          </li>
          <li className="font-medium text-ink" aria-current="page">
            {current}
          </li>
        </ol>
      </nav>

      <div className="ml-auto flex items-center gap-2">
        <span className="hidden items-center gap-1.5 rounded-full border border-line bg-panel px-2.5 py-1 text-xs text-ink-secondary sm:inline-flex">
          <ShieldCheck className="size-3.5 text-success" aria-hidden="true" />
          Processed locally in your browser
        </span>
      </div>
    </header>
  );
}
