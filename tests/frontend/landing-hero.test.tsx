import { beforeAll, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import DprivHero from "@/components/DprivHero";
import { AppShell } from "@/components/shell/AppShell";

vi.mock("next/link", () => ({
  default: (props: {
    href: string;
    children?: React.ReactNode;
    className?: string;
  }) => (
    <a href={props.href} className={props.className}>
      {props.children}
    </a>
  ),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
}));

beforeAll(() => {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
});

describe("Public landing hero", () => {
  it("renders the headline, primary actions and functional real-route links", () => {
    render(<DprivHero />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Privacy for your documents."
    );

    const nav = screen.getByRole("navigation", { name: "Primary" });
    expect(within(nav).getByRole("link", { name: "Product" })).toHaveAttribute("href", "/documents");
    expect(within(nav).getByRole("link", { name: "Technology" })).toHaveAttribute(
      "href",
      "/scan-and-digitize"
    );
    expect(within(nav).getByRole("link", { name: "Security" })).toHaveAttribute("href", "/vault");
    expect(within(nav).getByRole("link", { name: "Use Cases" })).toHaveAttribute("href", "/sharing");

    expect(screen.getByRole("link", { name: "Log in" })).toHaveAttribute("href", "/login");
    expect(screen.getByRole("link", { name: /Get Started/ })).toHaveAttribute("href", "/documents");
    expect(screen.getByRole("link", { name: /Try DPRIV/ })).toHaveAttribute("href", "/documents");
    expect(screen.getByRole("link", { name: /View Demo/ })).toHaveAttribute("href", "/privacy-scan");

    for (const link of screen.getAllByRole("link")) {
      const href = link.getAttribute("href");
      expect(href).toBeTruthy();
      expect(href).not.toBe("#");
      expect(href).not.toBe("#demo");
    }
  });

  it("renders the landing page without the workspace shell chrome", () => {
    render(
      <AppShell>
        <p>Landing content</p>
      </AppShell>
    );

    expect(screen.getByText("Landing content")).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Breadcrumb" })).toBeNull();
    expect(screen.queryByRole("navigation", { name: "Workspace" })).toBeNull();
  });
});
