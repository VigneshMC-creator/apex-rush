import test from "node:test";
import assert from "node:assert/strict";
import { Drive, cars, trafficCount } from "../src/citydrive/physics.ts";
import { fleet, fleetOf } from "../src/citydrive/Fleet.ts";
import { cornering, handling, powerCurve, tyre } from "../src/citydrive/Handling.ts";
import { gpuBudget, scaleForBudget, scaleRange, startScale } from "../src/citydrive/GraphicsResolution.ts";
import { stick } from "../src/citydrive/Gamepad.ts";
import { openRoads } from "../src/citydrive/OpenWorldMap.ts";

const idle = { gas: 0, turn: 0, boost: false, drift: false };
/** An endless flat road without walls or traffic, so only the car matters. */
function road(car, kmh) {
  const d = new Drive("country");
  d.closedCourse = true;
  d.resolveContacts = () => {};
  d.vz = -kmh / 3.6;
  d.speed = kmh;
  const go = (seconds, input) => {
    for (let i = 0; i < seconds * 120; i++) {
      d.x = d.z = 0;
      d.step({ ...idle, ...input }, car, 1 / 120);
    }
    return d;
  };
  return { d, go };
}
const slip = (d) => Math.atan2(Math.cos(d.yaw) * d.vx - Math.sin(d.yaw) * d.vz, -Math.sin(d.yaw) * d.vx - Math.cos(d.yaw) * d.vz);

