// MapLibre v6 loads its web worker from a separate file that the bundler does not emit.
// Copy it into public/ so the browser can fetch it (see SearchMap: setWorkerUrl).
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const pkgDir = path.dirname(require.resolve("maplibre-gl/package.json"));
mkdirSync("public/vendor", { recursive: true });
copyFileSync(path.join(pkgDir, "dist", "maplibre-gl-worker.mjs"), "public/vendor/maplibre-gl-worker.mjs");
console.log("Copied MapLibre worker to public/vendor/");
