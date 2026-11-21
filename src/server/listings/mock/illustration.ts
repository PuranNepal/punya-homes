import type { PropertyType } from "@/domain/listing";
import { mulberry32, pick } from "./rng";

const SKIES = [
  ["#dbe7f3", "#f7f6f3"],
  ["#e8e1d4", "#f7f6f3"],
  ["#d6e4e1", "#f4f1ea"],
  ["#e3dcef", "#f7f6f3"],
] as const;
const WALLS = ["#c9b79c", "#b8c4cf", "#d9cfc0", "#a9b8a4", "#e4d6c3", "#c4a99a"] as const;
const ROOFS = ["#1d2f55", "#3b3f46", "#5b4636", "#2f4a3a"] as const;

function escapeXml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function house(x: number, w: number, h: number, wall: string, roof: string): string {
  const base = 470;
  const top = base - h;
  return `<polygon points="${x - 15},${top} ${x + w / 2},${top - w * 0.38} ${x + w + 15},${top}" fill="${roof}"/>
<rect x="${x}" y="${top}" width="${w}" height="${h}" fill="${wall}"/>
<rect x="${x + w * 0.42}" y="${base - h * 0.45}" width="${w * 0.16}" height="${h * 0.45}" fill="${roof}" opacity="0.85"/>
<rect x="${x + w * 0.12}" y="${top + h * 0.2}" width="${w * 0.2}" height="${h * 0.22}" fill="#f7f6f3"/>
<rect x="${x + w * 0.68}" y="${top + h * 0.2}" width="${w * 0.2}" height="${h * 0.22}" fill="#f7f6f3"/>`;
}

function scene(type: PropertyType, wall: string, roof: string): string {
  switch (type) {
    case "land":
      return `<path d="M0 430 Q200 360 400 420 T800 400 V600 H0 Z" fill="#8fae7f"/>
<path d="M0 480 Q250 420 520 470 T800 460 V600 H0 Z" fill="#6f9466"/>
<line x1="560" y1="470" x2="560" y2="400" stroke="#5b4636" stroke-width="6"/>
<rect x="520" y="380" width="80" height="30" fill="#f7f6f3" stroke="#5b4636" stroke-width="3"/>`;
    case "condo":
      return `<rect x="270" y="150" width="260" height="320" fill="${wall}"/>
${Array.from({ length: 5 }, (_, r) =>
  Array.from({ length: 4 }, (_, c) => `<rect x="${292 + c * 60}" y="${175 + r * 56}" width="36" height="34" fill="#f7f6f3"/>`).join(""),
).join("")}
<rect x="370" y="420" width="60" height="50" fill="${roof}"/>`;
    case "townhome":
      return [0, 1, 2].map((i) => house(170 + i * 160, 150, 190, i === 1 ? "#d9cfc0" : wall, roof)).join("");
    case "multi_family":
      return house(220, 360, 230, wall, roof);
    default:
      return house(260, 280, 170, wall, roof);
  }
}

/** Generated illustration for a demo listing. Not a photo; always labeled "Illustration". */
export function renderDemoIllustration(opts: { seed: number; propertyType: PropertyType; label: string }): string {
  const rng = mulberry32(opts.seed);
  const [skyTop, skyBottom] = pick(rng, SKIES);
  const wall = pick(rng, WALLS);
  const roof = pick(rng, ROOFS);
  const label = escapeXml(`Illustration · ${opts.label} · Demo listing`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" role="img" aria-label="${label}">
<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${skyTop}"/><stop offset="1" stop-color="${skyBottom}"/></linearGradient></defs>
<rect width="800" height="600" fill="url(#sky)"/>
<circle cx="${620 + Math.round(rng() * 80)}" cy="110" r="42" fill="#c8a24a" opacity="0.55"/>
<rect y="470" width="800" height="130" fill="#9db58f"/>
${scene(opts.propertyType, wall, roof)}
<rect x="0" y="548" width="800" height="52" fill="#0f1b33" opacity="0.82"/>
<text x="24" y="581" font-family="Arial, sans-serif" font-size="22" fill="#ffffff">${label}</text>
</svg>`;
}
