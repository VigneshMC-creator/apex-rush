// The house on the hill: level ground, an open view, doors that work and cars to change into.
import test from "node:test";
import assert from "node:assert/strict";
import * as H from "../src/citydrive/HomeHill.ts";
import { homeGarage, readHome } from "../src/citydrive/HomeGarage.ts";
import { nearestRoad, openRoads, solidsNear, terrainAt, treesIn, openSurface } from "../src/citydrive/OpenWorldMap.ts";
import { Drive, cars, vehicleSpecs } from "../src/citydrive/physics.ts";
const { homeHill: h } = H, parts = { yard: H.yard, garage: H.garage, living: H.living, terrace: H.terrace, court: H.court };

test("nothing floats: the ground is level under the house, the yard, the court and every path", () => {
  for (const [name, a] of Object.entries(parts)) for (let i = 0; i <= 12; i++) for (let j = 0; j <= 12; j++) { const x = a.x + a.halfX * (i / 6 - 1), z = a.z + a.halfZ * (j / 6 - 1), low = name === "terrace" && z > h.z + 66; assert.ok(h.top - terrainAt(x, z) < (low ? 2.6 : 0.45) && terrainAt(x, z) < h.top + 0.02, `${name} at ${(x - h.x).toFixed(0)}, ${(z - h.z).toFixed(0)}: ${terrainAt(x, z).toFixed(2)}`); }
  for (const t of H.homeTrees) assert.ok(Math.abs(terrainAt(t.x, t.z) - h.top) < 1.6, "a tree stands on the slope");
});
test("the road stays well away from the house and comes in through the gate", () => {
  const r = openRoads.find((q) => q.name === "Skyview Drive"); let gate = 99; for (let i = 0; i < r.x.length; i++) { for (const a of [H.living, H.garage, H.terrace]) assert.ok(Math.hypot(Math.max(0, Math.abs(r.x[i] - a.x) - a.halfX), Math.max(0, Math.abs(r.z[i] - a.z) - a.halfZ)) > 24, "the road runs close by the house"); gate = Math.min(gate, Math.hypot(r.x[i] - H.gate.x, r.z[i] - H.gate.z)); } assert.ok(gate < 2.5, "the gate stands beside the road");
});
test("city, beach, bay and lake lie open from the terrace", () => {
  const e = { x: h.x - 10, y: h.top + 2, z: h.z + 73 }; for (const [name, x, y, z] of [["city", 800, 60, 800], ["beach", -300, 8, 1600], ["bridge", 870, 60, 1800], ["lake", -1166, 15, 1152]]) for (let k = 1; k < 800; k++) { const t = k / 800, X = e.x + (x - e.x) * t, Z = e.z + (z - e.z) * t; if (Math.hypot(X - e.x, Z - e.z) > 3) assert.ok(terrainAt(X, Z) < e.y + (y - e.y) * t + 0.3, name + " is hidden"); }
});
test("no tree stands on paving, in the road or in front of the view", () => {
  for (let a = Math.floor((h.x - 90) / 64); a <= Math.floor((h.x + 90) / 64); a++) for (let b = Math.floor((h.z - 90) / 64); b <= Math.floor((h.z + 130) / 64); b++) for (const t of treesIn(a, b)) { if (Math.hypot(t.x - h.x, t.z - h.z) > 88) continue; assert.ok(!H.atHome(t.x, t.z)); const r = nearestRoad(t.x, t.z); assert.ok(!r || r.edge > 0.5, "in the road"); assert.ok(!(t.z > h.z + 60 && Math.abs(t.x - h.x + 9) < 20), "in the view"); }
});
test("a closed garage door stops the car, an open one lets it in, and none comes down on a car", () => {
  const d = new H.HomeDoors(), door = H.garageDoors[1]; d.step(0.1, 0, 0); assert.ok(door.halfX > 2); d.toggle(1); for (let i = 0; i < 300; i++) d.step(1 / 60, h.x, h.z); assert.equal(d.at[1], 1); assert.equal(door.halfX, 0); assert.ok(H.garageDoors[0].halfX > 2, "its neighbour stays shut");
  d.toggle(1); for (let i = 0; i < 600; i++) d.step(1 / 60, door.x, door.z); assert.equal(d.at[1], 1, "the car under it holds it open"); for (let i = 0; i < 600; i++) d.step(1 / 60, door.x, door.z - 20); assert.equal(d.at[1], 0); assert.ok(door.halfX > 2);
  assert.ok(solidsNear(door.x, door.z).includes(door), "physics reads the very same door");
});
test("the gate opens by itself for whoever drives up, and shuts again", () => {
  const d = new H.HomeDoors(); for (let i = 0; i < 300; i++) d.step(1 / 60, H.gate.x + 15, H.gate.z); assert.equal(d.gate, 1); assert.equal(H.gate.halfZ, 0); for (let i = 0; i < 300; i++) d.step(1 / 60, h.x - 40, h.z); assert.equal(d.gate, 0); assert.ok(H.gate.halfZ > 5);
});
test("every car fits through the door and into the garage, and can turn round in the yard", () => {
  for (const c of cars) { const s = vehicleSpecs[c]; assert.ok(s.halfWidth * 2 < H.doorWide - 0.8, c); assert.ok(s.height < H.doorHigh - 0.5, c); assert.ok(s.halfLength * 2 < H.garage.halfZ * 2 - 1.5, c); } assert.ok(H.yard.halfX > 20 && H.yard.halfZ > 15); assert.equal(openSurface(H.yard.x, H.yard.z), "concrete");
});
test("the prompt names the car or the door in reach, and nothing while driving past", () => {
  const list = homeGarage.get(), shut = [false, false, false], at = H.homeSlots[2], door = H.garageDoors[0];
  assert.deepEqual([H.homeOffer(at.x, at.z + 5, 0, shut, list)?.id, H.homeOffer(at.x, at.z + 5, 0, shut, list)?.title], ["car2", list[2]]); assert.equal(H.homeOffer(door.x, door.z - 6, 0, shut, list)?.id, "door0"); assert.match(H.homeOffer(door.x, door.z - 6, 0, [true, false, false], list).text, /close/);
  assert.equal(H.homeOffer(at.x, at.z + 5, 60, shut, list), undefined); assert.equal(H.homeOffer(0, 0, 0, shut, list), undefined); assert.equal(H.homeOffer(H.court.x, H.court.z, 0, shut, list), undefined);
});
test("changing cars leaves the old one in the same place, and broken notes are forgotten", () => {
  const before = [...homeGarage.get()]; let told = 0; const off = homeGarage.subscribe(() => told++); assert.equal(homeGarage.swap(1, "bmw-m4"), before[1]); assert.equal(homeGarage.get()[1], "bmw-m4"); assert.equal(told, 1); assert.equal(homeGarage.swap(1, before[1]), "bmw-m4"); assert.deepEqual([...homeGarage.get()], before); off();
  for (const bad of [null, "", "{}", '["porsche"]', '["porsche","x","amg","raptor"]']) assert.equal(readHome(bad).length, H.homeSlots.length); assert.deepEqual(readHome('["amg","amg","raptor","porsche"]'), ["amg", "amg", "raptor", "porsche"]); for (const c of readHome(null)) assert.ok(cars.includes(c));
});
test("the walls of the house really stop a car", () => {
  const s = new Drive("kaido"); s.x = s.previousX = H.living.x; s.z = s.previousZ = H.living.z - 14; s.yaw = s.previousYaw = Math.PI; s.land(h.top + 0.06); for (let i = 0; i < 240; i++) s.step({ gas: 1, turn: 0, boost: false, drift: false }, "bmw-m2", 1 / 120); assert.ok(s.z < H.living.z - H.living.halfZ, "it drove into the living room");
});
