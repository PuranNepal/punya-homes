import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";
import RootError from "@/app/error";
import SearchError from "@/app/search/error";

describe("error boundaries", () => {
  test.each([
    ["search", SearchError, "We couldn't load homes right now."],
    ["root", RootError, "Something went wrong."],
  ] as const)("%s: Try again calls retry (re-fetch), not reset", async (_name, Boundary, heading) => {
    const user = userEvent.setup();
    const retry = vi.fn();
    const reset = vi.fn();
    render(<Boundary error={new Error("db down")} retry={retry} reset={reset} />);
    expect(screen.getByRole("heading", { name: heading })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledTimes(1);
    expect(reset).not.toHaveBeenCalled();
  });
});
