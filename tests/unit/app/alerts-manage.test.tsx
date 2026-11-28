import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { issueFormToken } from "@/server/security/form-token";

const SECRET = "test-signing-secret-that-is-at-least-32-chars";
vi.stubEnv("TOKEN_SIGNING_SECRET", SECRET);

const requestManageLink = vi.fn<(...a: unknown[]) => Promise<void>>(async () => undefined);
let ip = "203.0.113.1";

vi.mock("@/server/db/client", () => ({ getDb: () => ({}) }));
vi.mock("@/server/alerts/manage", () => ({ requestManageLink: (...a: unknown[]) => requestManageLink(...a) }));
vi.mock("@/server/listings/listing-service", () => ({ getListingService: () => ({}) }));
vi.mock("@/server/leads/outbox", () => ({ runOutboxNow: async () => ({}) }));
vi.mock("next/server", () => ({ after: (fn: () => unknown) => void fn() }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": ip }) }));

import { requestManageLinkAction, type ManageLinkState } from "@/app/alerts/actions";

const NOW = new Date("2026-11-28T15:00:00Z");
const idle: ManageLinkState = { status: "idle", token: "x" };
let n = 0;

function form(fields: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}
const token = (ageMs = 10_000) => issueFormToken(SECRET, new Date(NOW.getTime() - ageMs));

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  vi.clearAllMocks();
  ip = `203.0.113.${++n + 1}`;
});
afterEach(() => vi.useRealTimers());

describe("requestManageLinkAction", () => {
  test("known and unknown emails get the same answer", async () => {
    const a = await requestManageLinkAction(idle, form({ email: "ada@example.com", token: token() }));
    const b = await requestManageLinkAction(idle, form({ email: "nobody@example.com", token: token() }));
    expect(a.status).toBe("sent");
    expect(b.status).toBe("sent");
    expect(Object.keys(a)).toEqual(Object.keys(b));
    expect(requestManageLink.mock.calls.map((c) => c[1])).toEqual(["ada@example.com", "nobody@example.com"]);
  });

  test("the email is normalized before lookup", async () => {
    await requestManageLinkAction(idle, form({ email: "  Ada@Example.COM ", token: token() }));
    expect(requestManageLink.mock.calls[0]![1]).toBe("ada@example.com");
  });

  test("a filled honeypot or a too-fast submit looks sent but looks nothing up", async () => {
    expect((await requestManageLinkAction(idle, form({ email: "a@example.com", token: token(), website: "x" }))).status).toBe("sent");
    expect((await requestManageLinkAction(idle, form({ email: "a@example.com", token: token(500) }))).status).toBe("sent");
    expect(requestManageLink).not.toHaveBeenCalled();
  });

  test("an invalid email is an error that keeps the token", async () => {
    const t = token();
    const result = await requestManageLinkAction(idle, form({ email: "not-an-email", token: t }));
    expect(result).toMatchObject({ status: "error", token: t, error: "Please enter a valid email address." });
  });

  test("repeated requests for one email stay neutral and stop looking up", async () => {
    for (let i = 0; i < 5; i++) {
      ip = `198.51.100.${i + 1}`;
      expect((await requestManageLinkAction(idle, form({ email: "same@example.com", token: token() }))).status).toBe("sent");
    }
    expect(requestManageLink).toHaveBeenCalledTimes(3);
  });

  test("a database error still answers neutrally", async () => {
    requestManageLink.mockRejectedValueOnce(new Error("db down"));
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await requestManageLinkAction(idle, form({ email: "x@example.com", token: token() }))).status).toBe("sent");
    spy.mockRestore();
  });
});
