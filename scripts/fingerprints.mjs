// Writes the fingerprint of every built file into the service worker, so that unchanged files are never fetched twice.
// Has to run last: whatever changes a file afterwards makes its fingerprint wrong, and the file is then never kept.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
const left = /(^|\/)(sw\.js|index\.html|favicon\.svg|manifest\.webmanifest)$|\.(mp4|zip|txt|map)$/;
export function fingerprints(dir) {
  const files = {}, walk = (d) => { for (const n of readdirSync(d).sort()) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else { const name = relative(dir, p).replaceAll("\\", "/"); if (!left.test(name)) files[name] = createHash("sha256").update(readFileSync(p)).digest("hex").slice(0, 16); } } };
  walk(dir); return files;
}
export function sealWorker(dir) {
  const at = join(dir, "sw.js"); if (!existsSync(at)) return; const files = fingerprints(dir), release = createHash("sha256").update(JSON.stringify(files)).digest("hex").slice(0, 10), was = readFileSync(at, "utf8"), place = /RELEASE='[^']*',FILES=\{[^}]*\}/, now = was.replace(place, () => `RELEASE='${release}',FILES=${JSON.stringify(files)}`);
  if (!place.test(was)) throw new Error("The service worker has no place for the fingerprints"); writeFileSync(at, now); return { release, files };
}
