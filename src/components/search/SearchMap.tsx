"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { LngLatBounds, Map as MapLibreMap, Marker, NavigationControl, Popup, setWorkerUrl } from "maplibre-gl";
import { useEffect, useRef } from "react";
import type { MapPin, TileConfig } from "./map-pins";

// Served from public/ (copied by scripts/copy-maplibre-worker.mjs); the bundler does not emit it.
setWorkerUrl("/vendor/maplibre-gl-worker.mjs");

/** Middle Tennessee, used when there are no pins. */
const DEFAULT_CENTER: [number, number] = [-86.78, 36.0];

function popupContent(pin: MapPin): HTMLElement {
  const root = document.createElement("div");
  root.className = "text-sm";
  const price = document.createElement("p");
  price.className = "font-semibold text-navy-900";
  price.textContent = pin.label === "N/A" ? "Price not available" : pin.label;
  const address = document.createElement("p");
  address.textContent = pin.address;
  root.append(price, address);
  if (pin.isDemo) {
    const demo = document.createElement("p");
    demo.className = "mt-1 inline-block rounded-full bg-navy-900 px-2 text-xs font-semibold text-white";
    demo.textContent = "DEMO";
    root.append(demo);
  }
  const link = document.createElement("a");
  link.href = pin.href;
  link.className = "mt-2 block font-semibold text-navy-900 underline";
  link.textContent = "View Details";
  root.append(link);
  return root;
}

export default function SearchMap({ pins, tile }: { pins: MapPin[]; tile: TileConfig }) {
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!container.current) return;
    const map = new MapLibreMap({
      container: container.current,
      style: {
        version: 8,
        sources: {
          tiles: { type: "raster", tiles: [tile.url], tileSize: 256, attribution: tile.attribution },
        },
        layers: [{ id: "tiles", type: "raster", source: "tiles" }],
      },
      center: DEFAULT_CENTER,
      zoom: 8,
    });
    map.addControl(new NavigationControl({ showCompass: false }), "top-right");

    const markers = pins.map((pin) => {
      const el = document.createElement("button");
      el.type = "button";
      el.className =
        "rounded-full border-2 border-white bg-navy-900 px-2 py-0.5 text-xs font-bold text-white shadow-md focus-visible:outline-gold-500";
      el.textContent = pin.label;
      el.setAttribute("aria-label", `${pin.label}, ${pin.address}`);
      return new Marker({ element: el })
        .setLngLat([pin.lng, pin.lat])
        .setPopup(new Popup({ offset: 16 }).setDOMContent(popupContent(pin)))
        .addTo(map);
    });

    if (pins.length > 0) {
      const bounds = new LngLatBounds();
      for (const pin of pins) bounds.extend([pin.lng, pin.lat]);
      map.fitBounds(bounds, { padding: 48, maxZoom: 13, duration: 0 });
    }

    return () => {
      markers.forEach((m) => m.remove());
      map.remove();
    };
  }, [pins, tile]);

  return (
    <div
      ref={container}
      className="h-[60vh] min-h-80 w-full overflow-hidden rounded-[var(--radius-card)] border border-border"
      role="region"
      aria-label="Map of search results"
    />
  );
}
