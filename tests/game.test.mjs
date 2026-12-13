import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Drive, trafficPose, green } from "../src/citydrive/physics.ts";
import { restore, save } from "../src/citydrive/settings.ts";
const input = { gas: 1, turn: 0, boost: false, drift: false };
test("fixed step agrees across refresh rates", () => {
  const simulate = (hz) => {
    const d = new Drive();
    for (let i = 0; i < 2 * hz; i++) d.step(input, "porsche", 1 / hz);
    return d;
  };
  const a = simulate(30),
    b = simulate(120);
  assert.ok(a.speed > 40);
  assert.ok(Math.abs(a.z - b.z) < 0.001);
  assert.equal(a.speed, b.speed);
});
test("side impact preserves tangential movement and allows separation", () => {
  const d = new Drive();
  d.x = 15.31;
  d.z = 24;
  d.vx = 4;
  d.vz = -10;
  d.step({ ...input, gas: 0 }, "porsche", 1 / 120);
  assert.ok(d.vx < 0);
  assert.ok(d.vz < -9.9);
});
test("traffic position and velocity match signals and collision pose", () => {
  const at = (i, t) => {
    const a = {};
    trafficPose("city", i, t, a);
    return a;
  };
  for (let i = 0; i < 16; i++)
    for (let t = 0.05; t < 32; t += 0.1) {
      const a = at(i, t),
        b = at(i, t + 0.0001);
      if (!green(t, i % 2 === 0)) assert.equal(Math.hypot(a.vx, a.vz), 0);
      assert.ok(Math.abs((b.x - a.x) * 1e4 - a.vx) < 0.01);
      assert.ok(Math.abs((b.z - a.z) * 1e4 - a.vz) < 0.01);
      assert.ok(!(green(t, true) && green(t, false)));
    }
});
test("session preferences are bounded and survive blocked storage", () => {
  let data = '{"quality":"bad","temp":100}';
  globalThis.sessionStorage = {
    getItem: () => data,
    setItem: (_, v) => (data = v),
  };
  const settings = restore(true);
  assert.equal(settings.quality, "low");
  assert.equal(settings.temp, 21);
  settings.temp = 24;
  save(settings);
  assert.deepEqual(restore(false), settings);
  delete globalThis.sessionStorage;
  assert.equal(restore(false).quality, "medium");
  save(settings);
});
test("licensed cockpit contains all wheel ranges and three mirrors", () => {
  const b = readFileSync("public/porsche_911_with_interior.glb"),
    g = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)));
  assert.equal(g.asset.extras.author.split(" ")[0], "n.brizitskaya");
  assert.match(g.asset.extras.license, /CC-BY-4.0/);
  const ranges = JSON.parse(readFileSync("src/game/wheel.json"));
  assert.equal(
    g.meshes.filter(
      (m) => g.materials[m.primitives[0].material].name === "Mirror",
    ).length,
    3,
  );
  for (const [id, list] of Object.entries(ranges)) {
    const n = g.nodes.find((n) => n.extras?.sourceMesh === +id),
      count = g.accessors[g.meshes[n.mesh].primitives[0].indices].count;
    assert.ok(
      list.length % 2 === 0 &&
        list.every(
          (x, j) => x % 3 === 0 && x <= count && (!j || x > list[j - 1]),
        ),
    );
  }
});
