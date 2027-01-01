import test from "node:test";
import assert from "node:assert/strict";
import { Wipers, blades, rest, swing, swingAt, sincePass, strokeTime, aspect, wiperGlsl } from "../src/citydrive/Wipers.ts";
import { choose, applyDraft, emptyDraft } from "../src/citydrive/Draft.ts";
import { priorityFor, restore, saveForGood, storedPriority, storePriority } from "../src/citydrive/settings.ts";

const step = 1 / 120;
test("glass is clear exactly behind the blade and nowhere ahead of it", () => {
  const w = new Wipers();
  for (let t = 0; t < 3; t += step) w.step(step, false);
  assert.ok(w.age(0.5) > 900, "rain has had all the time in the world before the first stroke");
  while (swingAt(w.phase) < 0.5) w.step(step, true);
  assert.ok(w.age(0.3) < 0.3 && w.age(0.49) < 0.05, "wiped a moment ago");
  assert.ok(w.age(0.55) > 900, "not reached yet");
  // On the way back the blade clears everything a second time, last of all at the bottom.
  while (w.phase < 0.75) w.step(step, true);
  assert.ok(w.age(0.9) < w.age(0.2) && w.age(0.55) < 0.06, `${w.age(0.9)} ${w.age(0.2)}`);
});
test("the time since the last pass matches a blade followed step by step", () => {
  const w = new Wipers(), shares = [0.08, 0.35, 0.62, 0.94], seen = shares.map(() => 1e9);
  let before = 0;
  for (let n = 0; n < 1400; n++) {
    w.step(step, true, 0);
    const now = swingAt(w.phase);
    shares.forEach((s, i) => { seen[i] += step; if ((before - s) * (now - s) <= 0) seen[i] = 0; });
    if (n > 400) shares.forEach((s, i) => assert.ok(Math.abs(w.age(s) - seen[i]) < 0.03, `share ${s}: ${w.age(s).toFixed(3)} against ${seen[i].toFixed(3)}`));
    before = now;
  }
});
test("switched off, the blades finish their stroke and rest, and rain gathers again", () => {
  const w = new Wipers();
  for (let t = 0; t < 2; t += step) w.step(step, true);
  for (let t = 0; t < 2; t += step) w.step(step, false);
  assert.equal(w.phase, 0); assert.ok(!w.moving);
  const early = w.age(0.5); for (let t = 0; t < 5; t += step) w.step(step, false);
  assert.ok(Math.abs(w.age(0.5) - early - 5) < 0.05);
  // A new start must not make the glass look older or younger all at once.
  const waiting = w.age(0.9); w.step(step, true); assert.ok(Math.abs(w.age(0.9) - waiting) < 0.05);
});
test("wipers work faster at speed, and both blades stay on the glass", () => {
  assert.ok(strokeTime(0) > strokeTime(90) && strokeTime(90) > strokeTime(200) && strokeTime(300) >= 1);
  for (const b of blades) for (let k = 0; k <= 20; k++) {
    const a = rest + swing * k / 20, x = b.x + Math.cos(a) * b.length, y = b.y + Math.sin(a) * b.length;
    assert.ok(x > 0 && x < aspect + 0.001 && y > 0 && y < 1, `${x.toFixed(2)} ${y.toFixed(2)}`);
  }
  assert.ok(sincePass(0, 0, 1.4) === 0 && Math.abs(sincePass(1, 0.5, 1.4)) < 1e-9);
  for (const n of [rest, swing]) assert.ok(wiperGlsl.includes(n.toFixed(4)), "the shader uses the same numbers");
});
test("nothing changes until Save, and then everything does, once", () => {
  const used = { quality: "medium", shine: 60 }, set = (k) => (v) => () => { used[k] = v; };
  let d = choose(emptyDraft, "quality", used.quality, "high", set("quality")("high"));
  d = choose(d, "shine", used.shine, 80, set("shine")(80)); d = choose(d, "shine", used.shine, 100, set("shine")(100));
  assert.deepEqual(used, { quality: "medium", shine: 60 }); assert.equal(d.size, 2);
  assert.equal(applyDraft(d), 2); assert.deepEqual(used, { quality: "high", shine: 100 });
  // Back to what is in use leaves nothing to save.
  assert.equal(choose(choose(emptyDraft, "look", "natural", "cinematic", () => {}), "look", "natural", "natural", () => {}).size, 0);
  assert.equal(emptyDraft.size, 0);
});
test("High keeps its picture unless told to stay smooth, and saved settings return in a new tab", () => {
  assert.equal(priorityFor("high"), "picture"); assert.equal(priorityFor("medium"), "smooth"); assert.equal(priorityFor("low"), "smooth");
  assert.equal(priorityFor("high", "smooth"), "smooth"); assert.equal(priorityFor("medium", "picture"), "picture");
  const store = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
  const old = [globalThis.localStorage, globalThis.sessionStorage], put = (l, s) => { for (const [k, v] of [["localStorage", l], ["sessionStorage", s]]) Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true }); };
  try {
    put(store(), store()); assert.equal(storedPriority(), undefined); storePriority("smooth"); assert.equal(storedPriority(), "smooth");
    saveForGood({ quality: "high", car: "bmw-m4", map: "kaido", time: "night", temp: 24, neonColor: "amber", weather: "rain" });
    globalThis.sessionStorage = store(); const back = restore(false);
    assert.deepEqual([back.car, back.time, back.temp, back.weather, back.neonColor, back.quality], ["bmw-m4", "night", 24, "rain", "amber", "high"]);
    // A change made in this tab since then counts for this tab.
    sessionStorage.setItem("apex.settings.v12", JSON.stringify({ car: "raptor" })); assert.equal(restore(false).car, "raptor");
    // "Start with low graphics" must win over an earlier Save, or a PC that failed would fail again.
    sessionStorage.removeItem("apex.settings.v12"); localStorage.setItem("apex.graphics.quality", "low"); assert.equal(restore(false).quality, "low");
    localStorage.setItem("apex.settings.saved", "{broken"); sessionStorage.removeItem("apex.settings.v12"); assert.equal(restore(false).car, "porsche");
  } finally { put(...old); }
});

