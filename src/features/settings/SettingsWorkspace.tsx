"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";
import { AccountSection } from "./sections/AccountSection";
import { AppearanceSection } from "./sections/AppearanceSection";
import { WorkspaceSection } from "./sections/WorkspaceSection";
import { PrivacySection } from "./sections/PrivacySection";
import { VaultSection } from "./sections/VaultSection";
import { StorageSection } from "./sections/StorageSection";
import { SharingSection } from "./sections/SharingSection";
import { AboutSection } from "./sections/AboutSection";

export type SettingsSectionId =
  | "account"
  | "appearance"
  | "workspace"
  | "privacy"
  | "vault"
  | "storage"
  | "sharing"
  | "about";

export const SETTINGS_SECTIONS: ReadonlyArray<{ id: SettingsSectionId; label: string }> = [
  { id: "account", label: "Account" },
  { id: "appearance", label: "Appearance" },
  { id: "workspace", label: "Workspace" },
  { id: "privacy", label: "Privacy" },
  { id: "vault", label: "Vault & Security" },
  { id: "storage", label: "Storage & Backup" },
  { id: "sharing", label: "Sharing Preferences" },
  { id: "about", label: "About DPRIV" },
];

const SECTION_MAP: Record<SettingsSectionId, () => React.ReactElement> = {
  account: AccountSection,
  appearance: AppearanceSection,
  workspace: WorkspaceSection,
  privacy: PrivacySection,
  vault: VaultSection,
  storage: StorageSection,
  sharing: SharingSection,
  about: AboutSection,
};

export function isSettingsSectionId(value: string | null): value is SettingsSectionId {
  return SETTINGS_SECTIONS.some((section) => section.id === value);
}

function NavItem({ id, label, active }: { id: SettingsSectionId; label: string; active: boolean }) {
  return (
    <Link
      href={`/settings?section=${id}`}
      scroll={false}
      aria-current={active ? "location" : undefined}
      className={`flex min-h-9 items-center rounded-lg px-2.5 text-[13px] ${
        active
          ? "bg-primary-soft font-semibold text-ink shadow-[inset_0_0_0_1px_rgba(74,74,255,0.28)]"
          : "font-medium text-ink-secondary hover:bg-panel-hover/70 hover:text-ink"
      }`}
    >
      {label}
    </Link>
  );
}

/**
 * Settings control centre. Sections are driven by the ?section= query param so
 * any section is directly linkable (default: account).
 */
export function SettingsWorkspace() {
  const searchParams = useSearchParams();
  const requested = searchParams.get("section");
  const activeId: SettingsSectionId = isSettingsSectionId(requested) ? requested : "account";
  const ActiveSection = SECTION_MAP[activeId];

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        eyebrow="System"
        title="Settings"
        description="Workspace preferences, privacy facts and security controls. Everything here is real — controls that cannot change behaviour yet are marked unsupported instead of faked."
      />

      <div className="mt-4 flex flex-col gap-5 lg:flex-row lg:items-start lg:gap-7">
        {/* Mobile: horizontal scrollable pill nav */}
        <nav
          aria-label="Settings sections"
          className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 lg:hidden"
        >
          {SETTINGS_SECTIONS.map((section) => (
            <Link
              key={section.id}
              href={`/settings?section=${section.id}`}
              scroll={false}
              aria-current={section.id === activeId ? "location" : undefined}
              className={`flex min-h-8 shrink-0 items-center whitespace-nowrap rounded-full border px-3 text-[12px] ${
                section.id === activeId
                  ? "border-primary/40 bg-primary-soft font-semibold text-ink"
                  : "border-line bg-panel text-ink-secondary hover:bg-panel-hover hover:text-ink"
              }`}
            >
              {section.label}
            </Link>
          ))}
        </nav>

        {/* Desktop: vertical section nav */}
        <nav aria-label="Settings sections" className="hidden w-48 shrink-0 lg:block">
          <ul className="sticky top-2 space-y-0.5">
            {SETTINGS_SECTIONS.map((section) => (
              <li key={section.id}>
                <NavItem id={section.id} label={section.label} active={section.id === activeId} />
              </li>
            ))}
          </ul>
        </nav>

        <div className="min-w-0 flex-1 space-y-6">
          <ActiveSection key={activeId} />
        </div>
      </div>
    </div>
  );
}
