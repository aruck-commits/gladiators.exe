import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import OverviewPage from "@/app/overview/page";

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

describe("Workspace overview screen", () => {
  it("renders the DPRIV editorial hero and primary workspace actions", () => {
    render(<OverviewPage />);

    expect(
      screen.getByRole("heading", { level: 1, name: /Private documents, done right/ })
    ).toBeInTheDocument();

    const openWorkspace = screen.getByRole("link", { name: /Open workspace/ });
    expect(openWorkspace).toHaveAttribute("href", "/documents");

    const newScan = screen.getByRole("link", { name: /Run a privacy scan/ });
    expect(newScan).toHaveAttribute("href", "/privacy-scan");
  });

  it("quick navigation links only to real implemented pages", () => {
    render(<OverviewPage />);

    const quickNav = screen.getByRole("navigation", { name: "Quick navigation" });
    const expected = [
      ["Overview", "/overview"],
      ["Documents", "/documents"],
      ["Scan", "/privacy-scan"],
      ["Vault", "/vault"],
      ["Share", "/sharing"],
    ] as const;

    for (const [label, href] of expected) {
      expect(within(quickNav).getByRole("link", { name: label })).toHaveAttribute("href", href);
    }
  });

  it("highlights the implemented workspace tools and honest detection disclaimer", () => {
    render(<OverviewPage />);

    expect(screen.getByRole("heading", { name: /Workspace tools/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /How privacy redaction works/ })).toBeInTheDocument();
    expect(screen.getByText(/not exhaustive/i)).toBeInTheDocument();
    expect(screen.getByText(/no server receives your text/i)).toBeInTheDocument();
  });

  it("shows no fake statistics or fake document lists", () => {
    render(<OverviewPage />);
    expect(screen.queryByText(/\b\d+\s+(documents|files|scans|MB|GB)\b/i)).toBeNull();
    expect(screen.queryByRole("table")).toBeNull();
  });
});
