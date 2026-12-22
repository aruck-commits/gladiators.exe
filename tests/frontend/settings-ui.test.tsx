import "@testing-library/jest-dom/vitest";
import { useEffect, useReducer, type AnchorHTMLAttributes, type ReactNode } from "react";
import { describe, expect, it, beforeEach, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SettingsWorkspace } from "@/features/settings/SettingsWorkspace";
import { ShareDialog } from "@/features/sharing/ShareDialog";
import { getSettingsService } from "@/lib/settings/settings-service";
import { SettingsThemeProvider } from "@/lib/settings/theme";
import type { DocumentRecord } from "@/lib/document-service";

/* URL state shared between the mocked hooks and the mocked Link, so nav clicks re-render. */
const searchState = { params: new URLSearchParams("") };
const searchListeners = new Set<() => void>();

function setSearch(query: string): void {
  searchState.params = new URLSearchParams(query);
  for (const listener of searchListeners) listener();
}

vi.mock("next/navigation", () => ({
  useSearchParams: () => {
    const [, force] = useReducer((count: number) => count + 1, 0);
    useEffect(() => {
      const listener = () => force();
      searchListeners.add(listener);
      return () => {
        searchListeners.delete(listener);
      };
    }, [force]);
    return searchState.params;
  },
  usePathname: () => "/settings",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("next/link", () => ({
  default: (props: {
    href: string;
    children?: ReactNode;
    className?: string;
    "aria-current"?: AnchorHTMLAttributes<HTMLAnchorElement>["aria-current"];
    scroll?: boolean;
  }) => (
    <a
      href={props.href}
      className={props.className}
      aria-current={props["aria-current"]}
      onClick={(event) => {
        event.preventDefault();
        setSearch(props.href.split("?")[1] ?? "");
      }}
    >
      {props.children}
    </a>
  ),
}));

const { getSession, logout } = vi.hoisted(() => ({
  getSession: vi.fn(),
  logout: vi.fn(),
}));

vi.mock("@/lib/sharing/auth-client", () => ({
  getSession,
  logout,
}));

const shareDocument: DocumentRecord = {
  id: "doc-ui",
  title: "Local contract",
  content: "Private local text",
  fileType: "MD",
  folderId: null,
  createdAt: "2026-12-21T00:00:00.000Z",
  updatedAt: "2026-12-21T00:00:00.000Z",
  deletedAt: null,
  revision: 1,
  version: 1,
};

beforeEach(() => {
  window.localStorage.clear();
  getSettingsService().reset();
  delete document.documentElement.dataset.theme;
  delete document.documentElement.dataset.density;
  delete document.documentElement.dataset.reduceMotion;
  setSearch("");
  getSession.mockResolvedValue({ configured: false, user: null });
  logout.mockResolvedValue(undefined);
});

async function openSection(label: string): Promise<void> {
  const user = userEvent.setup();
  // Both the desktop nav and the mobile pill nav expose the same link; pick the first.
  const links = screen.getAllByRole("link", { name: label });
  await user.click(links[0]!);
}

describe("SettingsWorkspace navigation", () => {
  it("offers all eight sections in both desktop and mobile navs", () => {
    render(<SettingsWorkspace />);
    const navs = screen.getAllByRole("navigation", { name: "Settings sections" });
    expect(navs).toHaveLength(2);
    for (const nav of navs) {
      const labels = within(nav)
        .getAllByRole("link")
        .map((link) => link.textContent);
      expect(labels).toEqual([
        "Account",
        "Appearance",
        "Workspace",
        "Privacy",
        "Vault & Security",
        "Storage & Backup",
        "Sharing Preferences",
        "About DPRIV",
      ]);
    }
  });

  it("opens the account section by default and switches on nav clicks", async () => {
    const user = userEvent.setup();
    render(<SettingsWorkspace />);
    expect(screen.getByRole("heading", { name: "Account" })).toBeInTheDocument();

    await user.click(screen.getAllByRole("link", { name: "Appearance" })[0]!);
    expect(screen.getByRole("heading", { name: "Appearance" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Account" })).toBeNull();

    await user.click(screen.getAllByRole("link", { name: "Privacy" })[0]!);
    expect(screen.getByRole("heading", { name: "Privacy" })).toBeInTheDocument();

    await user.click(screen.getAllByRole("link", { name: "Sharing Preferences" })[0]!);
    expect(screen.getByRole("heading", { name: "Sharing Preferences" })).toBeInTheDocument();
  });

  it("marks the active section link with aria-current", async () => {
    render(<SettingsWorkspace />);
    const links = screen.getAllByRole("link", { name: "About DPRIV" });
    for (const link of links) {
      expect(link).not.toHaveAttribute("aria-current");
    }
    await openSection("About DPRIV");
    for (const link of screen.getAllByRole("link", { name: "About DPRIV" })) {
      expect(link).toHaveAttribute("aria-current", "location");
    }
  });
});

describe("Appearance settings", () => {
  it("persists a theme choice through the settings service and updates the document", async () => {
    const user = userEvent.setup();
    render(
      <SettingsThemeProvider>
        <SettingsWorkspace />
      </SettingsThemeProvider>
    );
    await openSection("Appearance");

    const themeSelect = screen.getByLabelText("Theme") as HTMLSelectElement;
    expect(themeSelect.value).toBe("dark");
    await user.selectOptions(themeSelect, "light");

    expect(getSettingsService().get().theme).toBe("light");
    expect(window.localStorage.getItem("dpriv.settings.v1")).toContain('"theme":"light"');
    expect(document.documentElement.dataset.theme).toBe("light");

    await user.selectOptions(screen.getByLabelText("Density"), "comfortable");
    expect(getSettingsService().get().density).toBe("comfortable");
    expect(document.documentElement.dataset.density).toBe("comfortable");

    await user.selectOptions(screen.getByLabelText("Reduce motion"), "on");
    expect(getSettingsService().get().reduceMotion).toBe("on");
    expect(document.documentElement.dataset.reduceMotion).toBe("on");
  });
});

describe("Vault & Security settings", () => {
  it("updates the auto-lock preference through the service", async () => {
    const user = userEvent.setup();
    render(<SettingsWorkspace />);
    await openSection("Vault & Security");
    await screen.findByText("Not set up");

    const autoLock = screen.getByLabelText(/Auto-lock after inactivity/) as HTMLSelectElement;
    expect(autoLock.value).toBe("15");
    await user.selectOptions(autoLock, "5");
    expect(getSettingsService().get().vaultAutoLockMinutes).toBe(5);
    await user.selectOptions(autoLock, "30");
    expect(getSettingsService().get().vaultAutoLockMinutes).toBe(30);
  });

  it("disables vault actions with a reason while no vault is configured", async () => {
    render(<SettingsWorkspace />);
    await openSection("Vault & Security");

    expect(screen.getByRole("button", { name: "Lock vault" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Rotate key" })).toBeDisabled();
  });
});

describe("Privacy and About honesty", () => {
  it("states the heuristic-detection and screenshot limitations", async () => {
    render(<SettingsWorkspace />);
    await openSection("Privacy");
    expect(screen.getByText(/Detection is heuristic/)).toBeInTheDocument();
    expect(screen.getByText(/not exhaustive|review every finding/i)).toBeInTheDocument();
    expect(screen.getByText(/screenshot/i)).toBeInTheDocument();
  });

  it("discloses the real OCR language support", async () => {
    render(<SettingsWorkspace />);
    await openSection("Privacy");
    expect(screen.getByText(/downloaded on first use/)).toBeInTheDocument();
    expect(screen.getByText(/Hindi, Marathi, Telugu are not supported yet/)).toBeInTheDocument();
  });

  it("shows honest limitations in About", async () => {
    render(<SettingsWorkspace />);
    await openSection("About DPRIV");
    expect(screen.getByText(/heuristic and not exhaustive/i)).toBeInTheDocument();
    expect(screen.getByText(/No security audit has been performed/i)).toBeInTheDocument();
    expect(screen.getByText(/Version 0\.1\.0/)).toBeInTheDocument();
  });
});

describe("Settings text overflow safety", () => {
  it("wraps long read-only values inside their rows", async () => {
    render(<SettingsWorkspace />);
    await openSection("Workspace");
    const value = screen.getByText(/Edits save about 0\.7 s after you stop typing/);
    expect(value).toHaveClass("break-words", "min-w-0");
    // The row's value column must be shrinkable so the span cannot overflow it.
    expect(value.closest("dd")).toHaveClass("min-w-0");
  });
});

describe("Sharing defaults prefill", () => {
  it("prefills the ShareDialog from saved sharing defaults", async () => {
    getSettingsService().set({
      shareDefaults: { expiry: "24h", permission: "editor", requirePassword: true, watermark: false },
    });
    render(<ShareDialog document={shareDocument} open onClose={vi.fn()} />);

    expect(await screen.findByLabelText("Recipient permission")).toHaveValue("EDITOR");
    expect(screen.getByLabelText("Access protection")).toHaveValue("password");
    expect(screen.getByLabelText("Expiry")).toHaveValue("1");
    const watermark = screen.getByLabelText(/Add a visible recipient, access-time and classification watermark/) as HTMLInputElement;
    expect(watermark.checked).toBe(false);
  });

  it("uses the default settings (7-day expiry) when nothing was customized", () => {
    render(<ShareDialog document={shareDocument} open onClose={vi.fn()} />);
    expect(screen.getByLabelText("Recipient permission")).toHaveValue("VIEWER");
    expect(screen.getByLabelText("Access protection")).toHaveValue("secret-link");
    expect(screen.getByLabelText("Expiry")).toHaveValue("7");
    expect(screen.getByLabelText(/Add a visible recipient, access-time and classification watermark/)).toBeChecked();
  });
});

describe("Account honesty", () => {
  it("shows the local-only workspace state when sharing is unconfigured", async () => {
    render(<SettingsWorkspace />);
    await waitFor(() =>
      expect(screen.getByText(/Secure sharing is not configured/i)).toBeInTheDocument()
    );
    expect(screen.queryByRole("button", { name: "Sign out" })).toBeNull();
  });

  it("shows a real signed-in account with sign out", async () => {
    getSession.mockResolvedValue({
      configured: true,
      user: { id: "u1", email: "person@example.test", emailConfirmed: false },
    });
    const user = userEvent.setup();
    render(<SettingsWorkspace />);
    expect(await screen.findByText("person@example.test")).toBeInTheDocument();
    expect(screen.getByText("Not verified")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Sign out/ })).toBeEnabled();

    await user.click(screen.getByRole("button", { name: /Sign out/ }));
    expect(logout).toHaveBeenCalled();
    await waitFor(() => expect(screen.getByText(/Not signed in/)).toBeInTheDocument());
  });
});
