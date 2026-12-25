import {handling} from "../src/citydrive/Handling.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  Drive,
  MAX_SPEED_KMH,
  benchParts,
  buildings,
  cityBounds,
  cityJunctions,
  isPark,
  slope,
  worldGates,gatePair,gatewayAt,gatewayEntry,worldRoute,valleySpur,scenicLength,scenicCenter,scenicPath,snowLength, snowX, snowY, snowWidth, trafficCount, crossesDunesFinish, duneX, duneY, exitAt,passClear,passX,passY,passLength,passWidth,
  trafficPose,
  green,
  signalPhase,
  corridorBridgeCenter,
  elevation,
  groundHeight,
  frontWheelAngle,
  indexScenery,
  parkLinks,
  linkCenter,
  tireContactHeight,
  chassisContact,
  cars,
  roadSurface,
  sidewalkHeight,
} from "../src/citydrive/physics.ts";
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
  let data = '{"quality":"bad","temp":100,"neonColor":"broken"}';
  globalThis.sessionStorage = {
    getItem: () => data,
    setItem: (_, v) => (data = v),
  };
  const settings = restore(true);
  assert.equal(settings.quality, "low");
  assert.equal(settings.temp, 21);
  assert.equal(settings.neonColor, "blue");
  data = '{"car":"removed-model"}';
  assert.equal(restore(false).car, "porsche");
  data = '{"car":"toyota-fortuner"}';
  assert.equal(restore(false).car, "porsche");
  assert.deepEqual(cars, ["porsche", "bmw-e30", "amg", "bmw-x5m", "defender", "huracan", "audi-r8", "bmw-m2", "mercedes-e", "huracan-lp", "bmw-m4", "evo-ix", "raptor", "challenger", "mustang"]);
  data = '{"car":"amg"}';
  assert.equal(restore(false).car, "amg");
  settings.temp = 24;
  settings.neonColor = "rgb";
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
test("parked spawn, unobstructed exit and map-aware reset", () => {
  const d = new Drive();
  assert.deepEqual([d.x, d.z], [-24, 29]);
  for (let i = 0; i < 180; i++) d.step(input, "porsche", 1 / 60);
  assert.ok(d.z < 7 && d.speed > 45 && d.impact === 0);
  d.reset("country");
  assert.deepEqual([d.x, d.z], [0, 0]);
  d.reset("city");
  assert.deepEqual([d.x, d.z, d.previousX, d.previousZ], [-24, 29, -24, 29]);
});
import { starterSamples } from "../src/citydrive/starter.ts";
test("starter has a distinct crank, ignition flare and smooth fade without clipping", () => {
  const data = starterSamples(48000);
  const rms = (start, end) =>
    Math.sqrt(
      data.slice(48000 * start, 48000 * end).reduce((s, x) => s + x * x, 0) /
        (48000 * (end - start)),
    );
  assert.ok(data.every((v) => Number.isFinite(v) && Math.abs(v) < 1));
  assert.ok(rms(0.1, 0.6) > 0.02 && rms(0.75, 0.95) > rms(0.1, 0.6));
  assert.ok(rms(2.15, 2.2) < 0.005);
});
test("expanded city grades meet intersections and parking at level surfaces", () => {
  assert.equal(new Set(buildings.map((b) => [b.x, b.z].join())).size, 144);
  for (let i = -4; i <= 8; i++) assert.equal(slope(i * 48), 0);
  assert.equal(elevation(29), 0);
  assert.ok(elevation(-96) > elevation(-192) && elevation(-96) > elevation(0));
  for (let z = -195; z <= 391; z++) assert.ok(Math.abs(slope(z)) <= 0.201);
});
test("city gateways require the correct approach", () => {
  assert.equal(exitAt("city", 286, 1), "highway");
  assert.equal(exitAt("city", -286, -1), "country");
  assert.equal(exitAt("city", 286, -46), undefined);
  assert.equal(exitAt("highway", 0, -183), "city");
  assert.equal(exitAt("country", 0, -183), "city");
});

test("concrete curbs support all four tires and affect available traction", () => {
  assert.equal(roadSurface("city", 7.2, 24), "concrete");
  assert.equal(roadSurface("city", 6.8, 24), "asphalt");
  assert.equal(groundHeight("city", 8, 24), elevation(24) + sidewalkHeight);
  assert.equal(groundHeight("city", 6, 24), elevation(24));
  assert.equal(
    tireContactHeight("city", 6.96, 24, 0),
    groundHeight("city", 7.1, 24),
  );
  const pose = { height: 0, pitch: 0, roll: 0 };
  chassisContact("city", 7, 24, 0, "porsche", pose);
  assert.ok(pose.roll > 0.08, "the right tires climb before the left tires");
  assert.ok(pose.height > 0 && pose.height < sidewalkHeight);

  const onRoad = new Drive("city"),
    onConcrete = new Drive("city");
  Object.assign(onRoad, { x: 0, z: 24 });
  Object.assign(onConcrete, { x: 8, z: 24 });
  for (let i = 0; i < 60; i++) {
    onRoad.step(input, "porsche", 1 / 120);
    onConcrete.step(input, "porsche", 1 / 120);
  }
  assert.ok(onRoad.speed > onConcrete.speed);
});

test("street and park bench feet sit on the terrain under the supports", () => {
  for (const block of buildings) {
    const { seat, back, feet } = benchParts(block.x + 12, block.z - 14);
    for (const foot of feet) {
      for (const edge of [-1, 1]) {
        const ground = groundHeight(
          "city",
          foot.x,
          foot.z + (edge * foot.depth) / 2,
        );
        assert.ok(
          foot.y - foot.height / 2 <= ground,
          "foot must reach the paving",
        );
        assert.ok(
          foot.y + foot.height / 2 > ground,
          "foot must extend above the paving",
        );
      }
      assert.ok(
        Math.abs(foot.y + foot.height / 2 - (seat.y - seat.height / 2)) < 1e-12,
      );
    }
    assert.ok(back.y - back.height / 2 <= seat.y + seat.height / 2);
  }
});

