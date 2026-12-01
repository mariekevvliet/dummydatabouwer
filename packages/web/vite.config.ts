import { defineConfig, type Plugin } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { createHash } from "node:crypto";
import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const hier = path.dirname(fileURLToPath(import.meta.url));

// Content-Security-Policy voor de gebouwde app: geen enkele verbinding naar buiten (connect-src 'none'),
// alleen eigen scripts, stijlen en lettertypen. Zo kan ook een fout in de code niets versturen.
const CSP = [
  "default-src 'self'",
  "connect-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self'",
  "img-src 'self' data: blob:",
  "worker-src 'self'",
  "manifest-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "object-src 'none'",
].join("; ");

function bestandenIn(map: string, basis = map): string[] {
  return readdirSync(map).flatMap((n) => {
    const p = path.join(map, n);
    return statSync(p).isDirectory() ? bestandenIn(p, basis) : [path.relative(basis, p).split(path.sep).join("/")];
  });
}

/** Maakt sw.js met de lijst van alle gebouwde bestanden, zodat de app na één keer laden offline werkt. */
function offline(): Plugin {
  return {
    name: "dummydatabouwer-offline-dummy",
    apply: "build",
    transformIndexHtml: (html) => html.replace("<head>", `<head>\n    <meta http-equiv="Content-Security-Policy" content="${CSP}">`),
    generateBundle(_opties, bundle) {
      const publiek = bestandenIn(path.join(hier, "public"));
      const lijst = ["./", ...Object.keys(bundle), ...publiek].filter((f) => !f.endsWith(".map") && f !== "sw.js");
      const versie = createHash("sha256").update(lijst.sort().join("\n")).digest("hex").slice(0, 12);
      const bron = `// Gegenereerd bij het bouwen. Cache-first voor de eigen bestanden; geen verkeer naar andere domeinen.
const CACHE = "dummydata-${versie}";
const BESTANDEN = ${JSON.stringify(lijst.map((f) => (f.startsWith("./") ? f : "./" + f)))};
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BESTANDEN)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("dummydata-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;
  e.respondWith(
    // ignoreVary: servers sturen vaak "Vary: Origin"; module-scripts hebben een Origin-header, addAll niet.
    caches.match(e.request, { ignoreSearch: true, ignoreVary: true }).then((r) => {
      if (r) return r;
      if (e.request.mode === "navigate") return caches.match("./index.html", { ignoreVary: true }).then((i) => i || fetch(e.request));
      return fetch(e.request);
    }),
  );
});
`;
      this.emitFile({ type: "asset", fileName: "sw.js", source: bron });
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [svelte(), offline()],
  build: { target: "es2022", sourcemap: false, chunkSizeWarningLimit: 3000 }, // exceljs en faker zijn groot; lokaal geen probleem
});
