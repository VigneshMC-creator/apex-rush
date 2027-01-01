import { trackHeading } from "../src/citydrive/CameraSpring.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { Drive, cars, trafficCount } from "../src/citydrive/physics.ts";
import { fleet, fleetOf } from "../src/citydrive/Fleet.ts";
import { cornering, handling, powerCurve, tyre } from "../src/citydrive/Handling.ts";
import { gpuBudget, scaleForBudget, scaleRange, startScale } from "../src/citydrive/GraphicsResolution.ts";
import { WheelAngle, cleanWheelCode, readWheelMessage, wheelCodePattern, wheelLink, wheelTurn } from "../src/citydrive/PhoneWheel.ts";
import { checkBytes, qrMatrix } from "../src/citydrive/Qr.ts";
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
  const sprint = { porsche: [2.4, 3.8], "bmw-e30": [4.6, 8], amg: [3, 5.2], "bmw-x5m": [2.9, 5], defender: [4.4, 8], huracan: [2.3, 3.8], "audi-r8": [2.6, 4.2], "bmw-m2": [3.2, 5.4], "mercedes-e": [4, 7], "huracan-lp": [2.3, 3.9], "bmw-m4": [2.9, 5], "evo-ix": [3, 5.6], raptor: [4.2, 7.6], challenger: [2.8, 5], mustang: [2.8, 5] };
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
  for (const id of ["pickup", "offroader", "boxtruck", "tipper", "hauler", "citybus", "coach", "sportbike", "scooter", "tourer", "cruiser", "caferacer", "enduro", "naked", "courier"]) assert.ok(seen.has(id), id);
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
      heavy = scaleForBudget(quality, heavy, gpuBudget[quality] * 2, 1000 / (gpuBudget[quality] * 2.1), range);
      light = scaleForBudget(quality, light, gpuBudget[quality] * 0.4, 60, range);
    }
    assert.ok(Math.abs(heavy - range[0]) < 0.01 && Math.abs(light - range[1]) < 0.01, quality);
    assert.equal(scaleForBudget(quality, first, 14.6, 60, range), first, "no hunting around the target");
    // Slow frames while the graphics chip waits for something else: sharpness must not be given away for nothing.
    let waiting = range[0];
    for (let i = 0; i < 40; i++) waiting = scaleForBudget(quality, waiting, 12, 40, range);
    assert.ok(waiting > range[0] + 0.1, quality + " stays sharp when the processor is the brake");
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