test("cockpit steering uses the original five-to-one visual ratio and recenters", () => {
  for (const [car, roadLock] of [
    ["porsche", 0.59],
    ["bmw-e30", 0.55],
    ["amg", 0.55],
  ]) {
    const d = new Drive();
    const hold = (turn) => {
      for (let i = 0; i < 240; i++)
        d.step({ ...input, gas: 0, turn }, car, 1 / 120);
    };
    for (const side of [-1, 1]) {
      hold(side);
      assert.ok(Math.abs(d.renderSteeringWheel - side * roadLock * 5) < 1e-6);
      assert.ok(Math.abs(d.steer - side * roadLock) < 1e-6);
    }
    hold(0);
    assert.ok(Math.abs(d.renderSteeringWheel) < 1e-6);
  }
});

test("the inner tire steers further while the outer tire rolls further", () => {
  const left = -0.78;
  const right = 0.78;
  assert.ok(frontWheelAngle(0.45, 2.46, left) > frontWheelAngle(0.45, 2.46, right));
  assert.ok(frontWheelAngle(-0.45, 2.46, left) > frontWheelAngle(-0.45, 2.46, right));
  const drive = new Drive("highway");
  drive.vz = -8;
  for (let i = 0; i < 25; i++) drive.step({ ...input, turn: 1 }, "porsche", 1 / 120);
  assert.ok(drive.wheelTravel(right) > drive.wheelTravel(left));
  const reverse = new Drive("highway");
  for (let i = 0; i < 30; i++) reverse.step({ ...input, gas: -1 }, "porsche", 1 / 120);
  assert.ok(reverse.wheelTravel(left) < 0);
});

test("rain reduces grip and trees stop the vehicle near park routes", () => {
  const dry = new Drive("highway");
  const wet = new Drive("highway");
  wet.wetness = 1;
  dry.vz = wet.vz = -22;
  for (let i = 0; i < 20; i++) {
    dry.step({ ...input, gas: 0, turn: 1 }, "porsche", 1 / 120);
    wet.step({ ...input, gas: 0, turn: 1 }, "porsche", 1 / 120);
  }
  assert.ok(dry.yawRate > wet.yawRate);

  const drive = new Drive("city");
  const xyz = { x: 4, z: 14 };
  Object.assign(drive, { x: xyz.x, z: 18, vz: -12 });
  drive.scenery = indexScenery([{ ...xyz, halfX: 0.19, halfZ: 0.19 }]);
  let impact = 0;
  for (let i = 0; i < 45; i++) {
    drive.step(input, "porsche", 1 / 120);
    impact = Math.max(impact, drive.impact);
  }
  assert.ok(drive.z >= 16.4 && impact > 0.4);
  for (const link of parkLinks) {
    const z = linkCenter(60, link);
    assert.ok(Math.abs(z - link.z) > 5);
    assert.equal(roadSurface("city", 60, z), "asphalt");
  }
});

test("surface grip limits fast cornering and a released handbrake restores grip", () => {
  const held = { gas: 0, turn: 1, drift: false, boost: false };
  const build = (x, z) => {
    const driver = new Drive("city");
    return Object.assign(driver, { x, z, vx: 0, vz: -25 });
  };
  const asphalt = build(0, 0);
  const grass = build(-30, -20);
  for (let i = 0; i < 27; i++) {
    asphalt.step(held, "porsche", 1 / 120);
    grass.step(held, "porsche", 1 / 120);
  }
  assert.ok(asphalt.yawRate > grass.yawRate * 1.2);
  assert.ok((asphalt.yawRate * asphalt.speed) / 3.6 < 19.3);

  const drifting = build(0, 10);
  for (let i = 0; i < 36; i++)
    drifting.step({ ...held, drift: true }, "porsche", 1 / 120);
  assert.ok(drifting.tireSlip > 0.25);
  assert.ok(drifting.score > 0);
  for (let i = 0; i < 98; i++)
    drifting.step({ ...held, turn: 0 }, "porsche", 1 / 120);
  assert.ok(drifting.tireSlip < 0.08);
});

test("signal lenses show amber before the matching traffic phase closes", () => {
  assert.equal(signalPhase(5.9, true), 2);
  assert.equal(signalPhase(6.5, true), 1);
  assert.equal(signalPhase(7.1, false), 0);
  assert.equal(signalPhase(7.1, true), 0);
  assert.equal(signalPhase(8.1, false), 2);
});

test("city bridge piers stop a vehicle while the roadway under the span stays open", () => {
  const vehicle = new Drive("city");
  vehicle.x = 9.6;
  vehicle.z = corridorBridgeCenter + 2;
  vehicle.vz = -10;
  for (let i = 0; i < 12; i++) vehicle.step(input, "bmw-e30", 1 / 120);
  assert.ok(vehicle.z > corridorBridgeCenter + 1.8);
  assert.ok(vehicle.impact > 0.2);
  const lane = new Drive("city");
  lane.x = 1;
  lane.z = corridorBridgeCenter + 2;
  lane.vz = -18;
  for (let i = 0; i < 25; i++) lane.step(input, "amg", 1 / 120);
  assert.ok(lane.z < corridorBridgeCenter);
});

