import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import {
  FileText,
  LayoutDashboard,
  Lock,
  ScanLine,
  ScanSearch,
  Settings,
  Users,
  X,
} from "lucide-react";

interface NavItem {
  label: string;
  href?: string;
  later?: boolean;
  icon: LucideIcon;
}

/** Navigation structure from FRONTEND_ONE_SHOT_P0.md — only Overview and
 *  Privacy Scan are real P0 destinations; the rest are visibly disabled. */
const navItems: NavItem[] = [
  { label: "Overview", href: "/", icon: LayoutDashboard },
  { label: "Documents", later: true, icon: FileText },
  { label: "Privacy Scan", href: "/privacy-scan", icon: ScanSearch },
  { label: "Scan & Digitize", later: true, icon: ScanLine },
  { label: "Shared", later: true, icon: Users },
  { label: "Vault", later: true, icon: Lock },
  { label: "Settings", later: true, icon: Settings },
];

export interface SidebarProps {
  activePath: string;
  className?: string;
  /** Rendered only in the mobile drawer. */
  onClose?: () => void;
  closeControl?: boolean;
}

export function Sidebar({
  activePath,
  className = "",
  onClose,
  closeControl = false,
}: SidebarProps) {
  return (
    <aside
      className={`flex w-[210px] shrink-0 flex-col border-r border-line bg-sidebar-bg ${className}`}
      aria-label="Primary"
    >
      <div className="flex h-[60px] items-center justify-between border-b border-line px-4">
        <Link href="/" className="flex items-center gap-2" aria-label="DPRIV overview">
          <span
            aria-hidden="true"
            className="flex size-6 items-center justify-center rounded bg-primary text-[12px] font-bold text-[#12171c]"
          >
            D
          </span>
          <span className="text-[15px] font-semibold tracking-wide text-ink">
            DPRIV
          </span>
        </Link>
        {closeControl && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
            className="rounded p-1 text-ink-muted transition-colors hover:bg-panel-hover hover:text-ink"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-4" aria-label="Workspace">
        <p className="px-2 pb-2 text-[11px] font-medium uppercase tracking-wide text-ink-muted">
          Workspace
        </p>
        <ul className="space-y-0.5">
          {navItems.map((item) => {
            const icon = <item.icon className="size-4 shrink-0" aria-hidden="true" />;
            if (item.href) {
              const active =
                item.href === "/"
                  ? activePath === "/"
                  : activePath.startsWith(item.href);
              return (
                <li key={item.label}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm transition-colors ${
                      active
                        ? "border-l-2 border-primary bg-panel-raised font-medium text-ink"
                        : "border-l-2 border-transparent text-ink-secondary hover:bg-panel-hover hover:text-ink"
                    }`}
                  >
                    {icon}
                    {item.label}
                  </Link>
                </li>
              );
            }
            return (
              <li key={item.label}>
                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  title="Planned for a later phase — not available in P0"
                  className="flex w-full cursor-not-allowed items-center gap-2.5 rounded-md border-l-2 border-transparent px-2.5 py-1.5 text-sm text-ink-muted"
                >
                  {icon}
                  <span>{item.label}</span>
                  <span className="ml-auto rounded border border-line-subtle px-1.5 py-px text-[10px] font-medium text-ink-muted">
                    Later
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="border-t border-line px-4 py-3 text-[11px] leading-4 text-ink-muted">
        P0 — local text redaction.
        <br />
        Nothing leaves your browser.
      </div>
    </aside>
  );
}
