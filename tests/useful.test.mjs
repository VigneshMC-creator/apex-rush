// Places by the road that do something, and things that fly when a car hits them.
import test from "node:test";
import assert from "node:assert/strict";
import { nearestRoad, terrainAt, usefulPlaces, solidsNear } from "../src/citydrive/OpenWorldMap.ts";
import { ServiceStop, kick, looseThings, serviceAt, services } from "../src/citydrive/Useful.ts";
import { Drive } from "../src/citydrive/physics.ts";

const parked = (p) => { const s = new Drive("kaido"); s.x = p.x; s.z = p.z; s.speed = 0; return s; };

test("there are plenty of useful places, in every kind of country", () => {
  assert.ok(usefulPlaces.length >= 30 && usefulPlaces.length <= 60, usefulPlaces.length + " places");
  for (const kind of ["wash", "garage", "pump", "radar", "game", "view", "lighthouse", "ferris"]) assert.ok(usefulPlaces.some((p) => p.kind === kind), kind);
  const regions = new Set(usefulPlaces.map((p) => p.region)); assert.ok(regions.size >= 6, [...regions].join());
});
test("they stand beside the road on level ground, clear of it and of each other", () => {
  for (const p of usefulPlaces) {
    const hit = nearestRoad(p.x, p.z); assert.ok(!hit || hit.edge > 0.8, `${p.kind} in ${p.region} stands on ${hit?.road.name}`); assert.ok(hit && hit.edge < 45, p.kind + " can be reached");
    assert.ok(Math.abs(terrainAt(p.x, p.z) - p.y) < 0.01); for (const q of usefulPlaces) if (q !== p) assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > 60);
  }
});
test("the middle of every drive-in service is free of walls", () => {
  for (const p of usefulPlaces.filter((q) => services[q.kind])) assert.ok(!solidsNear(p.x, p.z).some((s) => Math.abs(s.x - p.x) < s.halfX + 1 && Math.abs(s.z - p.z) < s.halfZ + 1), p.kind + " in " + p.region);
});
test("a wash cleans, a garage mends and a pump fills, once per visit and only for a car that stands", () => {
  const check = (kind, spoil, good) => {
    const p = usefulPlaces.find((q) => q.kind === kind), s = parked(p), stop = new ServiceStop(); spoil(s); s.speed = 40; for (let i = 0; i < 300; i++) assert.equal(stop.step(1 / 60, s, "amg"), undefined); assert.ok(!good(s), kind + " works on a moving car");
    s.speed = 0; const said = []; for (let i = 0; i < 600; i++) { const w = stop.step(1 / 60, s, "amg"); if (w) said.push(w); } assert.equal(said.length, 1); assert.ok(good(s), kind);
    s.x += 30; stop.step(1 / 60, s, "amg"); s.x -= 30; let again = 0; for (let i = 0; i < 600; i++) if (stop.step(1 / 60, s, "amg")) again++; assert.equal(again, 1);
  };
  check("wash", (s) => { s.dirt = 0.8; }, (s) => s.dirt === 0); check("garage", (s) => { s.dents = [{}]; s.scratches = [1, 1, 0, 0]; }, (s) => !s.dents.length && s.scratches.every((v) => !v)); check("pump", (s) => { s.fuel = 0.1; }, (s) => s.fuel === 1);
  assert.equal(serviceAt(0, 99999), undefined);
});
test("barrels fly when a car hits them, come to rest, and stand in their place again later", () => {
  const things = looseThings(); assert.ok(things.length > 150, things.length + " loose things"); const t = things.find((q) => q.kind === 1), ground = () => t.home[1];
  const car = { x: t.x, z: t.z + 2.4, y: t.home[1], yaw: 0, vx: 0, vz: -20, half: 0.95, long: 2.3 }; let hit = 0; for (let i = 0; i < 30; i++) { hit = Math.max(hit, kick(things, 1 / 60, car, ground)); car.z -= 20 / 60; }
  assert.ok(hit > 0.5); assert.ok(Math.hypot(t.x - t.home[0], t.z - t.home[2]) > 3, "it flew"); const away = { ...car, x: car.x + 400, vz: 0 }; for (let i = 0; i < 60 * 12; i++) kick(things, 1 / 60, away, ground); assert.ok(!t.awake, "it lies still");
  for (let i = 0; i < 60 * 30; i++) kick(things, 1 / 60, away, ground); assert.deepEqual([t.x, t.y, t.z], [...t.home]); for (const q of things) assert.ok(Number.isFinite(q.x + q.y + q.z));
});
test("a car standing among them moves nothing, and stopped time changes nothing", () => {
  const things = looseThings(), was = JSON.stringify(things), t = things[0], car = { x: t.x, z: t.z, y: t.y, yaw: 0, vx: 0, vz: 0, half: 1, long: 2.2 }; for (let i = 0; i < 60; i++) assert.equal(kick(things, 1 / 60, car, () => t.y), 0); kick(things, 0, { ...car, vz: 30 }, () => t.y); assert.equal(JSON.stringify(things), was);
});
