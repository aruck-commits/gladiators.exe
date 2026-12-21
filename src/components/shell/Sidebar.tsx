import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { AccountPanel } from "@/components/shell/AccountPanel";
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
    <aside className={`flex w-[216px] shrink-0 flex-col border-r border-line bg-sidebar-bg ${className}`} aria-label="Primary">
      <div className="flex h-14 items-center justify-between px-3.5">
        <Link href="/" className="flex min-h-10 items-center gap-2 rounded-md px-1" aria-label="DPRIV overview">
          <span aria-hidden="true" className="flex size-6 items-center justify-center rounded-md bg-primary text-[12px] font-semibold text-[#12171c]">D</span>
          <span className="text-[14px] font-semibold text-ink">DPRIV</span>
        </Link>
        {closeControl && onClose && (
          <button type="button" onClick={onClose} aria-label="Close navigation" className="rounded-md p-2 text-ink-muted transition-colors hover:bg-panel-hover hover:text-ink">
            <X className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 pb-4" aria-label="Workspace">
        {navGroups.map((group) => (
          <section key={group.label} className="mb-4 last:mb-0">
            <h2 className="px-2.5 pb-1.5 text-[12px] font-medium text-ink-muted">{group.label}</h2>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                if (item.href && item.implemented) {
                  const active = isActive(item.href, activePath);
                  return (
                    <li key={item.label}>
                      <Link href={item.href} aria-current={active ? "page" : undefined} className={`flex min-h-10 items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] ${active ? "bg-primary-soft font-medium text-ink" : "text-ink-secondary hover:bg-panel-hover hover:text-ink"}`}>
                        <Icon className={`size-4 shrink-0 ${active ? "text-primary" : ""}`} aria-hidden="true" />
                        <span>{item.label}</span>
                      </Link>
                    </li>
                  );
                }
                return (
                  <li key={item.label}>
                    <button type="button" disabled aria-disabled="true" title="Not available in this milestone" className="flex min-h-10 w-full cursor-not-allowed items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] text-ink-muted">
                      <Icon className="size-4 shrink-0" aria-hidden="true" />
                      <span>{item.label}</span>
                      <span className="ml-auto text-[11px] text-ink-muted">Later</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </nav>

      <div className="border-t border-line px-3 py-3">
        <AccountPanel />
      </div>
    </aside>
  );
}
