// Pure module: admin-editable website settings, their validation, and the merge over SITE_DEFAULTS.
import { z } from "zod";
import { MARKETS, type Market } from "@/config/markets";
import type { SiteSettings } from "@/config/site-defaults";

export { COMPLIANCE_FIELDS } from "@/domain/settings-fields";

const MARKET_SLUGS = MARKETS.map((m) => m.slug);

const required = (max: number) =>
  z.string().trim().min(1, "This field is required.").max(max, `Use at most ${max} characters.`);

/** Blank (or null) becomes null; otherwise the trimmed value must satisfy `inner`. */
const nullable = (inner: z.ZodType<string>) =>
  z.preprocess((v) => {
    if (v === null || v === undefined) return null;
    if (typeof v === "string") {
      const t = v.trim();
      return t === "" ? null : t;
    }
    return v;
  }, inner.nullable());

const optionalText = (max: number) => nullable(z.string().max(max, `Use at most ${max} characters.`));

const phone = nullable(
  z
    .string()
    .regex(/^[0-9()+\-.\s]{7,30}$/, "Enter a phone number such as (615) 555-0100.")
    .refine((v) => v.replace(/\D/g, "").length >= 7, "Enter a phone number such as (615) 555-0100."),
);

export const editableSettingsSchema = z
  .object({
    agentDisplayName: required(100),
    agentLicensedName: required(100),
    agentTitle: required(100),
    brokerageName: required(100),
    fairHousingStatement: required(2000),
    heroHeadline: required(120),
    heroSubtext: required(500),
    consultationText: required(500),
    brokeragePhone: phone,
    agentPhone: phone,
    agentEmail: nullable(z.email("Enter a valid email address.").max(254, "Use at most 254 characters.")),
    idxDisclaimerText: optionalText(4000),
    whyPunyaIntro: optionalText(1000),
    aboutIntroduction: optionalText(4000),
    portraitUrl: nullable(
      z
        .string()
        .max(200, "Use at most 200 characters.")
        .regex(
          /^\/(?!\/)[\w\-./]+\.(jpg|jpeg|png|webp)$/,
          "Use a local image path such as /punya-portrait.jpg (jpg, png or webp).",
        ),
    ),
    portraitAlt: optionalText(200),
    serviceAreaSlugs: z
      .array(z.string().refine((s) => MARKET_SLUGS.includes(s), "Unknown service area."))
      .min(1, "Choose at least one service area.")
      .transform((slugs) => [...new Set(slugs)]),
    featuredSlugs: z
      .array(z.string())
      .max(8, "Choose at most 8 featured areas.")
      .transform((slugs) => [...new Set(slugs)]),
  })
  .superRefine((value, ctx) => {
    if (value.featuredSlugs.some((slug) => !value.serviceAreaSlugs.includes(slug))) {
      ctx.addIssue({
        code: "custom",
        path: ["featuredSlugs"],
        message: "Featured areas must also be service areas.",
      });
    }
  });

export type EditableSettings = z.output<typeof editableSettingsSchema>;

/** The admin-editable view of full settings. */
export function toEditable(s: SiteSettings): EditableSettings {
  const featured = s.markets
    .filter((m) => m.featured)
    .sort((a, b) => (a.featuredOrder ?? 0) - (b.featuredOrder ?? 0))
    .map((m) => m.slug);
  return {
    agentDisplayName: s.agentDisplayName,
    agentLicensedName: s.agentLicensedName,
    agentTitle: s.agentTitle,
    brokerageName: s.brokerageName,
    fairHousingStatement: s.fairHousingStatement,
    heroHeadline: s.home.heroHeadline,
    heroSubtext: s.home.heroSubtext,
    consultationText: s.home.consultationText,
    brokeragePhone: s.brokeragePhone,
    agentPhone: s.agentPhone,
    agentEmail: s.agentEmail,
    idxDisclaimerText: s.idxDisclaimerText,
    whyPunyaIntro: s.home.whyPunyaIntro,
    aboutIntroduction: s.about.introduction,
    portraitUrl: s.about.portraitUrl,
    portraitAlt: s.about.portraitAlt,
    serviceAreaSlugs: s.markets.map((m) => m.slug),
    featuredSlugs: featured,
  };
}

/** Layers edited values over `base`. Brand name, tagline and hero image are not editable. */
export function applyOverrides(base: SiteSettings, e: EditableSettings): SiteSettings {
  const markets: Market[] = MARKETS.filter((m) => e.serviceAreaSlugs.includes(m.slug)).map((m) => {
    const { featuredOrder: _drop, ...rest } = m;
    void _drop;
    const index = e.featuredSlugs.indexOf(m.slug);
    return index === -1 ? { ...rest, featured: false } : { ...rest, featured: true, featuredOrder: index + 1 };
  });
  return {
    ...base,
    agentDisplayName: e.agentDisplayName,
    agentLicensedName: e.agentLicensedName,
    agentTitle: e.agentTitle,
    brokerageName: e.brokerageName,
    brokeragePhone: e.brokeragePhone,
    agentPhone: e.agentPhone,
    agentEmail: e.agentEmail,
    idxDisclaimerText: e.idxDisclaimerText,
    fairHousingStatement: e.fairHousingStatement,
    home: {
      heroHeadline: e.heroHeadline,
      heroSubtext: e.heroSubtext,
      whyPunyaIntro: e.whyPunyaIntro,
      consultationText: e.consultationText,
    },
    about: {
      introduction: e.aboutIntroduction,
      portraitUrl: e.portraitUrl,
      portraitAlt: e.portraitAlt,
    },
    markets,
  };
}
