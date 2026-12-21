import { beforeAll, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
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

vi.mock("next/image", () => ({
  default: (props: {
    src: string;
    alt: string;
    className?: string;
  }) => (
    <span
      role="presentation"
      data-src={props.src}
      className={props.className}
    />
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
  it("renders the minimal headline with only functional real-route actions", () => {
    render(<DprivHero />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Privacy for your documents."
    );

    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(2);
    expect(screen.getByRole("link", { name: /Try DPRIV/ })).toHaveAttribute(
      "href",
      "/documents"
    );
    expect(screen.getByRole("link", { name: /View Demo/ })).toHaveAttribute(
      "href",
      "/privacy-scan"
    );

    for (const link of links) {
      const href = link.getAttribute("href");
      expect(href).toBeTruthy();
      expect(href).not.toBe("#");
      expect(href).not.toBe("#demo");
    }
  });

  it("omits the top navigation bar so the hero copy leads the page", () => {
    render(<DprivHero />);

    expect(screen.queryByRole("navigation")).toBeNull();
    expect(screen.queryByRole("link", { name: "Log in" })).toBeNull();
    expect(screen.queryByRole("link", { name: /Get Started/ })).toBeNull();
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
