// Roads on several levels, filling stations, the car meet and everything that stands beside them.
import test from "node:test";
import assert from "node:assert/strict";
import { Drive, groundHeight, roadSurface, trafficCount } from "../src/citydrive/physics.ts";
import { atHome,
  beside, blossomAt, deckPiers, fuelPumpAt, fuelPumps, fuelStations, loopBridge, nearPad, nearestRoad, onGround, openBuildings, openCrossings, openGround,
  parkingLots, openParked, openPlaces, openRoads, openRoute, openSpawn, openTowers, openTraffic, openTrafficPose, openVehicles, padAt, pads, roadNamed, roofAt,
  snapToRoad, solidsNear, terrainAt, treesIn, treeTile, trunkRadius,
} from "../src/citydrive/OpenWorldMap.ts";

const idle = { gas: 0, turn: 0, boost: false, drift: false };
/** A car set down on a road, pointing along it, with other traffic out of the way. */
const on = (name, s, kmh, car = "porsche") => {
  const road = roadNamed(name), i = road.s.findIndex((v) => v >= s), d = new Drive("kaido"), yaw = Math.atan2(road.x[i] - road.x[i + 1], road.z[i] - road.z[i + 1]);
  d.closedCourse = true; d.x = d.previousX = road.x[i]; d.z = d.previousZ = road.z[i]; d.yaw = d.previousYaw = yaw; d.land(road.y[i]);
  d.vx = -Math.sin(yaw) * kmh / 3.6; d.vz = -Math.cos(yaw) * kmh / 3.6; d.speed = kmh;
  return { d, road, i, car, go: (seconds, input = {}) => { for (let k = 0; k < seconds * 120; k++) d.step({ ...idle, ...input }, car, 1 / 120); return d; } };
};
/** Steers along a road the way a calm driver would, for as many metres as asked. */
const follow = (run, metres, kmh) => {
  const { d, road } = run; let i = run.i, far = 0, widest = 0, drop = 0;
  const from = road.s[run.i];
  for (let k = 0; k < 120 * 90 && road.s[i] - from < metres && i < road.x.length - 3; k++) {
    while (i < road.x.length - 2 && Math.hypot(road.x[i + 1] - d.x, road.z[i + 1] - d.z) + Math.abs(road.y[i + 1] - d.y) < Math.hypot(road.x[i] - d.x, road.z[i] - d.z) + Math.abs(road.y[i] - d.y)) i++;
    let a = i; while (a < road.x.length - 1 && road.s[a] - road.s[i] < 9 + d.speed * 0.13) a++;
    const want = Math.atan2(d.x - road.x[a], d.z - road.z[a]), off = Math.atan2(Math.sin(want - d.yaw), Math.cos(want - d.yaw));
    d.step({ ...idle, gas: d.speed < kmh ? 0.7 : 0, turn: Math.max(-1, Math.min(1, off * 5)), direct: true }, run.car, 1 / 120);
    far = road.s[i] - from; widest = Math.max(widest, Math.hypot(road.x[i] - d.x, road.z[i] - d.z)); drop = Math.max(drop, Math.abs(road.y[i] - d.y));
  }
  return { far, widest, drop };
};

