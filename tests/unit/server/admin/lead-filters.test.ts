import { describe, expect, test } from "vitest";
import { chicagoDayStart, nextDay, parseLeadFilters } from "@/server/admin/leads";

describe("parseLeadFilters", () => {
  test("accepts valid values", () => {
    expect(
      parseLeadFilters({
        q: "  ada ",
        status: "NEW",
        type: "SHOWING_REQUEST",
        city: "franklin",
        from: "2026-03-01",
        to: "2026-03-31",
        showing: "yes",
        followUp: "due",
        page: "3",
      }),
    ).toEqual({
      q: "ada",
      status: "NEW",
      type: "SHOWING_REQUEST",
      city: "franklin",
      from: "2026-03-01",
      to: "2026-03-31",
      showing: "yes",
      followUp: "due",
      page: 3,
    });
  });

  test("defaults to page 1 with nothing else", () => {
    expect(parseLeadFilters({})).toEqual({ page: 1 });
  });

  test.each([
    ["status", { status: "FOO" }],
    ["type", { type: "nope" }],
    ["city", { city: "atlantis" }],
    ["from", { from: "2026-13-40" }],
    ["to", { to: "2026-02-30" }],
    ["showing", { showing: "maybe" }],
    ["followUp", { followUp: "soon" }],
    ["q", { q: "x".repeat(500) }],
    ["q", { q: "   " }],
    ["to", { to: "9999-12-31" }],
    ["to", { to: "2999-12-31" }],
    ["from", { from: "0000-01-01" }],
    ["from", { from: "1899-12-31" }],
    ["q", { q: "\u0000" }],
    ["q", { q: " \u0000\u0007 " }],
  ])("a bad %s is dropped and the valid fields survive", (key, bad) => {
    const parsed = parseLeadFilters({ ...bad, status: key === "status" ? "FOO" : "CLOSED", city: key === "city" ? "x" : "franklin" });
    expect(parsed[key as "q"]).toBeUndefined();
    expect(parsed.page).toBe(1);
    if (key !== "status") expect(parsed.status).toBe("CLOSED");
    if (key !== "city") expect(parsed.city).toBe("franklin");
  });

  test.each(["-1", "0", "abc", "1.5", "99999999999999999999", ""])("page=%s falls back to 1", (page) => {
    expect(parseLeadFilters({ page, status: "NEW" })).toEqual({ status: "NEW", page: 1 });
  });

  test("control characters are stripped from q", () => {
    expect(parseLeadFilters({ q: "a\u0000b\u001f" }).q).toBe("ab");
  });

  test("a date at the edge of the accepted range still works end to end", () => {
    expect(parseLeadFilters({ to: "2900-12-31" }).to).toBe("2900-12-31");
    expect(() => chicagoDayStart(nextDay("2900-12-31"))).not.toThrow();
  });

  test("chicagoDayStart never throws, even for junk", () => {
    expect(() => chicagoDayStart("not a date")).not.toThrow();
    expect(() => chicagoDayStart("9999-12-31")).not.toThrow();
  });

  test("an array value takes the first entry", () => {
    expect(parseLeadFilters({ status: ["QUALIFIED", "NEW"], page: ["2", "5"] })).toEqual({ status: "QUALIFIED", page: 2 });
  });
});

describe("chicagoDayStart", () => {
  test("standard time starts at 06:00 UTC", () => {
    expect(chicagoDayStart("2026-01-15").toISOString()).toBe("2026-01-15T06:00:00.000Z");
  });
  test("daylight time starts at 05:00 UTC", () => {
    expect(chicagoDayStart("2026-07-04").toISOString()).toBe("2026-07-04T05:00:00.000Z");
  });
  test("spring-forward day (2026-03-08) starts in standard time, the next day in daylight time", () => {
    expect(chicagoDayStart("2026-03-08").toISOString()).toBe("2026-03-08T06:00:00.000Z");
    expect(chicagoDayStart("2026-03-09").toISOString()).toBe("2026-03-09T05:00:00.000Z");
  });
  test("fall-back day (2026-11-01) starts in daylight time, the next day in standard time", () => {
    expect(chicagoDayStart("2026-11-01").toISOString()).toBe("2026-11-01T05:00:00.000Z");
    expect(chicagoDayStart("2026-11-02").toISOString()).toBe("2026-11-02T06:00:00.000Z");
  });
  test("a day range is 23 hours on spring-forward and 25 on fall-back", () => {
    const hours = (d: string) => (chicagoDayStart(nextDay(d)).getTime() - chicagoDayStart(d).getTime()) / 3_600_000;
    expect(hours("2026-03-08")).toBe(23);
    expect(hours("2026-11-01")).toBe(25);
    expect(hours("2026-05-01")).toBe(24);
  });
  test("nextDay crosses month and year ends", () => {
    expect(nextDay("2026-12-31")).toBe("2027-01-01");
    expect(nextDay("2026-02-28")).toBe("2026-03-01");
  });
});
