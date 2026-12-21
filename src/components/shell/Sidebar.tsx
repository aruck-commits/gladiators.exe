import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import {
  FileText,
  LayoutDashboard,
  LockKeyhole,
  ScanLine,
  ScanSearch,
  Settings,
  Trash2,
  Users,
  X,
} from "lucide-react";

interface NavItem {
  label: string;
  href?: string;
  icon: LucideIcon;
  implemented?: boolean;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const navGroups: NavGroup[] = [
  {
    label: "Workspace",
    items: [
      { label: "Overview", href: "/", icon: LayoutDashboard, implemented: true },
      { label: "Documents", href: "/documents", icon: FileText, implemented: true },
    ],
  },
  {
    label: "Privacy",
    items: [
      { label: "Privacy Scan", href: "/privacy-scan", icon: ScanSearch, implemented: true },
      { label: "Scan & Digitize", href: "/scan-and-digitize", icon: ScanLine, implemented: true },
    ],
  },
  { label: "Sharing", items: [
    { label: "Shared by Me", href: "/sharing", icon: Users, implemented: true },
    { label: "Shared with Me", href: "/shared-with-me", icon: Users, implemented: true },
  ] },
  {
    label: "Storage",
    items: [
      { label: "Vault", href: "/vault", icon: LockKeyhole, implemented: true },
      { label: "Trash", href: "/trash", icon: Trash2, implemented: true },
    ],
  },
  { label: "Settings", items: [{ label: "Settings", icon: Settings }] },
];

export interface SidebarProps {
  activePath: string;
  className?: string;
  onClose?: () => void;
  closeControl?: boolean;
}

function isActive(href: string, activePath: string): boolean {
  return href === "/" ? activePath === "/" : activePath.startsWith(href);
}

export function Sidebar({ activePath, className = "", onClose, closeControl = false }: SidebarProps) {
  return (
    <aside className={`flex w-[210px] shrink-0 flex-col border-r border-line bg-sidebar-bg ${className}`} aria-label="Primary">
      <div className="flex h-[60px] items-center justify-between border-b border-line px-4">
        <Link href="/" className="flex items-center gap-2" aria-label="DPRIV overview">
          <span aria-hidden="true" className="flex size-6 items-center justify-center rounded bg-primary text-[12px] font-bold text-[#12171c]">D</span>
          <span className="text-[15px] font-semibold tracking-wide text-ink">DPRIV</span>
        </Link>
        {closeControl && onClose && (
          <button type="button" onClick={onClose} aria-label="Close navigation" className="rounded-md p-2 text-ink-muted transition-colors hover:bg-panel-hover hover:text-ink">
            <X className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-4" aria-label="Workspace">
        {navGroups.map((group) => (
          <section key={group.label} className="mb-5 last:mb-0">
            <h2 className="px-2 pb-2 text-[11px] font-medium uppercase tracking-[0.12em] text-ink-muted">{group.label}</h2>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                if (item.href && item.implemented) {
                  const active = isActive(item.href, activePath);
                  return (
                    <li key={item.label}>
                      <Link href={item.href} aria-current={active ? "page" : undefined} className={`flex min-h-10 items-center gap-2.5 rounded-md border-l-2 px-2.5 py-2 text-sm transition-colors ${active ? "border-primary bg-panel-raised font-medium text-ink" : "border-transparent text-ink-secondary hover:bg-panel-hover hover:text-ink"}`}>
                        <Icon className="size-4 shrink-0" aria-hidden="true" />
                        <span>{item.label}</span>
                      </Link>
                    </li>
                  );
                }
                return (
                  <li key={item.label}>
                    <button type="button" disabled aria-disabled="true" title="Not available in this milestone" className="flex min-h-10 w-full cursor-not-allowed items-center gap-2.5 rounded-md border-l-2 border-transparent px-2.5 py-2 text-sm text-ink-muted">
                      <Icon className="size-4 shrink-0" aria-hidden="true" />
                      <span>{item.label}</span>
                      <span className="ml-auto rounded border border-line-subtle px-1.5 py-px text-[10px] font-medium text-ink-muted">Later</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </nav>

      <div className="border-t border-line px-3 py-3">
        <div className="flex items-center gap-2.5 rounded-md px-2 py-2">
          <span className="flex size-8 items-center justify-center rounded-full border border-line bg-panel-raised text-xs font-semibold text-ink-secondary" aria-hidden="true">L</span>
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-ink">Local workspace</p>
            <p className="text-[11px] text-ink-muted">No account connected</p>
          </div>
        </div>
        <Link href="/login" className="mt-2 flex min-h-10 items-center justify-center rounded-md border border-line bg-panel-raised px-3 py-2 text-xs font-medium text-ink-secondary hover:bg-panel-hover hover:text-ink">Sign in for sharing</Link>
        <p className="px-2 pt-2 text-[11px] leading-4 text-ink-muted">Files stay on this device.</p>
      </div>
    </aside>
  );
}
