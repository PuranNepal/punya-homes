import type { Market } from "@/config/markets";
import type { Listing, ListingStatus, PropertyType } from "@/domain/listing";
import { mulberry32, pick, randFloat, randInt, shuffle, weighted, type Rng } from "./rng";

export const DEMO_SOURCE_NAME = "Demo listing — fictional, not an MLS record.";

/** Fictional street and subdivision names. Every listing is also badged DEMO wherever it renders. */
const STREET_STEMS = [
  "Lanternbrook", "Quillmeadow", "Emberwick", "Thistlecove", "Fernhollow", "Marigold Ridge",
  "Stillwater Bend", "Briarlight", "Hazelbrook", "Junebell", "Tallowind", "Copperleaf",
  "Wrenfield", "Saffron Hill", "Bluelark", "Cindergate", "Mossbridge", "Larkspur Glen",
] as const;
const STREET_SUFFIXES = ["Way", "Lane", "Drive", "Court", "Trail", "Circle", "Road", "Place"] as const;
const SUBDIVISION_STEMS = [
  "Amberlea", "Harrowgate", "Willowmere", "Foxcroft", "Stonebriar", "Cedarwick", "Meadowlark", "Ashford Glen",
] as const;
const SUBDIVISION_SUFFIXES = ["Commons", "Estates", "Reserve", "Village", "Crossing"] as const;

const INTERIOR = [
  "Open floor plan", "Hardwood floors", "Walk-in closet", "Kitchen island", "Granite countertops",
  "Fireplace", "Vaulted ceilings", "Primary suite on main level", "Pantry", "Bonus room",
] as const;
const EXTERIOR = [
  "Covered porch", "Fenced backyard", "Patio", "Deck", "Mature trees", "Irrigation system", "Brick exterior",
] as const;
const HEATING_COOLING = [
  ["Central air", "Forced air (gas)"],
  ["Central air", "Heat pump"],
  ["Central air", "Forced air (electric)"],
] as const;

/** Approximate demo price per sq ft by market (fictional tiers). */
const PRICE_PER_SQFT: Record<string, number> = {
  brentwood: 330, franklin: 300, nashville: 280, nolensville: 260, bellevue: 230, "mount-juliet": 230,
  "spring-hill": 220, hendersonville: 220, murfreesboro: 205, smyrna: 200, hermitage: 200,
  goodlettsville: 200, madison: 200, lebanon: 190, "la-vergne": 185, antioch: 180, columbia: 170,
};

const TYPE_WEIGHTS = [
  ["single_family", 55], ["townhome", 15], ["condo", 12], ["multi_family", 8], ["land", 10],
] as const satisfies readonly (readonly [PropertyType, number])[];

const STATUS_WEIGHTS = [
  ["active", 75], ["pending", 10], ["under_contract", 8], ["closed", 7],
] as const satisfies readonly (readonly [ListingStatus, number])[];

const TYPE_PRICE_FACTOR: Record<PropertyType, number> = {
  single_family: 1, townhome: 0.97, condo: 1.05, multi_family: 0.9, land: 1,
};

/** Assigns ~70% of listings to featured markets, at least 3 per market, in shuffled order. */
function assignMarkets(rng: Rng, count: number, markets: Market[]): Market[] {
  const featured = markets.filter((m) => m.featured);
  const others = markets.filter((m) => !m.featured);
  const otherTotal = Math.max(others.length * 3, Math.round(count * 0.3));
  const slots: Market[] = [];
  others.forEach((m, i) => {
    const n = Math.floor(otherTotal / others.length) + (i < otherTotal % others.length ? 1 : 0);
    for (let k = 0; k < n; k++) slots.push(m);
  });
  const featuredTotal = count - slots.length;
  featured.forEach((m, i) => {
    const n = Math.floor(featuredTotal / featured.length) + (i < featuredTotal % featured.length ? 1 : 0);
    for (let k = 0; k < n; k++) slots.push(m);
  });
  return shuffle(rng, slots);
}

