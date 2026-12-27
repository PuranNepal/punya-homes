import { describe, expect, test } from "vitest";
import { SITE_DEFAULTS } from "@/config/site-defaults";
import {
  applyOverrides,
  COMPLIANCE_FIELDS,
  editableSettingsSchema,
  toEditable,
} from "@/server/settings/settings-schema";

const valid = () => toEditable(SITE_DEFAULTS);

function fieldErrors(input: unknown): string[] {
  const r = editableSettingsSchema.safeParse(input);
  return r.success ? [] : r.error.issues.map((i) => String(i.path[0]));
}

describe("editable settings schema", () => {
  test("the defaults round-trip", () => {
    expect(editableSettingsSchema.safeParse(toEditable(SITE_DEFAULTS)).success).toBe(true);
    expect(applyOverrides(SITE_DEFAULTS, toEditable(SITE_DEFAULTS))).toEqual(SITE_DEFAULTS);
  });

  test("a blank required field fails on its own field", () => {
    expect(fieldErrors({ ...valid(), brokerageName: "   " })).toEqual(["brokerageName"]);
  });

  test.each(["//evil.example/x.jpg", "https://evil.example/x.jpg", "/x.svg"])(
    "portraitUrl %s is rejected",
    (portraitUrl) => {
      expect(fieldErrors({ ...valid(), portraitUrl })).toEqual(["portraitUrl"]);
    },
  );

  test("a local portrait path passes", () => {
    expect(editableSettingsSchema.safeParse({ ...valid(), portraitUrl: "/punya-portrait.jpg" }).success).toBe(true);
  });

  test("featured areas must be service areas", () => {
    const r = editableSettingsSchema.safeParse({
      ...valid(),
      serviceAreaSlugs: ["nashville"],
      featuredSlugs: ["franklin"],
    });
    expect(r.success).toBe(false);
    if (!r.success) {
      expect(r.error.issues.map((i) => [i.path[0], i.message])).toEqual([
        ["featuredSlugs", "Featured areas must also be service areas."],
      ]);
    }
  });

  test("a 10,000-character heroSubtext fails", () => {
    expect(fieldErrors({ ...valid(), heroSubtext: "x".repeat(10_000) })).toEqual(["heroSubtext"]);
  });

  test("an empty brokeragePhone becomes null and a formatted one passes", () => {
    const empty = editableSettingsSchema.parse({ ...valid(), brokeragePhone: "  " });
    expect(empty.brokeragePhone).toBeNull();
    const ok = editableSettingsSchema.parse({ ...valid(), brokeragePhone: "(615) 555-0100" });
    expect(ok.brokeragePhone).toBe("(615) 555-0100");
  });

  test("a 10,000-character agentEmail or portraitUrl fails", () => {
    expect(fieldErrors({ ...valid(), agentEmail: `${"a".repeat(10_000)}@example.test` })).toEqual(["agentEmail"]);
    expect(fieldErrors({ ...valid(), portraitUrl: `/${"a".repeat(10_000)}.jpg` })).toEqual(["portraitUrl"]);
  });

  test("a digit-free phone is rejected for both phone fields; a normal one passes", () => {
    expect(fieldErrors({ ...valid(), brokeragePhone: "-------" })).toEqual(["brokeragePhone"]);
    expect(fieldErrors({ ...valid(), agentPhone: "() () ()" })).toEqual(["agentPhone"]);
    expect(editableSettingsSchema.safeParse({ ...valid(), brokeragePhone: "615.555.0100" }).success).toBe(true);
  });

  test("unknown or empty service areas fail; duplicates collapse", () => {
    expect(fieldErrors({ ...valid(), serviceAreaSlugs: [], featuredSlugs: [] })).toEqual(["serviceAreaSlugs"]);
    expect(fieldErrors({ ...valid(), serviceAreaSlugs: ["atlantis"], featuredSlugs: [] })).toEqual(["serviceAreaSlugs"]);
    const r = editableSettingsSchema.parse({
      ...valid(),
      serviceAreaSlugs: ["nashville", "nashville"],
      featuredSlugs: ["nashville"],
    });
    expect(r.serviceAreaSlugs).toEqual(["nashville"]);
  });

  test("applyOverrides keeps MARKETS order and numbers featured areas by position", () => {
    const s = applyOverrides(SITE_DEFAULTS, {
      ...valid(),
      serviceAreaSlugs: ["franklin", "nashville", "bellevue"],
      featuredSlugs: ["franklin", "nashville"],
    });
    expect(s.markets.map((m) => m.slug)).toEqual(["nashville", "franklin", "bellevue"]);
    expect(s.markets.map((m) => [m.featured, m.featuredOrder])).toEqual([
      [true, 2],
      [true, 1],
      [false, undefined],
    ]);
  });

  test("compliance fields are the five broker-approval fields", () => {
    expect([...COMPLIANCE_FIELDS]).toEqual([
      "agentLicensedName",
      "brokerageName",
      "brokeragePhone",
      "idxDisclaimerText",
      "fairHousingStatement",
    ]);
  });
});