/** Orientation angles a phone reports for a wheel raked back by `rake` and turned left by `roll`. */
function phoneOn(roll, rake, mount = 0) {
  const d = Math.PI / 180, a = (roll + mount) * d, r = rake * d, c = Math.cos, s = Math.sin;
  // World from phone: tilt about the world's x axis, after turning about the screen's axis.
  const m = [[c(a), -s(a), 0], [c(r) * s(a), c(r) * c(a), -s(r)], [s(r) * s(a), s(r) * c(a), c(r)]];
  const beta = Math.asin(m[2][1]), gamma = Math.atan2(-m[2][0], m[2][2]), alpha = Math.atan2(-m[0][1], m[1][1]);
  return [alpha / d, beta / d, gamma / d];
}
test("a phone on a steering wheel measures its angle at any rake, mounting and beyond half a turn", () => {
  for (const rake of [25, 55, 80]) for (const mount of [0, 90, 200]) {
    const wheel = new WheelAngle();
    const turnTo = (from, to) => { for (let i = 0; i <= 120; i++) wheel.update(...phoneOn(from + (to - from) * i / 120, rake, mount), 1 / 60); return wheel.angle * 180 / Math.PI; };
    turnTo(0, 0);
    assert.ok(Math.abs(turnTo(0, 90) - 90) < 1.5, `left 90 at rake ${rake}, mount ${mount}: ${wheel.angle * 57.3}`);
    assert.ok(Math.abs(turnTo(90, -200) + 200) < 3, `right 200 at rake ${rake}, mount ${mount}: ${wheel.angle * 57.3}`);
    assert.ok(Math.abs(turnTo(-200, 0)) < 1.5, "returns to centre");
    turnTo(0, 40); wheel.centre();
    assert.ok(Math.abs(turnTo(40, 40)) < 0.5, "sets a new centre");
  }
  assert.equal(wheelTurn(0.005, 270), 0);
  assert.ok(wheelTurn(Math.PI / 4, 270) > 0.3 && wheelTurn(Math.PI / 4, 270) < 0.34 && wheelTurn(9, 270) === 1 && wheelTurn(-9, 270) === -1);
});
test("wheel pairing only accepts well-formed codes and messages", () => {
  assert.ok(wheelCodePattern.test("ABC234") && !wheelCodePattern.test("ABC10O") && cleanWheelCode(" ab-c234x ") === "ABC234");
  assert.deepEqual(readWheelMessage({ k: "w", t: 7, g: -2, b: NaN, d: 1, n: 0 }), { turn: 1, gas: 0, brake: 0, drift: true, boost: false });
  for (const bad of [null, "w", { k: "x", t: 1 }, 4]) assert.equal(readWheelMessage(bad), undefined);
  assert.equal(wheelLink("ABC234", { hostname: "example.org", origin: "https://example.org", pathname: "/game/index.html" }), "https://example.org/game/#wheel=ABC234");
  assert.ok(wheelLink("ABC234", { hostname: "localhost", origin: "http://localhost:5199", pathname: "/" }).startsWith("https://"));
  // The worked example published with the QR standard's error correction tables.
  assert.deepEqual(checkBytes([32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17], 10), [196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
  const code = qrMatrix("https://example.org/game/#wheel=ABC234");
  assert.ok(code.length === 33 && code.every((row) => row.length === 33) && code[3][3] && !code[1][1] && code[25][8]);
});
test("a real wheel answers at once and a key follows close behind", () => {
  const held = road("porsche", 80).go(0.05, { turn: 1 }), direct = road("porsche", 80).go(0.05, { turn: 1, direct: true });
  assert.ok(direct.steer > held.steer * 1.25 && held.steer > 0);
  // Keys are light: within a fifth of a second they have all but caught up.
  const later = road("porsche", 80).go(0.2, { turn: 1 }), full = road("porsche", 80).go(0.2, { turn: 1, direct: true });
  assert.ok(later.steer > full.steer * 0.9);
});

import { existsSync } from "node:fs";
import { originalWheels, storedGarage, tyreGrip } from "../src/citydrive/WheelSets.ts";
import { vehicleSpecs } from "../src/citydrive/physics.ts";
test("tyres change the car the way their names promise", () => {
  const stop = (tyre, wet) => {
    const d = new Drive("highway"); d.closedCourse = true; d.vz = -100 / 3.6; d.wetness = wet;
    for (let i = 0; i < 120; i++) { d.wetness = wet; d.step({ gas: -1, turn: 0, boost: false, drift: false, tyre }, "bmw-m2", 1 / 120); }
    return Math.hypot(d.vx, d.vz);
  };
  assert.ok(stop("slick", 0) < stop("road", 0), "slicks stop best in the dry");
  assert.ok(stop("mud", 0) > stop("road", 0), "mud tyres squirm on tarmac");
  assert.ok(stop("slick", 1) > stop("road", 1), "slicks are poor in the wet");
  assert.ok(tyreGrip.mud.mud > tyreGrip.terrain.mud && tyreGrip.terrain.mud > tyreGrip.road.mud);
});
test("saved wheels survive a reload and damaged saves are ignored", () => {
  const box = new Map(); globalThis.localStorage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) };
  const set = { ...originalWheels, rim: "mesh", color: "#c39a3c", tyre: "mud", size: 1 };
  box.set("apex.garage.v1", JSON.stringify({ wheels: { porsche: set, amg: { rim: "square", tyre: "road", size: 0, color: "#ffffff" }, defender: null }, paint: { porsche: "#123456", amg: "javascript:1" } }));
  const g = storedGarage();
  assert.deepEqual(g.wheels, { porsche: set }); assert.deepEqual(g.paint, { porsche: "#123456" });
  box.set("apex.garage.v1", "{broken"); assert.deepEqual(storedGarage(), { wheels: {}, paint: {} });
  delete globalThis.localStorage;
});
test("every car has its model, and the six new ones a cabin too", () => {
  for (const car of cars) if (car !== "porsche") assert.ok(existsSync(`public/garage/${car}.glb`), car);
  for (const car of ["huracan-lp", "bmw-m4", "evo-ix", "raptor", "challenger", "mustang"]) assert.ok(existsSync(`public/garage/${car}-cabin.glb`), car + " cabin");
  for (const [car, s] of Object.entries(vehicleSpecs)) assert.ok(Math.abs(s.front - s.rear - s.wheelbase) < .03, car + " axles match its wheelbase");
});

