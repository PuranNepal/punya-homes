import type { InquiryType } from "@/generated/prisma/client";
import type { SiteSettings } from "@/config/site-defaults";
import type { ListingSnapshot, SavedListingEntry } from "@/server/leads/record-inquiry";
import type { EmailMessage } from "./email-provider";
import type { AlertHome } from "@/server/alerts/run-alerts";

export type InquiryEmailData = {
  kind: InquiryType;
  leadName: string;
  email: string | null;
  phone: string | null;
  message: string | null;
  listing: ListingSnapshot | null;
  /** null: the lookup failed (or there is no listing). */
  listingFound: boolean | null;
  /** The listing reference the visitor asked about, when any. */
  listingId?: string | null;
  showing: { preferredDate: string; preferredTime: string } | null;
  preferences: unknown;
  marketingConsent: boolean;
  receivedAt: Date;
  /** SAVED_HOMES: each saved home as looked up on the server. */
  savedListings?: SavedListingEntry[] | null;
};

type Built = Omit<EmailMessage, "to">;

const KIND_LABEL: Record<InquiryType, string> = {
  CONTACT: "contact message",
  PROPERTY_INFO: "property info request",
  QUESTION: "question",
  SHOWING_REQUEST: "showing request",
  CONSULTATION: "consultation request",
  SAVED_HOMES: "saved homes list",
  ALERT_REQUEST: "saved search",
};

const ASKED_ABOUT: Record<InquiryType, string> = {
  CONTACT: "a general message",
  PROPERTY_INFO: "information about a property",
  QUESTION: "a question",
  SHOWING_REQUEST: "a showing",
  CONSULTATION: "a consultation",
  SAVED_HOMES: "your saved homes",
  ALERT_REQUEST: "alerts for a saved search",
};

const SHOWING_SUCCESS = "Your showing request has been received. Punya will contact you to confirm availability.";
const GENERIC_SUCCESS = "Thank you — your message has been sent. Punya will get back to you soon.";

/** Makes a value safe for an email header: control characters (CR, LF, tab, NUL, DEL...) become spaces, whitespace collapses. */
export function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n\t\x00-\x1f\x7f]+/g, " ").replace(/\s+/g, " ").trim();
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function chicagoTime(d: Date): string {
  return `${new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(d)} (Central Time)`;
}

function listingLine(l: ListingSnapshot): string {
  const parts = [l.line1, `${l.city} ${l.postalCode}`].filter(Boolean).join(", ");
  const price = l.price === null ? "" : ` — $${l.price.toLocaleString("en-US")}`;
  return `${parts}${price}`;
}

type Row = [label: string, value: string];

function preferenceRows(prefs: unknown): Row[] {
  if (!prefs || typeof prefs !== "object") return [];
  return Object.entries(prefs as Record<string, unknown>)
    .filter(([k, v]) => v !== null && v !== undefined && v !== "" && k !== "savedSearchId")
    .map(([k, v]) => [`Preference ${k}`, String(v)] as Row);
}

function brokerageLines(s: SiteSettings): string[] {
  const lines = [s.agentDisplayName, s.agentTitle, s.brokerageName];
  if (s.brokeragePhone) lines.push(`Phone: ${s.brokeragePhone}`);
  return lines;
}

type Action = { label: string; url: string };