test("every crossing leaves room for the tallest lorry underneath", () => {
  assert.ok(openCrossings.length >= 12, `${openCrossings.length} crossings`);
  for (const c of openCrossings) {
    // The slab is a metre and a half thick and the tallest vehicle is 3.8 m high.
    assert.ok(c.rise - 1.5 > 4.4, `${c.over.name} over ${c.under.name}: ${(c.rise - 1.5).toFixed(1)} m`);
    assert.equal(c.over.deck[c.i], 1); assert.equal(c.over.rail[c.i], 1);
    assert.ok(terrainAt(c.x, c.z) < c.under.y[c.j] + 0.05, `earth blocks ${c.under.name}`);
  }
});
test("a bridge and the street below it are two different places", () => {
  for (const c of openCrossings) {
    const up = c.over.y[c.i], low = c.under.y[c.j];
    assert.ok(Math.abs(openGround(c.x, c.z, up) - up) < 0.4, c.over.name); assert.ok(Math.abs(openGround(c.x, c.z, low) - low) < 0.4, c.under.name);
    assert.equal(nearestRoad(c.x, c.z, up).road, c.over); assert.equal(roadSurface("kaido", c.x, c.z, up), "asphalt");
    assert.ok(roofAt(c.x, c.z, low) && !roofAt(c.x, c.z, up + 30));
  }
});
test("the whole skyway can be driven, over the city, under the expressway and round the loop", () => {
  const { far, widest, drop } = follow(on("Hoshina Skyway", 40, 90), 2340, 92);
  assert.ok(far > 2300, `stopped after ${far.toFixed(0)} m`); assert.ok(widest < 6, `${widest.toFixed(1)} m off line`); assert.ok(drop < 1, `fell ${drop.toFixed(1)} m`);
});
test("the bay bridge carries every car across, high above the water", () => {
  for (const car of ["porsche", "raptor", "bmw-e30"]) {
    const { far, drop } = follow(on("Shiokaze Bay Bridge", 30, 110, car), 1330, 120);
    assert.ok(far > 1300 && drop < 1, `${car} ${far.toFixed(0)} m`);
  }
  const bridge = roadNamed("Shiokaze Bay Bridge"), middle = bridge.x.findIndex((x) => x > 870);
  assert.ok(bridge.y[middle] > 20 && terrainAt(bridge.x[middle], bridge.z[middle]) < -8);
});
test("parapets hold a car that steers into them at speed", () => {
  for (const turn of [-1, 1]) for (const [name, s] of [["Shiokaze Bay Bridge", 620], ["Hoshina Skyway", 620]]) {
    const run = on(name, s, 130), d = run.go(2.2, { turn, gas: 0.4 }), hit = nearestRoad(d.x, d.z, d.y);
    assert.ok(hit && hit.road.name === name && hit.edge < 0.6, `${name} ${turn}`); assert.ok(Math.abs(d.y - hit.y) < 0.8, "still on the deck");
  }
});
test("the underpass runs below both roads without touching them", () => {
  const { far, drop } = follow(on("Higashi Underpass", 20, 70), 960, 75); assert.ok(far > 930 && drop < 1, `${far.toFixed(0)} m`);
});
test("decks have rails on every sample and no column stands in a road", () => {
  for (const road of openRoads) for (let i = 1; i < road.x.length - 1; i++) if (road.deck[i] && !road.joints.some((j) => Math.abs(road.s[i] - road.s[j]) < 40)) assert.equal(road.rail[i], 1, road.name);
  assert.ok(deckPiers.length > 50);
  for (const p of deckPiers) { const hit = nearestRoad(p.x, p.z, onGround); assert.ok(!hit || hit.edge > p.halfX * 0.9, `column in ${hit?.road.name}`); assert.ok(p.top > p.y + 3); }
});
test("a car put back on the road keeps its level", () => {
  const c = openCrossings.find((q) => q.over.name === "Hoshina Skyway");
  for (const [road, y] of [[c.over, c.over.y[c.i]], [c.under, c.under.y[c.j]]]) {
    assert.equal(snapToRoad(c.x, c.z, y).road, road);
    const d = new Drive("kaido"); d.x = c.x; d.z = c.z; d.land(y); d.reset("kaido"); assert.ok(Math.abs(d.y - y) < 1.2, `${road.name}: ${d.y.toFixed(1)} instead of ${y.toFixed(1)}`);
  }
});
test("traffic on a flyover never touches a car on the street below", () => {
  const c = openCrossings.find((q) => q.over.name === "Hoshina Skyway" && q.under.name === "Chuo Boulevard");
  const d = new Drive("kaido"); d.x = d.previousX = c.x; d.z = d.previousZ = c.z; d.land(c.under.y[c.j]);
  // Put every vehicle straight overhead.
  d.followTraffic = () => { for (const t of d.traffic) { t.x = c.x; t.z = c.z; t.y = c.over.y[c.i]; t.vx = t.vz = 0; } return true; };
  for (let k = 0; k < 60; k++) d.step(idle, "porsche", 1 / 120);
  assert.equal(d.collisionSerial, 0); assert.equal(d.wrecks.size, 0);
});
test("every vehicle rides at the height of its own road", () => {
  const pose = { x: 0, z: 0, yaw: 0, vx: 0, vz: 0 }; let raised = 0;
  for (let i = 0; i < openTraffic; i += 3) for (let t = 0; t < 300; t += 41) {
    openTrafficPose(i, t, pose); const ground = groundHeight("kaido", pose.x, pose.z, true, pose.y);
    assert.ok(Math.abs(ground - pose.y) < 1.4, `vehicle ${i} floats ${(pose.y - ground).toFixed(1)} m`);
    if (nearestRoad(pose.x, pose.z, pose.y)?.road.deck[nearestRoad(pose.x, pose.z, pose.y).index]) raised++;
  }
  assert.ok(raised > 15, "some of it uses the bridges");
});

