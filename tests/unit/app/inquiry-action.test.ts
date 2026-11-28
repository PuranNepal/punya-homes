import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { issueFormToken, verifyFormToken } from "@/server/security/form-token";

const SECRET = "test-signing-secret-that-is-at-least-32-chars";
vi.stubEnv("TOKEN_SIGNING_SECRET", SECRET);

const recordInquiry = vi.fn();
const getById = vi.fn();
const runOutboxNow = vi.fn(async () => ({}));
let ip: string | null = "203.0.113.1";

vi.mock("@/server/db/client", () => ({ getDb: () => ({}) }));
vi.mock("@/server/leads/record-inquiry", () => ({ recordInquiry: (...a: unknown[]) => recordInquiry(...a) }));
vi.mock("@/server/listings/listing-service", () => ({ getListingService: () => ({ getById: (id: string) => getById(id) }) }));
vi.mock("@/server/leads/outbox", () => ({ runOutboxNow: () => runOutboxNow() }));
vi.mock("next/server", () => ({ after: (fn: () => unknown) => void fn() }));
vi.mock("next/headers", () => ({ headers: async () => new Headers(ip ? { "x-forwarded-for": ip } : {}) }));

import { submitInquiry, type InquiryFormState } from "@/app/inquiry/actions";

let emailN = 0;
const idle: InquiryFormState = { status: "idle", token: "x" };
const NOW = new Date("2026-11-21T15:00:00Z");

function token(ageMs = 10_000) {
  return issueFormToken(SECRET, new Date(NOW.getTime() - ageMs));
}
function form(fields: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}
const contact = (extra: Record<string, string> = {}) => ({
  kind: "contact",
  name: "Test Buyer",
  email: `buyer${++emailN}@example.com`,
  message: "Hello there",
  token: token(),
  ...extra,
});
const showing = (extra: Record<string, string> = {}) => ({
  kind: "showing",
  name: "Test Buyer",
  email: `buyer${++emailN}@example.com`,
  listingId: "demo-1",
  preferredDate: "2026-11-25",
  preferredTime: "morning",
  token: token(),
  ...extra,
});

let n = 0;
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  vi.clearAllMocks();
  recordInquiry.mockResolvedValue({ inquiryId: "i1", leadId: "l1", duplicate: false });
  getById.mockResolvedValue(null);
  ip = `203.0.113.${++n + 1}`;
});

afterEach(() => {
  vi.useRealTimers();
});

describe("retries and rate limiting", () => {
  test("validation error keeps the token, so an immediate fixed resubmit is stored", async () => {
    const t = token();
    const bad = await submitInquiry(idle, form(contact({ token: t, name: "" })));
    expect(bad.status).toBe("error");
    expect(bad.token).toBe(t);
    const again = await submitInquiry(bad, form(contact({ token: bad.token })));
    expect(again.status).toBe("success");
    expect(recordInquiry).toHaveBeenCalledTimes(1);
  });

  test("a failed write keeps the token; the retry reuses the same submissionToken", async () => {
    recordInquiry.mockRejectedValueOnce(new Error("db down"));
    const fields = contact();
    const failed = await submitInquiry(idle, form(fields));
    expect(failed.status).toBe("error");
    const retry = await submitInquiry(failed, form({ ...fields, token: failed.token }));
    expect(retry.status).toBe("success");
    expect(recordInquiry).toHaveBeenCalledTimes(2);
    expect(recordInquiry.mock.calls[1]![1].submissionToken).toBe(recordInquiry.mock.calls[0]![1].submissionToken);
  });

  test("an expired token is replaced by one that is usable immediately", async () => {
    const r = await submitInquiry(idle, form(contact({ token: token(25 * 3600_000) })));
    expect(r.status).toBe("error");
    expect(verifyFormToken(r.token, SECRET, new Date())).toMatchObject({ ok: true });
  });

  test("no IP headers: valid submissions are not capped by a shared IP bucket", async () => {
    ip = null;
    for (let i = 0; i < 7; i++) {
      const r = await submitInquiry(idle, form(contact({ token: token() })));
      expect(r.status).toBe("success");
    }
    expect(recordInquiry).toHaveBeenCalledTimes(7);
  });

  test("invalid submissions do not count toward the IP limit", async () => {
    for (let i = 0; i < 6; i++) {
      const r = await submitInquiry(idle, form(contact({ token: token(), name: "" })));
      expect(r.status === "error" && r.errors.form).toBeFalsy();
    }
    const ok = await submitInquiry(idle, form(contact({ token: token() })));
    expect(ok.status).toBe("success");
  });
});