test("tree collisions separate the car and register an impact", () => {
  const vehicle = new Drive("city");
  Object.assign(vehicle, { x: -34, z: -31, vz: -10 });
  vehicle.scenery = indexScenery([{ x: -34, z: -34, halfX: 0.18, halfZ: 0.18 }]);
  for (let i = 0; i < 12; i++)
    vehicle.step({ ...input, gas: 0 }, "porsche", 1 / 120);
  assert.ok(vehicle.impact > 0);
  assert.ok(vehicle.vz > 0);
  assert.ok(vehicle.z > -32);
});

test("garage exports keep four measured wheel assemblies and preserve the chassis geometry", () => {
  const glb = (path) => {
    const b = readFileSync(path);
    return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)));
  };
  const faces = (scene) =>
    scene.meshes.reduce(
      (sum, mesh) =>
        sum +
        mesh.primitives.reduce(
          (n, part) => n + scene.accessors[part.indices].count / 3,
          0,
        ),
      0,
    );
  for (const car of ["bmw-e30"]) {
    const assembled = glb(`public/garage/${car}.glb`);
    const source = glb(`public/traffic-variants/${car}.glb`);
    assert.equal(faces(assembled), faces(source));
    for (let i = 0; i < 4; i++) {
      const axle = assembled.nodes.find((node) => node.name === "axle_" + i);
      assert.ok(axle.extras.radius >= 0.28 && axle.extras.radius <= 0.39);
      const roll = assembled.nodes[axle.children[0]];
      assert.equal(roll.name, "spin_" + i);
      assert.equal(Math.sign(axle.translation[2]), i < 2 ? -1 : 1);
    }
  }
});

test("the handbrake holds at rest, slows a moving car, and releases", () => {
  const parked = new Drive("highway");
  for (let i = 0; i < 120; i++)
    parked.step({ ...input, drift: true }, "bmw-e30", 1 / 120);
  assert.equal(parked.speed, 0);
  assert.equal(parked.braking, true);
  for (let i = 0; i < 120; i++) parked.step(input, "bmw-e30", 1 / 120);
  assert.ok(parked.speed > 10);
  assert.equal(parked.braking, false);

  const moving = new Drive("highway");
  moving.vz = -20;
  for (let i = 0; i < 120; i++)
    moving.step({ ...input, gas: 0, drift: true }, "bmw-e30", 1 / 120);
  assert.ok(moving.speed < 60);
});

test("speed is capped at the 250 km/h instrument limit", () => {
  const vehicle = new Drive("highway");
  vehicle.vz = -100;
  vehicle.step(input, "amg", 1 / 120);
  assert.ok(vehicle.speed <= MAX_SPEED_KMH);
  assert.ok(vehicle.speed > 240);
});

test("the southern district connects to the existing street grid and terrain", () => {
  assert.equal(cityBounds.south, 384);
  assert.ok(
    cityJunctions.some(({ x, z }) => x === 48 && z === cityBounds.south),
  );
  assert.equal(buildings.filter(({ z }) => z > 288).length, 24);
  assert.equal(
    buildings.filter((block) => block.z > 288 && isPark(block)).length,
    1,
  );
  assert.equal(roadSurface("city", 48, 360), "asphalt");
  assert.equal(roadSurface("city", 65, 360), "grass");
  assert.equal(roadSurface("city", 24, 360), "concrete");
  assert.ok(Math.abs(slope(cityBounds.south)) < 0.03);
  const sim = new Drive("city");
  Object.assign(sim, { x: 1, z: 285, yaw: Math.PI, vz: 12 });
  for (let i = 0; i < 90; i++) sim.step(input, "porsche", 1 / 120);
  assert.ok(sim.z > 293);
});
test("traffic brakes behind a parked player and proceeds after the lane clears", () => {
  const d = new Drive("highway");
  d.x = 2.65; d.z = -163;
  const idle = {...input,gas:0};
  for(let i=0;i<960;i++) d.step(idle,"porsche",1/120);
  const npc = d.traffic[0];
  // Vehicles differ in length, so measure the space left between the bumpers.
  const room = -163 - 2.25 - fleetOf("highway",0).halfLength - npc.z;
  assert.ok(room > .8 && room < 2.6 && npc.vz < .1);
  assert.equal(d.z,-163);
  assert.equal(d.yaw,0);
  assert.equal(d.speed,0);
  assert.equal(d.crashed,false);
  d.x = -1;
  for(let i=0;i<240;i++) d.step(idle,"porsche",1/120);
  assert.ok(npc.z > -163);
});
test("hard impact disables driving until reset", () => {
  const d = new Drive("country");
  d.z = -190.95; d.vz = -21;
  d.step(input,"porsche",1/60);
  assert.ok(d.crashed);
  assert.ok(d.vz>0 && d.speed>0 && d.speed<20);
  for(let i=0;i<60;i++) d.step(input,"porsche",1/60);
  assert.ok(d.z>-191 && d.z<-188);
  assert.equal(d.speed,0);
  d.reset();
  assert.equal(d.crashed,false);
  d.step(input,"porsche",1/60);
  assert.ok(d.speed>0);
});
import {circuit,valleyHeight,valleyOffset,valleyPoint,valleyRoute,valleyStops} from "../src/citydrive/physics.ts";

