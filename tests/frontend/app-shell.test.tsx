import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AppShell } from "@/components/shell/AppShell";
import { Sidebar } from "@/components/shell/Sidebar";

vi.mock("next/link", () => ({
  default: (props: {
    href: string;
    children?: React.ReactNode;
    className?: string;
    "aria-label"?: string;
    "aria-current"?: "page" | undefined;
  }) => (
    <a
      href={props.href}
      className={props.className}
      aria-label={props["aria-label"]}
      aria-current={props["aria-current"]}
    >
      {props.children}
    </a>
  ),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/privacy-scan",
}));

describe("Sidebar", () => {
  it("renders only real P0 destinations as links — no dead links", () => {
    render(<Sidebar activePath="/" />);
    const nav = screen.getByRole("navigation", { name: "Workspace" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/",
      "/privacy-scan",
    ]);
  });

  it("marks the active destination with aria-current", () => {
    render(<Sidebar activePath="/privacy-scan" />);
    const nav = screen.getByRole("navigation", { name: "Workspace" });
    expect(
      within(nav).getByRole("link", { name: /Privacy Scan/ })
    ).toHaveAttribute("aria-current", "page");
    expect(
      within(nav).getByRole("link", { name: /Overview/ })
    ).not.toHaveAttribute("aria-current");
  });

  it("shows planned entries as disabled buttons labelled Later", () => {
    render(<Sidebar activePath="/" />);
    const nav = screen.getByRole("navigation", { name: "Workspace" });
    const laterButtons = within(nav)
      .getAllByRole("button")
      .filter((button) => button.textContent?.includes("Later"));
    expect(laterButtons).toHaveLength(5);
    for (const button of laterButtons) {
      expect(button).toBeDisabled();
      expect(button).toHaveAttribute("aria-disabled", "true");
    }
    const labels = laterButtons.map((button) =>
      (button.textContent ?? "").replace("Later", "").trim()
    );
    expect(labels).toEqual([
      "Documents",
      "Scan & Digitize",
      "Shared",
      "Vault",
      "Settings",
    ]);
  });
});

describe("AppShell", () => {
  it("renders the shared sidebar, top bar breadcrumb and page content", () => {
    render(
      <AppShell>
        <p>Page content</p>
      </AppShell>
    );
    expect(
      screen.getByRole("link", { name: "DPRIV overview" })
    ).toHaveAttribute("href", "/");
    expect(screen.getByText("Page content")).toBeInTheDocument();
    expect(
      screen.getByRole("navigation", { name: "Breadcrumb" })
    ).toHaveTextContent("Privacy Scan");
    expect(screen.getByText(/Processed locally in your browser/)).toBeInTheDocument();
  });

  it("opens and closes the mobile navigation drawer", async () => {
    const user = userEvent.setup();
    render(
      <AppShell>
        <p>Page content</p>
      </AppShell>
    );

    expect(
      screen.queryByRole("button", { name: "Close navigation" })
    ).toBeNull();

    await user.click(
      screen.getByRole("button", { name: "Open navigation menu" })
    );
    expect(
      screen.getByRole("button", { name: "Close navigation" })
    ).toBeInTheDocument();
    // Desktop sidebar + drawer both render the workspace nav.
    expect(
      screen.getAllByRole("navigation", { name: "Workspace" })
    ).toHaveLength(2);

    await user.click(
      screen.getByRole("button", { name: "Close navigation" })
    );
    expect(
      screen.queryByRole("button", { name: "Close navigation" })
    ).toBeNull();
  });
});