import { packet, packets, seal } from "../src/citydrive/Relay.ts";
test("the relay reads back what it writes, in pieces of any size", () => {
  const bodies = [[1, 2, 3], Array.from({ length: 200 }, (_, i) => i % 256), []], all = bodies.flatMap((b, i) => [...packet(0x30 + i, b)]);
  for (const cut of [1, 3, 50, 1000]) {
    const got = []; let rest = new Uint8Array(0);
    for (let i = 0; i < all.length; i += cut) { const piece = all.slice(i, i + cut); rest = packets(Uint8Array.from([...rest, ...piece]), (t, b) => got.push([t, [...b]])); }
    assert.deepEqual(got, bodies.map((b, i) => [0x30 + i, b])); assert.equal(rest.length, 0);
  }
  assert.equal(seal("k", "5{}"), seal("k", "5{}")); assert.notEqual(seal("k", "5{}"), seal("k", "6{}")); assert.notEqual(seal("k", "5{}"), seal("j", "5{}"));
});

test("the manual box obeys the driver, protects the engine and pulls less in a tall gear", () => {
  const run = (gear, seconds) => { const d = new Drive("country"); d.closedCourse = true; const k = { gas: 1, turn: 0, boost: false, drift: false, manual: true };
    for (let i = 0; i < 20; i++) d.step(k, "bmw-m2", 1 / 120); while (d.gear < gear) d.shiftGear(1); for (let i = 0; i < seconds * 120; i++) d.step(k, "bmw-m2", 1 / 120); return d; };
  const first = run(1, 6), third = run(3, 2), low = run(1, 2);
  assert.equal(first.gear, 1, "it never changes up on its own"); assert.ok(first.speed < 66, `the limiter holds first gear at ${first.speed.toFixed(0)}`);
  assert.ok(low.speed > third.speed * 1.25, "third is slow away from rest");
  const fast = run(4, 9); assert.ok(fast.speed > 100); fast.shiftGear(-1); fast.shiftGear(-1); fast.shiftGear(-1); assert.ok(fast.gear > 1, "no shift that would over-rev");
  const auto = new Drive("country"); auto.closedCourse = true; for (let i = 0; i < 720; i++) auto.step({ gas: 1, turn: 0, boost: false, drift: false }, "bmw-m2", 1 / 120); assert.ok(auto.gear > 2);
});

import { defaultSensitivity, steadyTurn, wheelRanges } from "../src/citydrive/PhoneWheel.ts";
test("the phone steers fully after a modest turn, and every step of the slider is quicker", () => {
  const lock = (range) => { let d = 1; while (wheelTurn((d * Math.PI) / 180, range) < 1) d++; return d; };
  assert.ok(lock(wheelRanges[defaultSensitivity - 1]) <= 61, "sixty degrees is enough by default");
  for (let i = 1; i < wheelRanges.length; i++) assert.ok(lock(wheelRanges[i]) < lock(wheelRanges[i - 1]));
  assert.ok(wheelTurn((10 * Math.PI) / 180, wheelRanges[defaultSensitivity - 1]) > 0.13, "ten degrees already steers");
  assert.ok(lock(20) <= 11 && lock(10) <= 6, "the finest steps need only ten and five degrees");
  // At the finest step a trembling hand stays calm and a real turn is still quick.
  let shaky = 0, most = 0, quick = 0; for (let i = 0; i < 240; i++) { shaky = steadyTurn(shaky, 0.05 * Math.sin(i * 1.9), 10, 1 / 60); most = Math.max(most, Math.abs(shaky)); }
  for (let i = 0; i < 9; i++) quick = steadyTurn(quick, 1, 10, 1 / 60);
  assert.ok(most < 0.02, `it shakes by ${most.toFixed(3)}`); assert.ok(quick > 0.9, `it reaches ${quick.toFixed(2)} in 150 ms`);
});

