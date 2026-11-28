import { z } from "zod";

export type InquiryKind = "contact" | "property_info" | "question" | "showing" | "consultation" | "saved_homes";

export type ValidatedInquiry = {
  kind: InquiryKind;
  name: string;
  email: string | null;
  emailNormalized: string | null;
  phone: string | null;
  phoneNormalized: string | null;
  message: string | null;
  marketingConsent: boolean;
  listingId: string | null; // required for showing, property_info
  showing?: { preferredDate: string; preferredTime: string }; // kind === "showing"
  preferences?: { location?: string; minPrice?: number; maxPrice?: number; beds?: number; baths?: number }; // consultation
  savedListingIds?: string[]; // kind === "saved_homes" (1–20 ids, de-duplicated, order kept)
};

export type FieldErrors = Partial<
  Record<"name" | "email" | "phone" | "message" | "preferredDate" | "preferredTime" | "specificTime" | "contact" | "form", string>
>;

export const CONTACT_NOTICE_VERSION = "contact-notice-v1";
export const MARKETING_CONSENT_VERSION = "marketing-email-v1";

const KINDS: readonly InquiryKind[] = ["contact", "property_info", "question", "showing", "consultation", "saved_homes"];
const MAX_SAVED_LISTINGS = 20;
const MAX_LISTING_ID = 100;
const TIME_BUCKETS = ["morning", "afternoon", "evening", "specific"] as const;
const MAX_NAME = 100;
const MAX_EMAIL = 254;
const MAX_MESSAGE = 2000;
const MAX_LOCATION = 100;
const MAX_SHOWING_DAYS = 90;
const MAX_PREF_NUMBER = 100_000_000;

const emailSchema = z.email();
const preferenceNumber = z.coerce.number().int().min(0).max(MAX_PREF_NUMBER);

export function normalizeEmail(input: string): string {
  return input.trim().toLowerCase();
}

/** US numbers only: 10 digits, or 11 starting with 1. Returns "+1XXXXXXXXXX", or null when invalid. */
export function normalizePhone(input: string): string | null {
  const trimmed = input.trim();
  if (!/^[\d\s().+-]+$/.test(trimmed)) return null;
  const digits = trimmed.replace(/\D/g, "");
  let national: string;
  if (digits.length === 10) national = digits;
  else if (digits.length === 11 && digits.startsWith("1")) national = digits.slice(1);
  else return null;
  // NANP: area code and exchange cannot start with 0 or 1.
  if (/^[01]/.test(national) || /^[01]/.test(national.slice(3))) return null;
  return `+1${national}`;
}

