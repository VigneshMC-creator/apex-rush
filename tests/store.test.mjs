// What is kept on the device: the game's files, and what the game has learned about the computer.
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fingerprints, sealWorker } from "../scripts/fingerprints.mjs";
import { knownTune, rememberTune } from "../src/citydrive/Tuning.ts";
const home = "https://game.test/apex/";
/** A build on disk, a server that hands it out, and a browser with an empty store. */
function world(files) {
  const dir = mkdtempSync(join(tmpdir(), "apex-store-")), served = new Map(), stores = new Map(), asked = []; let online = true;
  const release = (now) => { rmSync(dir, { recursive: true, force: true }); mkdirSync(join(dir, "garage"), { recursive: true }); for (const [n, t] of Object.entries({ "index.html": "page", "favicon.svg": "icon", "manifest.webmanifest": "{}", ...now })) { writeFileSync(join(dir, n), t); served.set(home + n, t); } served.set(home, "page"); writeFileSync(join(dir, "sw.js"), readFileSync("public/sw.js")); sealWorker(dir); };
  const address = (r) => (typeof r === "string" ? new URL(r, home).href : r.url);
  const cache = () => { const m = new Map(); return { match: async (r, o) => { let k = address(r); if (o?.ignoreSearch) k = k.split("?")[0]; return m.get(k)?.clone(); }, put: async (r, a) => { m.set(address(r), a); }, addAll: async (l) => { for (const r of l) m.set(address(r), new Response(served.get(address(r)))); }, keys: async () => [...m.keys()].map((url) => ({ url })), delete: async (r) => m.delete(address(r)), size: () => m.size }; };
  const caches = { open: async (n) => { if (!stores.has(n)) stores.set(n, cache()); return stores.get(n); }, keys: async () => [...stores.keys()], delete: async (n) => stores.delete(n) };
  const start = async () => {
    const on = {}, self = { registration: { scope: home }, addEventListener: (n, f) => { on[n] = f; }, skipWaiting: async () => {}, clients: { claim: async () => {} } };
    const fetch = async (r) => { asked.push(address(r).slice(home.length)); if (!online) throw new TypeError("offline"); const t = served.get(address(r)); return t === undefined ? new Response("", { status: 404 }) : new Response(t, { headers: { "content-type": "model/gltf-binary" } }); };
    vm.runInNewContext(readFileSync(join(dir, "sw.js"), "utf8"), { self, caches, fetch, crypto, Response, Headers, URL, Uint8Array, Set, Object, String, decodeURIComponent, location: new URL(home) });
    const fire = async (n) => { const w = []; on[n]({ waitUntil: (p) => w.push(p) }); await Promise.all(w); }; await fire("install"); await fire("activate");
    return async (name, { range, mode, method = "GET" } = {}) => { const w = []; let answer; on.fetch({ request: { url: home + name, method, mode, headers: new Headers(range ? { range: "bytes=0-" } : {}) }, respondWith: (p) => { answer = p; }, waitUntil: (p) => w.push(p) }); if (!answer) return "left to the browser"; const a = await answer, t = a.type === "error" ? "error" : await a.text(); await Promise.all(w); return t; };
  };
  return { release, start, asked, stores, served, offline: (v) => { online = !v; }, end: () => rmSync(dir, { recursive: true, force: true }) };
}
test("a file is fetched once, then comes from the device, even without a line", async () => {
  const w = world(); w.release({ "garage/m4.glb": "car one" }); const get = await w.start(); assert.equal(await get("garage/m4.glb"), "car one"); assert.equal(await get("garage/m4.glb"), "car one"); assert.equal(w.asked.filter((n) => n === "garage/m4.glb").length, 1);
  w.offline(true); assert.equal(await get("garage/m4.glb"), "car one"); assert.equal(await get("", { mode: "navigate" }), "page"); assert.equal(await get("unknown.bin"), "error"); w.end();
});
test("after an update only the changed file is fetched, and the old one is cleared away", async () => {
  const w = world(); w.release({ "garage/m4.glb": "car one", "fleet.bin": "traffic" }); let get = await w.start(); await get("garage/m4.glb"); await get("fleet.bin"); w.stores.set("apex-realism-v24", {}); w.stores.set("somebody-else", {});
  w.release({ "garage/m4.glb": "car two", "fleet.bin": "traffic" }); w.asked.length = 0; get = await w.start(); assert.equal(await get("garage/m4.glb"), "car two"); assert.equal(await get("fleet.bin"), "traffic"); assert.deepEqual(w.asked, ["garage/m4.glb"]);
  assert.equal(w.stores.get("apex-assets").size(), 2); assert.ok(!w.stores.has("apex-realism-v24")); assert.ok(w.stores.has("somebody-else"), "other pages keep what is theirs"); w.end();
});
test("an old file that the server still hands out is played, but never kept as the new one", async () => {
  const w = world(); w.release({ "fleet.bin": "new" }); w.served.set(home + "fleet.bin", "old"); const get = await w.start(); assert.equal(await get("fleet.bin"), "old"); w.served.set(home + "fleet.bin", "new"); assert.equal(await get("fleet.bin"), "new"); w.offline(true); assert.equal(await get("fleet.bin"), "new"); w.end();
});
test("films, pieces of files and anything that is not a plain request are left to the browser", async () => {
  const w = world(); w.release({ "intro.mp4": "film", "a.wav": "sound" }); const get = await w.start(); for (const [n, o] of [["intro.mp4", {}], ["a.wav", { range: true }], ["a.wav", { method: "POST" }]]) assert.equal(await get(n, o), "left to the browser"); w.end();
});
test("every file of the game gets a fingerprint, and the worker in the sources has a place for them", () => {
  const f = fingerprints("public"); assert.ok(f["fleet.bin"] && f["garage/bmw-m4.glb"]); assert.ok(!Object.keys(f).some((n) => /mp4$|sw\.js|index\.html/.test(n))); assert.ok(Object.values(f).every((h) => /^[0-9a-f]{16}$/.test(h))); assert.match(readFileSync("public/sw.js", "utf8"), /RELEASE='dev',FILES=\{\}/);
  assert.match(readFileSync("src/main.tsx", "utf8"), /keepAssets\(\)/, "the store is switched on");
});
test("what the game has learned about the computer is remembered for the session, and nonsense is not believed", () => {
  const m = new Map(), s = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; assert.equal(knownTune("medium/1920", s), undefined); rememberTune("medium/1920", { scale: 0.5213, strain: 2, tight: true }, s); rememberTune("high/1920", { scale: 0.9, strain: 0, tight: false }, s);
  assert.deepEqual(knownTune("medium/1920", s), { scale: 0.52, strain: 2, tight: true }); assert.equal(knownTune("low/800", s), undefined);
  for (const bad of ["{", "[]", "null", '{"medium/1920":{"scale":9,"strain":1,"tight":true}}', '{"medium/1920":{"scale":0.5,"strain":7,"tight":true}}']) { m.set("apex.tune.v1", bad); assert.equal(knownTune("medium/1920", s), undefined, bad); }
  rememberTune("x", { scale: 0.7, strain: 1, tight: false }, { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("full"); } });
});
test("files that are packed after the build get the fingerprint of their final form", () => {
  const dir = mkdtempSync(join(tmpdir(), "apex-seal-")); writeFileSync(join(dir, "sw.js"), readFileSync("public/sw.js")); writeFileSync(join(dir, "cabin.glb"), "whole"); const first = sealWorker(dir); writeFileSync(join(dir, "cabin.glb"), "wh"); writeFileSync(join(dir, "cabin.glb.tail"), "ole"); const last = sealWorker(dir);
  assert.notEqual(first.release, last.release); const text = readFileSync(join(dir, "sw.js"), "utf8"), files = JSON.parse(text.match(/FILES=(\{.*?\});/)[1]); assert.deepEqual(files, fingerprints(dir)); assert.ok(files["cabin.glb.tail"]); rmSync(dir, { recursive: true, force: true });
  const pack = readFileSync("scripts/pack.mjs", "utf8"); assert.ok(pack.lastIndexOf("writeFileSync") < pack.lastIndexOf("sealWorker("), "sealing is the last thing the packing does");
});
