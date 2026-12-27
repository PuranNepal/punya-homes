import { describe, expect, test } from "vitest";
import { formatPreferredDate } from "@/domain/showing-format";

describe("formatPreferredDate", () => {
  test("formats a calendar date without shifting the day", () => {
    expect(formatPreferredDate("2027-01-06")).toBe("Wed, Jan 6, 2027");
    expect(formatPreferredDate("2026-12-31")).toBe("Thu, Dec 31, 2026");
  });
  test("returns anything that is not a date as given", () => {
    expect(formatPreferredDate("soon")).toBe("soon");
  });
});
