import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { VaultWorkspace } from "@/features/vault/VaultWorkspace";
import { useVaultSnapshot } from "@/features/vault/useVaultSnapshot";
import { vaultService } from "@/lib/vault";

vi.mock("@/features/vault/useVaultSnapshot", () => ({ useVaultSnapshot: vi.fn() }));
vi.mock("@/lib/vault", () => ({
  vaultService: {
    prepareVault: vi.fn(),
    completeVaultSetup: vi.fn(),
    unlock: vi.fn(),
    recoverWithKey: vi.fn(),
    changePassword: vi.fn(),
    prepareRecoveryRotation: vi.fn(),
    completeRecoveryRotation: vi.fn(),
    exportBackup: vi.fn(),
    restoreBackup: vi.fn(),
    estimateStorage: vi.fn(),
    lock: vi.fn(),
  },
}));

const mockedSnapshot = vi.mocked(useVaultSnapshot);
const mockedService = vi.mocked(vaultService);

describe("vault UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedSnapshot.mockReturnValue({ status: "unconfigured", configured: false, unlocked: false, metadata: null });
  });

  it("requires recovery-key confirmation before completing first-time setup", async () => {
    const user = userEvent.setup();
    mockedService.prepareVault.mockResolvedValue({ recoveryKey: "synthetic recovery key" });
    mockedService.completeVaultSetup.mockResolvedValue(undefined);
    render(<VaultWorkspace />);

    await user.type(screen.getByLabelText("Master password"), "synthetic-password");
    await user.type(screen.getByLabelText("Confirm password"), "synthetic-password");
    await user.click(screen.getByRole("button", { name: "Generate recovery key" }));
    expect(await screen.findByText("synthetic recovery key")).toBeInTheDocument();
    const continueButton = screen.getByRole("button", { name: "Continue vault setup" });
    expect(continueButton).toBeDisabled();
    await user.click(screen.getByRole("checkbox"));
    await user.click(continueButton);
    await waitFor(() => expect(mockedService.completeVaultSetup).toHaveBeenCalledTimes(1));
  });

  it("shows locked-state password and recovery access paths", () => {
    mockedSnapshot.mockReturnValue({ status: "locked", configured: true, unlocked: false, metadata: { schemaVersion: 1, vaultId: "vault", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", status: "ready", kdf: { algorithm: "PBKDF2-HMAC-SHA-256", iterations: 600000, salt: "c2FsdC1zYWx0LXNhbHQ" }, passwordWrapper: { algorithm: "AES-256-GCM", iv: "a", ciphertext: "b", aad: "c" }, recoveryWrapper: { algorithm: "AES-256-GCM", iv: "a", ciphertext: "b", aad: "c" }, lastBackupAt: null } });
    render(<VaultWorkspace />);
    expect(screen.getByRole("heading", { name: "Unlock vault" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Recover access" })).toBeInTheDocument();
    expect(screen.getByLabelText("Master password")).toHaveAttribute("autocomplete", "current-password");
  });

  it("does not submit restore until replacement is explicitly confirmed", async () => {
    const user = userEvent.setup();
    mockedSnapshot.mockReturnValue({ status: "unlocked", configured: true, unlocked: true, metadata: null });
    mockedService.estimateStorage.mockResolvedValue(null);
    render(<VaultWorkspace />);
    await user.click(screen.getByRole("button", { name: "Restore backup" }));
    const restore = screen.getByRole("button", { name: "Restore and replace vault" });
    expect(restore).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Backup file"), { target: { files: [new File(["{}"], "backup.dpriv")] } });
    expect(restore).toBeDisabled();
    await user.type(screen.getByLabelText("Backup password (or use recovery key)"), "synthetic-password");
    await user.click(screen.getByLabelText(/replace the current local vault/i));
    expect(restore).toBeEnabled();
  });
});
