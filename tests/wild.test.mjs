import test from "node:test";
import assert from "node:assert/strict";
import { Drive } from "../src/citydrive/physics.ts";
import { openRoads, terrainAt } from "../src/citydrive/OpenWorldMap.ts";
import { beachGlow, nearestTrail, wildCoast, wildDepth, wildFeel, wildGround, wildLakes, wildPlaces, wildRadius, wildRoute, wildScenery, wildTrails, wildTuft } from "../src/citydrive/WildMap.ts";

const gate = { x: -2056, z: 60 };
const go = { gas: 1, turn: 0, boost: false, drift: false, tyre: "mud" };
test("every trail can be driven: gentle banks, shallow fords and nothing in the way", () => {
  const { woods, palms, rocks } = wildScenery();
  assert.ok(woods.length > 6000 && palms.length > 100 && rocks.length > 150);
  for (const t of wildTrails)
    for (let i = 1; i < t.x.length; i++) {
      const slope = Math.abs(wildGround(t.x[i], t.z[i]) - wildGround(t.x[i - 1], t.z[i - 1])) / Math.hypot(t.x[i] - t.x[i - 1], t.z[i] - t.z[i - 1]);
      assert.ok(slope < 0.34, `${t.name} rises ${slope.toFixed(2)} at ${t.s[i].toFixed(0)} m`);
      assert.ok(wildDepth(t.x[i], t.z[i]) < 0.62, `${t.name} is flooded at ${t.s[i].toFixed(0)} m`);
    }
  for (const o of [...woods, ...palms, ...rocks]) if (wildRadius(o)) assert.ok(nearestTrail(o.x, o.z).distance > wildRadius(o) + 1.6, "a trail is blocked");
});
test("mud, sand, water and the pink sky are where they belong", () => {
  const at = (name) => wildPlaces.find((p) => p.name === name), feel = (name) => wildFeel(at(name).x, at(name).z);
  assert.ok(feel("Bog Forest").mud > 0.8 && feel("Bog Forest").grip < feel("Base Camp").grip);
  assert.ok(feel("Sunset Beach").sand > 0.8 && feel("River Ford").water > 0.2);
  for (const l of wildLakes) assert.ok(wildDepth(l.x, l.z) > 3);
  assert.ok(beachGlow(-3072, wildCoast(-3072) + 20) === 1 && beachGlow(-2900, 20) === 0 && beachGlow(0, 0) === 0);
});
test("routes reach every place along the trails", () => {
  for (const p of wildPlaces) {
    const r = wildRoute(gate, p), end = r.at(-1);
    assert.ok(r.length > 1 && Math.hypot(end.x - p.x, end.z - p.z) < 1, p.name);
    for (let i = 2; i < r.length - 1; i++) assert.ok(Math.hypot(r[i].x - r[i - 1].x, r[i].z - r[i - 1].z) < 16, p.name + " jumps between trails");
  }
});
test("a pickup drives out of the mud, collects dirt, and deep water turns it back", () => {
  const d = new Drive("kaido"), p = wildPlaces.find((q) => q.name === "Bog Forest"), t = nearestTrail(p.x, p.z);
  d.x = d.previousX = t.x; d.z = d.previousZ = t.z; d.yaw = d.previousYaw = t.yaw;
  let far = 0; for (let i = 0; i < 600; i++) { d.step(go, "raptor", 1 / 120); far = Math.max(far, d.speed); }
  assert.ok(far > 14, `only ${far.toFixed(0)} km/h in mud`); assert.ok(d.dirt > 0.05); assert.ok(Number.isFinite(d.y ?? d.rideHeight));
  const l = wildLakes[0], w = new Drive("kaido"); w.x = w.previousX = l.x - l.halfX * 1.25; w.z = w.previousZ = l.z; w.yaw = w.previousYaw = -Math.PI / 2; w.vx = 12;
  for (let i = 0; i < 900; i++) w.step(go, "raptor", 1 / 120);
  assert.ok(wildDepth(w.x, w.z) < 1.6, `it sits ${wildDepth(w.x, w.z).toFixed(1)} m deep`);
  w.reset(); assert.ok(nearestTrail(w.x, w.z).distance < 1);
});

test("the off-road square joins the world without a step", () => {
  for (let z = -560; z <= 1020; z += 4) assert.ok(Math.abs(terrainAt(-2048, z) - wildGround(-2048, z)) < 0.8, `a step of ${(terrainAt(-2048, z) - wildGround(-2048, z)).toFixed(1)} m at ${z}`);
  const road = openRoads.find((r) => r.name === "Wild Coast Road"), n = road.x.length - 1;
  assert.ok(Math.abs(road.y[n] - wildGround(road.x[n], road.z[n])) < 0.4, "the road meets the first trail");
  // Drive across the gate in both directions and feel nothing.
  for (const way of [-1, 1]) {
    const d = new Drive("kaido"); d.x = d.previousX = -2048 - way * 40; d.z = d.previousZ = 60; d.yaw = d.previousYaw = way < 0 ? Math.PI / 2 : -Math.PI / 2; d.vx = way * 14; d.closedCourse = true;
    let worst = 0, last; for (let i = 0; i < 480; i++) { d.step({ gas: .4, turn: 0, boost: false, drift: false }, "raptor", 1 / 120); const y = d.rideHeight; if (last !== undefined && i > 20) worst = Math.max(worst, Math.abs(y - last)); last = y; }
    assert.ok(worst < 0.12, `the car jumps ${worst.toFixed(2)} m at the gate`);
  }
});
test("the coast's grass stands on its own ground and ends at the border", () => {
  const out = { y: 0, tall: 0, tone: 0 };
  let grown = 0;
  for (let i = 0; i < 6000; i++) {
    const x = -4080 + ((i * 7919) % 4000), z = -1100 + ((i * 104729) % 2200);
    out.tall = 0;
    wildTuft(x, z, 0.5, out);
    if (!(out.tall > 0)) continue;
    grown++;
    assert.ok(x < -2048 && Math.abs(z) < 1024, `a tuft grows at ${x},${z}, outside the coast`);
    assert.ok(Math.abs(out.y - wildGround(x, z)) < 0.1, "a tuft hangs in the air");
  }
  assert.ok(grown > 300, "the coast is green");
});
