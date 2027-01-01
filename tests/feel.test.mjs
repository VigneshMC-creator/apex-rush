// How the car answers, how the cameras follow it and how the sea moves.
import test from "node:test";
import assert from "node:assert/strict";
import { Drive, cars, vehicleSpecs } from "../src/citydrive/physics.ts";
import { loadSensitivity, slipstream } from "../src/citydrive/Handling.ts";
import { followShot } from "../src/citydrive/CameraSpring.ts";
import { createCinema, spring, zoomFor } from "../src/citydrive/CinemaCamera.ts";
import { seaHeight, waves } from "../src/citydrive/Ocean.ts";

const idle = { gas: 0, turn: 0, boost: false, drift: false };
/** Endless tarmac: the car is put back on the same spot of road after every step. */
const rig = (car, kmh) => { const d = new Drive("highway"); d.closedCourse = true; d.resolveContacts = function () { this.x = 0; this.z = 0; }; d.vz = -kmh / 3.6; d.speed = kmh; return { d, go: (s, input) => { for (let k = 0; k < s * 120; k++) d.step({ ...idle, ...input }, car, 1 / 120); return d; } }; };
const answer = (car, kmh) => { const { d } = rig(car, kmh); for (let k = 1; k < 200; k++) { d.step({ ...idle, gas: 0.35, turn: 1, steeringSensitivity: 0.65 }, car, 1 / 120); if (d.yaw > 0.05) return k / 120; } return 9; };

test("all fifteen cars turn in promptly when a key is held, at any speed", () => {
  assert.equal(cars.length, 15);
  // Seconds until the nose has turned three degrees.
  for (const car of cars) for (const [kmh, most] of [[30, 0.17], [60, 0.17], [100, 0.25], [160, 0.32], [220, 0.46]]) { const t = answer(car, kmh); assert.ok(t < most, `${car} needs ${(t * 1000).toFixed(0)} ms at ${kmh} km/h`); }
});
test("left and right answer alike and letting go brings the wheel back", () => {
  for (const car of cars) {
    const left = rig(car, 90).go(0.6, { turn: 1 }), right = rig(car, 90).go(0.6, { turn: -1 }); assert.ok(Math.abs(left.yaw + right.yaw) < 1e-6, car);
    const back = rig(car, 90); back.go(0.6, { turn: 1 }); back.go(1, {}); assert.ok(Math.abs(back.d.steer) < 1e-3 && Math.abs(back.d.yawRate) < 0.02, car);
  }
});
test("changing direction never sticks, however fast the keys alternate", () => {
  for (const car of cars) { const { d, go } = rig(car, 110); for (let k = 0; k < 8; k++) { const turn = k % 2 ? 1 : -1; go(0.34, { turn, gas: 0.5 }); assert.ok(d.steer * turn > 0, `${car} ignores key ${k}`); } assert.ok(!d.crashed && Number.isFinite(d.yaw)); }
});
test("no car corners harder than its tyres and wings allow", () => {
  for (const car of cars) for (const kmh of [60, 120, 200]) { const d = rig(car, kmh).go(1.2, { turn: 1, gas: 0.5 }); const g = Math.abs(d.sway) / 9.81; assert.ok(g > 0.6 && g < 2.3, `${car} pulls ${g.toFixed(2)} g at ${kmh} km/h`); }
});
test("a loaded tyre grips less per kilogram", () => {
  assert.ok(loadSensitivity(9, 5) < loadSensitivity(5, 5) && loadSensitivity(5, 5) < loadSensitivity(3, 5)); assert.equal(loadSensitivity(5, 5), 1);
  for (let l = 0; l < 30; l++) { const k = loadSensitivity(l, 5); assert.ok(k >= 0.8 && k <= 1.06); } assert.ok(9 * loadSensitivity(9, 5) > 5, "more load still means more grip in all");
});
test("the wake of a lorry pulls harder than that of a hatchback, and fades with distance", () => {
  const lorry = 2.5 * 3.8, hatch = 1.7 * 1.5;
  assert.ok(slipstream(8, 0, lorry) > slipstream(8, 0, hatch) && slipstream(8, 0, hatch) > 0.1); assert.ok(slipstream(8, 0, lorry) > slipstream(25, 0, lorry));
  assert.equal(slipstream(60, 0, lorry), 0); assert.equal(slipstream(-1, 0, lorry), 0); assert.equal(slipstream(8, 2.5, lorry), 0); assert.ok(slipstream(0, 0, 99) <= 0.42);
});
test("top speed is higher in a slipstream than in clean air", () => {
  const top = (draft) => { const { d } = rig("defender", 150); d.findDraft = () => draft; for (let k = 0; k < 120 * 14; k++) d.step({ ...idle, gas: 1 }, "defender", 1 / 120); return d.speed; };
  const clean = top(0), towed = top(0.3); assert.ok(towed > clean + 4, `${clean.toFixed(0)} and ${towed.toFixed(0)} km/h`);
});