function render(
  heading: string,
  intro: string[],
  rows: Row[],
  warning: string | null,
  s: SiteSettings,
  actions: Action[] = [],
  outro: string[] = [],
) {
  const block = brokerageLines(s);
  const textParts = [heading, "", ...intro];
  if (warning) textParts.push("", `WARNING: ${warning}`);
  if (rows.length) textParts.push("", ...rows.map(([k, v]) => `${k}: ${v}`));
  if (actions.length) textParts.push("", ...actions.map((a) => `${a.label}: ${a.url}`));
  if (outro.length) textParts.push("", ...outro);
  textParts.push("", "--", ...block);

  const htmlParts = [`<h2>${escapeHtml(heading)}</h2>`, ...intro.map((p) => `<p>${escapeHtml(p)}</p>`)];
  if (warning) htmlParts.push(`<p><strong>Warning: ${escapeHtml(warning)}</strong></p>`);
  if (rows.length) {
    htmlParts.push(
      "<table>" +
        rows
          .map(([k, v]) => `<tr><th align="left">${escapeHtml(k)}</th><td>${escapeHtml(v)}</td></tr>`)
          .join("") +
        "</table>",
    );
  }
  for (const a of actions) htmlParts.push(`<p><a href="${escapeHtml(a.url)}">${escapeHtml(a.label)}</a></p>`);
  htmlParts.push(...outro.map((p) => `<p>${escapeHtml(p)}</p>`));
  htmlParts.push("<hr>", `<p>${block.map(escapeHtml).join("<br>")}</p>`);
  return { text: textParts.join("\n"), html: `<!doctype html><html><body>${htmlParts.join("")}</body></html>` };
}

export function agentNotificationEmail(d: InquiryEmailData, settings: SiteSettings): Built {
  const rows: Row[] = [
    ["Type", KIND_LABEL[d.kind]],
    ["Name", d.leadName],
    ["Email", d.email ?? "(not provided)"],
    ["Phone", d.phone ?? "(not provided)"],
    ["Message", d.message ?? "(none)"],
  ];
  if (d.listing) {
    rows.push(["Listing", listingLine(d.listing)], ["MLS #", d.listing.mlsId ?? "(none)"]);
  } else if (d.listingId) {
    rows.push(["Listing ID", d.listingId]);
  }
  if (d.showing) {
    rows.push(["Preferred date", d.showing.preferredDate], ["Preferred time", d.showing.preferredTime]);
  }
  (d.savedListings ?? []).forEach((home, i) => {
    rows.push([
      `Home ${i + 1}`,
      home.snapshot
        ? `${home.snapshot.mlsId ?? home.listingId} — ${listingLine(home.snapshot)}`
        : `${home.listingId} — ${home.found === null ? "details could not be loaded" : "listing not found"}`,
    ]);
  });
  rows.push(...preferenceRows(d.preferences));
  rows.push(["Marketing consent", d.marketingConsent ? "Yes" : "No"], ["Received", chicagoTime(d.receivedAt)]);
  const warning =
    d.listingFound === false
      ? "The listing could not be found when this request was received."
      : d.listingFound === null && d.listingId && !d.listing
        ? "The listing details could not be loaded when this request was received."
        : null;
  const { text, html } = render(`New ${KIND_LABEL[d.kind]}`, [], rows, warning, settings);
  return { subject: sanitizeHeaderValue(`New ${KIND_LABEL[d.kind]}: ${d.leadName}`), text, html, tag: "agent_notification" };
}

export function visitorConfirmationEmail(d: InquiryEmailData, settings: SiteSettings): Built {
  const success = d.kind === "SHOWING_REQUEST" ? SHOWING_SUCCESS : GENERIC_SUCCESS;
  const rows: Row[] = [["You asked about", ASKED_ABOUT[d.kind]]];
  if (d.listing) rows.push(["Property", listingLine(d.listing)]);
  if (d.showing) rows.push(["Preferred date", d.showing.preferredDate], ["Preferred time", d.showing.preferredTime]);
  const { text, html } = render(
    "We received your request",
    [`Hi ${d.leadName},`, success],
    rows,
    null,
    settings,
  );
  return { subject: "We received your request — Punya Homes", text, html, tag: "visitor_confirmation" };
}

export const FREQUENCY_LABEL: Record<"INSTANT" | "DAILY" | "WEEKLY", string> = {
  INSTANT: "As soon as new homes match",
  DAILY: "Once a day",
  WEEKLY: "Once a week",
};

