import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { SITE_DEFAULTS } from "@/config/site-defaults";
import { SettingsForm } from "@/components/admin/SettingsForm";
import { toEditable } from "@/server/settings/settings-schema";
import type { SaveSettingsState } from "@/app/admin/(protected)/settings/actions";

const initial = toEditable(SITE_DEFAULTS);
const idle = async (): Promise<SaveSettingsState> => ({ status: "idle" });

describe("SettingsForm", () => {
  it("renders every field with its current value", () => {
    render(<SettingsForm initial={initial} action={vi.fn(idle)} />);
    expect(screen.getByLabelText("Agent display name")).toHaveValue(initial.agentDisplayName);
    expect(screen.getByLabelText("Agent licensed name")).toHaveValue(initial.agentLicensedName);
    expect(screen.getByLabelText("Agent title")).toHaveValue(initial.agentTitle);
    expect(screen.getByLabelText("Brokerage name")).toHaveValue(initial.brokerageName);
    expect(screen.getByLabelText("Brokerage phone")).toHaveValue(initial.brokeragePhone ?? "");
    expect(screen.getByLabelText("Agent phone")).toHaveValue(initial.agentPhone ?? "");
    expect(screen.getByLabelText("Agent email")).toHaveValue(initial.agentEmail ?? "");
    expect(screen.getByLabelText("Hero headline")).toHaveValue(initial.heroHeadline);
    expect(screen.getByLabelText("Hero subtext")).toHaveValue(initial.heroSubtext);
    expect(screen.getByLabelText("Why Punya intro")).toHaveValue(initial.whyPunyaIntro ?? "");
    expect(screen.getByLabelText("Consultation text")).toHaveValue(initial.consultationText);
    expect(screen.getByLabelText("About introduction")).toHaveValue(initial.aboutIntroduction ?? "");
    expect(screen.getByLabelText("Portrait image path")).toHaveValue(initial.portraitUrl ?? "");
    expect(screen.getByLabelText("Portrait alt text")).toHaveValue(initial.portraitAlt ?? "");
    expect(screen.getByLabelText("IDX disclaimer")).toHaveValue(initial.idxDisclaimerText ?? "");
    expect(screen.getByLabelText("Fair housing statement")).toHaveValue(initial.fairHousingStatement);
    for (const slug of initial.serviceAreaSlugs) {
      expect(document.querySelector(`input[name="serviceAreaSlugs"][value="${slug}"]`)).toBeChecked();
    }
    for (const slug of initial.featuredSlugs) {
      expect(document.querySelector(`input[name="featuredSlugs"][value="${slug}"]`)).toBeChecked();
    }
    for (const heading of ["Agent and brokerage", "Contact", "Homepage text", "About page", "Service areas", "Disclaimers"]) {
      expect(screen.getByRole("group", { name: heading })).toBeInTheDocument();
    }
  });

  it("shows exactly 5 Broker approval required notes", () => {
    render(<SettingsForm initial={initial} action={vi.fn(idle)} />);
    expect(screen.getAllByText("Broker approval required")).toHaveLength(5);
  });

  it("shows a field error next to its field and marks it invalid", async () => {
    const action = vi.fn(async (): Promise<SaveSettingsState> => ({
      status: "error",
      errors: { brokerageName: "Please enter the brokerage name." },
    }));
    render(<SettingsForm initial={initial} action={action} />);
    await userEvent.click(screen.getByRole("button", { name: "Save settings" }));
    const field = await screen.findByLabelText("Brokerage name");
    await waitFor(() => expect(field).toHaveAttribute("aria-invalid", "true"));
    const describedBy = field.getAttribute("aria-describedby") ?? "";
    const message = screen.getByText("Please enter the brokerage name.");
    expect(describedBy.split(" ")).toContain(message.id);
    expect(screen.getByLabelText("Agent title")).not.toHaveAttribute("aria-invalid", "true");
  });

  it("shows Settings saved. after a successful save", async () => {
    const action = vi.fn(async (): Promise<SaveSettingsState> => ({ status: "saved" }));
    render(<SettingsForm initial={initial} action={action} />);
    await userEvent.click(screen.getByRole("button", { name: "Save settings" }));
    expect(await screen.findByText("Settings saved.")).toBeInTheDocument();
  });
});
