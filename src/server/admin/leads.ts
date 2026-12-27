// Pure module (no `server-only`): imported by the admin page and by integration tests.
import { z } from "zod";
import {
  type AlertFrequency,
  InquiryType,
  LeadStatus,
  type Prisma,
  type PrismaClient,
  type ShowingStatus,
} from "@/generated/prisma/client";
import { todayInChicago } from "@/domain/inquiry";
import { MARKETS } from "@/config/markets";

export const LEAD_PAGE_SIZE = 25;

export type LeadFilters = {
  q?: string;
  status?: LeadStatus;
  type?: InquiryType;
  city?: string;
  from?: string;
  to?: string;
  showing?: "yes" | "no";
  followUp?: "due";
  page: number;
};

export type LeadRow = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  status: LeadStatus;
  createdAt: Date;
  inquiryCount: number;
  latestType: InquiryType | null;
  hasShowing: boolean;
  city: string | null;
};

type Params = Record<string, string | string[] | undefined>;

// Dates outside this range are treated as junk (and day-after maths stays inside the valid range).
const MIN_YEAR = 1900;
const MAX_YEAR = 2900;

/** Parses a YYYY-MM-DD string into its parts, or null when it is not a real calendar date. */
export function parseYmd(value: string): { y: number; m: number; d: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (y < MIN_YEAR || y > MAX_YEAR) return null;
  const check = new Date(Date.UTC(y, m - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) return null;
  return { y, m, d };
}

const CHICAGO_HOUR = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Chicago",
  hour: "2-digit",
  hourCycle: "h23",
});

/**
 * The UTC instant at which the given America/Chicago calendar day starts (local midnight).
 * Midnight is 05:00 UTC during daylight time and 06:00 UTC otherwise; Intl decides which.
 */
export function chicagoDayStart(ymd: string): Date {
  const p = parseYmd(ymd);
  // Callers validate with parseYmd first; a filter must never throw, so fall back to the epoch.
  if (!p) return new Date(0);
  for (const offsetHours of [5, 6]) {
    const t = new Date(Date.UTC(p.y, p.m - 1, p.d, offsetHours));
    if (todayInChicago(t) === ymd && Number(CHICAGO_HOUR.format(t)) === 0) return t;
  }
  // Unreachable for America/Chicago (offsets are always 5 or 6 hours), but never throw on a filter.
  return new Date(Date.UTC(p.y, p.m - 1, p.d, 6));
}

/** The calendar day after a YYYY-MM-DD day. */
export function nextDay(ymd: string): string {
  const p = parseYmd(ymd);
  if (!p) throw new RangeError(`Not a calendar date: ${ymd}`);
  return new Date(Date.UTC(p.y, p.m - 1, p.d + 1)).toISOString().slice(0, 10);
}

/** Control characters (including NUL, which Postgres rejects) are removed before the length checks. */
const qSchema = z
  .string()
  .transform((v) => v.replace(/[\u0000-\u001f\u007f]/g, ""))
  .pipe(z.string().trim().min(1).max(100));
const dateSchema = z.string().refine((v) => parseYmd(v) !== null);

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function pick<T>(schema: z.ZodType<T>, value: string | string[] | undefined): T | undefined {
  const raw = first(value);
  if (raw === undefined) return undefined;
  const parsed = schema.safeParse(raw);
  return parsed.success ? parsed.data : undefined;
}

export function parseLeadFilters(params: Params): LeadFilters {
  const pageRaw = first(params.page);
  const page = pageRaw !== undefined && /^\d{1,9}$/.test(pageRaw) && Number(pageRaw) >= 1 ? Number(pageRaw) : 1;
  return {
    q: pick(qSchema, params.q),
    status: pick(z.enum(LeadStatus), params.status),
    type: pick(z.enum(InquiryType), params.type),
    city: pick(z.enum(MARKETS.map((m) => m.slug) as [string, ...string[]]), params.city),
    from: pick(dateSchema, params.from),
    to: pick(dateSchema, params.to),
    showing: pick(z.enum(["yes", "no"]), params.showing),
    followUp: pick(z.literal("due"), params.followUp),
    page,
  };
}

function buildWhere(f: LeadFilters, now: Date): Prisma.LeadWhereInput {
  const and: Prisma.LeadWhereInput[] = [];
  if (f.q) {
    const digits = f.q.replace(/\D/g, "");
    const or: Prisma.LeadWhereInput[] = [
      { name: { contains: f.q, mode: "insensitive" } },
      { email: { contains: f.q, mode: "insensitive" } },
    ];
    if (digits.length >= 3) or.push({ phoneNormalized: { contains: digits } });
    and.push({ OR: or });
  }
  if (f.status) and.push({ status: f.status });
  if (f.type) and.push({ inquiries: { some: { type: f.type } } });
  if (f.city) {
    const market = MARKETS.find((m) => m.slug === f.city);
    if (market) and.push({ inquiries: { some: { listingSnapshot: { path: ["city"], equals: market.name } } } });
  }
  if (f.from || f.to) {
    const createdAt: Prisma.DateTimeFilter = {};
    if (f.from) createdAt.gte = chicagoDayStart(f.from);
    if (f.to) createdAt.lt = chicagoDayStart(nextDay(f.to));
    and.push({ createdAt });
  }
  if (f.showing === "yes") and.push({ inquiries: { some: { showing: { isNot: null } } } });
  if (f.showing === "no") and.push({ inquiries: { none: { showing: { isNot: null } } } });
  if (f.followUp === "due") {
    and.push({ tasks: { some: { completedAt: null, dueDate: { not: null, lte: todayInChicago(now) } } } });
  }
  return and.length > 0 ? { AND: and } : {};
}

