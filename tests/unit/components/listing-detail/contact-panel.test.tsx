import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";

const replace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  usePathname: () => "/homes/demo-1/x",
}));
vi.mock("@/app/inquiry/actions", () => ({ submitInquiry: vi.fn() }));

import { FormTabs } from "@/components/inquiry/FormTabs";
import { ContactPanel } from "@/components/listing-detail/ContactPanel";
import { MobileContactBar } from "@/components/listing-detail/MobileContactBar";

const settings = { agentDisplayName: "Punya Nepal", agentPhone: null as string | null };
const formSettings = { agentLicensedName: "Punya Nepal", brokerageName: "Realty ONE Group Music City" };
const listing = { id: "demo-1", address: "12 Maple Ln, Franklin, TN", mlsId: "MLS-9" };
const tabs = [
  { id: "showing", label: "Schedule a Showing", kind: "showing" as const },
  { id: "question", label: "Ask a Question", kind: "question" as const },
  { id: "message", label: "Send a Message", kind: "property_info" as const },
];

describe("ContactPanel", () => {
  test("exact heading, text and links", () => {
    const { container } = render(<ContactPanel settings={settings} />);
    expect(screen.getByRole("heading", { name: "Interested in This Home?" })).toBeInTheDocument();
    expect(
      screen.getByText("Contact Punya Nepal for more information or to request a private showing."),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Schedule a Showing" })).toHaveAttribute("href", "?inquiry=showing#contact-punya");
    expect(screen.getByRole("link", { name: "Ask a Question" })).toHaveAttribute("href", "?inquiry=question#contact-punya");
    expect(screen.getByRole("link", { name: "Send a Message" })).toHaveAttribute("href", "?inquiry=message#contact-punya");
    expect(screen.queryByRole("link", { name: "Call Punya" })).toBeNull();
    expect(container.textContent?.toLowerCase()).not.toContain("listing agent");
  });

  test("Call Punya appears with a tel link when a phone is set", () => {
    render(<ContactPanel settings={{ ...settings, agentPhone: "(615) 555-0100" }} />);
    expect(screen.getByRole("link", { name: "Call Punya" })).toHaveAttribute("href", "tel:6155550100");
  });
});

describe("MobileContactBar", () => {
  test("shows Call only when a phone is set", () => {
    const { rerender } = render(<MobileContactBar settings={{ agentPhone: null }} />);
    expect(screen.getByRole("link", { name: "Message" })).toBeInTheDocument();
    expect(document.querySelector("[data-mobile-contact-bar]")).not.toBeNull();
    expect(screen.queryByRole("link", { name: "Call" })).toBeNull();
    rerender(<MobileContactBar settings={{ agentPhone: "615-555-0100" }} />);
    expect(screen.getByRole("link", { name: "Call" })).toHaveAttribute("href", "tel:6155550100");
  });
});

describe("FormTabs", () => {
  test("active=question renders the question form", () => {
    render(<FormTabs tabs={tabs} active="question" param="inquiry" listing={listing} token="t" settings={formSettings} />);
    expect(screen.getByRole("tab", { name: "Ask a Question" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByLabelText("Your question")).toBeInTheDocument();
    expect(screen.queryByLabelText("Preferred showing date")).toBeNull();
  });

  test("clicking a tab switches the form and updates the URL", async () => {
    render(<FormTabs tabs={tabs} active="question" param="inquiry" anchor="contact-punya" listing={listing} token="t" settings={formSettings} />);
    await userEvent.click(screen.getByRole("tab", { name: "Schedule a Showing" }));
    expect(screen.getByLabelText("Preferred showing date")).toBeInTheDocument();
    expect(replace).toHaveBeenCalledWith("/homes/demo-1/x?inquiry=showing#contact-punya", { scroll: false });
  });

  test("arrow keys move between tabs", async () => {
    render(<FormTabs tabs={tabs} active="showing" param="inquiry" listing={listing} token="t" settings={formSettings} />);
    screen.getByRole("tab", { name: "Schedule a Showing" }).focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "Ask a Question" })).toHaveAttribute("aria-selected", "true");
  });
});
