import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";

const submitInquiry = vi.fn();
vi.mock("@/app/inquiry/actions", () => ({ submitInquiry: (...a: unknown[]) => submitInquiry(...a) }));
const replace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  usePathname: () => "/homes/demo-1/x",
}));

import { FormTabs, type FormTab } from "@/components/inquiry/FormTabs";

const settings = { agentLicensedName: "Punya Nepal", brokerageName: "Realty ONE Group Music City" };
const listing = { id: "demo-1", address: "12 Maple Ln, Franklin, TN", mlsId: "MLS-9" };
const TABS: FormTab[] = [
  { id: "showing", label: "Schedule a Showing", kind: "showing" },
  { id: "question", label: "Ask a Question", kind: "question" },
];

const postedTokens = () => submitInquiry.mock.calls.map((c) => (c[1] as FormData).get("token"));
const tokenInput = () => document.querySelector<HTMLInputElement>('input[name="token"]')!;

beforeEach(() => {
  submitInquiry.mockReset();
  replace.mockReset();
});

describe("FormTabs tokens", () => {
  test("after a success on one tab, the next tab posts the fresh token, not the spent page token", async () => {
    submitInquiry.mockResolvedValueOnce({ status: "success", token: "fresh-1", kind: "showing" });
    submitInquiry.mockResolvedValueOnce({ status: "success", token: "fresh-2", kind: "question" });
    render(<FormTabs tabs={TABS} active="showing" param="inquiry" listing={listing} token="page-token" settings={settings} />);

    await userEvent.type(screen.getByLabelText("Name"), "Test Buyer");
    await userEvent.click(screen.getByRole("button", { name: "Request a Showing" }));
    await screen.findByRole("status");

    await userEvent.click(screen.getByRole("tab", { name: "Ask a Question" }));
    expect(tokenInput().value).toBe("fresh-1");
    await userEvent.type(screen.getByLabelText("Name"), "Test Buyer");
    await userEvent.click(screen.getByRole("button", { name: "Send Question" }));
    await waitFor(() => expect(submitInquiry).toHaveBeenCalledTimes(2));
    expect(postedTokens()).toEqual(["page-token", "fresh-1"]);
  });

  test("switching back after 'Send another message' still uses the latest token", async () => {
    submitInquiry.mockResolvedValueOnce({ status: "success", token: "fresh-1", kind: "showing" });
    render(<FormTabs tabs={TABS} active="showing" param="inquiry" listing={listing} token="page-token" settings={settings} />);
    await userEvent.type(screen.getByLabelText("Name"), "Test Buyer");
    await userEvent.click(screen.getByRole("button", { name: "Request a Showing" }));
    await userEvent.click(await screen.findByRole("button", { name: "Send another message" }));
    await userEvent.click(screen.getByRole("tab", { name: "Ask a Question" }));
    await userEvent.click(screen.getByRole("tab", { name: "Schedule a Showing" }));
    expect(tokenInput().value).toBe("fresh-1");
  });

  test("a new server token prop is adopted; an earlier one restored from history is not", async () => {
    const { rerender } = render(
      <FormTabs tabs={TABS} active="showing" param="inquiry" listing={listing} token="page-1" settings={settings} />,
    );
    rerender(<FormTabs tabs={TABS} active="question" param="inquiry" listing={listing} token="page-2" settings={settings} />);
    expect(tokenInput().value).toBe("page-2");
    act(() => {
      rerender(<FormTabs tabs={TABS} active="showing" param="inquiry" listing={listing} token="page-1" settings={settings} />);
    });
    expect(tokenInput().value).toBe("page-2");
  });
});
