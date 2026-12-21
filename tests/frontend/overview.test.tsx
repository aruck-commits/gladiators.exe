import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import OverviewPage from "@/app/page";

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
  it("renders the DPRIV intro and primary workspace actions", () => {
    render(<OverviewPage />);

    expect(
      screen.getByRole("heading", { level: 1, name: /Your documents, your privacy/ })
    ).toBeInTheDocument();

    const newScan = screen.getByRole("link", { name: /New privacy scan/ });
    expect(newScan).toHaveAttribute("href", "/privacy-scan");

    const docs = screen.getByRole("link", { name: /Open documents/ });
    expect(docs).toHaveAttribute("href", "/documents");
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
