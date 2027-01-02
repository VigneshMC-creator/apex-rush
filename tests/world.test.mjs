import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { berlin, cityBlocks, courtyards, elevated, nearestRoad, onGround, openBuildings, openGround, openPlaces, openRegion, openRoads, openRoute, openSpawn, openTowers, parkingLots, propSolids, railColumns, regionProps, signHill, signLetters, snowMask, desertMask, solidsNear, terrainAt, treesIn, treeTile, tvTower, worldHalf } from "../src/citydrive/OpenWorldMap.ts";
import { Drive } from "../src/citydrive/physics.ts";

test("the world measures more than 100 square kilometres and its roads reach every corner of it", () => {
  assert.ok((worldHalf * 2 / 1000) ** 2 > 100); const length = openRoads.reduce((s, r) => s + r.s.at(-1), 0) / 1000; assert.ok(length > 74, length + " km of road");
  const xs = openRoads.flatMap((r) => [...r.x]), zs = openRoads.flatMap((r) => [...r.z]); assert.ok(Math.max(...xs.map((v) => v)) > 4800 && zs.reduce((a, b) => Math.min(a, b)) < -4300);
  for (const name of ["Berlin", "Tollywood Hill", "Tengu Climb", "Salt Flats", "Eagle Ridge"]) { const p = openPlaces.find((q) => q.name === name), route = openRoute(openSpawn, p); assert.ok(route.length > 8, name); const end = route.at(-1); assert.ok(Math.hypot(end.x - p.x, end.z - p.z) < 60, name); }
  assert.equal(openRegion(4300, 940), "Berlin"); assert.equal(openRegion(signHill.x, signHill.z), "Tollywood Hill");
});
test("the new roads climb for real, and a car can drive up them", () => {
  const rise = (name) => { const r = openRoads.find((q) => q.name === name); return Math.max(...r.y) - Math.min(...r.y); };
  assert.ok(rise("Tengu Climb") > 170, rise("Tengu Climb")); assert.ok(rise("Tollywood Drive") > 100); assert.ok(rise("Eagle Ridge Road") > 55);
  for (const name of ["Tengu Climb", "Tollywood Drive"]) {
    const road = openRoads.find((r) => r.name === name), i = road.s.findIndex((s) => s > 420), dx = road.x[i + 1] - road.x[i], dz = road.z[i + 1] - road.z[i], l = Math.hypot(dx, dz), d = new Drive("kaido"); d.followTraffic = () => true; for (const t of d.traffic) t.x = t.z = 9e4;
    d.x = d.previousX = road.x[i] - dz / l * 2.7; d.z = d.previousZ = road.z[i] + dx / l * 2.7; d.yaw = d.previousYaw = Math.atan2(-dx, -dz); d.land(road.y[i]); d.fuel = 60; d.vx = dx / l * 8; d.vz = dz / l * 8; const from = d.rideHeight;
    for (let t = 0; t < 6; t += 1 / 60) d.step({ powered: true, gas: 0.8, turn: 0, help: "strong", drift: false, boost: false }, "porsche", 1 / 60); assert.ok(Math.hypot(d.vx, d.vz) > 9, name + " is driven up, not slid down"); assert.ok(d.rideHeight > from + 2 || d.rideHeight < from - 2, name + " changes height");
  }
});
test("the big letters stand on the slope in order, and nothing grows in front of them", () => {
  assert.equal(signLetters.map((l) => l.letter).join(""), "TOLLYWOOD"); assert.ok(signLetters.every((l) => l.high > 20));
  for (let i = 1; i < signLetters.length; i++) assert.ok(signLetters[i].x - signLetters[i - 1].x > (signLetters[i].wide + signLetters[i - 1].wide) / 2, "letters do not touch");
  for (const l of signLetters) { assert.ok(l.y > 90 && Math.abs(terrainAt(l.x, l.z) - l.y) < 16); assert.ok((nearestRoad(l.x, l.z)?.edge ?? 99) > 6, "clear of the road"); }
  for (const l of signLetters) for (let a = -1; a <= 1; a++) for (let b = 0; b <= 1; b++) for (const t of treesIn(Math.floor(l.x / treeTile) + a, Math.floor(l.z / treeTile) + b)) assert.ok(!(Math.abs(t.x - l.x) < l.wide / 2 && t.z > l.z && t.z < l.z + 60), "a tree hides " + l.letter);
});
test("objects stand where they belong, off every road, and the large ones are solid", () => {
  assert.ok(regionProps.length > 800); const kinds = new Set(regionProps.map((p) => p.kind)); assert.ok(kinds.size >= 17, [...kinds].join());
  for (const p of regionProps) { const hit = nearestRoad(p.x, p.z, onGround); assert.ok(!hit || hit.edge > 0.9, `${p.kind} stands on ${hit?.road.name}`); assert.ok(p.y > 0.5, p.kind + " is not in the sea"); }
  for (const p of regionProps) { if (["pumpjack", "cactus"].includes(p.kind)) assert.ok(desertMask(p.x, p.z) > 0.5, p.kind + " outside the desert"); if (["cabin", "snowfence"].includes(p.kind)) assert.ok(snowMask(p.x, p.z) > 0.5, p.kind + " without snow"); }
  for (const o of propSolids) { const hit = nearestRoad(o.x, o.z, onGround); assert.ok(!hit || hit.edge > -0.2, "a solid stands in the road"); assert.ok(solidsNear(o.x, o.z).includes(o)); }
});
test("the second town has houses wall to wall, high-rises behind them, a railway and a tower", () => {
  const houses = openBuildings.filter((b) => b.berlin), blocks = cityBlocks.filter((b) => b.town === "berlin"); assert.equal(blocks.length, 16); assert.ok(houses.length > 380, houses.length + " houses");
  const front = houses.filter((b) => b.height < 42), tall = houses.filter((b) => b.height > 45); assert.ok(front.every((b) => b.height > 16)); assert.ok(tall.length > 8 && openTowers.filter((t) => t.x > 3700).length >= 7);
  for (const b of houses) { const hit = nearestRoad(b.x, b.z, onGround); assert.ok(!hit || hit.edge > 4, "a house stands in the street"); assert.ok(Math.abs(openGround(b.x, b.z) - 18) < 0.6); }
  for (let i = 0; i < openBuildings.length; i++) for (let j = i + 1; j < openBuildings.length; j++) { const a = openBuildings[i], b = openBuildings[j]; assert.ok(!(Math.abs(a.x - b.x) < a.halfX + b.halfX - 2 && Math.abs(a.z - b.z) < a.halfZ + b.halfZ - 2), "two houses on one plot"); }
  assert.ok(elevated.y > 25 && railColumns().every((c) => (nearestRoad(c.x, c.z)?.edge ?? 9) > 0)); assert.ok(tvTower.x > berlin.xs.at(-1)); assert.ok(courtyards.length > 2 && parkingLots.length > 8);
});
test("the game stays small enough for a laptop with little memory", () => {
  const size = (dir) => readdirSync(dir, { withFileTypes: true }).reduce((s, e) => s + (e.isDirectory() ? size(dir + "/" + e.name) : readFileSync(dir + "/" + e.name).length), 0);
  // What a start needs before the first drive, apart from the car itself.
  assert.ok(readFileSync("public/fleet.bin").length + readFileSync("public/intro.mp4").length + size("public/scans") + size("public/surfaces") < 60e6);
  const code = readFileSync("src/citydrive/OpenWorldBuild.ts", "utf8"); assert.match(code, /export function handOver/, "shapes are handed over to the graphics card, not kept twice");
});
test("the house on the hill stands higher than anything else, at the end of a road that every car can climb", async () => {
  const W = await import("../src/citydrive/OpenWorldMap.ts"), { fleet, fleetIndex } = await import("../src/citydrive/Fleet.ts"), { homeHill: h } = W;
  let next = 0; for (let x = -5080; x <= 5080; x += 20) for (let z = -5080; z <= 2400; z += 20) if (Math.hypot(x - h.x, z - h.z) > 320) next = Math.max(next, W.terrainAt(x, z));
  assert.ok(W.terrainAt(h.x, h.z) > next + 8, `next summit ${next.toFixed(0)}`);
  const r = W.openRoads.find((q) => q.name === "Skyview Drive"), n = r.x.length; assert.ok(Math.hypot(r.x[n - 1] - h.x, r.z[n - 1] - h.z) < 40); assert.ok(Math.abs(r.y[n - 1] - h.top) < 2); for (let i = 1; i < n; i++) assert.ok(Math.abs(r.y[i] - r.y[i - 1]) / (r.s[i] - r.s[i - 1]) < 0.15, "grade at " + i);
  const models = W.homeCars.map((c) => { const i = W.openParked.findIndex((p) => p.x === c.x && p.z === c.z); return fleet[fleetIndex("kaido", W.openTraffic + i)].model; }); assert.deepEqual(models, ["huracan", "mercedes-e", "raptor"]);
  for (const c of [...W.homeCars, W.homePorsche]) { assert.ok(W.atHome(c.x, c.z)); for (const w of W.homeWalls) assert.ok(Math.abs(w.x - c.x) > w.halfX + 0.9 || Math.abs(w.z - c.z) > w.halfZ + 2, "a car stands in a wall"); }
  // From the terrace the city, the beach and the bay lie open.
  const eye = { x: -795, y: h.top + 5, z: -314 }; for (const [name, x, y, z] of [["city", 800, 60, 800], ["beach", -300, 8, 1600], ["bay bridge", 870, 60, 1800], ["lake", -1166, 15, 1152]]) for (let k = 4; k < 400; k++) { const t = k / 400, X = eye.x + (x - eye.x) * t, Z = eye.z + (z - eye.z) * t; assert.ok(W.terrainAt(X, Z) < eye.y + (y - eye.y) * t + 1, name + " is hidden"); }
});