/** Today's date in America/Chicago as YYYY-MM-DD. */
export function todayInChicago(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Chicago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

function parseDate(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return date.toISOString().slice(0, 10) === value ? date : null; // rejects 2026-02-31
}

function addDays(ymd: string, days: number): string {
  const date = parseDate(ymd) as Date;
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function field(form: Record<string, string>, key: string): string {
  const v = form[key];
  return typeof v === "string" ? v.trim() : "";
}

function preferences(form: Record<string, string>): ValidatedInquiry["preferences"] {
  const prefs: NonNullable<ValidatedInquiry["preferences"]> = {};
  const location = Array.from(field(form, "location")).slice(0, MAX_LOCATION).join("").trim();
  if (location) prefs.location = location;
  for (const key of ["minPrice", "maxPrice", "beds", "baths"] as const) {
    const raw = field(form, key);
    if (!raw) continue;
    const parsed = preferenceNumber.safeParse(raw);
    if (parsed.success) prefs[key] = parsed.data;
  }
  if (prefs.minPrice !== undefined && prefs.maxPrice !== undefined && prefs.minPrice > prefs.maxPrice) {
    [prefs.minPrice, prefs.maxPrice] = [prefs.maxPrice, prefs.minPrice];
  }
  return Object.keys(prefs).length > 0 ? prefs : undefined;
}

export function validateInquiry(
  form: Record<string, string>,
  now: Date,
): { ok: true; value: ValidatedInquiry } | { ok: false; errors: FieldErrors } {
  const errors: FieldErrors = {};

  const kindRaw = field(form, "kind");
  const kind = KINDS.find((k) => k === kindRaw);
  if (!kind) {
    return { ok: false, errors: { form: "Something went wrong. Please try again." } };
  }

  // Names end up in email headers: replace control characters (incl. CR/LF/tab) and collapse whitespace.
  const name = field(form, "name").replace(/[\x00-\x1f\x7f]+/g, " ").replace(/\s+/g, " ").trim();
  if (!name || Array.from(name).length > MAX_NAME) errors.name = "Please enter your name.";

  const emailRaw = field(form, "email");
  let email: string | null = null;
  if (emailRaw) {
    if (emailRaw.length > MAX_EMAIL || !emailSchema.safeParse(emailRaw).success) {
      errors.email = "Please enter a valid email address.";
    } else {
      email = emailRaw;
    }
  }

  const phoneRaw = field(form, "phone");
  let phoneNormalized: string | null = null;
  if (phoneRaw) {
    phoneNormalized = normalizePhone(phoneRaw);
    if (!phoneNormalized) errors.phone = "Please enter a valid US phone number.";
  }

  if (!emailRaw && !phoneRaw) errors.contact = "Please enter an email address or a phone number.";

  const messageRaw = field(form, "message");
  if (Array.from(messageRaw).length > MAX_MESSAGE) {
    errors.message = "Please keep your message under 2000 characters.";
  } else if (!messageRaw && (kind === "question" || kind === "contact")) {
    errors.message = "Please enter a message.";
  }

  const listingId = field(form, "listingId") || null;
  if ((kind === "showing" || kind === "property_info") && !listingId) {
    errors.form = "Something went wrong. Please try again.";
  }

  let showing: ValidatedInquiry["showing"];
  if (kind === "showing") {
    const today = todayInChicago(now);
    const dateRaw = field(form, "preferredDate");
    const dateOk = parseDate(dateRaw) !== null && dateRaw >= today && dateRaw <= addDays(today, MAX_SHOWING_DAYS);
    if (!dateOk) errors.preferredDate = "Please choose a date from today up to 90 days ahead.";

    const bucket = TIME_BUCKETS.find((b) => b === field(form, "preferredTime"));
    let time: string | undefined;
    if (!bucket) {
      errors.preferredTime = "Please choose a time of day.";
    } else if (bucket === "specific") {
      const specific = field(form, "specificTime");
      if (/^\d{2}:\d{2}$/.test(specific) && specific >= "08:00" && specific <= "20:00" && Number(specific.slice(3)) < 60) {
        time = specific;
      } else {
        errors.specificTime = "Please choose a time between 8:00 AM and 8:00 PM.";
      }
    } else {
      time = bucket;
    }
    if (dateOk && time) showing = { preferredDate: dateRaw, preferredTime: time };
  }

  let savedListingIds: string[] | undefined;
  if (kind === "saved_homes") {
    const ids = [...new Set(field(form, "savedListingIds").split(",").map((id) => id.trim()).filter(Boolean))];
    if (ids.length === 0 || ids.length > MAX_SAVED_LISTINGS || ids.some((id) => id.length > MAX_LISTING_ID)) {
      errors.form = "Something went wrong. Please try again.";
    } else {
      savedListingIds = ids;
    }
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  const value: ValidatedInquiry = {
    kind,
    name,
    email,
    emailNormalized: email ? normalizeEmail(email) : null,
    phone: phoneRaw || null,
    phoneNormalized,
    message: messageRaw || null,
    marketingConsent: form.marketingConsent === "on",
    listingId,
  };
  if (showing) value.showing = showing;
  if (savedListingIds) value.savedListingIds = savedListingIds;
  if (kind === "consultation") {
    const prefs = preferences(form);
    if (prefs) value.preferences = prefs;
  }
  return { ok: true, value };
}