test("Ember Valley loop closes with continuous road grade and lane offsets",()=>{
  assert.deepEqual(valleyPoint(0),valleyPoint(circuit));
  for(let d=0;d<circuit;d+=1){
    const p=valleyPoint(d), q=valleyPoint(d+1), lane=valleyPoint(d,2.4);
    assert.ok(Math.abs(valleyOffset(p.x,p.z))<1e-6);
    assert.ok(Math.abs(valleyOffset(lane.x,lane.z)-2.4)<1e-6);
    assert.ok(Math.hypot(p.x-q.x,p.z-q.z)<1.2);
    assert.ok(Math.abs(valleyHeight(p.z)-valleyHeight(q.z))<.1);
    assert.equal(roadSurface("valley",p.x,p.z),"asphalt");
    assert.equal(exitAt("valley",p.x,p.z),undefined);
  }
});
test("Valley traffic remains on the road across the joins",()=>{
  const out={x:0,z:0,yaw:0,vx:0,vz:0};
  for(let i=0;i<6;i++)for(let t=0;t<340;t+=.5){
    trafficPose("valley",i,t,out);
    assert.ok(Math.abs(Math.abs(valleyOffset(out.x,out.z))-2.4)<1e-6);
    assert.ok(Number.isFinite(out.yaw));
  }
});
test("route across valley follows the loop and does not cut through hills",()=>{
  const route=valleyRoute(valleyStops[0],valleyStops[2]);
  assert.ok(route.length>170);
  for(const p of route)assert.ok(Math.abs(valleyOffset(p.x,p.z))<.1);
});
test("valley guardrails constrain the car and reset restores the bridge approach",()=>{
  const d=new Drive("valley");
  d.x=5;d.vx=24;
  d.step(input,"porsche",1/60);
  assert.ok(d.x<=5.01 && d.crashed);
  d.reset();
  assert.equal(d.z,173);
  assert.ok(!d.crashed);
  for(let i=0;i<600;i++)d.step(input,"porsche",1/60);
  assert.ok(d.z<0 && d.speed>100 && !d.crashed);
});

test("Alpine Pass connects the north city road and Frost Summit with a continuous grade",()=>{
 assert.equal(exitAt("city",2,-190),"alpine");
 assert.equal(exitAt("alpine",passX(31),31),"city");
 assert.equal(exitAt("alpine",passX(-passLength),-passLength),"snow");
 assert.equal(exitAt("valley",40,220),"highway");
 let length=0,turns=0,crests=0;
 for(let z=-passLength;z<0;z++){
   const dx=passX(z+1)-passX(z),dy=passY(z+1)-passY(z);
   length+=Math.hypot(dx,dy,1);
   if(dx*(passX(z)-passX(z-1))<0)turns++;
   if(dy*(passY(z)-passY(z-1))<0)crests++;
   assert.ok(Math.abs(dy)<.19);
   for(const side of [-1,1]){
     assert.equal(passClear(passX(z)+side*5*passWidth(z),z,1),false);
     assert.equal(passClear(passX(z)+side*(6*passWidth(z)+4),z,5),false);
   }
   assert.equal(roadSurface("alpine",passX(z)+2.4*passWidth(z),z),"asphalt");
 }
 assert.ok(length>32000&&turns>100&&crests>50);
});

test("AMG coupe includes four independently animated wheels and lighting materials",()=>{
 const b=readFileSync(new URL("../public/garage/amg.glb",import.meta.url));
 const model=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)));
 for(let i=0;i<4;i++)assert.ok(model.nodes.some(n=>n.name==="wheel_"+i));
 for(const name of ["Front_headlights","Rear_headlights","Body"])assert.ok(model.materials.some(m=>m.name===name));
});

test("short highway corrections remain precise and return to center",()=>{
  for(const car of cars){
    for(const side of [-1,1]){
      const d=new Drive("highway");
      d.vz=-100/3.6;
      const step=turn=>d.step({...input,gas:0,turn},car,1/120);
      for(let i=0;i<10;i++)step(side);
      assert.ok(d.steer*side>0 && Math.abs(d.steer)<.05);
      for(let i=0;i<60;i++)step(0);
      assert.ok(-d.x*side>.04 && Math.abs(d.x)<.35);
      assert.ok(Math.abs(d.steer)<.0001 && Math.abs(d.yawRate)<.001);
    }
  }
});

test("a sustained turn builds grip and countersteering changes direction promptly",()=>{
  for(const car of cars){
    const d=new Drive("highway");
    d.vz=-18;
    const step=turn=>d.step({...input,gas:0,turn},car,1/120);
    for(let i=0;i<48;i++)step(1);
    assert.ok(d.yawRate>.45);
    for(let i=0;i<30;i++)step(-1);
    assert.ok(d.yawRate<0 && d.renderSteeringWheel<0);
  }
});

test("oblique guardrail impact rebounds and slides without steering or throttle",()=>{
 const a=new Drive("valley"),b=new Drive("valley");
 for(const d of [a,b]){
   Object.assign(d,{x:4.98,vx:22,vz:-17});
   d.step(input,"amg",1/60);
   assert.ok(d.crashed && d.vx<0 && d.vz<0 && d.speed>10);
 }
 for(let i=0;i<240;i++){
   a.step({...input,turn:1},"amg",1/60);
   b.step({...input,gas:0},"amg",1/60);
 }
 assert.equal(a.z,b.z);assert.ok(a.z<172 && a.speed===0);
 assert.ok(a.crashAge>3 && a.yaw!==0);
 a.reset();assert.equal(a.crashAge,0);
});
test("head-on prop collision dissipates energy while simulation continues",()=>{
 const d=new Drive("city");
 Object.assign(d,{x:-34,z:-31,vz:-22});
 d.scenery=indexScenery([{x:-34,z:-34,halfX:.18,halfZ:.18}]);
 for(let i=0;i<7;i++)d.step(input,"porsche",1/120);
 assert.ok(d.crashed && d.vz>0 && d.speed<20);
 const z=d.z;
 for(let i=0;i<120;i++)d.step(input,"porsche",1/120);
 assert.ok(d.z>z && d.speed===0);
});