test("the follow camera drops back and opens its lens with speed, without a jump", () => {
  for (const far of [false, true]) for (const car of cars) {
    const tall = vehicleSpecs[car].height; let last = followShot(0, 0, tall, far);
    for (let p = 0.01; p <= 1; p += 0.01) { const shot = followShot(p, 0, tall, far); assert.ok(shot.radius >= last.radius && shot.fov >= last.fov && shot.lead >= last.lead); assert.ok(shot.fov - last.fov < 0.4 && shot.radius - last.radius < 0.03); last = shot; }
    assert.ok(last.fov <= 72 && last.fov >= 62); assert.ok(followShot(0, 0, tall).height < 2.7, `${car}: the camera is too high`); assert.ok(followShot(0.5, 0.5, tall).radius > followShot(0.5, -0.5, tall).radius, "power pulls it back");
  }
  assert.ok(followShot(0, 0, 1.3, true).radius > followShot(1, 0.5, 1.3).radius, "the far view is always further away");
});
test("the camera spring reaches its goal at any frame rate and never swings past", () => {
  const end = [24, 30, 60, 144].map((hz) => { let x = 0, v = 0; for (let k = 0; k < hz; k++) { [x, v] = spring(x, v, 1, 7, 1 / hz); assert.ok(x >= 0 && x <= 1 + 1e-9, `passes its goal at ${hz} Hz`); } return x; });
  assert.ok(Math.max(...end) - Math.min(...end) < 1e-9 && end[0] > 0.98);
});
test("the roadside camera keeps the car in the picture and cuts to a new spot once it has gone", () => {
  for (const kmh of [40, 120, 260]) {
    const shots = createCinema(() => false), v = kmh / 3.6, car = { x: 0, y: 5, z: 0, yaw: 0, vx: 0, vz: -v }; let cuts = 0, worst = 0;
    for (let k = 0; k < 60 * 20; k++) {
      car.z -= v / 60; const { spot, aim, fov, fresh } = shots.update(car, 16 / 9, 1 / 60); if (fresh) cuts++;
      const a = [aim.x - spot.x, aim.y - spot.y, aim.z - spot.z], b = [car.x - spot.x, car.y + 0.6 - spot.y, car.z - spot.z], dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2], angle = (Math.acos(Math.min(1, dot / Math.hypot(...a) / Math.hypot(...b))) * 180) / Math.PI;
      worst = Math.max(worst, angle / ((Math.atan(Math.tan((fov * Math.PI) / 360) * 16 / 9) * 180) / Math.PI)); assert.ok(fov >= 10.9 && fov <= 58.1);
    }
    assert.ok(cuts >= 3, `${cuts} shots at ${kmh} km/h`); assert.ok(worst < 0.9, `the car leaves the frame at ${kmh} km/h: ${worst.toFixed(2)}`);
  }
  assert.ok(zoomFor(60) < zoomFor(20));
});
test("waves stay within their height, never stand still and run in towards the beach", () => {
  const most = waves.reduce((s, w) => s + w[3], 0); let high = -9, low = 9;
  for (let k = 0; k < 4000; k++) { const h = seaHeight(k * 3.7, k * 1.9, k * 0.13); high = Math.max(high, h); low = Math.min(low, h); } assert.ok(high <= most && low >= -most && high > most * 0.6 && low < -most * 0.6);
  for (const [dx, dz, len] of waves) { assert.ok(Math.abs(Math.hypot(dx, dz) - 1) < 0.01); assert.ok(dz < 0, "the shore lies to the north"); assert.ok(len > 5); }
});

import { existsSync } from "node:fs";
import { cabinPath, mayPreload, porscheCabin } from "../src/citydrive/CabinLayout.ts";
test("each car fetches its own cockpit, never another car's first", () => {
  for (const car of cars) { const path = cabinPath(car); if (car === "amg") { assert.equal(path, null); continue; } assert.ok(existsSync(path.replace("./", "public/")), `${car}: ${path}`); }
  assert.equal(cabinPath("porsche"), porscheCabin); assert.match(cabinPath("bmw-m4"), /bmw-m4-cabin/); assert.match(cabinPath("raptor"), /raptor-cabin/);
});
test("the large cockpit is not fetched unasked on metered, slow or small devices", () => {
  const small = cabinPath("bmw-m4");
  assert.ok(mayPreload(porscheCabin) && mayPreload(porscheCabin, { effectiveType: "4g", type: "wifi" }, 8));
  for (const [link, memory] of [[{ saveData: true }, 8], [{ type: "cellular", effectiveType: "4g" }, 8], [{ effectiveType: "3g" }, 8], [{ effectiveType: "slow-2g" }, 8], [{}, 2]]) assert.ok(!mayPreload(porscheCabin, link, memory), JSON.stringify(link));
  assert.ok(mayPreload(small, { type: "cellular" }, 2)); assert.ok(!mayPreload(small, { saveData: true }, 8), "a saver is always respected");
});
