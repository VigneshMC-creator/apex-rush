import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { Drive } from "../src/citydrive/physics.ts";
import {
  lake, lakeShore, nearestRoad, openBuildings, openHouses, openPlaces, openPoles, openRegion, openRoads, openRoute, openSpawn,
  openTraffic, openTrafficPose, terrainAt, treesIn, treeTile, trunkRadius, waterLevel, worldHalf, beside, fuelPumpAt, fuelStations, openSurface,
} from "../src/citydrive/OpenWorldMap.ts";
import { crashSample, engineLoop, layerRpm, scrapeSample, voices } from "../src/citydrive/EngineSound.ts";

const coast = { gas: 0, turn: 0, boost: false, drift: false };
const loudness = (a) => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length);
const peak = (a) => a.reduce((m, v) => Math.max(m, Math.abs(v)), 0);

test("every named place can be reached by road from the start", () => {
  for (const place of openPlaces) {
    const route = openRoute(openSpawn, place);
    assert.ok(route.length > 1, place.name);
    const end = route.at(-1);
    assert.ok(Math.hypot(end.x - place.x, end.z - place.z) < 60, `${place.name} ends ${Math.hypot(end.x - place.x, end.z - place.z).toFixed(0)} m away`);
  }
});
test("roads are smooth, driveable and never buried by the ground", () => {
  for (const road of openRoads)
    for (let i = 1; i < road.x.length - 1; i++) {
      const run = road.s[i + 1] - road.s[i];
      assert.ok(Math.abs(road.y[i + 1] - road.y[i]) / run < 0.14, `${road.name} is too steep at ${road.s[i].toFixed(0)} m`);
      if (!road.tunnel[i]) assert.ok(terrainAt(road.x[i], road.z[i]) < road.y[i] + 0.02, `${road.name} is buried at ${road.s[i].toFixed(0)} m`);
    }
});
test("trees, poles, houses and towers keep off the asphalt", () => {
  const tiles = worldHalf / treeTile;
  let trees = 0;
  for (let b = -tiles; b < tiles; b += 1)
    for (let a = -tiles; a < tiles; a += 1)
      for (const tree of treesIn(a, b)) {
        trees++;
        const hit = nearestRoad(tree.x, tree.z);
        // Woods on the hill above the tunnel are far overhead.
        if (hit && tree.y - hit.y < 6) assert.ok(hit.edge > trunkRadius(tree), `tree on ${hit.road.name}`);
      }
  assert.ok(trees > 20000, `only ${trees} trees`);
  for (const pole of openPoles) assert.ok((nearestRoad(pole.x, pole.z)?.edge ?? 9) > 0.3);
  for (const b of [...openBuildings, ...openHouses])
    for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]])
      assert.ok((nearestRoad(b.x + i * b.halfX, b.z + j * b.halfZ)?.edge ?? 9) > 0, "building on a road");
});
test("traffic stays on the pavement", () => {
  const pose = { x: 0, z: 0, yaw: 0, vx: 0, vz: 0 };
  for (let i = 0; i < openTraffic; i += 5)
    for (let t = 0; t < 400; t += 37) {
      openTrafficPose(i, t, pose);
      assert.ok((nearestRoad(pose.x, pose.z)?.edge ?? 9) < 0.2, `car ${i} left the road`);
    }
});
test("regions are named after what the driver sees", () => {
  const at = (name) => openPlaces.find((p) => p.name.startsWith(name));
  const tunnel = at("Tanzawa"), city = at("Hoshina");
  assert.equal(openRegion(tunnel.x, tunnel.z), "Tanzawa Tunnel");
  assert.equal(openRegion(city.x, city.z), "Hoshina City");
});
test("a knock dents the car and a heavy crash wrecks it", () => {
  const tower = openBuildings.find((b) => Math.abs(b.x - 875) < 60 && b.halfX > 9.9);
  const ram = (metresPerSecond) => {
    const d = new Drive("kaido");
    d.x = d.previousX = tower.x;
    d.z = d.previousZ = tower.z + tower.halfZ + 11;
    d.yaw = d.previousYaw = 0;
    d.vx = 0;
    d.vz = -metresPerSecond;
    for (let i = 0; i < 480; i++) d.step(coast, "porsche", 1 / 120);
    return d;
  };
  const knock = ram(9), wreck = ram(22);
  assert.ok(knock.dents.length > 0 && !knock.crashed);
  assert.ok(wreck.crashed);
  assert.ok(Math.max(...wreck.dents.map((d) => d.depth)) > Math.max(...knock.dents.map((d) => d.depth)));
  assert.ok(knock.dents.every((d) => d.z < 0), "a frontal hit bends the front");
  wreck.reset();
  assert.equal(wreck.dents.length, 0, "a repair restores the body");
  assert.equal(wreck.crashed, false);
});
test("engine, exhaust and crash sounds are clean and scale with force", () => {
  const rate = 22050;
  for (const [car, voice] of Object.entries(voices))
    for (const rpm of layerRpm) for (const load of [true, false]) {
      const loop = engineLoop(voice, rpm, rate, load);
      assert.ok(loop.every(Number.isFinite) && peak(loop) <= 1 && loudness(loop) > 0.03, `${car} at ${rpm}`);
      // The step across the loop point must be no larger than steps inside it.
      let step = 0;
      for (let i = 1; i < loop.length; i++) step = Math.max(step, Math.abs(loop[i] - loop[i - 1]));
      assert.ok(Math.abs(loop[0] - loop.at(-1)) <= step * 1.05, `${car} clicks at ${rpm}`);
    }
  const light = crashSample(rate, 0.18, 0), heavy = crashSample(rate, 1, 0);
  assert.ok(heavy.length > light.length && peak(heavy) <= 1 && peak(light) <= 1);
  for (const sound of [light, heavy, scrapeSample(rate)]) assert.ok(sound.every(Number.isFinite) && peak(sound) > 0.1);
});
test("every scan the world loads is packaged and credited", () => {
  const credits = readFileSync("public/credits.txt", "utf8");
  for (const name of ["foliage", "grass", "forest-floor", "rock", "roof", "roof-normal", "facade-0", "facade-1", "facade-2", "facade-3"])
    assert.ok(existsSync(`public/scans/${name}.webp`), name);
  for (const source of ["japanese_cedar_bark", "Facade018A", "Facade006"]) assert.ok(credits.includes(source), source);
});