describe("idempotency key", () => {
  test("same token and same content gives the same submissionToken (a true double submit dedupes)", async () => {
    const fields = contact();
    await submitInquiry(idle, form(fields));
    await submitInquiry(idle, form(fields));
    const [a, b] = recordInquiry.mock.calls.map((c) => c[1].submissionToken);
    expect(a).toBe(b);
  });

  test("same token reused for different content gives a different submissionToken (both are stored)", async () => {
    const t = token();
    await submitInquiry(idle, form(showing({ token: t, email: "same@example.com" })));
    await submitInquiry(idle, form(contact({ token: t, email: "same@example.com", kind: "question", message: "Is it near a park?" })));
    const [a, b] = recordInquiry.mock.calls.map((c) => c[1].submissionToken);
    expect(a).toBeTruthy();
    expect(b).not.toBe(a);
    expect(verifyFormToken(t, SECRET, NOW)).toMatchObject({ ok: true });
    const nonce = (verifyFormToken(t, SECRET, NOW) as { nonce: string }).nonce;
    expect(a!.startsWith(nonce)).toBe(true);
    expect(b!.startsWith(nonce)).toBe(true);
  });

  test("a different showing time on the same token is a different inquiry", async () => {
    const t = token();
    await submitInquiry(idle, form(showing({ token: t, email: "same@example.com" })));
    await submitInquiry(idle, form(showing({ token: t, email: "same@example.com", preferredTime: "evening" })));
    const [a, b] = recordInquiry.mock.calls.map((c) => c[1].submissionToken);
    expect(b).not.toBe(a);
  });
});

describe("submitInquiry", () => {
  test("honeypot gives fake success and stores nothing", async () => {
    const r = await submitInquiry(idle, form(contact({ website: "http://spam" })));
    expect(r.status).toBe("success");
    expect(recordInquiry).not.toHaveBeenCalled();
  });

  test("too-fast token gives fake success and stores nothing", async () => {
    const r = await submitInquiry(idle, form(contact({ token: token(1000) })));
    expect(r.status).toBe("success");
    expect(recordInquiry).not.toHaveBeenCalled();
    expect(runOutboxNow).not.toHaveBeenCalled();
  });

  test("expired token returns a form error", async () => {
    const r = await submitInquiry(idle, form(contact({ token: token(25 * 3600_000) })));
    expect(r.status).toBe("error");
    if (r.status === "error") expect(r.errors.form).toBe("This form has expired. Please submit it again.");
    expect(recordInquiry).not.toHaveBeenCalled();
  });

  test("6th submission from the same IP is rate limited, values kept", async () => {
    let last!: InquiryFormState;
    for (let i = 0; i < 6; i++) last = await submitInquiry(idle, form(contact({ email: `b${i}@example.com`, token: token() })));
    expect(last.status).toBe("error");
    if (last.status === "error") {
      expect(last.errors.form).toBe("Too many requests. Please wait a few minutes and try again.");
      expect(last.values.name).toBe("Test Buyer");
    }
    expect(recordInquiry).toHaveBeenCalledTimes(5);
  });

  test("validation errors are returned with typed values, never token or honeypot", async () => {
    const r = await submitInquiry(idle, form(contact({ name: "", website: "" })));
    expect(r.status).toBe("error");
    if (r.status === "error") {
      expect(r.errors.name).toBeTruthy();
      expect(r.values.email).toMatch(/^buyer\d+@example\.com$/);
      expect(r.values).not.toHaveProperty("token");
      expect(r.values).not.toHaveProperty("website");
    }
  });

  test("showing uses the server snapshot, not posted price", async () => {
    getById.mockResolvedValue({
      ref: { providerKey: "mock", listingId: "demo-1" },
      mlsId: "MLS1",
      price: 450000,
      address: { line1: "1 Main St", city: "Franklin", postalCode: "37064", displayAddress: true },
    });
    const r = await submitInquiry(idle, form(showing({ price: "1" })));
    expect(r.status).toBe("success");
    const input = recordInquiry.mock.calls[0]![1];
    expect(input.listing).toEqual({
      providerKey: "mock",
      listingId: "demo-1",
      found: true,
      snapshot: { mlsId: "MLS1", line1: "1 Main St", city: "Franklin", postalCode: "37064", price: 450000 },
    });
    expect(input.submissionToken).toBeTruthy();
  });

  test("withheld address yields null line1", async () => {
    getById.mockResolvedValue({
      ref: { providerKey: "mock", listingId: "demo-1" },
      mlsId: "MLS1",
      price: 450000,
      address: { line1: "1 Main St", city: "Franklin", postalCode: "37064", displayAddress: false },
    });
    await submitInquiry(idle, form(showing()));
    expect(recordInquiry.mock.calls[0]![1].listing.snapshot.line1).toBeNull();
  });

  test("unknown listing is still recorded with found false", async () => {
    const r = await submitInquiry(idle, form(showing({ listingId: "nope" })));
    expect(r.status).toBe("success");
    expect(recordInquiry.mock.calls[0]![1].listing).toMatchObject({ listingId: "nope", found: false, snapshot: null });
  });

  test("a listing lookup failure still records the lead, with an unknown listing", async () => {
    getById.mockRejectedValue(new Error("provider down"));
    const r = await submitInquiry(idle, form(showing()));
    expect(r.status).toBe("success");
    expect(recordInquiry).toHaveBeenCalledTimes(1);
    expect(recordInquiry.mock.calls[0]![1].listing).toEqual({
      providerKey: "unknown",
      listingId: "demo-1",
      found: null,
      snapshot: null,
    });
  });

  test("recordInquiry throwing returns a form error without throwing", async () => {
    recordInquiry.mockRejectedValue(new Error("db down"));
    const r = await submitInquiry(idle, form(contact()));
    expect(r.status).toBe("error");
    if (r.status === "error") {
      expect(r.errors.form).toBe("We couldn't send your message. Please try again in a moment.");
      expect(r.values.name).toBe("Test Buyer");
    }
  });

  test("success returns a new token and the kind", async () => {
    const submitted = token();
    const r = await submitInquiry(idle, form(contact({ token: submitted })));
    expect(r).toMatchObject({ status: "success", kind: "contact" });
    expect(r.token).not.toBe(submitted);
    expect(runOutboxNow).toHaveBeenCalled();
  });
});

