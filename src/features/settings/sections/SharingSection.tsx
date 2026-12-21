"use client";

import {
  SettingsNotice,
  SettingsSection,
  SettingsSelect,
  SettingsToggle,
} from "../components";
import { useSettings } from "../useSettings";
import { getSettingsService } from "@/lib/settings/settings-service";

/**
 * Defaults that prefill the Share dialog when it opens. Users can still
 * override every value per share; changing defaults never alters existing
 * links or shares.
 */
export function SharingSection() {
  const settings = useSettings();
  const share = settings.shareDefaults;

  return (
    <SettingsSection
      id="sharing"
      title="Sharing Preferences"
      description="Prefills the Share dialog. Every value can still be overridden per share, and changing defaults does not alter existing links."
    >
      <SettingsSelect
        label="Default expiry"
        value={share.expiry}
        onChange={(value) => getSettingsService().set({ shareDefaults: { expiry: value as "24h" | "7d" | "30d" | "never" } })}
        options={[
          { value: "24h", label: "24 hours" },
          { value: "7d", label: "7 days" },
          { value: "30d", label: "30 days" },
          { value: "never", label: "No expiry" },
        ]}
      />
      <SettingsSelect
        label="Default recipient permission"
        value={share.permission}
        onChange={(value) =>
          getSettingsService().set({ shareDefaults: { permission: value as "viewer" | "commenter" | "editor" | "downloader" } })
        }
        options={[
          { value: "viewer", label: "Can view" },
          { value: "commenter", label: "Can comment" },
          { value: "editor", label: "Can edit" },
          { value: "downloader", label: "Can download" },
        ]}
      />
      <SettingsToggle
        label="Default to password-protected links"
        description="Opens the Share dialog with a share password required instead of a bare secret link."
        checked={share.requirePassword}
        onChange={(checked) => getSettingsService().set({ shareDefaults: { requirePassword: checked } })}
      />
      <SettingsToggle
        label="Add watermark by default"
        description="Visible recipient, access-time and classification watermark on shared snapshots."
        checked={share.watermark}
        onChange={(checked) => getSettingsService().set({ shareDefaults: { watermark: checked } })}
      />
      <SettingsToggle
        label="Restrict to listed recipients"
        description="Stored as a preference, but the current Share dialog asks for recipient emails directly; a dedicated restriction switch is not supported yet."
        checked={share.restrictEmails}
        disabled
        disabledReason="Not supported by the current Share dialog — this preference is stored but not applied."
      />
      <SettingsToggle
        label="Allow downloads by default"
        description="Stored as a preference, but downloads today are controlled by the recipient permission level."
        checked={share.allowDownloads}
        disabled
        disabledReason="Not supported by the current Share dialog — use the permission level instead."
      />
      <div className="px-4 py-3">
        <SettingsNotice tone="warning">
          Recipients can screenshot or copy shared content; nothing remote can prevent or erase
          that. Sharing also requires an unlocked vault and a configured Supabase backend.
        </SettingsNotice>
      </div>
    </SettingsSection>
  );
}
