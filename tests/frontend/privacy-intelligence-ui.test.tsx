import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PrivacyScanWorkspace } from "@/features/privacy-scan/PrivacyScanWorkspace";

describe("Privacy Intelligence UI", () => {
  it("supports advanced results, category filtering, bulk selection and labels", async () => {
    const user = userEvent.setup();
    render(<PrivacyScanWorkspace />);
    fireEvent.change(screen.getByLabelText("Document text to scan"), { target: { value: "Name: John Doe. Email john@example.com. PAN ABCDE1234F" } });
    await user.click(screen.getByRole("button", { name: "Scan text" }));
    await screen.findByRole("heading", { name: "Scan results" });

    const findings = screen.getByRole("region", { name: "Findings" });
    expect(within(findings).getByText("NAME 1")).toBeInTheDocument();
    expect(within(findings).getByText("EMAIL 1")).toBeInTheDocument();
    expect(within(findings).getByText("PAN 1")).toBeInTheDocument();

    await user.selectOptions(screen.getByRole("combobox", { name: "Filter" }), "EMAIL");
    await user.click(screen.getByRole("button", { name: "Clear visible" }));
    expect(screen.getByTestId("selected-count")).toHaveTextContent("2 of 3 selected");
    await user.click(screen.getByRole("button", { name: "Select visible" }));
    expect(screen.getByTestId("selected-count")).toHaveTextContent("3 of 3 selected");

    const emailLabel = screen.getByLabelText("EMAIL", { selector: "input" });
    fireEvent.change(emailLabel, { target: { value: "[EMAIL]" } });
    expect(emailLabel).toHaveValue("[EMAIL]");
    await user.click(screen.getByRole("button", { name: "Redact selected" }));
    await screen.findByRole("heading", { name: "Redacted output" });
    expect(screen.getByTestId("redacted-text")).toHaveTextContent("[EMAIL]");
    expect(screen.getByText("Output checked")).toBeInTheDocument();
  });

  it("adds a custom phrase and uses the local instruction parser", async () => {
    const user = userEvent.setup();
    render(<PrivacyScanWorkspace />);
    await user.type(screen.getByLabelText("Custom phrase or keyword"), "Project Falcon");
    await user.click(screen.getByRole("button", { name: "Add rule" }));
    await user.type(screen.getByLabelText("Privacy instruction"), "hide emails and phone numbers");
    await user.click(screen.getByRole("button", { name: "Interpret" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Select EMAIL, PHONE");
    expect(screen.getByText("Project Falcon")).toBeInTheDocument();
  });
});