test("Sand Dunes connects the city to Frost Summit and keeps traffic on pavement", () => {
  assert.equal(exitAt("city",0,cityBounds.south-1),"dunes");
  assert.equal(exitAt("dunes",duneX(-12000),-12000),"snow");
  assert.equal(exitAt("dunes",0,29),"city");
  for(let z=0;z>=-12000;z-=25){
    assert.equal(groundHeight("dunes",duneX(z),z),duneY(z));
    assert.equal(roadSurface("dunes",duneX(z),z),"asphalt");
  }
  for(let i=0;i<6;i++){
    const p={};
    trafficPose("dunes",i,45,p);
    assert.equal(roadSurface("dunes",p.x,p.z),"asphalt");
  }
});

test("Alpine grades include sustained climbs and descents with opposing gravity",()=>{
  let up=0,down=0;
  for(let z=0;z>-passLength;z--){
    const rise=passY(z-1)-passY(z);
    if(rise>.10)up++;
    if(rise<-.10)down++;
  }
  assert.ok(up>9000 && down>5000);
  for(const car of cars){
    const coast=(yaw)=>{
      const d=new Drive("alpine");
      Object.assign(d,{yaw,vz:-Math.cos(yaw)*14});
      d.step({...input,gas:0},car,1/120);
      return Math.abs(d.vz);
    };
    assert.ok(coast(0)<coast(Math.PI));
  }
});

test("instruments follow ignition, load, braking and individual fuel tanks",()=>{
  const d=new Drive("dunes");
  const advance=(gas,powered=true,car="amg")=>{
    for(let i=0;i<60;i++)d.step({...input,gas,powered},car,1/120);
  };
  advance(0,false);
  assert.equal(d.rpm,0);assert.equal(d.fuel,1);
  advance(0);assert.ok(d.rpm>820 && d.rpm<851);
  advance(1);advance(1);
  const rpm=d.rpm;
  assert.ok(rpm>1300);
  advance(-1);assert.ok(d.braking && d.rpm<rpm);
  const left=d.fuel;
  assert.ok(left<1);
  d.reset("country");advance(0,false,"porsche");assert.equal(d.fuel,1);
  advance(0,false);assert.equal(d.fuel,left);assert.equal(d.rpm,0);
  d.refuel("amg");assert.equal(d.fuel,1);
});

import {fleetOf} from "../src/citydrive/Fleet.ts";
import {youtubeLink} from "../src/citydrive/youtube.ts";
test("YouTube links only embed validated videos and playlists",()=>{
  for(const url of ["https://youtu.be/M7lc1UVf-VE","https://music.youtube.com/watch?v=M7lc1UVf-VE","https://www.youtube.com/shorts/M7lc1UVf-VE"])
    assert.equal(youtubeLink(url).src,"https://www.youtube-nocookie.com/embed/M7lc1UVf-VE?playsinline=1");
  assert.match(youtubeLink("https://youtube.com/playlist?list=PL1234567890").src,/videoseries/);
  assert.equal(youtubeLink("https://youtube.com.example.org/watch?v=M7lc1UVf-VE"),undefined);
  assert.equal(youtubeLink("https://youtu.be/invalid"),undefined);
});

test("Frost Summit provides thirty kilometres of clear, graded roads between sand and alpine",()=>{
  assert.equal(exitAt("snow",0,29),"dunes");
  assert.equal(exitAt("snow",snowX(-snowLength),-snowLength),"alpine");
  let uphill=0,downhill=0,length=0;
  for(let z=0;z>-snowLength;z--){
    const rise=snowY(z-1)-snowY(z);
    if(rise>.06)uphill++;
    if(rise<-.06)downhill++;
    length+=Math.hypot(snowX(z-1)-snowX(z),rise,1);
    assert.equal(roadSurface("snow",snowX(z)+2.4*snowWidth(z),z),"asphalt");
  }
  assert.ok(length>=30000&&uphill>4000&&downhill>4000);
  assert.equal(groundHeight("snow",snowX(-1000),-1000),snowY(-1000));
  for(let i=0;i<trafficCount("snow");i++){
    const pose={};trafficPose("snow",i,180,pose);
    assert.equal(roadSurface("snow",pose.x,pose.z),"asphalt");
  }
});

test("sprint finish requires crossing the finish lane in the forward direction",()=>{
  const line=-1200;
  assert.ok(crossesDunesFinish(line+3,duneX(line-2),line-2,line));
  assert.equal(crossesDunesFinish(line-3,duneX(line+2),line+2,line),false);
  assert.equal(crossesDunesFinish(line-2,duneX(line-4),line-4,line),false);
  assert.equal(crossesDunesFinish(line+3,duneX(line-2)+30,line-2,line),false);
});

test("multiplayer guest follows the host's independent traffic phases",()=>{
  const host=new Drive("dunes"),guest=new Drive("dunes");
  for(let i=0;i<120;i++)host.step({...input,gas:0},"amg",1/120);
  guest.trafficSync={map:"dunes",phases:host.traffic.slice(0,trafficCount("dunes")).flatMap(t=>[t.time,t.rate])};
  guest.step({...input,gas:0},"amg",1/120);
  for(let i=0;i<trafficCount("dunes");i++){
    assert.ok(Math.hypot(host.traffic[i].x-guest.traffic[i].x,host.traffic[i].z-guest.traffic[i].z)<.4);
  }
});

test("friends spawning at identical coordinates separate without bouncing or damage",()=>{
  const host=new Drive("dunes"),guest=new Drive("dunes");
  for(const [driver,side] of [[host,1],[guest,-1]]){
    driver.x=2.4;driver.z=0;driver.yaw=0;
    driver.friendContact={x:2.4,z:0,yaw:0,car:"bmw-e30",side};
    driver.step({...input,gas:0},"bmw-e30",1/120);
    assert.equal(driver.yaw,0);
    assert.equal(driver.crashed,false);
    assert.equal(driver.impact,0);
  }
  assert.ok(host.x>2.4&&guest.x<2.4);
  assert.ok(host.x-guest.x>2);
});

