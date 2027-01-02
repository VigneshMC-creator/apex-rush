import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { Drive } from "../src/citydrive/physics.ts";
import { fleet, fleetOf } from "../src/citydrive/Fleet.ts";
import { fleetCars } from "../src/citydrive/FleetCars.ts";
import { circuits, openTraffic, openTrafficRoad } from "../src/citydrive/OpenWorldMap.ts";

const corners = (t, k) => { const s = Math.sin(t.yaw), c = Math.cos(t.yaw); return [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => [t.x + s * a * k.halfLength + c * b * k.halfWidth, t.z + c * a * k.halfLength - s * b * k.halfWidth]); };
const touch = (A, B) => { for (const p of [A, B]) for (let i = 0; i < 2; i++) { const nx = p[i + 1][1] - p[i][1], nz = p[i][0] - p[i + 1][0], on = (Q) => Q.map((v) => v[0] * nx + v[1] * nz), a = on(A), b = on(B); if (Math.max(...a) < Math.min(...b) || Math.max(...b) < Math.min(...a)) return false; } return true; };
/** Lets traffic run round a parked player and watches everyone near. */
function watch(x, z, y, seconds, from = 12) {
  const d = new Drive("kaido"); d.x = d.previousX = x; d.z = d.previousZ = z; d.land(y); const hits = new Set(); let near = 0, moving = 0, longest = 0, frames = 0;
  for (let t = 0, f = 0; t < seconds; t += 1 / 60, f++) {
    d.step({ powered: false, gas: 0, turn: 0, drift: false, boost: false }, "porsche", 1 / 60); d.vx = d.vz = 0; if (t < from || f % 6) continue; frames++;
    const list = []; for (let i = 0; i < openTraffic; i++) { const q = d.traffic[i]; if (Math.hypot(q.x - x, q.z - z) < 180) { list.push(i); near++; moving += Math.hypot(q.vx, q.vz); longest = Math.max(longest, q.held); } }
    for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) { const p = d.traffic[list[a]], q = d.traffic[list[b]]; if (Math.abs(p.y - q.y) < 3 && Math.hypot(p.x - q.x, p.z - q.z) < 12.5 && touch(corners(p, fleetOf("kaido", list[a])), corners(q, fleetOf("kaido", list[b])))) hits.add(list[a] + "-" + list[b]); }
  }
  return { hits: [...hits], near: near / frames, kmh: moving / near * 3.6, longest };
}
for (const [name, x, z, y] of [["mid town", 725, 700, 16.5], ["the east side", 1130, 900, 16], ["the coast", 800, 1330, 12], ["the expressway", 1420, 800, 18]])
  test("vehicles keep clear of each other and nobody waits for ever in " + name, () => {
    const r = watch(x, z, y, 75); assert.ok(r.near > 2, "there is traffic"); assert.deepEqual(r.hits, [], "no two vehicles touch");
    assert.ok(r.longest < 50, `longest wait ${r.longest.toFixed(0)} s`); assert.ok(r.kmh > 11, `${r.kmh.toFixed(0)} km/h on average`);
  });
test("drivers slow down for bends before they reach them, and never turn back on a flyover", () => {
  for (const c of circuits) for (let i = 0; i < c.pace.length; i++) {
    const v = c.pace[i] * c.top, next = c.pace[(i + 1) % c.pace.length] * c.top; assert.ok(v > 1.5 && v < 30);
    assert.ok((v * v - next * next) / (2 * c.step) < 2.6, "brakes gently"); assert.ok((next * next - v * v) / (2 * c.step) < 2.1, "pulls away gently");
  }
  for (const c of circuits.slice(6, 8)) for (const turn of c.turn) assert.ok(Math.abs(turn) < 2.3, "no U-turns in town");
  const at = { pace: 0, turn: 0, top: 0, crossing: 0, line: 0, entry: 0, through: 0 }; for (let i = 0; i < openTraffic; i += 7) { openTrafficRoad(i, 100, at); assert.ok(at.pace > 0 && at.pace <= 1 && at.line >= 0); }
});
test("traffic is made of real cars whose size is the size you can hit", () => {
  const real = fleet.filter((k) => k.model); assert.ok(real.length >= 11); assert.ok(existsSync("public/fleet.bin"));
  const file = readFileSync("public/fleet.bin"); assert.equal(file.readUInt32LE(0), 0x46454c47); assert.ok(file.length < 3.9e6, "small enough to fetch at the start: " + file.length);
  const list = JSON.parse(file.subarray(8, 8 + file.readUInt32LE(4)));
  // Close up they have to pass for the car you drive, so they may have 34,000 triangles. Seven of them beside you cost 2 ms at most on the laptop.
  for (const k of real) { const own = list.find((q) => q.id === k.model), size = fleetCars[k.model]; assert.ok(own, k.model); assert.ok(Math.abs(own.hi[2] - own.lo[2] - 2 * size.halfLength) < 0.01); assert.ok(own.near.i / 3 < 34000 && own.far.i / 3 < 5200, `${k.model}: ${own.near.i / 3} near, ${own.far.i / 3} far`); assert.ok(size.wheels.every((w) => Math.abs(w[2]) < size.halfLength && w[1] > 0.25)); }
  // Three cars in four on the open road are real models.
  let n = 0; for (let i = 0; i < openTraffic; i++) if (fleetOf("kaido", i).model) n++; assert.ok(n / openTraffic > 0.4, n / openTraffic);
});
