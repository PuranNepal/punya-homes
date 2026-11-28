import { describe, expect, it } from "vitest";
import {
  CONTACT_NOTICE_VERSION,
  MARKETING_CONSENT_VERSION,
  normalizeEmail,
  normalizePhone,
  todayInChicago,
  validateInquiry,
} from "@/domain/inquiry";

const NOW = new Date("2026-11-22T05:30:00Z"); // still 2026-11-21 in Chicago

const base = { kind: "contact", name: "Jo Buyer", email: "jo@example.com", message: "Hello" };

describe("normalizePhone", () => {
  it("normalizes common US formats", () => {
    expect(normalizePhone("615-555-0100")).toBe("+16155550100");
    expect(normalizePhone("(615) 555-0100")).toBe("+16155550100");
    expect(normalizePhone("6155550100")).toBe("+16155550100");
    expect(normalizePhone("1 (615) 555-0100")).toBe("+16155550100");
  });
  it("rejects invalid numbers", () => {
    expect(normalizePhone("555-0100")).toBeNull();
    expect(normalizePhone("015-555-0100")).toBeNull();
    expect(normalizePhone("615-155-0100")).toBeNull();
    expect(normalizePhone("26155550100")).toBeNull();
  });
});

describe("normalizeEmail / constants", () => {
  it("trims and lowercases", () => {
    expect(normalizeEmail(" Jo@Example.COM ")).toBe("jo@example.com");
  });
  it("exports versions", () => {
    expect(CONTACT_NOTICE_VERSION).toBe("contact-notice-v1");
    expect(MARKETING_CONSENT_VERSION).toBe("marketing-email-v1");
  });
});

describe("todayInChicago", () => {
  it("uses Chicago date", () => {
    expect(todayInChicago(NOW)).toBe("2026-11-21");
  });
});

