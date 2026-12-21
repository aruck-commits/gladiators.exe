"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { InlineNotice } from "@/components/ui/InlineNotice";
import { getDocumentService, getDocumentErrorMessage } from "@/features/documents/documentService";
import { vaultService } from "@/lib/vault";
import {
  SettingsAction,
  SettingsNotice,
  SettingsSection,
  SettingsStatus,
} from "../components";

function formatBytes(bytes: number | undefined): string {
  if (bytes === undefined || bytes === null || !Number.isFinite(bytes)) return "Unavailable";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Real browser storage facts only. Nothing is estimated beyond what
 * navigator.storage actually reports, and counts come from the real document
 * service (honouring the vault lock).
 */
export function StorageSection() {
  const router = useRouter();
  const [estimate, setEstimate] = useState<StorageEstimate | null | "unsupported">(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [persistSupported, setPersistSupported] = useState<boolean>(true);
  const [activeCount, setActiveCount] = useState<number | null>(null);
  const [trashedCount, setTrashedCount] = useState<number | null>(null);
  const [countError, setCountError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    // Yield first so the mount effect never sets state synchronously.
    await Promise.resolve();
    setNotice(null);
    if (typeof navigator === "undefined" || !navigator.storage?.estimate) {
      setEstimate("unsupported");
    } else {
      setEstimate(await vaultService.estimateStorage().catch(() => null));
    }
    if (typeof navigator === "undefined" || !navigator.storage?.persisted) {
      setPersistSupported(false);
      setPersisted(null);
    } else {
      setPersistSupported(true);
      setPersisted(await navigator.storage.persisted().catch(() => null));
    }
    try {
      const documents = await getDocumentService().listDocuments({ includeDeleted: true });
      setActiveCount(documents.filter((document) => !document.deletedAt).length);
      setTrashedCount(documents.filter((document) => document.deletedAt).length);
      setCountError(null);
    } catch (error) {
      setActiveCount(null);
      setTrashedCount(null);
      setCountError(getDocumentErrorMessage(error, "The document count is unavailable right now."));
    }
  }, []);

  useEffect(() => {
    // Defer so the effect never sets state synchronously during mount.
    const timer = window.setTimeout(() => void refresh(), 0);
    return () => window.clearTimeout(timer);
  }, [refresh]);

  const requestPersistence = () =>
    void (async () => {
      setNotice(null);
      try {
        const granted = await vaultService.requestPersistentStorage();
        setNotice(
          granted
            ? "Persistent storage granted. The browser will try to keep your documents and vault across sessions."
            : "The browser did not grant persistent storage (or the API is unavailable). Data may still be evicted under storage pressure."
        );
        try {
          setPersisted(await navigator.storage.persisted());
        } catch {
          setPersisted(null);
        }
      } catch {
        setNotice("Persistent storage could not be requested in this browser.");
      }
    })();

  const usageValue =
    estimate === "unsupported"
      ? "Storage API not available in this browser"
      : estimate?.usage !== undefined && estimate?.quota !== undefined
        ? `${formatBytes(estimate.usage)} used of ~${formatBytes(estimate.quota)} quota`
        : "The browser did not report usage";

  return (
    <SettingsSection
      id="storage"
      title="Storage & Backup"
      description="Live facts about this browser's storage. No estimated or invented percentages."
    >
      <SettingsStatus
        items={[
          { label: "Storage usage", value: usageValue, tone: estimate === "unsupported" ? ("muted" as const) : undefined },
          {
            label: "Persistent storage",
            value: !persistSupported ? "Not supported" : persisted === null ? "Unknown" : persisted ? "Granted" : "Not granted",
            tone: persisted ? ("success" as const) : ("warning" as const),
          },
          {
            label: "Documents (active)",
            value: activeCount === null ? "—" : String(activeCount),
          },
          {
            label: "Documents (trash)",
            value: trashedCount === null ? "—" : String(trashedCount),
          },
        ]}
      />
      {countError && (
        <div className="px-4 py-3">
          <InlineNotice tone="warning">{countError}</InlineNotice>
        </div>
      )}
      <SettingsAction label="Refresh" description="Re-read storage facts and document counts." actionLabel="Refresh" onAction={() => void refresh()} />
      <SettingsAction
        label="Request persistent storage"
        description="Asks the browser not to evict local documents and vault data under pressure."
        actionLabel="Request persistence"
        onAction={requestPersistence}
        disabled={!persistSupported}
        disabledReason="This browser does not expose navigator.storage.persist()."
      />
      <SettingsAction
        label="Encrypted backup"
        description="Export or restore an encrypted .dpriv backup. Restoring replaces local data, so it lives on the Vault page with its full confirmation flow."
        actionLabel="Open Vault page"
        onAction={() => router.push("/vault")}
      />
      <div className="px-4 py-3">
        <SettingsNotice tone="warning">
          Clearing this site&apos;s data in the browser (or using private/incognito windows) erases local
          documents, vault metadata and encrypted state. A vault alone is not a backup — keep an
          exported encrypted backup plus your vault password or recovery key. Browser zeroization
          and deletion cannot be fully guaranteed.
        </SettingsNotice>
      </div>
      {notice && (
        <div className="px-4 py-3">
          <InlineNotice tone="info" role="status">
            {notice}
          </InlineNotice>
        </div>
      )}
    </SettingsSection>
  );
}
