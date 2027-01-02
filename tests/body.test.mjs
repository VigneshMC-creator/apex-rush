// The body of a car moves like a heavy thing on springs, and never in a way that upsets the drive.
import test from "node:test";
import assert from "node:assert/strict";
import { BodyMotion, springsOf } from "../src/citydrive/BodyMotion.ts";
import { Drive, cars, vehicleSpecs } from "../src/citydrive/physics.ts";

const still = { speed: 0, sway: 0, ride: 0, rough: 0, revs: 0, gas: 0, engine: false };
const run = (k, seconds, at, hz = 60) => { const b = new BodyMotion(), log = []; for (let i = 0; i <= seconds * hz; i++) { b.step(1 / hz, k, { ...still, ...at(i / hz) }); log.push([b.pitch, b.roll, b.heave]); } return { b, log }; };
const kinds = cars.map((c) => [c, springsOf(vehicleSpecs[c].height, c)]);

test("every car dips its nose under the brakes, lifts it under power and comes to rest again", () => {
  for (const [car, k] of kinds) {
    const brake = run(k, 1, (t) => ({ speed: 40 - 9 * t })), power = run(k, 1, (t) => ({ speed: 10 + 6 * t })), rest = run(k, 6, (t) => ({ speed: t < 1 ? 40 - 9 * t : 31 }));
    assert.ok(Math.min(...brake.log.map((l) => l[0])) < -0.012, car + " dips"); assert.ok(Math.max(...power.log.map((l) => l[0])) > 0.008, car + " lifts"); assert.ok(Math.abs(rest.b.pitch) < 0.0006, car + " rests");
  }
});
test("the body leans the way the springs under it already lean", () => {
  for (const car of cars) {
    const d = new Drive("highway"); d.closedCourse = true; d.resolveContacts = function () { this.x = 0; this.z = 0; }; d.vz = -25; d.speed = 90;
    for (let i = 0; i < 90; i++) d.step({ gas: 0.3, turn: 1, boost: false, drift: false }, car, 1 / 120);
    const { b } = run(springsOf(vehicleSpecs[car].height, car), 1, () => ({ speed: 25, sway: d.sway }));
    assert.ok(Math.abs(b.roll) > 0.012, car + " hardly leans"); assert.equal(Math.sign(b.roll), Math.sign(d.leanRoll), car + " leans the wrong way");
  }
});
test("a tall car leans further than a low one, and a bump is followed by a bounce that dies away", () => {
  const lean = (c) => Math.abs(run(springsOf(vehicleSpecs[c].height, c), 1.5, () => ({ speed: 20, sway: 7 })).b.roll); assert.ok(lean("raptor") > lean("huracan") * 1.5);
  for (const [car, k] of kinds) {
    const { log } = run(k, 4, (t) => ({ speed: 20, ride: t < 0.5 ? 0 : t < 0.6 ? (t - 0.5) * 0.6 : 0.06 })), h = log.map((l) => l[2]);
    assert.ok(Math.max(...h) - Math.min(...h) > 0.004, car + " bounces"); assert.ok(Math.abs(h.at(-1)) < 0.0005, car + " settles");
  }
});
test("nothing runs away: slow computers, pauses, jumps and wild input stay within a few degrees", () => {
  for (const [car, k] of kinds) for (const hz of [10, 20, 30, 60, 144]) {
    const { log } = run(k, 5, (t) => ({ speed: 60 * Math.sin(t * 7), sway: 30 * Math.sin(t * 5), ride: Math.sin(t * 9), rough: 1, revs: 1, gas: 1, engine: true }), hz);
    for (const [p, r, h] of log) assert.ok(Number.isFinite(p + r + h) && Math.abs(p) < 0.063 && Math.abs(r) < 0.096 && Math.abs(h) < 0.07, `${car} at ${hz} Hz`);
  }
  const b = new BodyMotion(); b.step(1 / 60, kinds[0][1], still); b.step(5, kinds[0][1], { ...still, speed: 90 }); assert.equal(b.pitch, 0);
});
test("a parked car with its engine off stands perfectly still, and trembles a little with it on", () => {
  for (const [car, k] of kinds) { const { b } = run(k, 2, () => ({})); assert.deepEqual([b.pitch, b.roll, b.heave].map((v) => Math.abs(v)), [0, 0, 0], car); assert.equal(b.tremble(k, 0.1, 0, 0, false), 0); assert.ok(Math.abs(b.tremble(k, 0.1, 0, 0, true)) < 0.002); }
});
