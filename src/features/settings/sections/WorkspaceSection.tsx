"use client";

import {
  SettingsInfoRow,
  SettingsNotice,
  SettingsSection,
  SettingsSelect,
} from "../components";
import { useSettings } from "../useSettings";
import { getSettingsService } from "@/lib/settings/settings-service";

/**
 * Workspace behaviour preferences. Only preferences that are actually read by
 * shipped code are exposed here; the Documents and Overview pages pick the
 * values up from getSettingsService().
 */
export function WorkspaceSection() {
  const settings = useSettings();

  return (
    <SettingsSection
      id="workspace"
      title="Workspace"
      description="Defaults for documents and navigation."
    >
      <SettingsSelect
        label="Default document view"
        description="Used by the Documents workspace when no explicit view is chosen."
        value={settings.documentsDefaultView}
        onChange={(value) => getSettingsService().set({ documentsDefaultView: value as "list" | "grid" })}
        options={[
          { value: "list", label: "List" },
          { value: "grid", label: "Grid" },
        ]}
      />
      <SettingsSelect
        label="Default landing page"
        description="Where the workspace opens for you."
        value={settings.defaultLandingPage}
        onChange={(value) => getSettingsService().set({ defaultLandingPage: value as "overview" | "documents" })}
        options={[
          { value: "overview", label: "Overview" },
          { value: "documents", label: "Documents" },
        ]}
      />
      <SettingsInfoRow
        label="Autosave"
        description="Read-only: the delay is fixed when the document service is created, so it cannot be changed at runtime."
        value="Edits save about 0.7 s after you stop typing. Changing this interval would require rebuilding the running service, so it is shown here as information only."
      />
      <SettingsInfoRow
        label="Keyboard shortcuts"
        description="Static list — nothing else is bound."
        value="No global keyboard shortcuts are registered yet. Escape closes dialogs and the mobile navigation drawer; that is the complete list."
      />
      <div className="px-4 py-3">
        <SettingsNotice tone="info">
          The default view and landing page take effect the next time those workspaces read your
          preferences (on reload or navigation).
        </SettingsNotice>
      </div>
    </SettingsSection>
  );
}
