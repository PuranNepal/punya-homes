import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";
import { todayInChicago } from "@/domain/inquiry";

let mockState: unknown;
vi.mock("@/app/inquiry/actions", () => ({ submitInquiry: vi.fn() }));
vi.mock("react", async () => {
  const actual = await vi.importActual<typeof import("react")>("react");
  return {
    ...actual,
    useActionState: (_a: unknown, initial: unknown) => [mockState ?? initial, vi.fn(), false],
  };
});

import { InquiryForm } from "@/components/inquiry/InquiryForm";

const settings = { agentLicensedName: "Punya Nepal", brokerageName: "Realty ONE Group Music City" };
const listing = { id: "demo-1", address: "12 Maple Ln, Franklin, TN", mlsId: "MLS-9" };

describe("InquiryForm", () => {
  test("showing renders read-only address and MLS and today's min date", () => {
    mockState = undefined;
    render(<InquiryForm kind="showing" listing={listing} initialToken="t" settings={settings} />);
    const address = screen.getByLabelText("Property address") as HTMLInputElement;
    expect(address).toHaveAttribute("readonly");
    expect(address.value).toBe("12 Maple Ln, Franklin, TN");
    expect(screen.getByLabelText("Property identifier (MLS #)")).toHaveValue("MLS-9");
    expect(screen.getByLabelText("Preferred showing date")).toHaveAttribute("min", todayInChicago(new Date()));
    expect(screen.getByRole("button", { name: "Request a Showing" })).toBeInTheDocument();
    expect(screen.getByText(/We do not sell your information/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Also email me occasional/)).not.toBeChecked();
  });

  test("a specific time reveals the time input", async () => {
    mockState = undefined;
    render(<InquiryForm kind="showing" listing={listing} initialToken="t" settings={settings} />);
    expect(screen.queryByLabelText("Specific time")).toBeNull();
    await userEvent.selectOptions(screen.getByLabelText("Preferred time"), "specific");
    expect(screen.getByLabelText("Specific time")).toBeInTheDocument();
  });

  test("error state shows alert, linked field message, and keeps typed name", () => {
    mockState = {
      status: "error",
      token: "t",
      errors: { email: "Please enter a valid email address." },
      values: { name: "Sam Buyer" },
    };
    render(<InquiryForm kind="contact" initialToken="t" settings={settings} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Please enter a valid email address.");
    expect(screen.getByLabelText("Name")).toHaveValue("Sam Buyer");
    const ref = screen.getByLabelText("Email").getAttribute("aria-describedby")!;
    expect(document.getElementById(ref)).toHaveTextContent("Please enter a valid email address.");
  });

  test("success state shows the exact showing sentence", () => {
    mockState = { status: "success", token: "t2", kind: "showing" };
    render(<InquiryForm kind="showing" listing={listing} initialToken="t" settings={settings} />);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Your showing request has been received. Punya will contact you to confirm availability.",
    );
    expect(screen.getByRole("button", { name: "Send another message" })).toBeInTheDocument();
  });
});
