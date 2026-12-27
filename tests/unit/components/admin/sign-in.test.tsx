import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { SIGN_IN_SENT, SignInForm } from "@/app/admin/sign-in/SignInForm";

describe("SignInForm", () => {
  it("has an Email field and a Send sign-in link button", () => {
    render(<SignInForm action={vi.fn(async () => ({ status: "idle" as const }))} />);
    expect(screen.getByLabelText("Email")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send sign-in link" })).toBeInTheDocument();
  });

  it("shows the neutral message after the action resolves sent", async () => {
    const action = vi.fn(async () => ({ status: "sent" as const }));
    render(<SignInForm action={action} />);
    await userEvent.type(screen.getByLabelText("Email"), "someone@example.test");
    await userEvent.click(screen.getByRole("button", { name: "Send sign-in link" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(SIGN_IN_SENT));
    expect(SIGN_IN_SENT).toBe("If that email is allowed to sign in, we've sent a sign-in link. It expires in 15 minutes.");
  });
});
