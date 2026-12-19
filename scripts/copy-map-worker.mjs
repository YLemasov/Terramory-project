// Copies the MapLibre GL web worker into /public so it can be loaded from
// our own origin (required by the Content-Security-Policy and more robust
// than letting the bundler resolve `import.meta.url`).
import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const src = resolve(root, "node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs");
const dest = resolve(root, "public/vendor/maplibre-gl-worker.mjs");
mkdirSync(dirname(dest), { recursive: true });
copyFileSync(src, dest);
console.log("Copied MapLibre worker to public/vendor/");