test("the lake holds water, keeps clear of roads and stops a car without shaking it", () => {
  assert.ok(terrainAt(lake.x, lake.z) < lake.level - 4 && waterLevel(lake.x, lake.z) === lake.level && waterLevel(0, 0) === 0);
  for (let k = 0; k < 90; k++) {
    const a = (k / 90) * Math.PI * 2, out = (q) => {
      let r = 0; while (lakeShore(lake.x + Math.cos(a) * r, lake.z + Math.sin(a) * r) < q) r += 2;
      return [lake.x + Math.cos(a) * r, lake.z + Math.sin(a) * r];
    };
    const [x, z] = out(1.2), [u, v] = out(1);
    assert.ok(terrainAt(x, z) > lake.level + 0.4, `the bank is dry at ${k}`);
    assert.ok((nearestRoad(u, v)?.edge ?? 99) > 15, "no road runs through the water");
  }
  const d = new Drive("kaido");
  d.x = d.previousX = lake.x; d.z = d.previousZ = lake.z - lake.halfZ * 1.12; d.yaw = d.previousYaw = Math.PI; d.vz = 14; d.closedCourse = true;
  let flips = 0, last = 0;
  for (let i = 0; i < 720; i++) {
    const before = d.vz; d.step({ ...coast, gas: 1 }, "defender", 1 / 120);
    const change = Math.sign(Math.round((d.vz - before) * 1e3)); if (change && last && change !== last) flips++; if (change) last = change;
  }
  assert.ok(terrainAt(d.x, d.z) > lake.level - 1.2, `the car goes ${(lake.level - terrainAt(d.x, d.z)).toFixed(1)} m deep`);
  assert.ok(flips < 40, `${flips} changes of direction`);
});

test("every filling station is paved and its pump bays are usable", () => {
  for (const p of fuelStations) {
    const bay = beside(p.road, p.mid, p.side, 11.9, -7), shop = beside(p.road, p.mid, p.side, 22, -7);
    assert.equal(openSurface(bay.x, bay.z), "concrete", p.name);
    assert.ok(fuelPumpAt(bay.x, bay.z) && !fuelPumpAt(shop.x, shop.z), p.name);
  }
});
