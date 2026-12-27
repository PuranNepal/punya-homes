// Pure module (no `server-only`): read and write admin-edited settings. Takes `db`, so the proxy,
// scripts and integration tests can all use it.
import { SITE_DEFAULTS, type SiteSettings } from "@/config/site-defaults";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { getDb } from "@/server/db/shared-client";
import {
  applyOverrides,
  editableSettingsSchema,
  toEditable,
  type EditableSettings,
} from "./settings-schema";

const SITE_KEY = "site";
const CACHE_TTL_MS = 30_000;

async function loadEditable(db: PrismaClient): Promise<EditableSettings | null> {
  const row = await db.siteSetting.findUnique({ where: { key: SITE_KEY } });
  if (!row) return null;
  const parsed = editableSettingsSchema.safeParse(row.value);
  if (!parsed.success) {
    console.warn("Ignoring invalid saved settings");
    return null;
  }
  return parsed.data;
}

/** Defaults with the saved admin overrides applied. Invalid saved data is ignored. */
export async function loadSiteSettings(db: PrismaClient): Promise<SiteSettings> {
  const saved = await loadEditable(db);
  return saved ? applyOverrides(SITE_DEFAULTS, saved) : SITE_DEFAULTS;
}

export type SettingsCache = { get(): Promise<SiteSettings>; invalidate(): void };

/**
 * Caches `load` for `ttlMs`. Concurrent calls share one in-flight load. If `load` rejects, the
 * defaults are served (and cached for the same TTL, so a database outage is not hammered), which
 * keeps the site private: the defaults have no brokerage phone.
 */
export function createSettingsCache(
  load: () => Promise<SiteSettings>,
  opts: { ttlMs: number; now?: () => number },
): SettingsCache {
  const now = opts.now ?? Date.now;
  let value: SiteSettings | null = null;
  let loadedAt = 0;
  let inFlight: Promise<SiteSettings> | null = null;
  let generation = 0;

  return {
    async get() {
      if (value && now() - loadedAt < opts.ttlMs) return value;
      if (inFlight) return inFlight;
      const started = generation;
      const attempt = (async () => {
        let result: SiteSettings;
        try {
          result = await load();
        } catch (error) {
          console.error(
            `Could not load site settings; using defaults (${error instanceof Error ? error.name : "unknown error"})`,
          );
          result = SITE_DEFAULTS;
        }
        // An invalidate() during the load means this result may be stale: serve it, but don't keep it.
        if (started === generation) {
          value = result;
          loadedAt = now();
        }
        return result;
      })().finally(() => {
        inFlight = null;
      });
      inFlight = attempt;
      return attempt;
    },
    invalidate() {
      generation += 1;
      value = null;
      inFlight = null;
    },
  };
}

const globalForCache = globalThis as unknown as { punyaSettingsCache?: SettingsCache };

function siteCache(): SettingsCache {
  if (!globalForCache.punyaSettingsCache) {
    globalForCache.punyaSettingsCache = createSettingsCache(() => loadSiteSettings(getDb()), {
      ttlMs: CACHE_TTL_MS,
    });
  }
  return globalForCache.punyaSettingsCache;
}

/** Live settings, cached for 30 seconds. Falls back to the defaults on a database error. */
export function getSiteSettings(): Promise<SiteSettings> {
  return siteCache().get();
}

export type SaveSettingsResult =
  | { ok: true }
  | { ok: false; errors: Partial<Record<keyof EditableSettings, string>> };

/** Validates and saves the settings, with an audit entry listing what changed. */
export async function saveSiteSettings(
  db: PrismaClient,
  actor: string,
  input: unknown,
  now: Date,
): Promise<SaveSettingsResult> {
  const parsed = editableSettingsSchema.safeParse(input);
  if (!parsed.success) {
    const errors: Partial<Record<keyof EditableSettings, string>> = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      if (typeof field === "string" && !(field in errors)) {
        errors[field as keyof EditableSettings] = issue.message;
      }
    }
    return { ok: false, errors };
  }

  const next = parsed.data;
  const before = (await loadEditable(db)) ?? toEditable(SITE_DEFAULTS);
  const changed: Record<string, { from: unknown; to: unknown }> = {};
  for (const key of Object.keys(next) as (keyof EditableSettings)[]) {
    if (JSON.stringify(before[key]) !== JSON.stringify(next[key])) {
      changed[key] = { from: before[key], to: next[key] };
    }
  }
  if (Object.keys(changed).length === 0) return { ok: true };

  const value = next as unknown as Prisma.InputJsonObject;
  await db.$transaction([
    db.siteSetting.upsert({
      where: { key: SITE_KEY },
      create: { key: SITE_KEY, value, updatedBy: actor },
      update: { value, updatedBy: actor },
    }),
    db.auditLog.create({
      data: {
        actor,
        action: "settings.updated",
        targetType: "SiteSetting",
        targetId: SITE_KEY,
        detail: { changed } as unknown as Prisma.InputJsonObject,
        createdAt: now,
      },
    }),
  ]);
  siteCache().invalidate();
  return { ok: true };
}
