// Shaders are made ready quietly during the drive. Taking the scene apart in the middle of it must do no harm.
import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { createLampWarmup } from "../src/citydrive/ShaderWarmup.ts";

const world = () => { const scene = new T.Scene(), lamp = new T.SpotLight(); lamp.name = "Headlamp"; lamp.visible = false; scene.add(lamp); for (let i = 0; i < 12; i++) { const m = new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial()); scene.add(m); } return { scene, lamp, camera: new T.PerspectiveCamera() }; };
const card = () => { const seen = [], programs = []; return { seen, info: { programs }, getRenderTarget: () => null, setRenderTarget() {}, compile(o, c, scene) { seen.push(scene.getObjectByName("Headlamp").visible); programs.push({ isReady: () => true }); } }; };

test("the other state of the headlamp is prepared for everything in the scene, and the lamp itself stays as it was", () => {
  const { scene, lamp, camera } = world(), gl = card(), w = createLampWarmup(); for (let i = 0; i < 200; i++) { w.step(gl, scene, camera, "a"); assert.equal(lamp.visible, false); } assert.equal(gl.seen.length, 12); assert.ok(gl.seen.every((v) => v === true));
});
test("taking the scene apart in the middle does no harm, and the work begins again", () => {
  const { scene, camera } = world(), gl = card(), w = createLampWarmup(); for (let i = 0; i < 8; i++) w.step(gl, scene, camera, "a"); const before = gl.seen.length; assert.ok(before > 0 && before < 12); w.dispose(); for (let i = 0; i < 300; i++) w.step(gl, scene, camera, "a"); assert.equal(gl.seen.length, before + 12);
});