test("seven filling stations lie right beside a road, flush with it and open to it", () => {
  assert.equal(fuelStations.length, 7);
  for (const p of fuelStations) {
    for (let along = -24; along <= 24; along += 6) for (const out of [0.1, 1, 3, 12, 20]) {
      const q = beside(p.road, p.mid, p.side, out, along);
      assert.ok(Math.abs(openGround(q.x, q.z) - q.y) < 0.12, `${p.name}: a step of ${(openGround(q.x, q.z) - q.y).toFixed(2)} m, ${out} m in`);
      assert.ok(terrainAt(q.x, q.z) < q.y + 0.03, `${p.name}: earth through the paving`);
    }
    assert.ok(!p.road.rail.subarray(p.mid - 5, p.mid + 6).includes(1), `${p.name} is fenced off`);
    assert.ok(Math.abs(beside(p.road, p.mid, 1, 0, 24).y - beside(p.road, p.mid, 1, 0, -24).y) < 2.4, `${p.name} is on a slope`);
  }
});
test("a driver can turn in, stop at the pump, fill up and leave again", () => {
  for (const p of fuelStations) for (const car of ["porsche", "raptor"]) {
    const d = new Drive("kaido"), lane = beside(p.road, p.mid, p.side, 11.9, -18); d.closedCourse = false; d.fuel = 0.1; d.tanks[car] = 0.1;
    d.followTraffic = () => true; for (const t of d.traffic) { t.x = 1e5; t.z = 1e5; }
    d.x = d.previousX = lane.x; d.z = d.previousZ = lane.z; d.yaw = d.previousYaw = p.yaw + Math.PI; d.land(lane.y);
    assert.match(d.stationFuel(car), /Find|Park/);
    for (let k = 0; k < 900; k++) { const at = (d.x - lane.x) * Math.sin(p.yaw) + (d.z - lane.z) * Math.cos(p.yaw); d.step({ ...idle, gas: at < 6 ? 0.35 : d.speed > 1 ? -0.8 : 0 }, car, 1 / 120); }
    assert.ok(fuelPumpAt(d.x, d.z) && d.speed < 4, `${p.name}: stopped away from the pump`); assert.equal(d.collisionSerial, 0, `${p.name}: the lane is blocked`);
    assert.match(d.stationFuel(car), /Refueled/); assert.equal(d.fuel, 1);
    for (let k = 0; k < 170; k++) d.step({ ...idle, gas: 0.6 }, car, 1 / 120); assert.ok(d.speed > 14 && d.collisionSerial === 0, `${p.name}: cannot leave`);
  }
});
test("pumps are solid and nowhere else gives fuel", () => {
  assert.equal(fuelPumps.length, 28); for (const p of fuelPumps) assert.ok(solidsNear(p.x, p.z).some((s) => Math.abs(s.x - p.x) < 0.1 && Math.abs(s.z - p.z) < 0.1));
  for (const road of openRoads) for (let i = 0; i < road.x.length; i += 25) assert.ok(!fuelPumpAt(road.x[i], road.z[i]), `${road.name} refuels`);
});
test("every station, bridge and the car meet is on the map and can be reached", () => {
  for (const name of ["Skyway Flyover", "Loop Bridge", "Apex Meet", "Shiokaze Bay Bridge", "Higashi Underpass", "Hanami Boulevard", "Skyline Drive", ...fuelStations.map((p) => "Apex Fuel · " + p.name)]) {
    const place = openPlaces.find((p) => p.name === name); assert.ok(place, name); const route = openRoute(openSpawn, place), end = route.at(-1); assert.ok(route.length > 5 && Math.hypot(end.x - place.x, end.z - place.z) < 1, name);
    // No leg of a route may jump from one level to another.
    for (let k = 2; k < route.length - 1; k++) if (route[k].y !== undefined && route[k - 1].y !== undefined) assert.ok(Math.abs(route[k].y - route[k - 1].y) < 2.5, `${name} jumps ${(route[k].y - route[k - 1].y).toFixed(1)} m`);
  }
});
test("cars at the meet stay parked, off the lane, and every one is solid", () => {
  assert.ok(openParked.length > 24); assert.equal(trafficCount("kaido"), openVehicles);
  // Cars stand on the yards along the roads, in a bay of a parking lot in town, or at the house on the hill.
  const inLot = (p) => parkingLots.some((l) => Math.abs(p.x - l.x) < l.halfX && Math.abs(p.z - l.z) < l.halfZ);
  for (const p of openParked) { assert.ok(padAt(p.x, p.z) || inLot(p) || atHome(p.x, p.z), "parked off the yard"); assert.ok((nearestRoad(p.x, p.z)?.edge ?? 99) > 3, "parked in the road"); }
  assert.ok(openParked.filter((p) => !inLot(p)).length > 24 && parkingLots.length >= 10);
  const a = { x: 0, z: 0, yaw: 0, vx: 0, vz: 0 }, b = { ...a }; openTrafficPose(openTraffic + 3, 0, a); openTrafficPose(openTraffic + 3, 500, b); assert.deepEqual(a, b);
  const meet = pads.find((p) => p.kind === "meet"); assert.ok(Math.hypot(meet.x - loopBridge.x, meet.z - loopBridge.z) < 40, "it lies inside the loop");
});