import {steeringLock,steeringRack,impactSeverity} from "../src/citydrive/Handling.ts";
test("steering preserves parking lock and progressively restricts motorway wheel angle",()=>{
  const lock=v=>steeringLock(v,2.7,.57,1.25);
  assert.equal(lock(0),.57);
  assert.ok(lock(15)>lock(28)&&lock(28)>lock(55)&&lock(55)<.025);
  assert.ok(steeringLock(28,2.7,.57,.65)<lock(28));
  let wheel=0;
  for(let i=0;i<180;i++){const next=steeringRack(wheel,.1,28,1/120);assert.ok(next>=wheel&&next<=.1);wheel=next;}
  for(let i=0;i<180;i++){wheel=steeringRack(wheel,0,28,1/120);assert.ok(wheel>=0);}
  assert.equal(wheel,0);
  assert.ok(impactSeverity(2)<.1&&impactSeverity(18)>.72);
});

import {paneFor,paneHit} from "../src/citydrive/Windshield.ts";
test("cockpit glass lies in chassis space and leaves the instrument panel and side views uncoated",()=>{
  const p=paneFor("bmw-m2"),eye=[-.372,.45,.24];
  const hit=paneHit(p,eye,[0,0,-1]);
  assert.ok(hit&&hit.u>.1&&hit.u<.5&&hit.v>.25&&hit.v<.75&&hit.t>.3);
  assert.equal(paneHit(p,eye,[0,-1,-.4]),null);
  assert.equal(paneHit(p,eye,[2,0,-.1]),null);
  assert.equal(paneHit(p,eye,[0,0,1]),null);
  for(const car of cars){const glass=paneFor(car);assert.ok(glass.topY>glass.bottomY&&glass.topZ>glass.bottomZ&&glass.topHalf<glass.bottomHalf);}
});

import {frontGlassGeometry,frontGlassMaterial} from "../src/citydrive/FrontGlass.ts";
import * as GlassThree from "three";
test("physical windshield intercepts driver and dash sight lines at both seat limits",()=>{
  const eyes={
    ...Object.fromEntries(Object.entries(ownCabins).map(([car,{eye:[x,y,z]}])=>[car,[x,y-.72,z]])),
    porsche:[-.34,.392,.235],"bmw-e30":[-.34,.392,.235],amg:[-.35,.425,.155]
  };
  const material=frontGlassMaterial();
  assert.ok(material.transparent&&material.depthTest&&!material.depthWrite);
  for(const car of cars){
    const mesh=new GlassThree.Mesh(frontGlassGeometry(car),material);
    assert.ok(eyes[car][0]<0,car);
    const positions=mesh.geometry.attributes.position;
    const mid=(positions.count-1)/2;
    assert.ok(positions.getZ(mid-20)-positions.getZ(mid)>.04,car);
    for(const seat of [-.12,.12])for(const lateral of [-.12,0,.12]){
      const [x,y,z]=eyes[car];
      for(const eye of [[x,y,z+seat],[0,y,z+.4]]){
        const ray=new GlassThree.Raycaster(new GlassThree.Vector3(...eye),new GlassThree.Vector3(lateral,0,-1).normalize());
        const result=ray.intersectObject(mesh)[0];
        assert.ok(result&&result.distance>.035,car);
        const expected=paneHit(paneFor(car),eye,ray.ray.direction.toArray());
        assert.ok(expected&&Math.abs(result.distance-expected.t)<.001,car);
      }
    }
    mesh.geometry.dispose();
  }
  material.dispose();
});

test("camera takes the short arc across ±π at 30, 60 and 120 Hz",()=>{
  const results=[30,60,120].map(hz=>{
    const swing={yaw:Math.PI-.1,rate:0};
    for(let i=0;i<hz/2;i++){
      trackHeading(swing,-Math.PI+.1,0,0,1,1/hz);
      assert.ok(swing.yaw>=-Math.PI-.1 && swing.yaw<=-Math.PI+.1);
    }
    assert.ok(Math.abs(swing.yaw+Math.PI-.1)<.02);
    return swing.yaw;
  });
  assert.ok(Math.max(...results)-Math.min(...results)<1e-9);
});

test("drift camera limits swing and settles after a slide",()=>{
  const swing={yaw:0,rate:0};
  for(let i=0;i<90;i++){
    trackHeading(swing,0,1.1,1,1,1/60);
    assert.ok(Math.abs(swing.yaw)<=.43);
  }
  assert.ok(swing.yaw>.4);
  for(let i=0;i<90;i++)trackHeading(swing,0,0,0,1,1/60);
  assert.ok(Math.abs(swing.yaw)<.001);
});