export type AlertConfirmationData = {
  name: string;
  searchName: string;
  frequency: keyof typeof FREQUENCY_LABEL;
  confirmUrl: string;
};

/** Sent when a search is saved. Nothing is subscribed until the visitor clicks Confirm on the page it opens. */
export function alertConfirmationEmail(d: AlertConfirmationData, settings: SiteSettings): Built {
  const searchName = sanitizeHeaderValue(d.searchName);
  const { text, html } = render(
    "Confirm your home alerts",
    [`Hi ${sanitizeHeaderValue(d.name)},`, "Please confirm that you want email alerts for this saved search."],
    [
      ["Search", searchName],
      ["How often", FREQUENCY_LABEL[d.frequency]],
    ],
    null,
    settings,
    [{ label: "Confirm alerts", url: d.confirmUrl }],
    ["If you didn't ask for this, ignore this email — you won't get any alerts."],
  );
  return { subject: "Confirm your home alerts — Punya Homes", text, html, tag: "alert_confirmation" };
}

export type ManageLinkData = { name: string; manageUrl: string };

/** Sent when someone asks for a link to manage their saved searches. */
export function manageLinkEmail(d: ManageLinkData, settings: SiteSettings): Built {
  const { text, html } = render(
    "Your alert settings",
    [`Hi ${sanitizeHeaderValue(d.name)},`, "Use this link to change, pause, or stop your home alerts."],
    [],
    null,
    settings,
    [{ label: "Manage your alerts", url: d.manageUrl }],
    ["If you didn't ask for this, you can ignore this email. Nothing has changed."],
  );
  return { subject: "Your Punya Homes alert settings", text, html, tag: "alert_manage_link" };
}

export type SearchAlertData = {
  name: string;
  searchName: string;
  homes: AlertHome[];
  total: number;
  /** Absolute URLs. */
  searchUrl: string;
  manageUrl: string;
  unsubscribeUrl: string;
  oneClickUrl: string;
  siteUrl: (path: string) => string;
};

/** Transactional alert: the new homes for one saved search, plus manage and unsubscribe links. No marketing. */
export function searchAlertEmail(d: SearchAlertData, settings: SiteSettings): Built {
  const searchName = sanitizeHeaderValue(d.searchName);
  const homes: Action[] = d.homes.map((h) => ({
    label: [h.isDemo ? "Demo listing — fictional" : null, h.price, h.address, h.facts || null].filter(Boolean).join(" · "),
    url: d.siteUrl(h.path),
  }));
  const more = d.total - d.homes.length;
  if (more > 0) homes.push({ label: `and ${more} more — see all`, url: d.searchUrl });
  const count = d.total === 1 ? "1 new home matches" : `${d.total} new homes match`;
  const outro = settings.idxDisclaimerText ? [settings.idxDisclaimerText] : [];
  const { text, html } = render(
    "New homes for your search",
    [`Hi ${sanitizeHeaderValue(d.name)},`, `${count} your saved search "${searchName}".`],
    [],
    null,
    settings,
    [...homes, { label: "Manage your alerts", url: d.manageUrl }, { label: "Unsubscribe from this search", url: d.unsubscribeUrl }],
    outro,
  );
  return {
    subject: `New homes for your search: ${searchName}`,
    text,
    html,
    tag: "search_alert",
    headers: { "List-Unsubscribe": `<${d.oneClickUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  };
}

/** Sent when an admin asks for a sign-in link. The link is single-use and short-lived. */
export function adminSignInEmail(d: { url: string }, settings: SiteSettings): Built {
  const { text, html } = render(
    "Your admin sign-in link",
    ["Use this link to sign in to the Punya Homes admin area. It expires in 15 minutes and works once."],
    [],
    null,
    settings,
    [{ label: "Sign in", url: d.url }],
    ["If you didn't ask to sign in, you can ignore this email."],
  );
  return { subject: "Your Punya Homes admin sign-in link", text, html, tag: "admin_sign_in" };
}
