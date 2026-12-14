import { MARKETS, type Market } from "./markets";

export type SiteSettings = {
  brandName: string;
  tagline: string;
  agentDisplayName: string;
  agentLicensedName: string;
  agentTitle: string;
  brokerageName: string;
  /** Never invent this. Null until the brokerage supplies its registered number. */
  brokeragePhone: string | null;
  agentPhone: string | null;
  agentEmail: string | null;
  /** Exact text from the IDX agreement. Null until authorized. */
  idxDisclaimerText: string | null;
  fairHousingStatement: string;
  heroImageUrl: string | null;
  home: {
    heroHeadline: string;
    heroSubtext: string;
    whyPunyaIntro: string | null;
    consultationText: string;
  };
  /** About Punya page. Null until the owner supplies them (decision D13); never invented. */
  about: {
    introduction: string | null;
    /** A local image path under /public, e.g. "/punya-portrait.jpg" (remote hosts need next.config images). */
    portraitUrl: string | null;
    portraitAlt: string | null;
  };
  markets: Market[];
};

export const SITE_DEFAULTS: SiteSettings = {
  brandName: "PUNYA HOMES",
  tagline: "Find Your Perfect Home in Middle Tennessee",
  agentDisplayName: "Punya Nepal",
  agentLicensedName: "Punya Nepal",
  agentTitle: "REALTOR®",
  brokerageName: "Realty ONE Group Music City",
  brokeragePhone: null,
  agentPhone: null,
  agentEmail: null,
  idxDisclaimerText: null,
  // requires broker/legal review
  fairHousingStatement:
    "Equal Housing Opportunity. We are committed to compliance with federal, state, and local fair housing laws and do not discriminate on the basis of any protected class.",
  heroImageUrl: null,
  home: {
    heroHeadline: "Your Next Home Starts Here",
    heroSubtext:
      "Explore homes for sale throughout Middle Tennessee and get personalized assistance from Punya Nepal.",
    whyPunyaIntro: null,
    consultationText:
      "Thinking about buying a home in Middle Tennessee? Reach out to Punya to talk through your goals, budget, and next steps.",
  },
  about: { introduction: null, portraitUrl: null, portraitAlt: null },
  markets: MARKETS,
};
