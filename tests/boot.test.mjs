// The game starts on every device, and never goes round in a circle.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { givesUp, lightest, nextLevel } from "../src/citydrive/BootGuard.ts";
const key = "apex.boot.v1", note = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), good() { m.set(key, JSON.stringify({ ...JSON.parse(m.get(key)), open: false })); }, raw: (v) => m.set(key, v), get: () => JSON.parse(m.get(key)) }; };
test("a computer starts in full, a phone in its light version, and both stay there while all goes well", () => {
  for (const [phone, least] of [[false, 0], [true, 1]]) { const s = note(); for (let k = 0, t = 1e12; k < 6; k++, t += 9e4) { assert.equal(nextLevel(phone, t, s), least); s.good(); } }
});
test("each start that the phone closes makes the next one lighter, and then it asks instead of trying for ever", () => {
  const s = note(), seen = []; for (let k = 0, t = 1e12; k < 6; k++, t += 25e3) seen.push(nextLevel(true, t, s)); assert.deepEqual(seen.slice(0, 3), [1, lightest, givesUp]); assert.ok(seen.slice(3).every((l) => l === givesUp), "it does not begin again by itself"); assert.equal(s.get().open, false);
});
test("what works is kept, and after three days the better version gets another chance", () => {
  const s = note(); let t = 1e12; nextLevel(true, t, s); assert.equal(nextLevel(true, (t += 2e4), s), 2); s.good(); assert.equal(nextLevel(true, (t += 864e5), s), 2); s.good(); assert.equal(nextLevel(true, (t += 864e5), s), 2); s.good(); assert.equal(nextLevel(true, (t += 15e7), s), 1);
});
test("a start left hours ago, a clock set back or a broken note is no failure", () => {
  const s = note(); nextLevel(true, 1e12, s); assert.equal(nextLevel(true, 1e12 + 36e5, s), 1); assert.equal(nextLevel(true, 9e11, s), 1); for (const bad of ["{", "null", "7", "[]", '{"level":"x"}']) { s.raw(bad); assert.equal(nextLevel(false, 1e12, s), 0, bad); }
  assert.equal(nextLevel(true, 1e12, { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("full"); } }), 1);
});
test("nothing in the game reloads the page by itself without the guard", () => {
  assert.doesNotMatch(readFileSync("src/citydrive/FrameBudget.tsx", "utf8"), /location\.reload/); const main = readFileSync("src/main.tsx", "utf8"); assert.match(main, /beginBoot\(\)>=givesUp/); for (const l of main.split("\n")) if (/location\.reload/.test(l)) assert.match(l, /onClick|hashchange/);
});
test("it can go on the home screen of an iPhone, where it fills the screen", () => {
  const page = readFileSync("index.html", "utf8"), m = JSON.parse(readFileSync("public/manifest.webmanifest", "utf8")); assert.match(page, /apple-mobile-web-app-capable" content="yes"/); assert.match(page, /viewport-fit=cover/); assert.equal(m.display, "fullscreen");
  for (const [n, size] of [["icon-180.png", 180], ["icon-192.png", 192], ["icon-512.png", 512]]) { const b = readFileSync("public/" + n); assert.equal(b.readUInt32BE(16), size); assert.equal(b.readUInt32BE(20), size); } assert.match(page, /apple-touch-icon" href="\.\/icon-180\.png/);
});