import { seatedEye, headRoom } from "../src/citydrive/CameraSpring.ts";
test("the driver's head never nears the roof, however fast the road climbs, falls or shakes", () => {
  for (const grade of [-0.12, -0.07, 0, 0.07, 0.12]) for (const kmh of [60, 180, 320]) for (const dt of [1 / 144, 1 / 60, 1 / 20]) {
    const seat = { y: 0.72, rise: 0, road: 0.72, pitch: 0, roll: 0 }; let most = 0, settled = 0;
    for (let t = 0; t < 6; t += dt) {
      // Flat, then a slope from one frame to the next, then flat again, with bumps all the way.
      const along = Math.max(0, Math.min(t, 4) - 1) * kmh / 3.6, road = 0.72 + along * grade, body = road + 0.02 * Math.sin(t * 31);
      const apart = seatedEye(seat, road, body, Math.atan(grade), 0, dt); most = Math.max(most, Math.abs(apart));
      if (t > 2.5 && t < 4) settled = Math.max(settled, Math.abs(body + apart - road));
    }
    assert.ok(most <= headRoom + 1e-9, `${grade} at ${kmh}: ${most}`); assert.ok(settled < 0.022, `${grade} at ${kmh}, ${dt}: eyes ${settled} m off the road's line`);
    assert.ok(Math.abs(seat.pitch - Math.atan(grade)) < 0.02, "the view tips with the hill");
  }
});

import { mirrorsOf, otherSide } from "../src/citydrive/Mirrors.ts";
import { ownCabins } from "../src/citydrive/CabinLayout.ts";
import { vehicleSpecs } from "../src/citydrive/physics.ts";
test("every road car shows what is behind it, in mirrors the driver can see", () => {
  for (const [car, seat] of Object.entries(ownCabins)) {
    // The Mustang is a stripped racing car with a cage and nets, and carries none.
    const own = mirrorsOf[car]; if (car === "mustang" || car === "huracan-lp") continue;
    assert.ok(own?.door, car + " has door mirrors"); assert.ok(own.middle || seat.mirror, car + " has a middle mirror");
    const eye = [seat.eye[0], seat.eye[1] - 0.72, seat.eye[2]];
    for (const m of [own.middle, own.door, otherSide(own.door)].filter(Boolean)) {
      assert.ok(m.z < eye[2] - 0.2, car + ": ahead of the eyes"); assert.ok(Math.abs(m.x) < vehicleSpecs[car].halfWidth + 0.25, car + ": on the car");
      assert.ok(Math.abs(Math.hypot(...m.face) - 1) < 0.03 && m.face[2] > 0.8, car + ": faces backwards"); assert.ok(m.wide > 0.1 && m.wide < 0.32 && m.high > 0.04 && m.high < 0.24, car + ": size");
    }
    assert.ok(own.door.x > 0 && own.door.face[0] < 0, car + ": the door mirror looks in towards the driver");
    const other = otherSide(own.door); assert.equal(other.x, -own.door.x); assert.equal(other.face[0], -own.door.face[0]);
  }
});

