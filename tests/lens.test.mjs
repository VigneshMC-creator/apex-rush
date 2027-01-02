// Water on the glass before your eyes comes with the rain and leaves with it.
import test from "node:test";
import assert from "node:assert/strict";
import { LensWater } from "../src/citydrive/LensWater.ts";
const seeded = () => { let s = 11; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }, run = (w, seconds, now) => { const seen = []; for (let i = 0; i < seconds * 60; i++) { const was = w.serial; w.step(1 / 60, now); if (w.serial !== was) seen.push([i / 60, w.force]); } return seen; };
const rain = { raining: true, wetness: 1, speed: 110, x: 0, z: 0 }, dry = { raining: false, wetness: 0, speed: 200, x: 0, z: 0 };

test("a dry day never puts water on the view", () => { const w = new LensWater(seeded()); assert.equal(run(w, 120, dry).length, 0); assert.equal(w.wet, 0); });
test("rain wets the glass within seconds, and it dries after the rain", () => { const w = new LensWater(seeded()); run(w, 6, rain); assert.ok(w.wet > 0.9); run(w, 14, dry); assert.equal(w.wet, 0); });
test("puddles splash now and then, harder and more often at speed, and never while standing", () => {
  const at = (speed) => run(new LensWater(seeded()), 120, { ...rain, speed }), slow = at(50), fast = at(170), mean = (l) => l.reduce((a, b) => a + b[1], 0) / l.length;
  assert.equal(at(0).length, 0); assert.ok(slow.length >= 4 && fast.length > slow.length && fast.length < 30, `${slow.length} and ${fast.length}`); assert.ok(mean(fast) > mean(slow) * 1.4);
});
test("a vehicle that passes close by in the wet throws up one burst, not one per frame", () => {
  const w = new LensWater(() => 1); w.next = 1e9; const seen = run(w, 3, { ...rain, traffic: [{ x: 3, z: 1 }] }); assert.equal(seen.length, 1); assert.ok(seen[0][1] > 0.55);
});
test("time that stands still changes nothing", () => { const w = new LensWater(seeded()); run(w, 5, rain); const was = JSON.stringify(w); for (let i = 0; i < 9; i++) w.step(0, rain); assert.equal(JSON.stringify(w), was); });
