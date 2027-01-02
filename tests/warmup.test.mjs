// Shaders are made ready quietly during the drive. Taking the scene apart in the middle of it must do no harm.
import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { allReady, onCard, createLampWarmup } from "../src/citydrive/ShaderWarmup.ts";

const world = () => { const scene = new T.Scene(), lamp = new T.SpotLight(); lamp.name = "Headlamp"; lamp.visible = false; scene.add(lamp); for (let i = 0; i < 12; i++) { const m = new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial()); scene.add(m); } return { scene, lamp, camera: new T.PerspectiveCamera() }; };
const card = () => { const seen = [], programs = []; return { seen, info: { programs }, getRenderTarget: () => null, setRenderTarget() {}, compile(o, c, scene) { seen.push(scene.getObjectByName("Headlamp").visible); programs.push({ isReady: () => true }); } }; };

test("the other state of the headlamp is prepared for everything in the scene, and the lamp itself stays as it was", () => {
  const { scene, lamp, camera } = world(), gl = card(), w = createLampWarmup(); for (let i = 0; i < 200; i++) { w.step(gl, scene, camera, "a"); assert.equal(lamp.visible, false); } assert.equal(gl.seen.length, 12); assert.ok(gl.seen.every((v) => v === true));
});
test("taking the scene apart in the middle does no harm, and the work begins again", () => {
  const { scene, camera } = world(), gl = card(), w = createLampWarmup(); for (let i = 0; i < 8; i++) w.step(gl, scene, camera, "a"); const before = gl.seen.length; assert.ok(before > 0 && before < 12); w.dispose(); for (let i = 0; i < 300; i++) w.step(gl, scene, camera, "a"); assert.equal(gl.seen.length, before + 12);
});
test("a shader that was thrown away meanwhile is neither waited for nor asked about", () => {
  let asked = 0; const slow = { isReady: () => false }, done = { isReady: () => true }, gone = { isReady() { asked++; return false; } }, programs = [done, slow], waiting = new Set([gone, done, slow]);
  assert.equal(allReady({ info: { programs } }, waiting), false); assert.equal(asked, 0); assert.deepEqual([...waiting], [slow]); programs.pop(); assert.equal(allReady({ info: { programs } }, waiting), true); assert.equal(waiting.size, 0);
});
test("pictures that the graphics card has are not handed over again", () => {
  const has = new Map(), gl = { properties: { get: (t) => has.get(t) ?? {} } }, old = { version: 2 }, changed = { version: 3 }, fresh = { version: 1 }; has.set(old, { __version: 2 }); has.set(changed, { __version: 2 }); assert.deepEqual([old, changed, fresh, { version: 0 }].map((t) => onCard(gl, t)), [true, false, false, false]);
});
