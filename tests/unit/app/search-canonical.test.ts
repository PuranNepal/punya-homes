import { describe, expect, test } from "vitest";
import { resolveSearchRedirect } from "@/app/search/canonical";
import { MARKETS } from "@/config/markets";
import { parseSearchParams, type RawParams } from "@/domain/search-params";

const redirectFor = (raw: RawParams, totalPages: number | null = 5) =>
  resolveSearchRedirect(raw, parseSearchParams(raw, MARKETS), totalPages);

describe("resolveSearchRedirect", () => {
  test("invalid params redirect to a clean URL", () => {
    expect(redirectFor({ beds: "abc" })).toBe("/search");
  });

  test("blank params from a no-JS form submit are removed", () => {
    expect(redirectFor({ q: "", minPrice: "", maxPrice: "", beds: "", baths: "" })).toBe("/search");
  });

  test("canonical query needs no redirect", () => {
    expect(redirectFor({ city: "franklin", beds: "3" })).toBeNull();
    expect(redirectFor({})).toBeNull();
  });

  test("space encoded as %20 or + is the same canonical value", () => {
    expect(redirectFor({ q: "Mount Juliet" })).toBeNull();
  });

  test("out-of-order params redirect to canonical order", () => {
    expect(redirectFor({ beds: "3", city: "franklin" })).toBe("/search?city=franklin&beds=3");
  });

  test("page beyond the last page is clamped", () => {
    expect(redirectFor({ page: "9" }, 5)).toBe("/search?page=5");
  });

  test("page with no results is dropped", () => {
    expect(redirectFor({ city: "columbia", page: "2" }, 0)).toBe("/search?city=columbia");
  });

  test("unknown totals do not clamp", () => {
    expect(redirectFor({ page: "9" }, null)).toBeNull();
  });
});