function snapshotCity(snapshot: Prisma.JsonValue | null): string | null {
  if (snapshot && typeof snapshot === "object" && !Array.isArray(snapshot)) {
    const city = snapshot.city;
    if (typeof city === "string") return city;
  }
  return null;
}

export async function listLeads(
  db: PrismaClient,
  f: LeadFilters,
  now: Date = new Date(),
): Promise<{ rows: LeadRow[]; total: number; page: number; pageCount: number }> {
  const where = buildWhere(f, now);
  const total = await db.lead.count({ where });
  const pageCount = Math.max(1, Math.ceil(total / LEAD_PAGE_SIZE));
  const page = Math.min(Math.max(1, f.page), pageCount);
  const leads = await db.lead.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * LEAD_PAGE_SIZE,
    take: LEAD_PAGE_SIZE,
    include: {
      inquiries: {
        orderBy: { createdAt: "desc" },
        select: { type: true, listingSnapshot: true, showing: { select: { id: true } } },
      },
    },
  });
  const rows = leads.map((l): LeadRow => ({
    id: l.id,
    name: l.name,
    email: l.email,
    phone: l.phone,
    status: l.status,
    createdAt: l.createdAt,
    inquiryCount: l.inquiries.length,
    latestType: l.inquiries[0]?.type ?? null,
    hasShowing: l.inquiries.some((i) => i.showing !== null),
    city: l.inquiries.map((i) => snapshotCity(i.listingSnapshot)).find((c) => c !== null) ?? null,
  }));
  return { rows, total, page, pageCount };
}

export type LeadDetail = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  status: LeadStatus;
  /** True once the person's information was deleted on request. */
  deleted: boolean;
  source: string;
  createdAt: Date;
  inquiries: {
    id: string;
    type: InquiryType;
    message: string | null;
    preferences: Prisma.JsonValue | null;
    savedListings: Prisma.JsonValue | null;
    listingId: string | null;
    listingSnapshot: Prisma.JsonValue | null;
    createdAt: Date;
    showing: { id: string; status: ShowingStatus; preferredDate: string; preferredTime: string } | null;
  }[];
  consents: { id: string; kind: string; granted: boolean; textVersion: string; createdAt: Date; withdrawnAt: Date | null }[];
  activities: { id: string; kind: string; summary: string; actor: string | null; createdAt: Date }[];
  tasks: { id: string; title: string; dueDate: string | null; completedAt: Date | null; createdBy: string }[];
  savedSearches: { name: string; frequency: AlertFrequency; confirmed: boolean; paused: boolean }[];
};

/** Open tasks first (by due date, undated last), then completed ones (most recently done first). */
function sortTasks<T extends { dueDate: string | null; completedAt: Date | null }>(tasks: T[]): T[] {
  const open = tasks
    .filter((t) => t.completedAt === null)
    .sort((a, b) => (a.dueDate ?? "9999-99-99").localeCompare(b.dueDate ?? "9999-99-99"));
  const done = tasks
    .filter((t) => t.completedAt !== null)
    .sort((a, b) => (b.completedAt?.getTime() ?? 0) - (a.completedAt?.getTime() ?? 0));
  return [...open, ...done];
}

export async function getLeadDetail(db: PrismaClient, id: string): Promise<LeadDetail | null> {
  const lead = await db.lead.findUnique({
    where: { id },
    include: {
      inquiries: { orderBy: { createdAt: "desc" }, include: { showing: true } },
      consents: { orderBy: { createdAt: "desc" } },
      activities: { orderBy: [{ createdAt: "desc" }, { id: "desc" }] },
      tasks: true,
    },
  });
  if (!lead) return null;
  const subscriberFilters: Prisma.AlertSubscriberWhereInput[] = [{ leadId: lead.id }];
  if (lead.emailNormalized) subscriberFilters.push({ emailNormalized: lead.emailNormalized });
  const subscribers = await db.alertSubscriber.findMany({
    where: { OR: subscriberFilters },
    include: { searches: { where: { deletedAt: null }, orderBy: { createdAt: "asc" } } },
  });
  return {
    id: lead.id,
    name: lead.name,
    email: lead.email,
    phone: lead.phone,
    status: lead.status,
    deleted: lead.activities.some((a) => a.kind === "deleted"),
    source: lead.source,
    createdAt: lead.createdAt,
    inquiries: lead.inquiries.map((i) => ({
      id: i.id,
      type: i.type,
      message: i.message,
      preferences: i.preferences,
      savedListings: i.savedListings,
      listingId: i.listingId,
      listingSnapshot: i.listingSnapshot,
      createdAt: i.createdAt,
      showing: i.showing
        ? { id: i.showing.id, status: i.showing.status, preferredDate: i.showing.preferredDate, preferredTime: i.showing.preferredTime }
        : null,
    })),
    consents: lead.consents.map((c) => ({
      id: c.id,
      kind: c.kind,
      granted: c.granted,
      textVersion: c.textVersion,
      createdAt: c.createdAt,
      withdrawnAt: c.withdrawnAt,
    })),
    activities: lead.activities.map((a) => ({
      id: a.id,
      kind: a.kind,
      summary: a.summary,
      actor: a.actor,
      createdAt: a.createdAt,
    })),
    tasks: sortTasks(
      lead.tasks.map((t) => ({
        id: t.id,
        title: t.title,
        dueDate: t.dueDate,
        completedAt: t.completedAt,
        createdBy: t.createdBy,
      })),
    ),
    savedSearches: subscribers.flatMap((s) =>
      s.searches.map((q) => ({
        name: q.name,
        frequency: q.frequency,
        confirmed: q.confirmedAt !== null,
        paused: q.pausedAt !== null,
      })),
    ),
  };
}
