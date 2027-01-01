import test from "node:test";
import assert from "node:assert/strict";
import { Tumble, collide, overlap, restHeight } from "../src/citydrive/Accident.ts";
import { Drive } from "../src/citydrive/physics.ts";
import { fleetOf } from "../src/citydrive/Fleet.ts";
import { openRoads, openTraffic, solidsNear } from "../src/citydrive/OpenWorldMap.ts";

const car = { half: 0.93, tall: 1.4, mass: 1600 }, truck = { half: 1.2, tall: 3.2, mass: 9000 };
const settle = (b, side, ahead = 0) => { const t = new Tumble(); t.hit(b, side, ahead); let top = 0, knocks = 0; for (let n = 0; n < 1800; n++) { const was = t.knock; t.step(b, 1 / 120); if (t.knock < was) knocks++; top = Math.max(top, t.raised(b)); assert.ok(t.raised(b) + b.tall / 2 > Math.min(b.half, b.tall / 2) - 1e-6 && Number.isFinite(t.roll) && Number.isFinite(t.lift), "never below the road"); } return { t, top, knocks }; };
test("a knock leaves a car on its wheels, a hard blow from the side turns it over", () => {
  for (const side of [-7, -3, 0, 3, 7]) assert.equal(Math.round(settle(car, side).t.roll), 0);
  for (const side of [-22, 22]) { const r = settle(car, side); assert.ok(Math.abs(r.t.roll) > 1.4, "turned over"); assert.ok(r.t.roll * side < 0, "over the side it slides to"); assert.ok(r.top < 2.5); }
  const need = (b) => { for (let v = 3; v < 40; v += 0.5) if (Math.abs(settle(b, v).t.roll) > 1) return v; return 99; }; assert.ok(need(truck) < need(car), "a lorry goes over more easily");
});
test("whatever turns over comes to rest on a flat side and stays there", () => {
  for (const b of [car, truck]) for (let side = -30; side <= 30; side += 2.5) { const { t } = settle(b, side, side * 0.6); assert.ok(!t.busy, "at rest"); assert.ok(Math.abs(Math.sin(t.roll * 2)) < 0.02, "on a flat side: " + t.roll); assert.ok(Math.abs(t.pitch) < 0.02 && t.lift === 0); }
  assert.ok(Math.abs(restHeight(car, 0) - 0.7) < 1e-9 && Math.abs(restHeight(car, Math.PI / 2) - 0.93) < 1e-9);
});
test("two vehicles that meet share momentum and never gain energy", () => {
  const box = (o) => ({ x: 0, z: 0, yaw: 0, vx: 0, vz: 0, spin: 0, halfWidth: 0.95, halfLength: 2.3, mass: 1600, ...o }), energy = (b) => b.mass * (b.vx ** 2 + b.vz ** 2) / 2 + b.mass * (b.halfLength ** 2 + b.halfWidth ** 2) / 6 * b.spin ** 2;
  for (let n = 0; n < 200; n++) {
    const r = (k) => (Math.sin(n * 12.9 + k * 78.2) * 43758.5 % 1 + 1) % 1, a = box({ vx: 30 * r(1) - 15, vz: 30 * r(2) - 15, yaw: 6 * r(3) }), b = box({ x: 2.6 * r(4) - 1.3, z: 3 * r(5) - 1.5, yaw: 6 * r(6), mass: 1200 + 9000 * r(7), vx: 10 * r(8) - 5 }), hit = overlap(a, b); if (!hit) continue;
    const px = a.mass * a.vx + b.mass * b.vx, pz = a.mass * a.vz + b.mass * b.vz, before = energy(a) + energy(b); collide(a, b, hit.nx, hit.nz);
    assert.ok(Math.abs(a.mass * a.vx + b.mass * b.vx - px) < 1e-6 && Math.abs(a.mass * a.vz + b.mass * b.vz - pz) < 1e-6, "momentum is kept"); assert.ok(energy(a) + energy(b) <= before * 1.0001 + 1e-6, "no energy from nowhere");
  }
  assert.equal(overlap(box({}), box({ x: 9 })), null);
});
/** The player drives into standing traffic on a straight. */
function crash(kmh, set) {
  const d = new Drive("kaido"), road = openRoads.find((r) => r.name === "Red Dune Highway"), i = road.s.findIndex((s) => s > 900), dx = road.x[i + 1] - road.x[i], dz = road.z[i + 1] - road.z[i], l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l;
  d.x = d.previousX = road.x[i]; d.z = d.previousZ = road.z[i]; d.yaw = d.previousYaw = Math.atan2(-ux, -uz); d.land(road.y[i]); d.fuel = 60; d.step({ powered: false, gas: 0, turn: 0, drift: false, boost: false }, "porsche", 1 / 60);
  const ids = []; for (let k = 0; k < openTraffic && ids.length < set.length; k++) if (fleetOf("kaido", k).model) ids.push(k);
  for (const t of d.traffic) { t.x = t.z = 9e4; } ids.forEach((k, n) => { const [ahead, aside, turn] = set[n], t = d.traffic[k]; d.wrecks.set(k, { x: d.x + ux * ahead - uz * aside, z: d.z + uz * ahead + ux * aside, yaw: Math.atan2(ux, uz) + turn, vx: 0, vz: 0, spin: 0, px: 0, pz: 0, pyaw: 0, age: 0, force: 0, side: 0 }); const w = d.wrecks.get(k); w.px = t.x = w.x; w.pz = t.z = w.z; w.pyaw = t.yaw = w.yaw; t.y = road.y[i]; t.vx = t.vz = 0; });
  d.vx = ux * kmh / 3.6; d.vz = uz * kmh / 3.6; for (let t = 0; t < 7; t += 1 / 60) { d.step({ powered: true, gas: 0, turn: 0, drift: false, boost: false }, "porsche", 1 / 60); for (const w of d.wrecks.values()) assert.ok(Number.isFinite(w.x + w.z + w.yaw + w.vx), "numbers stay real"); }
  return { d, ids, w: ids.map((k) => d.wrecks.get(k)) };
}
test("a struck car is dented and pushed into the next one, which is pushed on in turn", () => {
  const { w, d } = crash(150, [[14, 0, 0], [20, 0.3, 0], [26.5, -0.2, 0]]); assert.ok(d.crashed || d.speed < 120);
  assert.ok(w.every((q) => q && q.force > 0), "the whole row is hit"); assert.ok(w[0].dent > 0.1 && w[1].dent > 0.03, "bodywork gives way"); assert.ok(Math.hypot(w[2].px - w[1].px, w[2].pz - w[1].pz) > 3, "they do not end up inside each other");
});
test("a car struck broadside at speed goes over, and the player's own car comes to rest again", () => {
  const { w, d } = crash(210, [[16, 0.2, Math.PI / 2]]); assert.ok(w[0].tumble, "it is thrown about"); assert.ok(!w[0].tumble.busy, "and lies still after a while"); assert.ok(Math.abs(Math.sin(w[0].tumble.roll * 2)) < 0.02, "on a flat side, never balanced on an edge"); assert.ok(d.speed < 1 || !d.crashed); assert.ok(!d.tumble.busy); d.repairAtCrash(); assert.equal(d.tumble.roll, 0, "a repair puts it back on its wheels");
});
test("wrecks stop at houses instead of sliding through them", () => {
  const d = new Drive("kaido"); d.x = d.previousX = 650; d.z = d.previousZ = 700; d.land(18); d.step({ powered: false, gas: 0, turn: 0, drift: false, boost: false }, "porsche", 1 / 60); for (const t of d.traffic) t.x = t.z = 9e4;
  const t = d.traffic[0], w = { x: 651, z: 720, yaw: 0.4, vx: 24, vz: 1, spin: 1, px: 651, pz: 720, pyaw: 0.4, age: 0, force: 1, side: 0 }; d.wrecks.set(0, w); t.y = 18; for (let n = 0; n < 300; n++) d.step({ powered: false, gas: 0, turn: 0, drift: false, boost: false }, "porsche", 1 / 60);
  assert.ok(Math.hypot(w.vx, w.vz) < 0.1); for (const o of solidsNear(w.x, w.z)) assert.ok(!(Math.abs(o.x - w.x) < o.halfX && Math.abs(o.z - w.z) < o.halfZ), "inside a house");
});
