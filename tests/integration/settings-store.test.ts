import { afterAll, beforeEach, describe, expect, test, vi } from "vitest";
import { SITE_DEFAULTS } from "@/config/site-defaults";
import { getDb } from "@/server/db/client";
import { toEditable } from "@/server/settings/settings-schema";
import { loadSiteSettings, saveSiteSettings } from "@/server/settings/settings-store";

const db = getDb();
const now = new Date("2026-12-27T12:00:00Z");
const actor = "admin@example.test";

async function clear() {
  await db.siteSetting.deleteMany();
  await db.auditLog.deleteMany();
}

beforeEach(clear);
afterAll(clear);

describe("settings store", () => {
  test("a valid save is loaded back, with one audit entry listing only the edited fields", async () => {
    const input = { ...toEditable(SITE_DEFAULTS), brokeragePhone: "(615) 555-0100", heroHeadline: "Welcome home" };
    expect(await saveSiteSettings(db, actor, input, now)).toEqual({ ok: true });

    const loaded = await loadSiteSettings(db);
    expect(loaded.brokeragePhone).toBe("(615) 555-0100");
    expect(loaded.home.heroHeadline).toBe("Welcome home");
    expect(loaded.brokerageName).toBe(SITE_DEFAULTS.brokerageName);

    const row = await db.siteSetting.findUniqueOrThrow({ where: { key: "site" } });
    expect(row.updatedBy).toBe(actor);
    const audits = await db.auditLog.findMany();
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({
      actor,
      action: "settings.updated",
      targetType: "SiteSetting",
      targetId: "site",
    });
    expect(audits[0]?.detail).toEqual({
      changed: {
        brokeragePhone: { from: null, to: "(615) 555-0100" },
        heroHeadline: { from: SITE_DEFAULTS.home.heroHeadline, to: "Welcome home" },
      },
    });
  });

  test("saving the same values again adds no audit row", async () => {
    const input = { ...toEditable(SITE_DEFAULTS), brokeragePhone: "(615) 555-0100" };
    await saveSiteSettings(db, actor, input, now);
    await saveSiteSettings(db, actor, input, now);
    expect(await db.auditLog.count()).toBe(1);
  });

  test("an invalid save writes nothing and no audit row", async () => {
    const result = await saveSiteSettings(
      db,
      actor,
      { ...toEditable(SITE_DEFAULTS), brokerageName: "", portraitUrl: "//evil.example/x.jpg" },
      now,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(Object.keys(result.errors).sort()).toEqual(["brokerageName", "portraitUrl"]);
    expect(await db.siteSetting.count()).toBe(0);
    expect(await db.auditLog.count()).toBe(0);
  });

  test("a row with corrupt JSON loads the defaults", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await db.siteSetting.create({ data: { key: "site", value: { heroHeadline: 42 }, updatedBy: actor } });
    expect(await loadSiteSettings(db)).toEqual(SITE_DEFAULTS);
  });
});