test("friendly car stops inward motion without reversing or spinning the player",()=>{
  const driver=new Drive("dunes");
  driver.closedCourse=true;
  driver.x=2.4;driver.z=-9.8;driver.yaw=0;driver.vz=-12;
  driver.friendContact={x:2.4,z:-14,yaw:0,car:"bmw-e30",side:1};
  for(let i=0;i<12;i++)driver.step({...input,gas:0},"bmw-e30",1/120);
  assert.ok(driver.z>-10.1);
  assert.ok(driver.vz<=.001&&driver.vz>=-.3);
  assert.equal(driver.yaw,0);
  assert.equal(driver.crashed,false);
});

import {signalHalfPeriod,signalPeriod,signalPhaseMs,signalLit} from "../src/citydrive/TurnSignal.ts";
test("multiplayer indicators preserve the same side and advance across blink boundaries",()=>{
  assert.equal(signalLit(true,false,signalHalfPeriod-1),true);
  assert.equal(signalLit(true,false,signalHalfPeriod),false);
  assert.equal(signalLit(false,true,signalPeriod),true);
  assert.equal(signalLit(false,false,0),false);
  const received=signalHalfPeriod-15;
  assert.equal(signalLit(false,true,received+20),false);
  assert.equal(signalPhaseMs(signalPeriod+25),25);
});

import {normalizeNickname,nicknameLimit} from "../src/citydrive/Nickname.ts";
test("multiplayer nicknames are bounded and preserve valid display names",()=>{
  assert.equal(normalizeNickname("  Apex   Driver  "),"Apex Driver");
  assert.equal(normalizeNickname(""),"Driver");
  assert.equal(normalizeNickname(undefined),"Driver");
  assert.equal(normalizeNickname("a".repeat(100)).length,nicknameLimit);
  assert.equal(normalizeNickname("Apex\u0000\u202e"),"Apex");
});

test("GPS routes on all three scenic roads follow the actual road bends and finish at the selected pin",()=>{
  for(const map of ["snow","dunes","alpine"]){
    const z=-scenicLength(map)*.75;
    const points=scenicPath(map,{x:2.4,z:0},{x:scenicCenter(map,z),z});
    assert.ok(points.length>10);
    for(const p of points.slice(1))assert.ok(Math.abs(p.x-scenicCenter(map,p.z))<.0001);
    assert.equal(points.at(-1).z,z);
    const preview=scenicPath(map,{x:2.4,z:0},{x:scenicCenter(map,z),z},200);
    assert.equal(preview.at(-1).z,-200);
  }
});

test("every region gateway is paired and all seven regions can be reached by road",()=>{
  const regions=[...new Set(worldGates.map(g=>g.map))];
  assert.equal(regions.length,7);
  for(const g of worldGates){
    assert.equal(gatePair(gatePair(g)),g);
    assert.equal(gatewayAt(g.map,g.x,g.z),g);
    const entry=gatewayEntry(g,113);
    assert.equal(entry.map,gatePair(g).map);
    assert.equal(entry.speed,113);
    assert.equal(gatewayAt(entry.map,entry.x,entry.z),undefined);
    assert.equal(roadSurface(entry.map,entry.x,entry.z),"asphalt");
    for(const next of regions)if(next!==g.map)assert.ok(worldRoute(g.map,next).length>0);
  }
  assert.equal(roadSurface("valley",30,220),"asphalt");
  assert.ok(valleySpur(-470,-220));
});

test("crossing a world gateway carries speed gear fuel and wheel motion into the next region",()=>{
  const d=new Drive("dunes");
  d.speed=110;d.gear=4;d.rpm=3600;d.wheelDistance=188;
  const entry=gatewayEntry(worldGates.find(g=>g.id==="dunes-n"),d.speed);
  d.crossRegion(entry);
  assert.equal(d.map,"snow");
  assert.equal(d.speed,110);
  assert.equal(d.gear,4);
  assert.equal(d.rpm,3600);
  assert.equal(d.wheelDistance,188);
  assert.ok(Math.abs(Math.hypot(d.vx,d.vz)*3.6-110)<.001);
});

test("desert crosswinds increase lateral movement while parked cars remain still",()=>{
  const a=new Drive("dunes"),b=new Drive("dunes");
  a.closedCourse=b.closedCourse=true;
  a.vz=b.vz=-12;
  b.storm=1;b.windX=1.1;
  for(let i=0;i<120;i++){a.step({...input,gas:0},"amg",1/120);b.step({...input,gas:0},"amg",1/120)}
  assert.ok(b.x>a.x);
  const parked=new Drive("dunes");parked.storm=1;parked.windX=2;parked.closedCourse=true;
  parked.step({...input,gas:0},"amg",1/60);
  assert.equal(parked.x,2.4);
});

import {renderDpr,resolutionStep} from "../src/citydrive/GraphicsResolution.ts";
test("high graphics use native phone pixels within the framebuffer and area limits",()=>{
  assert.equal(renderDpr("high",390,844,3),3);
  assert.equal(renderDpr("high",844,390,3),3);
  assert.ok(renderDpr("high",1600,1200,3)<2);
  assert.ok(renderDpr("high",390,844,3,1024)*844<=1024.01);
  assert.equal(resolutionStep("high",3,3,3,30,0,0),3);
  assert.equal(resolutionStep("high",3,3,3,17,1,0),3);
  assert.ok(resolutionStep("high",3,3,3,17,2,0)<3);
});

