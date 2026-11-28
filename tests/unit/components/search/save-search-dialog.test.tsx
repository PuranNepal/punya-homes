import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";

vi.mock("@/app/search/save-search-actions", () => ({
  submitSaveSearch: vi.fn(async () => ({ status: "success", token: "t2", maskedEmail: "j***@example.com" })),
}));

import { SaveSearchDialog } from "@/components/search/SaveSearchDialog";

const renderDialog = () =>
  render(<SaveSearchDialog query="city=franklin&beds=3" defaultName="Franklin · 3+ beds" initialToken="t1" />);

describe("SaveSearchDialog", () => {
  test("opens a labelled dialog with the search name prefilled and consent unchecked", async () => {
    const user = userEvent.setup();
    renderDialog();
    await user.click(screen.getByRole("button", { name: "Save this search" }));
    const dialog = screen.getByRole("dialog", { name: "Get alerts for this search" });
    expect(within(dialog).getByLabelText("Search name")).toHaveValue("Franklin · 3+ beds");
    expect(within(dialog).getByLabelText("How often")).toHaveValue("daily");
    expect(within(dialog).getByRole("checkbox", { name: "Email me when new homes match this search" })).not.toBeChecked();
    expect(dialog.querySelector<HTMLInputElement>("input[name=query]")?.value).toBe("city=franklin&beds=3");
  });

  test("Escape closes and focus returns to the button", async () => {
    const user = userEvent.setup();
    renderDialog();
    const opener = screen.getByRole("button", { name: "Save this search" });
    await user.click(opener);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(opener).toHaveFocus();
  });

  test("focus stays inside the dialog", async () => {
    const user = userEvent.setup();
    renderDialog();
    await user.click(screen.getByRole("button", { name: "Save this search" }));
    const dialog = screen.getByRole("dialog");
    for (let i = 0; i < 15; i++) {
      await user.tab();
      expect(dialog.contains(document.activeElement)).toBe(true);
    }
  });
});
