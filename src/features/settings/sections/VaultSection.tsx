"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, KeyRound, LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { InlineNotice } from "@/components/ui/InlineNotice";
import { useVaultSnapshot } from "@/features/vault/useVaultSnapshot";
import { vaultRuntime, vaultService } from "@/lib/vault";
import { getSettingsService } from "@/lib/settings/settings-service";
import {
  SettingsAction,
  SettingsNotice,
  SettingsSection,
  SettingsSelect,
  SettingsStatus,
} from "../components";
import { useSettings } from "../useSettings";

function errorMessage(error: unknown, fallback: string): string {
  if (error && typeof error === "object" && "message" in error && typeof error.message === "string") {
    return error.message;
  }
  return fallback;
}

/**
 * Real vault status and controls. Change password / recovery rotation reuse
 * the vault service directly; encrypted backup export/restore live on the
 * Vault page because restore replaces local data and needs its full
 * confirmation flow. No password or key is ever displayed here.
 */
export function VaultSection() {
  const snapshot = useVaultSnapshot();
  const settings = useSettings();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showPasswordChange, setShowPasswordChange] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [rotationKey, setRotationKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Settings may be the first page visited; make sure the vault state is loaded.
  useEffect(() => {
    void vaultRuntime.ensureReady();
  }, []);

  const statusLabel =
    snapshot.status === "loading"
      ? "Checkingâ€¦"
      : snapshot.status === "unconfigured"
        ? "Not set up"
        : snapshot.status === "migrating"
          ? "Migration interrupted"
          : snapshot.unlocked
            ? "Unlocked"
            : "Locked";
  const statusTone = snapshot.unlocked ? ("success" as const) : snapshot.configured ? ("warning" as const) : ("muted" as const);

  const run = async (action: () => Promise<void>, success?: string) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
      if (success) setNotice(success);
    } catch (nextError) {
      setError(errorMessage(nextError, "The vault operation could not be completed."));
    } finally {
      setBusy(false);
    }
  };

  const lockNow = () => {
    try {
      vaultService.lock();
      setNotice("Vault locked. Document access is disabled until you unlock it again.");
    } catch (nextError) {
      setError(errorMessage(nextError, "The vault could not be locked."));
    }
  };

  const rotateRecovery = () =>
    void run(async () => {
      const nextKey = await vaultService.prepareRecoveryRotation();
      await vaultService.completeRecoveryRotation();
      setRotationKey(nextKey);
      setNotice(null);
    }, "Recovery key rotated. The new key is shown once â€” save it outside this device.");

  const copyRotationKey = async () => {
    if (!rotationKey) return;
    try {
      await navigator.clipboard.writeText(rotationKey);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <SettingsSection
      id="vault"
      title="Vault & Security"
      description="Local AES-256-GCM encryption for documents. This vault password is separate from any sharing account password."
    >
      <SettingsStatus
        items={[
          { label: "Vault status", value: statusLabel, tone: statusTone },
          {
            label: "Encryption",
            value: snapshot.metadata
              ? `${snapshot.metadata.kdf.algorithm} Â· ${snapshot.metadata.kdf.iterations.toLocaleString()} iterations`
              : "AES-256-GCM",
          },
          {
            label: "Data key",
            value: snapshot.metadata ? "Wrapped by password + recovery key" : "â€”",
          },
          {
            label: "Last backup",
            value: snapshot.metadata?.lastBackupAt
              ? new Date(snapshot.metadata.lastBackupAt).toLocaleString()
              : "Never exported",
            tone: snapshot.metadata?.lastBackupAt ? undefined : ("warning" as const),
          },
        ]}
      />
      <SettingsSelect
        label="Auto-lock after inactivity"
        description="Locks the vault (clearing the in-memory key reference) after the chosen idle time. Applies the next time the vault is unlocked â€” the running timer picks up changes immediately."
        value={String(settings.vaultAutoLockMinutes)}
        onChange={(value) => {
          const minutes = Number(value);
          if (minutes === 5 || minutes === 15 || minutes === 30) {
            getSettingsService().set({ vaultAutoLockMinutes: minutes });
          }
        }}
        options={[
          { value: "5", label: "5 minutes" },
          { value: "15", label: "15 minutes" },
          { value: "30", label: "30 minutes" },
        ]}
      />
      <SettingsAction
        label="Lock now"
        description="Lock immediately when stepping away."
        actionLabel="Lock vault"
        onAction={lockNow}
        disabled={!snapshot.unlocked}
        disabledReason={
          snapshot.configured
            ? "The vault is already locked."
            : "No vault is set up yet â€” create one on the Vault page."
        }
      />
      <SettingsAction
        label="Change vault password"
        description="Re-wraps the vault data key with a new password. Does not re-encrypt document records."
        actionLabel={showPasswordChange ? "Cancel" : "Change password"}
        onAction={() => {
          setShowPasswordChange(!showPasswordChange);
          setError(null);
        }}
        disabled={!snapshot.unlocked || busy}
        disabledReason={
          snapshot.configured
            ? "Unlock the vault on the Vault page first."
            : "No vault is set up yet â€” create one on the Vault page."
        }
      />
      {showPasswordChange && snapshot.unlocked && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void run(async () => {
              await vaultService.changePassword(newPassword, confirmPassword);
              setNewPassword("");
              setConfirmPassword("");
              setShowPasswordChange(false);
            }, "Vault password changed without re-encrypting document records.");
          }}
          className="space-y-3 border-t border-line-subtle px-4 py-3"
        >
          <label className="block text-[13px] font-medium text-ink" htmlFor="settings-vault-new-password">
            New vault password
            <input
              id="settings-vault-new-password"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-line bg-sidebar-bg px-3 text-[13px] text-ink"
            />
          </label>
          <label className="block text-[13px] font-medium text-ink" htmlFor="settings-vault-confirm-password">
            Confirm new password
            <input
              id="settings-vault-confirm-password"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-line bg-sidebar-bg px-3 text-[13px] text-ink"
            />
          </label>
          <p className="text-[12px] leading-5 text-ink-muted">
            Use at least 8 characters. This is the vault password â€” it never touches the optional
            sharing account.
          </p>
          <Button type="submit" variant="primary" size="sm" disabled={busy || !newPassword || !confirmPassword}>
            Save new password
          </Button>
        </form>
      )}
      <SettingsAction
        label="Rotate recovery key"
        description="Generates a new recovery key and invalidates the old one."
        actionLabel="Rotate key"
        onAction={rotateRecovery}
        disabled={!snapshot.unlocked || busy}
        disabledReason={
          snapshot.configured
            ? "Unlock the vault on the Vault page first."
            : "No vault is set up yet â€” create one on the Vault page."
        }
      />
      <SettingsAction
        label="Encrypted backup export / restore"
        description="Restoring replaces local data, so it lives on the Vault page with its full confirmation flow."
        actionLabel="Open Vault page"
        onAction={() => router.push("/vault")}
      />
      {error && (
        <div className="px-4 py-3">
          <InlineNotice tone="danger" role="alert">
            {error}
          </InlineNotice>
        </div>
      )}
      {notice && (
        <div className="px-4 py-3">
          <InlineNotice tone="success" role="status">
            {notice}
          </InlineNotice>
        </div>
      )}
      {rotationKey && (
        <div className="border-t border-line-subtle px-4 py-3">
          <div className="rounded-xl border border-warning/45 bg-warning-soft/80 p-4">
            <div className="flex items-start gap-2.5">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-warning/35 bg-warning/15 text-warning">
                <KeyRound className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-ink">New recovery key (shown once)</p>
                <p className="mt-0.5 text-[12px] leading-5 text-ink-secondary break-words">
                  DPRIV never stores the raw key. Save it outside this device; the previous key no
                  longer works.
                </p>
              </div>
            </div>
            <code className="mt-3 block break-all rounded-lg border border-line bg-sidebar-bg px-3 py-2.5 font-mono text-[12.5px] leading-6 text-ink">
              {rotationKey}
            </code>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void copyRotationKey()}
                leadingIcon={
                  copied ? (
                    <Check className="size-3.5 text-success" aria-hidden="true" />
                  ) : (
                    <Copy className="size-3.5" aria-hidden="true" />
                  )
                }
              >
                {copied ? "Copied" : "Copy key"}
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setRotationKey(null)}>
                Hide
              </Button>
            </div>
          </div>
        </div>
      )}
      <div className="px-4 py-3">
        <SettingsNotice tone="warning">
          <span className="flex items-start gap-1.5">
            <LockKeyhole className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
            <span>
              Auto-lock clears the in-memory working key reference, but JavaScript cannot guarantee
              zeroization of every string already held by the browser. If both the vault password
              and recovery key are lost, encrypted documents cannot be recovered â€” no account or
              server can reset a local vault.
            </span>
          </span>
        </SettingsNotice>
      </div>
    </SettingsSection>
  );
}