describe("validateInquiry", () => {
  it("control characters in the name collapse to a single line", () => {
    const r = validateInquiry({ ...base, name: "Jordan\r\nBcc: x@evil" }, NOW);
    expect(r.ok && r.value.name).toBe("Jordan Bcc: x@evil");
  });

  it("accepts a valid contact inquiry", () => {
    const r = validateInquiry(base, NOW);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.emailNormalized).toBe("jo@example.com");
      expect(r.value.phone).toBeNull();
      expect(r.value.marketingConsent).toBe(false);
      expect(r.value.listingId).toBeNull();
    }
  });

  it("requires a name and valid email/phone", () => {
    const r = validateInquiry({ ...base, name: "  ", email: "nope", phone: "123" }, NOW);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.name).toBe("Please enter your name.");
      expect(r.errors.email).toBe("Please enter a valid email address.");
      expect(r.errors.phone).toBe("Please enter a valid US phone number.");
    }
  });

  it("requires email or phone", () => {
    const r = validateInquiry({ kind: "contact", name: "Jo", message: "Hi" }, NOW);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.contact).toBe("Please enter an email address or a phone number.");
  });

  it("accepts phone only and normalizes it", () => {
    const r = validateInquiry({ kind: "contact", name: "Jo", phone: "(615) 555-0100", message: "Hi" }, NOW);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.phoneNormalized).toBe("+16155550100");
  });

  it("requires a message for question and contact", () => {
    const r = validateInquiry({ kind: "question", name: "Jo", email: "jo@example.com" }, NOW);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.message).toBeDefined();
    const c = validateInquiry({ kind: "contact", name: "Jo", email: "jo@example.com" }, NOW);
    expect(c.ok).toBe(false);
  });

  it("rejects overlong messages", () => {
    const r = validateInquiry({ ...base, message: "x".repeat(2001) }, NOW);
    expect(r.ok).toBe(false);
  });

  it("marketing consent only for on", () => {
    const on = validateInquiry({ ...base, marketingConsent: "on" }, NOW);
    const yes = validateInquiry({ ...base, marketingConsent: "true" }, NOW);
    expect(on.ok && on.value.marketingConsent).toBe(true);
    expect(yes.ok && yes.value.marketingConsent).toBe(false);
  });

  describe("showing", () => {
    const showing = { ...base, kind: "showing", listingId: "abc", preferredDate: "2026-11-21", preferredTime: "morning" };
    it("accepts today in Chicago, rejects yesterday", () => {
      const ok = validateInquiry(showing, NOW);
      expect(ok.ok).toBe(true);
      if (ok.ok) expect(ok.value.showing).toEqual({ preferredDate: "2026-11-21", preferredTime: "morning" });
      const bad = validateInquiry({ ...showing, preferredDate: "2026-11-20" }, NOW);
      expect(bad.ok).toBe(false);
      if (!bad.ok) {
        expect(bad.errors.preferredDate).toBe("Please choose a date from today up to 90 days ahead.");
      }
    });
    it("allows today + 90, rejects today + 91", () => {
      expect(validateInquiry({ ...showing, preferredDate: "2027-02-19" }, NOW).ok).toBe(true);
      expect(validateInquiry({ ...showing, preferredDate: "2027-02-20" }, NOW).ok).toBe(false);
    });
    it("rejects impossible dates and bad time buckets", () => {
      expect(validateInquiry({ ...showing, preferredDate: "2026-02-31" }, NOW).ok).toBe(false);
      const r = validateInquiry({ ...showing, preferredTime: "midnight" }, NOW);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.errors.preferredTime).toBeDefined();
    });
    it("handles specific times", () => {
      const missing = validateInquiry({ ...showing, preferredTime: "specific" }, NOW);
      expect(!missing.ok && missing.errors.specificTime).toBe("Please choose a time between 8:00 AM and 8:00 PM.");
      const early = validateInquiry({ ...showing, preferredTime: "specific", specificTime: "07:30" }, NOW);
      expect(early.ok).toBe(false);
      const late = validateInquiry({ ...showing, preferredTime: "specific", specificTime: "20:01" }, NOW);
      expect(late.ok).toBe(false);
      const ok = validateInquiry({ ...showing, preferredTime: "specific", specificTime: "14:00" }, NOW);
      expect(ok.ok).toBe(true);
      if (ok.ok) expect(ok.value.showing?.preferredTime).toBe("14:00");
    });
    it("requires a listing id", () => {
      const r = validateInquiry({ ...showing, listingId: "" }, NOW);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.errors.form).toBeDefined();
    });
  });

  it("requires a listing id for property_info", () => {
    expect(validateInquiry({ ...base, kind: "property_info" }, NOW).ok).toBe(false);
    const ok = validateInquiry({ ...base, kind: "property_info", listingId: "abc" }, NOW);
    expect(ok.ok).toBe(true);
  });

  it("rejects an unknown kind", () => {
    const r = validateInquiry({ ...base, kind: "spam" }, NOW);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.form).toBeDefined();
  });

  describe("consultation", () => {
    const consult = { kind: "consultation", name: "Jo", email: "jo@example.com" };
    it("drops invalid preferences without error", () => {
      const r = validateInquiry({ ...consult, minPrice: "abc", maxPrice: "500000", beds: "3", location: " Nashville " }, NOW);
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.value.preferences).toEqual({ location: "Nashville", maxPrice: 500000, beds: 3 });
    });
    it("omits preferences when none are valid", () => {
      const r = validateInquiry({ ...consult, minPrice: "abc" }, NOW);
      expect(r.ok && r.value.preferences).toBeUndefined();
    });
  });
});

describe("saved_homes kind", () => {
  const saved = { kind: "saved_homes", name: "Jo Buyer", email: "jo@example.com" };

  it("valid list of ids", () => {
    const r = validateInquiry({ ...saved, savedListingIds: "demo-0002, demo-0001,demo-0002" }, NOW);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.kind).toBe("saved_homes");
      expect(r.value.savedListingIds).toEqual(["demo-0002", "demo-0001"]);
      expect(r.value.message).toBeNull();
    }
  });

  it("no ids is a form error", () => {
    const r = validateInquiry({ ...saved, savedListingIds: "" }, NOW);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.form).toBeDefined();
  });

  it("more than 20 ids is a form error", () => {
    const ids = Array.from({ length: 21 }, (_, i) => `demo-${i}`).join(",");
    const r = validateInquiry({ ...saved, savedListingIds: ids }, NOW);
    expect(r.ok).toBe(false);
  });
});