import {readFileSync} from "node:fs";
import {ownCabins,cabinFile,cabinDirection} from "../src/citydrive/CabinLayout.ts";

test("driver eyes line up with each imported steering column on the left",()=>{
  for(const [car,seat] of Object.entries(ownCabins)){
    const file=readFileSync(new URL('../public/garage/'+cabinFile(car)+'-cabin.glb',import.meta.url));
    const model=JSON.parse(file.toString('utf8',20,20+file.readUInt32LE(12)));
    const wheel=model.nodes.find(n=>n.name==="steer");
    const x=wheel.translation[0]*cabinDirection(car)+(seat.shift?.[0]??0);
    assert.ok(x<0&&Math.abs(x-seat.eye[0])<.04,car);
  }
});

import {airLoads} from "../src/citydrive/Aerodynamics.ts";
import {carMass} from "../src/citydrive/physics.ts";

test("aerodynamic drag opposes travel, scales quadratically and vanishes at rest",()=>{
  for(const car of cars){
    const load=(f,l=0)=>airLoads(car,carMass[car],f,l);
    assert.deepEqual(load(0),{drag:0,cross:0,front:0,rear:0});
    assert.ok(load(25).drag>0 && load(25).drag<1,car);
    assert.equal(load(50).drag,4*load(25).drag);
    assert.equal(load(-50).drag,-load(50).drag);
    assert.equal(load(-50).rear,0);
  }
});

test("air resistance dissipates energy at all yaw angles without creating lateral thrust",()=>{
  for(const car of cars)for(const f of [-12,0,15,45,80])for(const l of [-20,-2,0,2,20]){
    const a=airLoads(car,carMass[car],f,l);
    assert.ok(a.drag*f+a.cross*l>=0,car);
    assert.ok(a.front>=0 && a.rear>=0 && a.front+a.rear<1.5,car);
    assert.equal(a.cross,-airLoads(car,carMass[car],f,-l).cross);
  }
});

test("sports car aero loses load in a slide and trucks coast with more drag",()=>{
  const at=(car,l=0)=>airLoads(car,carMass[car],55,l);
  assert.ok(at("huracan").rear>at("huracan",15).rear);
  assert.ok(at("huracan").rear>at("huracan").front);
  assert.ok(at("raptor").drag>at("porsche").drag);
  assert.ok(at("defender").drag>at("mercedes-e").drag);
});

test("wet braking extends stopping distance for the whole fleet",()=>{
  for(const car of cars){
    const stop=wet=>{
      const {d,go}=road(car,100);d.wetness=wet;
      let distance=0;
      for(let i=0;i<900&&d.speed>1;i++){distance+=d.speed/432;go(1/120,{gas:-1})}
      assert.ok(d.speed<=1,car);
      return distance;
    };
    assert.ok(stop(1)>stop(0),car);
  }
});

import {smoothPaintSeams,automotivePaint,setPaint} from "../src/citydrive/VehicleFinish.ts";

test("clearcoat preserves pigment differences and highlights on solid and metallic finishes",()=>{
  const paint=automotivePaint(new GlassThree.MeshStandardMaterial());
  setPaint(paint,"#ffffff",.56);
  const solid=paint.metalness;
  setPaint(paint,"#253654",.56);
  assert.ok(paint.metalness>solid && paint.clearcoat===1);
  assert.ok(paint.clearcoatRoughness<.04 && paint.envMapIntensity>1.6);
  paint.dispose();
});

test("paint joins shallow seams but keeps creases, positions and rig indices",()=>{
  const g=new GlassThree.BufferGeometry();
  g.setAttribute("position",new GlassThree.Float32BufferAttribute([0,0,0,0,0,0,0,0,0],3));
  g.setAttribute("normal",new GlassThree.Float32BufferAttribute([0,0,1,.1,0,.995,0,1,0],3));
  g.setIndex([0,1,2]);
  smoothPaintSeams(g);
  const n=g.attributes.normal;
  assert.equal(n.getX(0),n.getX(1));assert.ok(n.getX(1)>.04);
  assert.equal(n.getY(2),1);
  assert.deepEqual([...g.index.array],[0,1,2]);
  assert.ok(g.attributes.position.array.every(v=>v===0));
});