import { Drive } from "../src/citydrive/physics.ts";
import { openRoads, laneOffset, nearestRoad } from "../src/citydrive/OpenWorldMap.ts";
import { laneHelp } from "../src/citydrive/SteerHelp.ts";
/** Drives with no traffic from a point on a road, and tells how it went. */
function run(road, at, kmh, seconds, input, turn = () => 0, aside = 0) {
  const d = new Drive("kaido"), i = road.s.findIndex((s) => s >= at), dx = road.x[i + 1] - road.x[i], dz = road.z[i + 1] - road.z[i], l = Math.hypot(dx, dz), off = laneOffset(road) + aside;
  d.x = d.previousX = road.x[i] - dz / l * off; d.z = d.previousZ = road.z[i] + dx / l * off; d.yaw = d.previousYaw = Math.atan2(-dx, -dz); d.land(road.y[i]);
  d.vx = dx / l * kmh / 3.6; d.vz = dz / l * kmh / 3.6; d.fuel = 60; for (const t of d.traffic) { t.x = t.z = 9e4; } d.followTraffic = () => true;
  let on = 0, n = 0, most = 0;
  for (let t = 0; t < seconds; t += 1 / 60) { d.step({ powered: true, gas: d.speed < kmh ? 0.7 : 0, turn: turn(t), drift: false, boost: false, ...input }, "porsche", 1 / 60); n++; if (!d.crashed && (nearestRoad(d.x, d.z, d.rideHeight)?.edge ?? 9) < 0.3) on++; most = Math.max(most, Math.abs(d.helpAngle)); }
  return { d, on: on / n, most };
}
const coast = openRoads.find((r) => r.name === "Shiokaze Coast Road");
test("steering help keeps a hands-off car on the road much longer, and off does nothing", () => {
  const off = run(coast, 900, 75, 9, { help: "off" }), none = run(coast, 900, 75, 9, {}), light = run(coast, 900, 75, 9, { help: "light" }), strong = run(coast, 900, 75, 9, { help: "strong" });
  assert.equal(off.most, 0); assert.ok(Math.abs(off.d.x - none.d.x) < 1e-9 && Math.abs(off.d.z - none.d.z) < 1e-9, "off is exactly as before");
  assert.ok(strong.on > 0.97, `strong ${strong.on}`); assert.ok(light.on >= off.on && light.on > 0.6, `light ${light.on}, off ${off.on}`);
});
test("steering help never holds the driver back", () => {
  const spot = { rideHeight: 0, drift: 0 }, i = coast.s.findIndex((s) => s >= 900), dx = coast.x[i + 1] - coast.x[i], dz = coast.z[i + 1] - coast.z[i], l = Math.hypot(dx, dz);
  const car = (turned, aside = 0) => ({ ...spot, x: coast.x[i] - dz / l * (laneOffset(coast) + aside), z: coast.z[i] + dx / l * (laneOffset(coast) + aside), yaw: Math.atan2(-dx, -dz) + turned, vx: dx / l * 22, vz: dz / l * 22, rideHeight: coast.y[i] });
  const ask = (o) => ({ turn: 0, drift: false, signal: false, wheelbase: 2.45, lock: 0.3, ...o });
  const right = laneHelp(car(0.12), ask({}), "strong"), left = laneHelp(car(-0.12), ask({}), "strong");
  assert.ok(right < -0.01 && left > 0.01, `steers back to the road: ${right} ${left}`);
  assert.equal(Math.abs(laneHelp(car(0.12), ask({ turn: 1 }), "strong")), 0, "a full turn the other way is not resisted");
  for (const o of [{ drift: true }, { signal: true }]) assert.equal(laneHelp(car(0.12), ask(o), "strong"), 0);
  assert.equal(laneHelp({ ...car(0.12), drift: 0.5 }, ask({}), "strong") + 0, 0); assert.equal(laneHelp(car(1.3), ask({}), "strong"), 0, "not while crossing a road");
  assert.ok(Math.abs(laneHelp(car(0.3), ask({}), "light")) <= 0.15 + 1e-9);
  // Turning off the road works as quickly with help as without.
  const plain = run(coast, 900, 60, 1.6, { help: "off" }, () => 1), helped = run(coast, 900, 60, 1.6, { help: "light" }, () => 1), a = plain.d.yaw, b = helped.d.yaw;
  assert.ok(Math.abs(a - b) < 0.12, `${a} ${b}`);
});
