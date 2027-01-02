// Traffic lights: one plan for what you see and for what traffic obeys.
import test from "node:test";
import assert from "node:assert/strict";
import { approaches, lightFor, lightOf, lightRound, lit, stopBack } from "../src/citydrive/TrafficLights.ts";
import { crossings, nearestRoad, openBuildings, openTraffic, openTrafficRoad, propSolids, treesIn, treeTile } from "../src/citydrive/OpenWorldMap.ts";
import { fleetOf } from "../src/citydrive/Fleet.ts";
import { Drive } from "../src/citydrive/physics.ts";
const way = (a) => Math.atan2(a.fx, a.fz), go = (l) => l === "green" || l === "amber";

test("the big crossings of both towns have lights on all four sides", () => {
  assert.ok(lit.size >= 12, lit.size + " crossings"); assert.equal(approaches.length, lit.size * 4);
  assert.ok([...lit.keys()].some((i) => crossings[i].x > 3000) && [...lit.keys()].some((i) => crossings[i].x < 3000), "Berlin and Hoshina");
});
test("two streets never have green together, and everybody gets a turn", () => {
  for (const i of lit.keys()) { const mine = approaches.filter((a) => a.crossing === i), had = new Set(); for (let t = 0; t < lightRound * 2; t += 0.1) { const now = mine.map((a) => lightOf(a, t)), a = mine.filter((_, k) => go(now[k])); assert.ok(new Set(a.map((q) => q.across)).size < 2, "both streets at " + t.toFixed(1)); a.forEach((q) => had.add(q)); for (const [k, q] of mine.entries()) assert.equal(lightFor(i, t, way(q)), now[k], "picture and rule differ"); } assert.equal(had.size, 4); }
  assert.equal(lightFor(crossings.findIndex((_, i) => !lit.has(i)), 5, 0), undefined);
});
test("the lamps go green, yellow, red, red with yellow, and round again", () => {
  const a = approaches[0], seen = []; for (let t = 0; t < lightRound * 2; t += 0.05) { const l = lightOf(a, t); if (seen.at(-1) !== l) seen.push(l); } const from = seen.indexOf("green"); assert.deepEqual(seen.slice(from, from + 5), ["green", "amber", "red", "ready", "green"]);
});
test("every post stands on the pavement, clear of houses, trees and other things", () => {
  for (const a of approaches) {
    const at = `${a.postX.toFixed(0)}, ${a.postZ.toFixed(0)}`, hit = nearestRoad(a.postX, a.postZ, a.y); assert.ok(!hit || hit.edge > 0.3, "in the road at " + at);
    for (const b of openBuildings) assert.ok(Math.abs(b.x - a.postX) > b.halfX + 0.3 || Math.abs(b.z - a.postZ) > b.halfZ + 0.3, "in a house at " + at);
    for (const s of propSolids) assert.ok(Math.abs(s.x - a.postX) > s.halfX + 0.2 || Math.abs(s.z - a.postZ) > s.halfZ + 0.2, "in another thing at " + at);
    const u = Math.floor(a.postX / treeTile), v = Math.floor(a.postZ / treeTile); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const t of treesIn(u + i, v + j)) assert.ok(Math.hypot(t.x - a.postX, t.z - a.postZ) > 0.8, "in a tree at " + at);
    const line = nearestRoad(a.x, a.z, a.y); assert.ok(line && line.edge < -1, "the stop line lies on the road");
    // The zebra of a street lies from 4.5 to 6.8 m beyond the kerb of the one it crosses.
    const c = crossings[a.crossing]; assert.ok(Math.hypot(a.fx ? a.x - c.x : 0, a.fz ? a.z - c.z : 0) > a.reach * 2 + 0.7 + 6.9, "the stop line lies behind the zebra");
  }
});
for (const [town, x, z] of [["Hoshina", 875, 725], ["Berlin", 4200, 865]]) test(`traffic in ${town} stops at red, and nobody waits for ever`, () => {
  const d = new Drive("kaido"); d.x = d.previousX = x; d.z = d.previousZ = z; d.land(18.14); const last = new Map(), wait = new Map(), out = {}; let ran = 0, passed = 0, longest = 0;
  for (let k = 0; k < 30 * 170; k++) {
    d.trafficTime += 1 / 30; d.advanceTraffic(1 / 30, { halfWidth: 1, halfLength: 2.3, height: 1.4 });
    for (let i = 0; i < openTraffic; i++) {
      const t = d.traffic[i]; if (Math.hypot(t.x - x, t.z - z) > 250) { last.delete(i); wait.delete(i); continue; }
      openTrafficRoad(i, t.time, out); const front = out.line - fleetOf("kaido", i).halfLength - stopBack(out.crossing, out.entry), was = last.get(i);
      if (was && was.c === out.crossing && was.front > 0 && front <= 0 && lit.has(out.crossing)) { passed++; const l = lightFor(out.crossing, d.trafficTime, out.entry); if (!go(l)) ran++; }
      last.set(i, { c: out.crossing, front }); const still = t.rate * out.top < 0.4; wait.set(i, still ? (wait.get(i) ?? 0) + 1 / 30 : 0); longest = Math.max(longest, wait.get(i));
    }
  }
  assert.ok(passed > 25, passed + " cars passed the lights"); assert.equal(ran, 0, `${ran} of ${passed} ran a red light`); assert.ok(longest < 130, `someone stood for ${longest.toFixed(0)} s`);
  console.log(`# ${town}: ${passed} cars through the lights, the longest stop ${longest.toFixed(0)} s`);
});
