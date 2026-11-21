"use client";

import dynamic from "next/dynamic";
import type { MapPin, TileConfig } from "./map-pins";

// MapLibre needs the browser (WebGL), so it is loaded on the client only.
const SearchMap = dynamic(() => import("./SearchMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[60vh] min-h-80 items-center justify-center rounded-[var(--radius-card)] bg-surface-muted">
      Loading map…
    </div>
  ),
});

export function SearchMapLoader({ pins, tile }: { pins: MapPin[]; tile: TileConfig }) {
  return <SearchMap pins={pins} tile={tile} />;
}