describe("saved homes sent to Punya", () => {
  const savedHomes = (extra: Record<string, string> = {}) => ({
    kind: "saved_homes",
    name: "Test Buyer",
    email: `buyer${++emailN}@example.com`,
    savedListingIds: "demo-1,demo-2,demo-3",
    token: token(),
    ...extra,
  });

  test("each saved home is looked up on the server; posted prices are ignored", async () => {
    getById.mockImplementation(async (id: string) =>
      id === "demo-3"
        ? null
        : {
            ref: { providerKey: "mock", listingId: id },
            mlsId: id.toUpperCase(),
            price: 450000,
            address: { line1: `${id} Main St`, city: "Franklin", postalCode: "37064", displayAddress: true },
          },
    );
    const result = await submitInquiry(idle, form(savedHomes({ price: "1" })));
    expect(result.status).toBe("success");
    const input = recordInquiry.mock.calls[0]![1];
    expect(input.kind).toBe("saved_homes");
    expect(input.savedListings).toEqual([
      { listingId: "demo-1", found: true, snapshot: { mlsId: "DEMO-1", line1: "demo-1 Main St", city: "Franklin", postalCode: "37064", price: 450000 } },
      { listingId: "demo-2", found: true, snapshot: { mlsId: "DEMO-2", line1: "demo-2 Main St", city: "Franklin", postalCode: "37064", price: 450000 } },
      { listingId: "demo-3", found: false, snapshot: null },
    ]);
  });

  test("a lookup failure keeps the lead (that home marked unknown)", async () => {
    getById.mockRejectedValue(new Error("down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await submitInquiry(idle, form(savedHomes({ savedListingIds: "demo-1" })));
    expect(result.status).toBe("success");
    expect(recordInquiry.mock.calls[0]![1].savedListings).toEqual([{ listingId: "demo-1", found: null, snapshot: null }]);
  });

  test("different saved lists on the same token are both stored", async () => {
    const t = token();
    await submitInquiry(idle, form(savedHomes({ token: t, email: "same@example.com", savedListingIds: "demo-1" })));
    await submitInquiry(idle, form(savedHomes({ token: t, email: "same@example.com", savedListingIds: "demo-2" })));
    const keys = recordInquiry.mock.calls.map((c) => c[1].submissionToken);
    expect(new Set(keys).size).toBe(2);
  });
});
