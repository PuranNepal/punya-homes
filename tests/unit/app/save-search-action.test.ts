import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { issueFormToken } from "@/server/security/form-token";

const SECRET = "test-signing-secret-that-is-at-least-32-chars";
vi.stubEnv("TOKEN_SIGNING_SECRET", SECRET);

const saveSearch = vi.fn();
const runOutboxNow = vi.fn(async () => ({}));
let ip: string | null = "203.0.113.1";

vi.mock("@/server/db/client", () => ({ getDb: () => ({}) }));
vi.mock("@/server/alerts/save-search", () => ({ saveSearch: (...a: unknown[]) => saveSearch(...a) }));
vi.mock("@/server/leads/outbox", () => ({ runOutboxNow: () => runOutboxNow() }));
vi.mock("next/server", () => ({ after: (fn: () => unknown) => void fn() }));
vi.mock("next/headers", () => ({ headers: async () => new Headers(ip ? { "x-forwarded-for": ip } : {}) }));

import { submitSaveSearch, type SaveSearchState } from "@/app/search/save-search-actions";

const NOW = new Date("2026-11-28T15:00:00Z");
const idle: SaveSearchState = { status: "idle", token: "x" };
let emailN = 0;
let n = 0;

function token(ageMs = 10_000) {
  return issueFormToken(SECRET, new Date(NOW.getTime() - ageMs));
}
function form(fields: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}
const valid = (extra: Record<string, string> = {}) => ({
  name: "Test Buyer",
  email: `buyer${++emailN}@example.com`,
  searchName: "Franklin · 3+ beds",
  frequency: "daily",
  alertsConsent: "on",
  query: "city=franklin&beds=3",
  token: token(),
  ...extra,
});

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  vi.clearAllMocks();
  saveSearch.mockResolvedValue({ savedSearchId: "s1", duplicate: false });
  ip = `203.0.113.${++n + 1}`;
});
afterEach(() => vi.useRealTimers());

describe("submitSaveSearch", () => {
  test("success shows the masked email and saves the canonical query", async () => {
    const result = await submitSaveSearch(idle, form(valid({ email: "jordan@example.com" })));
    expect(result).toMatchObject({ status: "success", maskedEmail: "j***@example.com" });
    const input = saveSearch.mock.calls[0]![1];
    expect(input).toMatchObject({ query: "city=franklin&beds=3", frequency: "DAILY", emailNormalized: "jordan@example.com" });
    expect(runOutboxNow).toHaveBeenCalled();
  });

  test("a tampered query is re-canonicalized on the server", async () => {
    await submitSaveSearch(idle, form(valid({ query: "beds=abc&city=atlantis&evil=<script>" })));
    expect(saveSearch.mock.calls[0]![1].query).toBe("");
  });

  test("alerts consent is required", async () => {
    const fields = valid();
    delete (fields as Record<string, string>).alertsConsent;
    const result = await submitSaveSearch(idle, form(fields));
    expect(result.status).toBe("error");
    if (result.status === "error") expect(result.errors.consent).toBe("Please confirm you want email alerts.");
    expect(saveSearch).not.toHaveBeenCalled();
  });

  test("email is required here", async () => {
    const result = await submitSaveSearch(idle, form(valid({ email: "" })));
    expect(result.status === "error" && result.errors.email).toBeTruthy();
  });

  test("an unknown frequency is an error", async () => {
    const result = await submitSaveSearch(idle, form(valid({ frequency: "hourly" })));
    expect(result.status === "error" && result.errors.frequency).toBeTruthy();
  });

  test("the limit message", async () => {
    saveSearch.mockResolvedValue({ limitReached: true });
    const result = await submitSaveSearch(idle, form(valid()));
    expect(result.status === "error" && result.errors.form).toBe(
      "You already have 10 saved searches. Remove one from the link in any alert email to add another.",
    );
  });

  test("a database failure keeps values and the token", async () => {
    saveSearch.mockRejectedValue(new Error("down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const t = token();
    const result = await submitSaveSearch(idle, form(valid({ token: t })));
    expect(result.status).toBe("error");
    if (result.status === "error") {
      expect(result.errors.form).toBe("We couldn't save your search. Please try again in a moment.");
      expect(result.token).toBe(t);
      expect(result.values.name).toBe("Test Buyer");
      expect(result.values.token).toBeUndefined();
    }
  });

  test("honeypot and too-fast submissions look successful but save nothing", async () => {
    expect((await submitSaveSearch(idle, form(valid({ website: "spam" })))).status).toBe("success");
    expect((await submitSaveSearch(idle, form(valid({ token: token(1000) })))).status).toBe("success");
    expect(saveSearch).not.toHaveBeenCalled();
  });

  test("the same submission twice is idempotent (same key)", async () => {
    const t = token();
    const fields = valid({ token: t });
    await submitSaveSearch(idle, form(fields));
    await submitSaveSearch(idle, form(fields));
    const keys = saveSearch.mock.calls.map((c) => c[1].submissionToken);
    expect(keys[0]).toBe(keys[1]);
  });
});

describe("saved query", () => {
  test("page and view are not part of a saved search", async () => {
    await submitSaveSearch(idle, form(valid({ query: "city=franklin&page=3&view=map" })));
    expect(saveSearch.mock.calls[0]![1].query).toBe("city=franklin");
  });
});