test("towers stand clear of roads, yards, bridges and each other", () => {
  assert.ok(openTowers.length >= 30, `${openTowers.length} towers`); assert.ok(Math.max(...openTowers.map((t) => t.height)) > 150);
  for (const t of openTowers) {
    for (const [i, j] of [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]]) assert.ok((nearestRoad(t.x + i * t.halfX, t.z + j * t.halfZ)?.edge ?? 9) > 3.5, "tower on a road");
    assert.ok(!nearPad(t.x, t.z, 8)); for (const b of [...openTowers, ...openBuildings]) if (b !== t) assert.ok(Math.abs(b.x - t.x) >= b.halfX + t.halfX || Math.abs(b.z - t.z) >= b.halfZ + t.halfZ, "two towers overlap");
  }
});
test("cherry trees line the boulevard, keep off the asphalt and fill the air with petals", () => {
  const road = roadNamed("Hanami Boulevard"); let near = 0, all = 0;
  for (let a = -28; a < 30; a++) for (let b = -4; b < 26; b++) for (const t of treesIn(a, b)) if (t.kind === 4) {
    all++; const hit = nearestRoad(t.x, t.z); if (hit?.road === road) near++; if (hit) assert.ok(hit.edge > trunkRadius(t), `tree on ${hit.road.name}`);
  }
  assert.ok(near > 70, `${near} on the boulevard`); assert.ok(all > 900, `${all} in all`);
  const mid = road.x.length >> 1; assert.ok(blossomAt(road.x[mid], road.z[mid]) > 0.9); assert.equal(blossomAt(3000, -1000), 0);
});
