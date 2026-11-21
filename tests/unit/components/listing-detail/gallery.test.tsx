import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test } from "vitest";
import { ListingGallery } from "@/components/listing-detail/ListingGallery";
import type { ListingMedia } from "@/domain/listing";

const media = (n: number): ListingMedia[] =>
  Array.from({ length: n }, (_, i) => ({
    url: `/demo/photo-${i + 1}.svg`,
    alt: `Photo ${i + 1}`,
    order: i,
    kind: "illustration" as const,
  }));

describe("ListingGallery", () => {
  test("opens the viewer, navigates, wraps, and closes returning focus", async () => {
    const user = userEvent.setup();
    render(<ListingGallery media={media(5)} title="12 Oak St" />);
    const opener = screen.getByRole("button", { name: "View all 5 photos" });
    await user.click(opener);
    expect(screen.getByRole("dialog", { name: "12 Oak St photos" })).toBeInTheDocument();
    expect(screen.getByText("1 / 5")).toBeInTheDocument();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByText("2 / 5")).toBeInTheDocument();
    await user.keyboard("{ArrowLeft}");
    await user.click(screen.getByRole("button", { name: "Previous photo" }));
    expect(screen.getByText("5 / 5")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  test("Close button closes the viewer", async () => {
    const user = userEvent.setup();
    render(<ListingGallery media={media(3)} title="Home" />);
    await user.click(screen.getByRole("button", { name: "View all 3 photos" }));
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  test("no media shows a message and no buttons", () => {
    render(<ListingGallery media={[]} title="Home" />);
    expect(screen.getByText("No photos available")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
