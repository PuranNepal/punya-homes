import { describe, expect, test } from "vitest";
import { parseShowingFilters } from "@/server/admin/showings";

describe("parseShowingFilters", () => {
  test("keeps a valid status and page", () => {
    expect(parseShowingFilters({ status: "SCHEDULED", page: "3" })).toEqual({ status: "SCHEDULED", page: 3 });
  });

  test("drops a bad status without touching the page", () => {
    expect(parseShowingFilters({ status: "FOO", page: "2" })).toEqual({ status: undefined, page: 2 });
  });

  test.each(["0", "-1", "abc", "1.5", ""])("page=%s becomes 1", (page) => {
    expect(parseShowingFilters({ page }).page).toBe(1);
  });

  test("uses the first value of a repeated parameter", () => {
    expect(parseShowingFilters({ status: ["CONTACTED", "FOO"] }).status).toBe("CONTACTED");
  });
});
