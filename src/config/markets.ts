export type Market = {
  slug: string;
  name: string;
  county: string;
  zipCodes: string[];
  /** Approximate city center, used for demo coordinates and map defaults. */
  center: { lat: number; lng: number };
  featured: boolean;
  featuredOrder?: number;
};

/** Middle Tennessee target markets. Add new areas here — no code changes needed elsewhere. */
export const MARKETS: Market[] = [
  { slug: "nashville", name: "Nashville", county: "Davidson", zipCodes: ["37203", "37206", "37208", "37209", "37212"], center: { lat: 36.162, lng: -86.781 }, featured: true, featuredOrder: 1 },
  { slug: "antioch", name: "Antioch", county: "Davidson", zipCodes: ["37013"], center: { lat: 36.06, lng: -86.672 }, featured: true, featuredOrder: 2 },
  { slug: "smyrna", name: "Smyrna", county: "Rutherford", zipCodes: ["37167"], center: { lat: 35.983, lng: -86.519 }, featured: true, featuredOrder: 3 },
  { slug: "la-vergne", name: "La Vergne", county: "Rutherford", zipCodes: ["37086"], center: { lat: 36.015, lng: -86.582 }, featured: true, featuredOrder: 4 },
  { slug: "murfreesboro", name: "Murfreesboro", county: "Rutherford", zipCodes: ["37127", "37128", "37129", "37130"], center: { lat: 35.846, lng: -86.39 }, featured: true, featuredOrder: 5 },
  { slug: "franklin", name: "Franklin", county: "Williamson", zipCodes: ["37064", "37067", "37069"], center: { lat: 35.925, lng: -86.869 }, featured: true, featuredOrder: 6 },
  { slug: "brentwood", name: "Brentwood", county: "Williamson", zipCodes: ["37027"], center: { lat: 36.033, lng: -86.783 }, featured: true, featuredOrder: 7 },
  { slug: "mount-juliet", name: "Mount Juliet", county: "Wilson", zipCodes: ["37122"], center: { lat: 36.2, lng: -86.519 }, featured: true, featuredOrder: 8 },
  { slug: "bellevue", name: "Bellevue", county: "Davidson", zipCodes: ["37221"], center: { lat: 36.076, lng: -86.93 }, featured: false },
  { slug: "madison", name: "Madison", county: "Davidson", zipCodes: ["37115"], center: { lat: 36.256, lng: -86.715 }, featured: false },
  { slug: "hermitage", name: "Hermitage", county: "Davidson", zipCodes: ["37076"], center: { lat: 36.196, lng: -86.623 }, featured: false },
  { slug: "hendersonville", name: "Hendersonville", county: "Sumner", zipCodes: ["37075"], center: { lat: 36.305, lng: -86.62 }, featured: false },
  { slug: "goodlettsville", name: "Goodlettsville", county: "Davidson", zipCodes: ["37072"], center: { lat: 36.323, lng: -86.713 }, featured: false },
  { slug: "nolensville", name: "Nolensville", county: "Williamson", zipCodes: ["37135"], center: { lat: 35.952, lng: -86.669 }, featured: false },
  { slug: "spring-hill", name: "Spring Hill", county: "Maury", zipCodes: ["37174"], center: { lat: 35.751, lng: -86.93 }, featured: false },
  { slug: "columbia", name: "Columbia", county: "Maury", zipCodes: ["38401"], center: { lat: 35.615, lng: -87.035 }, featured: false },
  { slug: "lebanon", name: "Lebanon", county: "Wilson", zipCodes: ["37087", "37090"], center: { lat: 36.208, lng: -86.291 }, featured: false },
];

export function featuredMarkets(markets: Market[] = MARKETS): Market[] {
  return markets
    .filter((m) => m.featured)
    .sort((a, b) => (a.featuredOrder ?? 0) - (b.featuredOrder ?? 0));
}
