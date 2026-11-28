import { describe, expect, test } from "vitest";
import { SITE_DEFAULTS } from "@/config/site-defaults";
import {
  agentNotificationEmail,
  alertConfirmationEmail,
  manageLinkEmail,
  visitorConfirmationEmail,
  type InquiryEmailData,
} from "@/server/email/templates";

const data: InquiryEmailData = {
  kind: "SHOWING_REQUEST",
  leadName: "Jordan Lee",
  email: "jordan@example.com",
  phone: "(615) 555-0100",
  message: "Hello",
  listing: { mlsId: "DEMO-0001", line1: "1 Main St", city: "Nashville", postalCode: "37201", price: 500000 },
  listingFound: true,
  showing: { preferredDate: "2026-11-28", preferredTime: "afternoon" },
  preferences: null,
  marketingConsent: false,
  receivedAt: new Date("2026-11-21T18:00:00Z"),
};

describe("email templates", () => {
  test("agent subject for a showing", () => {
    expect(agentNotificationEmail(data, SITE_DEFAULTS).subject).toBe("New showing request: Jordan Lee");
  });

  test("agent email includes listing, MLS number, consent and Chicago time", () => {
    const m = agentNotificationEmail(data, SITE_DEFAULTS);
    expect(m.text).toContain("DEMO-0001");
    expect(m.text).toContain("Marketing consent: No");
    expect(m.text).toContain("12:00");
  });

  test("agent email warns when the listing was not found", () => {
    const m = agentNotificationEmail({ ...data, listingFound: false }, SITE_DEFAULTS);
    expect(m.text).toContain("could not be found");
  });

  test("agent email names the listing id and warns when the listing lookup failed", () => {
    const m = agentNotificationEmail({ ...data, listing: null, listingFound: null, listingId: "demo-0042" }, SITE_DEFAULTS);
    expect(m.text).toContain("Listing ID: demo-0042");
    expect(m.text).toContain("could not be loaded");
  });

  test("control characters in the name cannot break the subject header", () => {
    const m = agentNotificationEmail({ ...data, leadName: "Jordan\r\nBcc: x@evil" }, SITE_DEFAULTS);
    expect(m.subject).toBe("New showing request: Jordan Bcc: x@evil");
    expect(m.subject).not.toMatch(/[\r\n]/);
  });

  test("names are HTML-escaped", () => {
    const m = agentNotificationEmail({ ...data, leadName: "<script>" }, SITE_DEFAULTS);
    expect(m.html).toContain("&lt;script&gt;");
    expect(m.html).not.toContain("<script>");
  });

  test("visitor email has the success sentence and brokerage, no marketing", () => {
    const m = visitorConfirmationEmail(data, SITE_DEFAULTS);
    expect(m.subject).toBe("We received your request — Punya Homes");
    expect(m.text).toContain(
      "Your showing request has been received. Punya will contact you to confirm availability.",
    );
    expect(m.text).toContain("Realty ONE Group Music City");
    expect(m.html).toContain("Realty ONE Group Music City");
    expect(m.text.toLowerCase()).not.toContain("newsletter");
    expect(m.html.toLowerCase()).not.toContain("newsletter");
  });

  test("other kinds use the generic success sentence; brokerage phone only when set", () => {
    const m = visitorConfirmationEmail({ ...data, kind: "CONTACT", showing: null }, SITE_DEFAULTS);
    expect(m.text).toContain("Thank you — your message has been sent. Punya will get back to you soon.");
    expect(m.text).not.toContain("Phone");
    const withPhone = visitorConfirmationEmail(data, { ...SITE_DEFAULTS, brokeragePhone: "615-555-0199" });
    expect(withPhone.text).toContain("615-555-0199");
  });
});

describe("saved homes list email", () => {
  const saved = {
    ...data,
    kind: "SAVED_HOMES" as const,
    listing: null,
    listingFound: null,
    showing: null,
    savedListings: [
      { listingId: "demo-0001", found: true, snapshot: { mlsId: "DEMO-0001", line1: "1 <b>Main</b> St", city: "Franklin", postalCode: "37064", price: 450000 } },
      { listingId: "demo-0009", found: false, snapshot: null },
    ],
  };

  test("agent subject and one row per home", () => {
    const m = agentNotificationEmail(saved, SITE_DEFAULTS);
    expect(m.subject).toBe("New saved homes list: Jordan Lee");
    expect(m.text).toContain("DEMO-0001");
    expect(m.text).toContain("$450,000");
    expect(m.text).toContain("demo-0009 — listing not found");
  });

  test("home details are escaped in HTML", () => {
    const m = agentNotificationEmail(saved, SITE_DEFAULTS);
    expect(m.html).toContain("1 &lt;b&gt;Main&lt;/b&gt; St");
    expect(m.html).not.toContain("<b>Main</b>");
  });

  test("visitor gets the generic success copy", () => {
    expect(visitorConfirmationEmail(saved, SITE_DEFAULTS).text).toContain(
      "Thank you — your message has been sent. Punya will get back to you soon.",
    );
  });
});

describe("alert confirmation email", () => {
  const msg = () =>
    alertConfirmationEmail(
      {
        name: "Jordan <Lee>",
        searchName: "Franklin\r\nBcc: x@evil",
        frequency: "DAILY",
        confirmUrl: "https://demo.example.app/alerts/confirm/abc.def",
      },
      SITE_DEFAULTS,
    );

  test("subject, absolute confirm link, and the ignore line", () => {
    const m = msg();
    expect(m.subject).toBe("Confirm your home alerts — Punya Homes");
    expect(m.text).toContain("https://demo.example.app/alerts/confirm/abc.def");
    expect(m.html).toContain('href="https://demo.example.app/alerts/confirm/abc.def"');
    expect(m.text).toContain("If you didn't ask for this, ignore this email — you won't get any alerts.");
    expect(m.text).toContain("Realty ONE Group Music City");
  });

  test("values are escaped and the search name cannot break lines", () => {
    const m = msg();
    expect(m.html).toContain("Jordan &lt;Lee&gt;");
    expect(m.text).not.toContain("\r\nBcc");
  });
});

describe("manage link email", () => {
  test("subject and absolute manage link", () => {
    const m = manageLinkEmail({ name: "Jordan", manageUrl: "https://demo.example.app/alerts/manage/abc.def" }, SITE_DEFAULTS);
    expect(m.subject).toBe("Your Punya Homes alert settings");
    expect(m.html).toContain('href="https://demo.example.app/alerts/manage/abc.def"');
    expect(m.text).toContain("Realty ONE Group Music City");
    expect(m.tag).toBe("alert_manage_link");
  });
});