function isoDaysBefore(referenceDate: string, days: number): string {
  const d = new Date(`${referenceDate}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

const roundTo = (n: number, step: number) => Math.round(n / step) * step;

function buildings(rng: Rng, type: PropertyType, market: Market) {
  const luxury = market.slug === "brentwood" || market.slug === "franklin" ? 1.35 : 1;
  switch (type) {
    case "condo": {
      const beds = randInt(rng, 1, 3);
      return { beds, bathsFull: Math.max(1, beds - randInt(rng, 0, 1)), bathsHalf: randInt(rng, 0, 1), sqft: roundTo(550 + beds * 380 + rng() * 300, 10), lot: undefined, garage: randInt(rng, 0, 1) };
    }
    case "townhome": {
      const beds = randInt(rng, 2, 4);
      return { beds, bathsFull: beds - randInt(rng, 0, 1), bathsHalf: 1, sqft: roundTo(900 + beds * 350 + rng() * 400, 10), lot: Number(randFloat(rng, 0.05, 0.1).toFixed(2)), garage: randInt(rng, 0, 2) };
    }
    case "multi_family": {
      const beds = randInt(rng, 4, 6);
      return { beds, bathsFull: Math.min(5, beds - 1), bathsHalf: 0, sqft: roundTo(2000 + rng() * 2500, 10), lot: Number(randFloat(rng, 0.15, 0.6).toFixed(2)), garage: randInt(rng, 0, 2) };
    }
    default: {
      const beds = weighted(rng, [[2, 10], [3, 40], [4, 32], [5, 13], [6, 5]] as const);
      const sqft = roundTo(Math.min(6500, (700 + beds * 430 + rng() * 900) * luxury), 10);
      return { beds, bathsFull: Math.min(5, Math.max(1, beds - randInt(rng, 0, 1))), bathsHalf: randInt(rng, 0, 1), sqft, lot: Number((rng() < 0.12 ? randFloat(rng, 1, 2.5) : randFloat(rng, 0.12, 0.9)).toFixed(2)), garage: randInt(rng, 0, 3) };
    }
  }
}

function describe(type: PropertyType, city: string, beds?: number, lot?: number): string {
  if (type === "land") {
    return `Demo listing: a fictional ${lot} acre lot in the ${city} area, created for testing the Punya Homes website. Not a real property.`;
  }
  const kind = { single_family: "single-family home", townhome: "townhome", condo: "condominium", multi_family: "multifamily property" }[type];
  return `Demo listing: a fictional ${beds}-bedroom ${kind} in the ${city} area, created for testing the Punya Homes website. Not a real property.`;
}

/** Deterministic fictional listings for development. Never uses the current date. */
export function generateDemoListings(opts: {
  seed: number;
  count: number;
  markets: Market[];
  referenceDate: string;
}): Listing[] {
  const rng = mulberry32(opts.seed);
  const assigned = assignMarkets(rng, opts.count, opts.markets);

  return assigned.map((market, i) => {
    const mlsId = `DEMO-${String(i + 1).padStart(4, "0")}`;
    const listingId = mlsId.toLowerCase();
    const type = weighted(rng, TYPE_WEIGHTS);
    const status = weighted(rng, STATUS_WEIGHTS);
    const daysOnMarket = status === "active" ? randInt(rng, 0, 120) : randInt(rng, 10, 180);
    const listedAt = isoDaysBefore(opts.referenceDate, daysOnMarket);
    const ppsf = PRICE_PER_SQFT[market.slug] ?? 200;
    const isLand = type === "land";

    const b = isLand ? undefined : buildings(rng, type, market);
    const lotSizeAcres = isLand ? Number(randFloat(rng, 0.5, 20).toFixed(2)) : b!.lot;
    const yearBuilt = isLand ? undefined : weighted(rng, [[randInt(rng, 1955, 1989), 25], [randInt(rng, 1990, 2014), 40], [randInt(rng, 2015, 2024), 23], [randInt(rng, 2025, 2026), 12]] as const);
    const price = isLand
      ? roundTo(Math.max(40000, lotSizeAcres! * ppsf * 380), 100)
      : roundTo(b!.sqft * ppsf * TYPE_PRICE_FACTOR[type] * randFloat(rng, 0.9, 1.12), 100);
    const hoaFeeMonthly =
      type === "condo" ? randInt(rng, 200, 450)
      : type === "townhome" ? randInt(rng, 120, 300)
      : type === "single_family" && rng() < 0.3 ? randInt(rng, 25, 120)
      : undefined;
    const street = `${randInt(rng, 100, 9899)} ${pick(rng, STREET_STEMS)} ${pick(rng, STREET_SUFFIXES)}`;
    const mediaCount = randInt(rng, 4, 8);

    const listing: Listing = {
      ref: { providerKey: "mock", listingId },
      isDemo: true,
      mlsId,
      status,
      price,
      propertyType: type,
      address: {
        line1: street,
        city: market.name,
        state: "TN",
        postalCode: pick(rng, market.zipCodes),
        county: market.county,
        displayAddress: true,
      },
      neighborhood: `${pick(rng, SUBDIVISION_STEMS)} ${pick(rng, SUBDIVISION_SUFFIXES)}`,
      geo: {
        lat: Number((market.center.lat + randFloat(rng, -0.02, 0.02)).toFixed(5)),
        lng: Number((market.center.lng + randFloat(rng, -0.02, 0.02)).toFixed(5)),
        precision: "approximate",
      },
      lotSizeAcres,
      daysOnMarket,
      taxAnnual: roundTo(price * randFloat(rng, 0.005, 0.008), 10),
      description: describe(type, market.name, b?.beds, lotSizeAcres),
      media: Array.from({ length: mediaCount }, (_, n) => ({
        url: `/demo-images/${listingId}-${n + 1}.svg`,
        alt: `Illustration of a ${type.replace("_", "-")} (demo listing)`,
        order: n + 1,
        kind: "illustration" as const,
      })),
      attribution: { sourceName: DEMO_SOURCE_NAME },
      timestamps: { listedAt, modifiedAt: listedAt, retrievedAt: `${opts.referenceDate}T00:00:00.000Z` },
    };

    if (b) {
      listing.beds = b.beds;
      listing.bathsFull = b.bathsFull;
      listing.bathsHalf = b.bathsHalf;
      listing.sqft = b.sqft;
      listing.yearBuilt = yearBuilt;
      listing.newConstruction = yearBuilt !== undefined && yearBuilt >= 2025;
      listing.garageSpaces = b.garage;
      listing.interiorFeatures = shuffle(rng, [...INTERIOR]).slice(0, randInt(rng, 3, 6));
      listing.exteriorFeatures = shuffle(rng, [...EXTERIOR]).slice(0, randInt(rng, 2, 4));
      listing.parking = b.garage > 0 ? [`Garage (${b.garage} ${b.garage === 1 ? "space" : "spaces"})`] : ["Driveway"];
      listing.heatingCooling = [...pick(rng, HEATING_COOLING)];
    }
    if (hoaFeeMonthly !== undefined) listing.hoaFeeMonthly = hoaFeeMonthly;
    if (listing.lotSizeAcres === undefined) delete listing.lotSizeAcres;
    return listing;
  });
}

/**
 * One extra fictional listing, `DEMO-{number}`, listed on `today` (dev tool: lets a saved search see
 * a new match). Built with the same generator rules, from a seed derived from the number.
 */
export function generateAddedDemoListing(opts: { number: number; market: Market; today: string }): Listing {
  const [base] = generateDemoListings({ seed: 7919 * opts.number + 1, count: 1, markets: [opts.market], referenceDate: opts.today });
  const mlsId = `DEMO-${String(opts.number).padStart(4, "0")}`;
  const listingId = mlsId.toLowerCase();
  return {
    ...base!,
    ref: { providerKey: "mock", listingId },
    mlsId,
    status: "active",
    daysOnMarket: 0,
    media: base!.media.map((m) => ({ ...m, url: `/demo-images/${listingId}-${m.order}.svg` })),
    timestamps: { listedAt: opts.today, modifiedAt: opts.today, retrievedAt: `${opts.today}T00:00:00.000Z` },
  };
}
