import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { AccountPanel } from "@/components/shell/AccountPanel";
import { BrandMark } from "@/components/ui/FolderGlyph";
import {
  EyeOff,
  FileText,
  Inbox,
  LayoutDashboard,
  LockKeyhole,
  ScanLine,
  ScanSearch,
  Settings,
  Share2,
  Trash2,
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
      { label: "Overview", href: "/overview", icon: LayoutDashboard, implemented: true },
      { label: "Documents", href: "/documents", icon: FileText, implemented: true },
    ],
  },
  {
    label: "Privacy",
    items: [
      { label: "Privacy Scan", href: "/privacy-scan", icon: ScanSearch, implemented: true },
      { label: "Scan & Digitize", href: "/scan-and-digitize", icon: ScanLine, implemented: true },
      { label: "PDF Image Redact", href: "/redact-pdf", icon: EyeOff, implemented: true },
    ],
  },
  {
    label: "Sharing",
    items: [
      { label: "Shared by Me", href: "/sharing", icon: Share2, implemented: true },
      { label: "Shared with Me", href: "/shared-with-me", icon: Inbox, implemented: true },
    ],
  },
  {
    label: "Storage",
    items: [
      { label: "Vault", href: "/vault", icon: LockKeyhole, implemented: true },
      { label: "Trash", href: "/trash", icon: Trash2, implemented: true },
    ],
  },
  { label: "System", items: [{ label: "Settings", href: "/settings", icon: Settings, implemented: true }] },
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
    <aside
      className={`flex h-full w-[224px] shrink-0 flex-col border-r border-line bg-sidebar-bg ${className}`}
      aria-label="Primary"
    >
      <div className="flex h-16 items-center justify-between border-b border-line-subtle px-4">
        <Link
          href="/"
          className="flex min-h-10 items-center gap-2.5 rounded-lg px-1 hover:opacity-90"
          aria-label="DPRIV overview"
        >
          <BrandMark className="size-8 shrink-0" />
          <div className="flex flex-col leading-none">
            <span className="text-[15px] font-semibold tracking-[-0.01em] text-ink">DPRIV</span>
            <span className="mt-1 text-[10px] font-medium tracking-[0.02em] text-ink-muted">Privacy workspace</span>
          </div>
        </Link>
        {closeControl && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
            className="rounded-lg p-2 text-ink-muted hover:bg-panel-hover hover:text-ink"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Workspace">
        {navGroups.map((group) => (
          <section key={group.label} className="mb-5 last:mb-0">
            <h2 className="px-2.5 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
              {group.label}
            </h2>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                if (item.href && item.implemented) {
                  const active = isActive(item.href, activePath);
                  return (
                    <li key={item.label}>
                      <Link
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        className={`relative flex min-h-9 items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] ${
                          active
                            ? "bg-primary-soft font-semibold text-ink shadow-[inset_0_0_0_1px_rgba(74,74,255,0.28)]"
                            : "font-medium text-ink-secondary hover:bg-panel-hover/70 hover:text-ink"
                        }`}
                      >
                        {active && (
                          <span
                            aria-hidden="true"
                            className="absolute left-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-r-full bg-accent"
                          />
                        )}
                        <Icon
                          className={`size-4 shrink-0 ${active ? "text-primary" : "text-ink-muted"}`}
                          aria-hidden="true"
                        />
                        <span className="truncate">{item.label}</span>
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
                      title="Not available in this milestone"
                      className="flex min-h-9 w-full cursor-not-allowed items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] text-ink-muted/80"
                    >
                      <Icon className="size-4 shrink-0 opacity-75" aria-hidden="true" />
                      <span>{item.label}</span>
                      <span className="ml-auto rounded border border-line-subtle bg-panel/70 px-1.5 py-0.5 text-[10px] font-medium leading-none text-ink-muted">
                        Later
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </nav>

      <div className="border-t border-line-subtle p-2.5">
        <AccountPanel />
      </div>
    </aside>
  );
}
