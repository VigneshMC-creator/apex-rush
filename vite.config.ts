import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vite";
// @ts-expect-error A plain script, shared with the tests.
import { sealWorker } from "./scripts/fingerprints.mjs";
// A film that lies on this computer only, and is ignored by git, plays as the intro here.
const own = existsSync("public/intro-own.mp4") ? "./intro-own.mp4" : "";
let out = "dist";
export default defineConfig({ base: "./", define: { __OWN_INTRO__: JSON.stringify(own) },
  plugins: [{ name: "fingerprints", apply: "build", configResolved(c) { out = resolve(c.root, c.build.outDir); }, closeBundle() { sealWorker(out); } }] });