import {sanitizeChat,chatLimit,sanitizeGif,gifSource,gifLabel} from "../src/citydrive/RoomMessages.ts";
test("private chat normalizes whitespace and rejects invalid or oversized text",()=>{
  assert.equal(sanitizeChat(null),"");
  assert.equal(sanitizeChat("    "),"");
  assert.equal(sanitizeChat("  Go\nnow\u0000 "), "Go now");
  assert.equal(Array.from(sanitizeChat("🚗".repeat(300))).length,chatLimit);
});

test("room chat preserves compound emoji and accepts only known reactions or direct HTTPS GIFs",()=>{
  const emoji="👩‍🚀";
  assert.equal(sanitizeChat(emoji),emoji);
  assert.equal(sanitizeGif("race"),"race");
  assert.equal(gifSource("race"),"./chat-gifs/race.gif");
  assert.equal(gifLabel("race"),"Let's race");
  assert.equal(sanitizeGif("https://example.com/reaction.GIF?x=1"),"https://example.com/reaction.GIF?x=1");
  for(const url of ["javascript:alert(1)","http://example.com/reaction.gif","https://example.com/photo.png","https://user@example.com/reaction.gif","../race.gif"]) assert.equal(sanitizeGif(url),"");
});
import {roadTunnels,tunnelAt,tunnelSection,tunnelBlend} from "../src/citydrive/physics.ts";
import {channelVolume,defaultSound} from "../src/citydrive/SoundSettings.ts";
test("tunnels follow every region road and fade acoustics at both portals",()=>{
  assert.equal(new Set(roadTunnels.map(t=>t.map)).size,7);
  for(const t of roadTunnels){
    const z=(t.start+t.end)/2,section=tunnelSection(t,z);
    assert.equal(tunnelAt(t.map,section.x,z),t);
    assert.equal(tunnelBlend(t.map,section.x,z),1);
    assert.equal(tunnelBlend(t.map,section.x+section.width+.5,z),0);
    for(const edge of [t.start,t.end]){
      const p=tunnelSection(t,edge);
      assert.equal(tunnelBlend(t.map,p.x,edge),0);
    }
    assert.ok(section.width>4&&Number.isFinite(section.y));
  }
  assert.equal(channelVolume({...defaultSound,master:50,music:60},"music"),.3);
  assert.equal(channelVolume({...defaultSound,master:0},"voice"),0);
});

import {desertStation,desertStationPoint,desertStationPump,desertStationExtent,scenicGroundSurface,scenicBankHeight,duneWidth} from "../src/citydrive/physics.ts";
test("desert fuel and parking forecourt is connected to the road and K refueling requires a stop at the pumps",()=>{
  const drive=new Drive("dunes");
  const pump=desertStationPoint(17,-6016);
  drive.setVisualMotion(pump.x,pump.z,0,0,0,0,false);
  drive.fuel=.28;
  assert.equal(desertStationPump(drive.x,drive.z),true);
  assert.equal(drive.stationFuel("bmw-e30"),"Refueled · Tank full");
  assert.equal(drive.fuel,1);
  drive.speed=15;
  assert.match(drive.stationFuel("bmw-e30"),/Park beside/);
  drive.speed=0;drive.z=0;
  assert.match(drive.stationFuel("bmw-e30"),/Find the Apex Oasis/);
  assert.ok(desertStationExtent(desertStation.z)>45);
  assert.equal(desertStationExtent(desertStation.start),5.94);
  const parked=new Drive("dunes"),lot=desertStationPoint(25,-5967);
  parked.setVisualMotion(lot.x,lot.z,0,0,0,0,false);
  for(let i=0;i<120;i++)parked.step({...input,gas:0,powered:false},"bmw-e30",1/120);
  assert.ok(Math.abs(parked.x-lot.x)<.05);
  assert.ok(!parked.crashed);
  assert.ok(Math.abs(scenicGroundSurface("dunes",lot.x,lot.z)-lot.y)<.12);
});
test("desert guardrail scrape records damage and an impact sound without requiring a total wreck",()=>{
  const drive=new Drive("dunes"),z=-60;
  drive.closedCourse=true;
  drive.setVisualMotion(duneX(z)+4.85*duneWidth(z),z,0,31,0,0,false);
  drive.vx=2;drive.vz=-8;
  for(let i=0;i<120;i++)drive.step({...input,gas:0},"bmw-e30",1/120);
  assert.ok(drive.collisionSerial>0);
  assert.ok(drive.scratches.some(v=>v>0));
  assert.ok(!drive.crashed);
});
test("head-on multiplayer contact causes impact damage without reversing either driver's velocity",()=>{
  const drive=new Drive("dunes");
  drive.closedCourse=true;
  drive.setVisualMotion(2.4,-8,0,50,0,0,false);
  drive.vz=-15;
  drive.friendContact={x:2.4,z:-12.4,yaw:Math.PI,car:"bmw-e30",side:1,speed:60};
  for(let i=0;i<8;i++)drive.step({...input,gas:0},"bmw-e30",1/120);
  assert.ok(drive.crashed);
  assert.ok(drive.collisionSerial>0);
  assert.ok(drive.vz<=.001);
  const {x,z,yaw}=drive;
  drive.repairAtCrash();
  assert.equal(drive.crashed,false);
  assert.equal(drive.x,x);assert.equal(drive.z,z);assert.equal(drive.yaw,yaw);
  assert.equal(drive.speed,0);assert.deepEqual(drive.scratches,[0,0,0,0]);
});
test("scenic terrain anchors match the rendered terrain grid samples",()=>{
  for(const map of ["dunes","alpine","snow"]){
    const z=-6000,d=17;
    const center=map==="dunes"?duneX(z):map==="alpine"?passX(z):snowX(z);
    const width=map==="dunes"?duneWidth(z):map==="alpine"?passWidth(z):snowWidth(z);
    assert.ok(Math.abs(scenicGroundSurface(map,center+d*width,z)-scenicBankHeight(map,z,d))<.000001);
  }
});

