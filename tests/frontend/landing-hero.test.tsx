import { beforeAll, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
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

  it("animates the right-side collage in response to pointer movement", () => {
    const callbacks: FrameRequestCallback[] = [];
    const originalRaf = window.requestAnimationFrame;
    const originalCancel = window.cancelAnimationFrame;
    window.requestAnimationFrame = ((callback: FrameRequestCallback) => {
      callbacks.push(callback);
      return callbacks.length;
    }) as typeof window.requestAnimationFrame;
    window.cancelAnimationFrame = (() => {}) as typeof window.cancelAnimationFrame;

    try {
      const { container } = render(<DprivHero />);
      const section = container.querySelector<HTMLElement>("section");
      const stage = container.querySelector<HTMLDivElement>("section > div");
      expect(section).not.toBeNull();
      expect(stage).not.toBeNull();
      if (!section || !stage) return;

      vi.spyOn(section, "getBoundingClientRect").mockReturnValue({
        x: 0,
        y: 0,
        left: 0,
        top: 0,
        right: 1000,
        bottom: 700,
        width: 1000,
        height: 700,
        toJSON: () => ({}),
      });

      fireEvent.pointerMove(section, { clientX: 950, clientY: 350 });

      for (let frame = 0; frame < 12; frame += 1) {
        const queued = callbacks.splice(0);
        for (const callback of queued) callback(1000 + frame * 16);
      }

      const portraitX = parseFloat(
        stage.style.getPropertyValue("--portrait-x")
      );
      expect(portraitX).toBeLessThan(-20);
      expect(stage.style.getPropertyValue("--blue-y")).toMatch(/^-/);
      expect(stage.style.getPropertyValue("--lips-r")).toMatch(/deg$/);

      // After the pointer leaves, the puzzle pieces click back into place.
      fireEvent.pointerLeave(section);
      let now = 1000 + 11 * 16;
      for (let frame = 0; frame < 130; frame += 1) {
        now += 16;
        const queued = callbacks.splice(0);
        for (const callback of queued) callback(now);
      }

      const snappedX = parseFloat(
        stage.style.getPropertyValue("--portrait-x")
      );
      const snappedLipsX = parseFloat(stage.style.getPropertyValue("--lips-x"));
      expect(Math.abs(snappedX)).toBeLessThan(4);
      expect(Math.abs(snappedLipsX)).toBeLessThan(6);
    } finally {
      window.requestAnimationFrame = originalRaf;
      window.cancelAnimationFrame = originalCancel;
    }
  });

  it("renders the decorative privacy scan emblem in the collage", () => {
    const { container } = render(<DprivHero />);
    const badge = container.querySelector("[data-scan-badge]");
    expect(badge).not.toBeNull();
    expect(badge).toHaveTextContent("PRIVACY SCAN");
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
