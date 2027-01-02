// The weather turns by itself every twenty minutes.
import test from "node:test";
import assert from "node:assert/strict";
import { WeatherClock, nextWeather, weatherEvery } from "../src/citydrive/WeatherClock.ts";

test("twenty minutes of driving bring one change, and time in the menu does not count", () => {
  const c = new WeatherClock(); let changes = 0, at = []; for (let s = 1; s <= 3600; s++) if (c.tick(1, false)) { changes++; at.push(s); }
  assert.equal(weatherEvery, 1200); assert.deepEqual(at, [1200, 2400, 3600]); assert.equal(changes, 3); for (let s = 0; s < 5000; s++) assert.equal(c.tick(1, true), false);
});
test("a choice made by hand holds for the next twenty minutes, and a sleeping computer does not skip ahead", () => {
  const c = new WeatherClock(); for (let s = 0; s < 1199; s++) c.tick(1, false); c.reset(); assert.equal(c.tick(1, false), false); assert.ok(c.left > 1198);
  const d = new WeatherClock(); assert.equal(d.tick(9999, false), false); assert.ok(d.left >= weatherEvery - 5);
});
test("the weather always really changes, rain clears up, and sand only flies in the desert", () => {
  for (const w of ["clear", "rain", "rain-4k", "sandstorm"]) for (let k = 0; k <= 20; k++) for (const desert of [true, false]) { const n = nextWeather(w, k / 20, desert); assert.notEqual(n, w); if (!desert) assert.notEqual(n, "sandstorm"); }
  for (let k = 0; k <= 20; k++) assert.equal(nextWeather("rain", k / 20), "clear"); assert.equal(nextWeather("clear", 0.99, true), "sandstorm"); assert.equal(nextWeather("clear", 0.99, false), "rain");
});