import {RemoteMotion} from "../src/citydrive/RemoteMotion.ts";
import {gyroInput,tiltTurn} from "../src/citydrive/Steering.ts";
test("remote motion interpolates positions and shortest-angle yaw, then limits packet loss prediction",()=>{
  const motion=new RemoteMotion(),base={map:"dunes",car:"amg",time:"day",weather:"clear",speed:36,x:0,z:0,yaw:3.1};
  motion.push({...base,vx:10,vz:0,distance:0},1000);
  motion.push({...base,x:1,yaw:-3.1,vx:10,vz:0,distance:1},1100);
  const halfway=motion.sample(1140);
  assert.ok(Math.abs(halfway.x-.5)<.001);
  assert.ok(Math.abs(Math.abs(halfway.yaw)-Math.PI)<.05);
  assert.equal(motion.sample(2000).x,2);
  motion.push({...base,map:"city",x:80},2050);
  assert.equal(motion.sample(2050).x,80);
});
test("gyro tilt has a center dead zone, device rotation and capped steering",()=>{
  assert.equal(gyroInput(0,20,0),20);
  assert.ok(Math.abs(gyroInput(20,0,90)+20)<.001);
  assert.equal(Math.abs(tiltTurn(1,0)),0);
  assert.equal(tiltTurn(30,0),1);
  assert.equal(tiltTurn(-30,0),-1);
});

import {railwayState,railwaySpec} from "../src/citydrive/Railway.ts";
test("railway crossings have a ten-second closed cycle and physically stop the player",()=>{
  for(const map of ["dunes","snow"]){
    const spec=railwaySpec(map),time=5-spec.offset;
    assert.equal(railwayState(map,time).closed,true);
    assert.equal(railwayState(map,time).gate,1);
    assert.equal(railwayState(map,time).trainOffset,0);
    assert.equal(railwayState(map,10-spec.offset).closed,false);
    const drive=new Drive(map),z=spec.z+15,center=map==="dunes"?duneX(z):snowX(z);
    drive.setVisualMotion(center,z,0,15,0,0,false);drive.vz=-4;
    drive.railwayTime=time;drive.closedCourse=true;
    for(let i=0;i<220;i++)drive.step({...input,gas:0},"amg",1/120);
    assert.ok(drive.z>=spec.z+9);
    drive.railwayTime=18-spec.offset;
    for(let i=0;i<300;i++)drive.step(input,"amg",1/120);
    assert.ok(drive.z<spec.z+9,"car can drive through once the gate opens");
  }
});
test("nitro reserve drains during boost and recharges after release",()=>{
  const drive=new Drive("dunes");drive.closedCourse=true;
  for(let i=0;i<240;i++)drive.step({...input,boost:true},"amg",1/120);
  assert.ok(drive.nitro<.75);assert.ok(drive.nitroActive);
  const remaining=drive.nitro;
  for(let i=0;i<360;i++)drive.step({...input,gas:0,boost:false},"amg",1/120);
  assert.ok(!drive.nitroActive);assert.ok(drive.nitro>remaining);
});
test("cornering assistance is responsive under throttle and recenters after countersteering",()=>{
  for(const car of cars){
    const drive=new Drive("highway");
    drive.vz=-85/3.6;drive.closedCourse=true;
    for(let i=0;i<40;i++)drive.step({...input,turn:1,steeringSensitivity:.65},car,1/120);
    assert.ok(drive.yaw>Math.min(.13,.085*handling[car].mu),car+" turns into the corner promptly");
    // The rate the tyres hold, now that the nose no longer swings past it first.
    // Heavy, tall cars cannot turn as hard as the sports cars.
    assert.ok(drive.yawRate>Math.min(.59,.4*handling[car].mu),car);
    for(let i=0;i<36;i++)drive.step({...input,gas:0,turn:-1,steeringSensitivity:.65},car,1/120);
    assert.ok(drive.yawRate<0,car+" countersteers promptly");
    for(let i=0;i<72;i++)drive.step({...input,gas:0,turn:0,steeringSensitivity:.65},car,1/120);
    assert.ok(Math.abs(drive.steer)<.001&&Math.abs(drive.yawRate)<.01,car+" recenters");
  }
});

import {smoothTilt} from "../src/citydrive/Steering.ts";
test("analog tilt filtering is consistent across frame rates and softens high-speed corrections",()=>{
  function run(hz,speed){
    let value=0;
    for(let i=0;i<hz/2;i++)value=smoothTilt(value,.7,1/hz,speed);
    return value;
  }
  const slow=run(60,45),fast=run(60,160);
  assert.ok(fast>0.64&&fast<slow);
  assert.ok(Math.abs(run(30,160)-run(120,160))<.00001);
  let released=fast;
  for(let i=0;i<35;i++)released=smoothTilt(released,0,1/60,160);
  assert.ok(Math.abs(released)<.001);
  for(const car of cars){
    const full=new Drive("highway"),tilt=new Drive("highway");
    for(const d of [full,tilt]){d.vz=-150/3.6;d.closedCourse=true}
    for(let i=0;i<30;i++){
      full.step({...input,turn:1,steeringSensitivity:.65},car,1/120);
      tilt.step({...input,turn:.4,steeringSensitivity:.65},car,1/120);
    }
    assert.ok(tilt.yawRate>0&&tilt.yawRate<full.yawRate,car+" retains proportional tilt at speed");
    assert.ok(!tilt.crashed);
  }
});