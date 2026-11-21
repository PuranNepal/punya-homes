import { listingPath } from "@/domain/format";
import type { Listing } from "@/domain/listing";
import type { AppEnv } from "@/server/config/env";

export type MapPin = {
  id: string;
  lat: number;
  lng: number;
  label: string;
  address: string;
  href: string;
  isDemo: boolean;
};
export type TileConfig = { url: string; attribution: string };

const OSM: TileConfig = {
  url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  attribution: "© OpenStreetMap contributors",
};

/** "$425K", "$1.3M", or "N/A" for unknown prices. */
function compactPrice(price: number | null): string {
  if (price === null || price <= 0) return "N/A";
  if (price >= 1_000_000) return `$${(price / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  return `$${Math.round(price / 1000)}K`;
}

/** One pin per listing that has coordinates. Listings without geo stay in the list only. */
export function toMapPins(listings: Listing[]): MapPin[] {
  return listings.flatMap((l) =>
    l.geo
      ? [
          {
            id: l.ref.listingId,
            lat: l.geo.lat,
            lng: l.geo.lng,
            label: compactPrice(l.price),
            address: `${l.address.displayAddress ? `${l.address.line1}, ` : ""}${l.address.city}, TN`,
            href: listingPath(l),
            isDemo: l.isDemo,
          },
        ]
      : [],
  );
}

/**
 * Tile source for the map. OpenStreetMap's public tiles are for light development use only;
 * production must configure an approved provider, otherwise the map view is hidden.
 */
export function resolveTileConfig(env: AppEnv): TileConfig | null {
  if (env.MAP_TILE_URL) return { url: env.MAP_TILE_URL, attribution: env.MAP_TILE_ATTRIBUTION ?? "" };
  return env.APP_MODE === "development" ? OSM : null;
}
