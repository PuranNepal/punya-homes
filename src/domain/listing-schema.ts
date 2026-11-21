import { z } from "zod";
import type { Listing } from "./listing";

const status = z.enum(["active", "pending", "under_contract", "closed", "withdrawn", "unknown"]);
const propertyType = z.enum(["single_family", "townhome", "condo", "multi_family", "land"]);
const num = z.number().finite();
const strings = z.array(z.string());

/** Runtime mirror of the Listing type. Every stored or provider-supplied listing is validated with it. */
export const listingSchema: z.ZodType<Listing> = z.object({
  ref: z.object({ providerKey: z.string().min(1), listingId: z.string().min(1) }),
  isDemo: z.boolean(),
  mlsId: z.string().nullable(),
  status,
  price: num.nullable(),
  propertyType,
  address: z.object({
    line1: z.string(),
    city: z.string().min(1),
    state: z.literal("TN"),
    postalCode: z.string(),
    county: z.string().optional(),
    displayAddress: z.boolean(),
  }),
  neighborhood: z.string().optional(),
  geo: z
    .object({ lat: num, lng: num, precision: z.enum(["exact", "approximate"]) })
    .optional(),
  beds: num.optional(),
  bathsFull: num.optional(),
  bathsHalf: num.optional(),
  sqft: num.optional(),
  lotSizeAcres: num.optional(),
  yearBuilt: num.optional(),
  newConstruction: z.boolean().optional(),
  garageSpaces: num.optional(),
  hoaFeeMonthly: num.optional(),
  taxAnnual: num.optional(),
  daysOnMarket: num.optional(),
  description: z.string().optional(),
  interiorFeatures: strings.optional(),
  exteriorFeatures: strings.optional(),
  parking: strings.optional(),
  heatingCooling: strings.optional(),
  schools: z
    .array(z.object({ name: z.string(), level: z.enum(["elementary", "middle", "high"]) }))
    .optional(),
  media: z.array(
    z.object({
      url: z.string(),
      alt: z.string(),
      order: num,
      kind: z.enum(["photo", "illustration"]),
    }),
  ),
  attribution: z.object({
    sourceName: z.string().min(1),
    listingOfficeName: z.string().optional(),
    listingAgentName: z.string().optional(),
    disclaimerKey: z.string().optional(),
  }),
  timestamps: z.object({
    listedAt: z.string().optional(),
    modifiedAt: z.string().optional(),
    retrievedAt: z.string(),
  }),
});