import {DriveButtons,steeringInput} from "../src/citydrive/Steering.ts";
import {bendPreview} from "../src/citydrive/CameraSpring.ts";

test("the latest steering key wins across overlaps, key repeats and mixed controls",()=>{
  for(const [left,right] of [["KeyA","KeyD"],["ArrowLeft","ArrowRight"],["KeyA","ArrowRight"]]){
    const keys=new DriveButtons();
    keys.add(left);keys.add(right);keys.add(left);
    assert.equal(keys.steering(true),-1);
    keys.delete(right);assert.equal(keys.steering(true),1);
    keys.add(right,17);keys.delete(17);
    assert.equal(keys.steering(true),1);
    keys.clear();assert.equal(keys.steering(true),0);
  }
});

test("a brief steering tap survives a frame without physics but never repeats after blur",()=>{
  const keys=new DriveButtons();
  keys.add("KeyA","KeyA",0);keys.delete("KeyA");
  assert.equal(keys.steering(false,10),1);
  assert.equal(keys.steering(true,40),1);
  assert.equal(keys.steering(true,50),0);
  keys.add("KeyD","KeyD",70);keys.delete("KeyD");
  assert.equal(keys.steering(true,220),0);
  keys.add("KeyA");keys.clear();assert.equal(keys.steering(true),0);
});

test("keyboard overrides connected wheels and stick drift, analog control resumes on release",()=>{
  assert.deepEqual(steeringInput(1,0,-.1,0),{turn:1,direct:false});
  assert.equal(steeringInput(-1,.45,.12,.2).turn,-1);
  assert.deepEqual(steeringInput(0,.45,.12,.2),{turn:.45,direct:true});
  assert.equal(steeringInput(0,0,-.2,.1).turn,-.2);
  assert.equal(steeringInput(0,undefined,0,.1).turn,.1);
});

test("all cars respond to keyboard sensitivity, reverse direction and recover at motorway speed",()=>{
  for(const car of cars){
    const press=steeringSensitivity=>road(car,25).go(.1,{turn:1,steeringSensitivity}).steer;
    assert.ok(press(1)>press(.65)&&press(.65)>press(.2),car);
    for(const kmh of [40,100,160,200]){
      const {d,go}=road(car,kmh);
      go(.3,{turn:1,steeringSensitivity:.65});
      assert.ok(d.yawRate>.12,car+" turns at "+kmh);
      go(.25,{turn:-1,steeringSensitivity:.65});
      assert.ok(d.yawRate<0&&d.steer<0,car+" countersteers at "+kmh);
      go(.75,{});
      assert.ok(Math.abs(d.steer)<.001&&Math.abs(d.yawRate)<.01,car+" settles at "+kmh);
    }
  }
});

test("camera leads into bends but ignores opposite lock during a slide",()=>{
  assert.equal(bendPreview(.5,1,0,2.7,0),0);
  assert.ok(bendPreview(.2,0,55,2.7,0)>0);
  assert.ok(bendPreview(-.5,.4,75,2.7,1)>0);
  assert.ok(Math.abs(bendPreview(.5,2,180,2.7,0))<=.16);
});

test("keyboard steering and countersteering agree at 20, 30, 60 and 120 fps",()=>{
  for(const car of cars){
    const results=[20,30,60,120].map(fps=>{
      const {d}=road(car,95);
      const sample=[];
      for(const turn of [1,-1,0]){
        for(let n=0;n<fps*.3;n++)
          d.step({...idle,gas:.35,steeringSensitivity:.65,turn},car,1/fps);
        sample.push(d.steer,d.yawRate);
      }
      return sample;
    });
    for(const row of results)row.forEach((v,i)=>assert.ok(Math.abs(v-results[0][i])<.001,car+" sample "+i));
  }
});

test("a short keyboard correction stays below 35 cm at 100 km/h at default sensitivity",()=>{
  for(const car of cars)for(const turn of [-1,1]){
    const d=new Drive("highway");d.closedCourse=true;d.speed=100;d.vz=-100/3.6;
    const x=d.x;
    for(let i=0;i<70;i++)d.step({...idle,turn:i<10?turn:0,steeringSensitivity:.65},car,1/120);
    const correction=(x-d.x)*turn;
    assert.ok(correction>.1&&correction<.35,car+" "+correction);
  }
});