test("the body leans out of a bend, squats under power and dives under braking", () => {
  for (const car of cars) {
    const left = road(car, 90).go(0.7, { turn: 1, gas: 0.3 }), right = road(car, 90).go(0.7, { turn: -1, gas: 0.3 });
    // Positive roll lifts the right side, so a left turn must push it down.
    assert.ok(left.roll < -0.03 && left.roll > -0.14, `${car} rolls ${left.roll}`);
    assert.ok(right.roll > 0.03, car);
    assert.ok(road(car, 0).go(0.5, { gas: 1 }).pitch > 0.012, car + " lifts its nose");
    assert.ok(road(car, 100).go(0.5, { gas: -1 }).pitch < -0.02, car + " dives");
  }
});
test("acceleration, braking and cornering stay close to the real cars", () => {
  const sprint = { porsche: [2.4, 3.8], "bmw-e30": [4.6, 8], amg: [3, 5.2] };
  for (const car of cars) {
    const { d, go } = road(car, 0);
    let time = 0;
    while (d.speed < 100 && time < 12) { go(1 / 120, { gas: 1 }); time += 1 / 120; }
    assert.ok(time > sprint[car][0] && time < sprint[car][1], `${car} 0-100 in ${time.toFixed(1)} s`);
    const stop = road(car, 100);
    let metres = 0, seconds = 0;
    while (stop.d.speed > 1 && seconds < 8) { metres += stop.d.speed / 3.6 / 120; seconds += 1 / 120; stop.go(1 / 120, { gas: -1 }); }
    assert.ok(metres > 24 && metres < 42, `${car} stops in ${metres.toFixed(0)} m`);
    const bend = road(car, 100).go(1, { turn: 1, gas: 0.4 });
    assert.ok(bend.sway > 9 && bend.sway < 17 && Math.abs(slip(bend)) < 0.2, `${car} corners at ${bend.sway.toFixed(1)} m/s2`);
  }
});
test("a handbrake slide is held on the throttle with opposite lock and ends when lifting off", () => {
  for (const car of cars) {
    const { d, go } = road(car, 75);
    go(0.5, { gas: 1, turn: 1, drift: true });
    go(0.9, { gas: 1, turn: 1 });
    const angle = slip(d);
    assert.ok(angle > 0.4 && angle < 0.95, `${car} slides at ${angle.toFixed(2)}`);
    assert.ok(d.steer < -0.2, car + " steers into the slide");
    assert.ok(d.tireSlip > 0.6 && d.drift > 0.8);
    go(1.2, {});
    assert.ok(Math.abs(slip(d)) < 0.05 && d.drift < 0.05, car + " recovers");
  }
});
test("tyres peak and then let go, and share their grip between directions", () => {
  assert.ok(tyre(0.14, 12.5) > 0.95 && tyre(0.8, 12.5) < 0.95 && tyre(0.8, 12.5) > 0.7);
  assert.equal(tyre(0, 12.5), 0);
  assert.ok(cornering(0, 5) === 1 && cornering(4, 5) < 0.65 && cornering(9, 5) > 0);
  assert.ok(powerCurve(0.6) < powerCurve(1) && powerCurve(1) > 0.95);
  assert.ok(handling["bmw-e30"].mu < handling.porsche.mu);
});
test("parked and sideways cars behave", () => {
  const { d, go } = road("porsche", 0);
  go(2, {});
  assert.ok(Math.abs(d.pitch) < 0.01 && Math.abs(d.roll) < 0.01 && d.speed === 0);
  const slide = road("porsche", 0);
  slide.d.vz = 0; slide.d.vx = 12;
  slide.go(0.1, {});
  assert.ok(Math.hypot(slide.d.vx, slide.d.vz) > 6, "a car knocked sideways keeps moving");
});
test("traffic mixes cars, lorries, buses and bikes of believable size", () => {
  const seen = new Set(Array.from({ length: trafficCount("kaido") }, (_, i) => fleetOf("kaido", i).id));
  assert.ok(seen.size >= 18, `${seen.size} kinds`);
  for (const id of ["pickup", "offroader", "boxtruck", "tipper", "hauler", "citybus", "coach", "sportbike", "scooter"]) assert.ok(seen.has(id), id);
  for (const k of fleet) {
    assert.ok(k.halfLength > 0.8 && k.halfLength < 6.5 && k.halfWidth < 1.3 && k.height < 4, k.id);
    assert.ok(k.axles.every((z) => Math.abs(z) + k.wheel * 0.6 < k.halfLength), k.id + " keeps its wheels under the body");
  }
  for (let i = 0; i < trafficCount("city"); i++) assert.ok(fleetOf("city", i).halfLength < 2.8, "city bays only hold cars");
});
test("the drawing size follows the measured load and stays inside its limits", () => {
  for (const quality of ["low", "medium", "high"]) {
    const range = scaleRange(quality), first = startScale(quality, 1920 * 1080);
    assert.ok(first >= range[0] && first <= range[1]);
    let heavy = first, light = first;
    for (let i = 0; i < 40; i++) {
      heavy = scaleForBudget(quality, heavy, gpuBudget[quality] * 2, 25, range);
      light = scaleForBudget(quality, light, gpuBudget[quality] * 0.4, 60, range);
    }
    assert.ok(Math.abs(heavy - range[0]) < 0.01 && Math.abs(light - range[1]) < 0.01, quality);
    assert.equal(scaleForBudget(quality, first, gpuBudget[quality], 48, range), first, "no hunting around the target");
  }
});
test("the car stays on the road over crests and kerbs instead of jumping", () => {
  const follow = (points, kmh) => {
    const d = new Drive("kaido");
    let i = 0, along = 0, lift = 0, jolt = 0, last = 0, ticks = 0;
    while (i < points.length - 1) {
      const [ax, az] = points[i], [bx, bz] = points[i + 1], l = Math.hypot(bx - ax, bz - az);
      if (along >= l) { along -= l; i++; continue; }
      d.x = ax + (bx - ax) * along / l; d.z = az + (bz - az) * along / l;
      d.yaw = Math.atan2(ax - bx, az - bz); d.speed = kmh;
      d.ride("porsche", 0, 0, 1 / 120);
      along += kmh / 3.6 / 120;
      if (ticks++ > 60) {
        lift = Math.max(lift, -d.springs.reduce((a, b) => a + b, 0) / 4);
        jolt = Math.max(jolt, Math.abs(d.rideSpeed - last) * 120);
      }
      last = d.rideSpeed;
    }
    return { lift, jolt };
  };
  // This road used to throw the car 68 cm into the air.
  const farm = openRoads.find((r) => r.name === "Minori Farm Road"), n = Math.min(700, farm.x.length);
  const road = follow(Array.from({ length: n }, (_, i) => [farm.x[i], farm.z[i]]), 140);
  assert.ok(road.lift < 0.14 && road.jolt < 60, `road: ${road.lift.toFixed(3)} m, ${road.jolt.toFixed(0)} m/s2`);
  const kerbs = follow(Array.from({ length: 190 }, (_, i) => [510 + i * 3, 530]), 80);
  assert.ok(kerbs.lift < 0.12 && kerbs.jolt < 40, `kerbs: ${kerbs.lift.toFixed(3)} m, ${kerbs.jolt.toFixed(0)} m/s2`);
});
test("controller sticks have a dead zone and a gentle centre", () => {
  assert.equal(stick(0.05), 0);
  assert.ok(stick(0.4) > 0 && stick(0.4) < 0.4 && stick(1) === 1 && stick(-1) === -1);
});
