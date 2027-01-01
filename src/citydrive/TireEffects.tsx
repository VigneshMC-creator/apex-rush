import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as T from "three";
import { groundHeight, roadSurface, vehicleSpecs, type Car, type Drive } from "./physics";
import type { Controls } from "./DriveScene";
import { inWild, wildFeel } from "./WildMap";
import { overCar } from "./Display";

const segmentLimit = 420;
const puffLimit = 240;
/** Where each car's exhaust ends: across, above the road and behind the middle. */
export const tailpipes: Record<Car, { x: readonly number[]; y: number; z: number }> = {
  porsche: { x: [-.61,-.47,.47,.61], y: .30, z: 2.22 },
  "bmw-e30": { x: [-.58], y: .29, z: 2.13 },
  amg: { x: [-.65,.65], y: .29, z: 2.32 },
  "bmw-x5m": { x: [-.62,-.50,.50,.62], y: .38, z: 2.40 },
  huracan: { x: [-.73,-.61,.61,.73], y: .33, z: 2.16 },
  "audi-r8": { x: [-.68,-.56,.56,.68], y: .29, z: 2.08 },
  "bmw-m2": { x: [-.56,-.46,.46,.56], y: .29, z: 2.18 },
  "mercedes-e": { x: [-.58,.58], y: .27, z: 2.36 },
  defender: { x: [-.60,.60], y: .42, z: 2.12 },
  "huracan-lp": { x: [-.60,-.48,.48,.60], y: .34, z: 2.14 },
  "bmw-m4": { x: [-.60,-.48,.48,.60], y: .31, z: 2.30 },
  "evo-ix": { x: [.56], y: .29, z: 2.24 },
  raptor: { x: [-.62,.62], y: .52, z: 2.74 },
  challenger: { x: [-.62,.62], y: .28, z: 2.42 },
  mustang: { x: [-.94,.94], y: .24, z: .62 },
};
const vertexShader = `
  attribute float amount;
  attribute float spread;
  attribute float earth;
  varying float dusty;
  uniform float viewport;
  varying float opacity;
  void main() {
    vec4 p = modelViewMatrix * vec4(position, 1.0);
    opacity = amount;
    dusty = earth;
    gl_PointSize = clamp(spread * viewport / max(-p.z, 0.2), 1.0, .54 * viewport);
    // Smoke right at the lens would only cover the picture.
    opacity *= smoothstep(1.2, 3.4, -p.z);
    gl_Position = projectionMatrix * p;
  }`;
const fragmentShader = `
  varying float opacity, dusty;
  uniform vec3 light;
  void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    float cloud = length(p) + sin(10.0*p.x + 3.0*p.y) * 0.065
      + sin(12.0*p.y - 2.0*p.x) * 0.07 + sin(23.*p.x+19.*p.y)*.028;
    // Thin out downwards, or the road would cut each puff off in a straight line.
    float alpha = abs(opacity) * (1.0 - smoothstep(0.06, 0.95, cloud)) * (1.0 - smoothstep(-0.30, 0.42, p.y));
    // Mud and water fly as torn clots and drops, not as smoke.
    if (dusty > 2.5) {
      // Water thrown up by a tyre: a thin veil of mist with single fine drops in it, which
      // stretch as they fly. Anything larger looks like soap bubbles.
      float veil = (1. - smoothstep(.0, 1., cloud)) * (1. - smoothstep(-.2, .6, p.y)), fine = 0.;
      for (int i = 0; i < 2; i++) {
        float n = i == 0 ? 13. : 21.; vec2 g = p * vec2(n, n * .55) + vec2(dusty * 3. + float(i) * 5.3, 0.), c = floor(g);
        float h = fract(sin(dot(c, vec2(12.99, 78.23))) * 43758.5), k = fract(h * 57.3); vec2 d = fract(g) - vec2(.25 + .5 * k, .25 + .5 * fract(h * 91.7));
        fine += step(.66, h) * (1. - smoothstep(.02, .10 + .07 * k, length(d * vec2(1., .55))));
      }
      alpha = abs(opacity) * veil * (.20 + .62 * min(1., fine));
    } else if (dusty > 1.5) {
      vec2 g = p * 3.2 + dusty * 7.; float drops = fract(sin(dot(floor(g), vec2(12.99, 78.23))) * 43758.5);
      alpha = abs(opacity) * (1. - smoothstep(.55, 1., length(p))) * smoothstep(.45, .62, drops + .25 * (1. - length(p))) * (1. - smoothstep(.25, .5, length(fract(g) - .5)));
    }
    gl_FragColor = vec4(opacity < 0. ? vec3(.007,.008,.009) : light * (dusty > 2.5 ? vec3(1.12, 1.2, 1.24) : dusty > 1.5 ? vec3(.20, .135, .085) : mix(vec3(1.), vec3(.66, .50, .34), dusty)) * (.86 - .22 * p.y), alpha);
    #include <colorspace_fragment>
    gl_FragColor.rgb *= alpha;
  }`;

const markVertex = `
  attribute float amount;
  attribute float across;
  varying float opacity;
  varying float edge;
  void main() {
    opacity = amount;
    edge = across;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;
const markFragment = `
  varying float opacity;
  varying float edge;
  void main() {
    float fade = 1.0 - smoothstep(0.76, 1.0, abs(edge));
    float tread = 0.93 + 0.07 * smoothstep(0.0, 0.35, abs(edge));
    gl_FragColor = vec4(0.0013, 0.0015, 0.0017, opacity * fade * tread);
    #include <colorspace_fragment>
  }`;

export function TireEffects({
  sim,
  controls,
}: {
  sim: { current: Drive };
  controls: { current: Controls };
}) {
  const effects = useMemo(() => {
    const position = (count: number) =>
      new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(
        T.DynamicDrawUsage,
      );
    const intensity = (count: number) =>
      new T.BufferAttribute(new Float32Array(count), 1).setUsage(
        T.DynamicDrawUsage,
      );
    const markPosition = position(segmentLimit * 6),
      markOpacity = intensity(segmentLimit * 6);
    const across = new Float32Array(segmentLimit * 6);
    for (let i = 0; i < segmentLimit; i++)
      across.set([-1, 1, 1, -1, 1, -1], i * 6);
    const markGeometry = new T.BufferGeometry()
      .setAttribute("position", markPosition)
      .setAttribute("amount", markOpacity)
      .setAttribute("across", new T.BufferAttribute(across, 1));
    const markMaterial = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      vertexShader: markVertex,
      fragmentShader: markFragment,
    });
    const puffPosition = position(puffLimit),
      puffOpacity = intensity(puffLimit),
      spread = intensity(puffLimit),
      earth = intensity(puffLimit);
    const cloudGeometry = new T.BufferGeometry()
      .setAttribute("position", puffPosition)
      .setAttribute("amount", puffOpacity)
      .setAttribute("spread", spread)
      .setAttribute("earth", earth);
    const cloudMaterial = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader,
      fragmentShader,
      uniforms: { viewport: { value: 1 }, light: { value: new T.Color() } },
    });
    const marks = new T.Mesh(markGeometry, markMaterial);
    const cloud = new T.Points(cloudGeometry, cloudMaterial);
    overCar(cloud);
    marks.name = "Tire marks";
    cloud.name = "Tire smoke";
    marks.frustumCulled = cloud.frustumCulled = false;
    marks.renderOrder = 1;
    cloud.renderOrder = 2;
    marks.visible = cloud.visible = false;
    return {
      marks,
      cloud,
      markPosition,
      markOpacity,
      puffPosition,
      puffOpacity,
      spread,
      earth,
      born: new Float32Array(segmentLimit).fill(-100),
      darkness: new Float32Array(segmentLimit),
      puffs: Array.from({ length: puffLimit }, () => ({
        exhaust: false,
        grow: 1.08,
        life: 0,
        duration: 1.9,
        opacity: 0,
        vx: 0,
        vz: 0,
        /** Upward speed of a flying clot. Zero for smoke and dust, which drift. */
        vy: 0,
      })),
      contact: [-1, 1].map(() => ({ x: 0, z: 0, valid: false })),
      nextMark: 0,
      nextPuff: 0,
      lastReset: -1,
      lastCar: controls.current.car,
      nextEmission: 0,
      nextExhaust: 0,
    };
  }, []);
  useEffect(
    () => () => {
      for (const effect of [effects.marks, effects.cloud]) {
        effect.geometry.dispose();
        effect.material.dispose();
      }
    },
    [effects],
  );

  useFrame(({ clock }, dt) => {
    const s = sim.current,
      c = controls.current,
      now = clock.elapsedTime,
      e = effects;
    if (e.lastReset !== c.reset || e.lastCar!==c.car) {
      e.lastCar=c.car;
      e.lastReset = c.reset;
      e.nextExhaust = now;
      e.markOpacity.array.fill(0);
      e.puffOpacity.array.fill(0);
      e.markOpacity.needsUpdate = e.puffOpacity.needsUpdate = true;
      e.born.fill(-100);
      for (const puff of e.puffs) puff.life = 0;
      for (const contact of e.contact) contact.valid = false;
      e.marks.visible = e.cloud.visible = false;
    }

    const slip = s.tireSlip;
    const spray = s.wetness * T.MathUtils.smoothstep(s.speed, 14, 75);
    const emit = now >= e.nextEmission;
    // Loose ground is thrown up by speed alone.
    const spec=vehicleSpecs[c.car];
    const wild=s.map==="kaido"&&inWild(s.x,s.z);
    const dustSpeed=s.map==="snow"?0:T.MathUtils.smoothstep(s.speed,wild?4:12,wild?45:70);
    // Check both tyre patches, so driving along the shoulder throws a
    // plume from just the wheels that actually leave the asphalt.
    const dirt=dustSpeed*(1-.85*s.wetness);
    if (slip > 0.1 || spray > 0.1 || (emit && dirt > 0.05)) {
      const x = T.MathUtils.lerp(s.previousX, s.x, s.alpha);
      const z = T.MathUtils.lerp(s.previousZ, s.z, s.alpha);
      const yaw = T.MathUtils.lerp(s.previousYaw, s.yaw, s.alpha);
      const sin = Math.sin(yaw),
        cos = Math.cos(yaw);
      for (let side = 0; side < 2; side++) {
        const lateral = side ? spec.track : -spec.track;
        const tireX = x - spec.rear * sin + lateral * cos;
        const tireZ = z - spec.rear * cos - lateral * sin;
        const last = e.contact[side];
        const dx = tireX - last.x,
          dz = tireZ - last.z;
        const distance = Math.hypot(dx, dz);
        const paved = roadSurface(s.map, tireX, tireZ, s.rideHeight) !== "grass";
        if (slip > 0.1 && last.valid && paved && distance >= 0.22 && distance < 3.5) {
          const slot = e.nextMark++ % segmentLimit;
          const edgeX = (dz / distance) * 0.118,
            edgeZ = (-dx / distance) * 0.118;
          const y0 = groundHeight(s.map, last.x, last.z, true, s.rideHeight) + 0.008,
            y1 = groundHeight(s.map, tireX, tireZ, true, s.rideHeight) + 0.008;
          const i = slot * 6;
          e.markPosition.setXYZ(i, last.x - edgeX, y0, last.z - edgeZ);
          e.markPosition.setXYZ(i + 1, last.x + edgeX, y0, last.z + edgeZ);
          e.markPosition.setXYZ(i + 2, tireX + edgeX, y1, tireZ + edgeZ);
          e.markPosition.setXYZ(i + 3, last.x - edgeX, y0, last.z - edgeZ);
          e.markPosition.setXYZ(i + 4, tireX + edgeX, y1, tireZ + edgeZ);
          e.markPosition.setXYZ(i + 5, tireX - edgeX, y1, tireZ - edgeZ);
          e.markPosition.needsUpdate = true;
          e.born[slot] = now;
          e.darkness[slot] = Math.min(.92,.32+slip*.76)*(1-.62*s.wetness);
        }
        if (!last.valid || !paved || slip<=.1 || distance >= 0.22)
          Object.assign(last, { x: tireX, z: tireZ, valid: paved && slip>.1 });
        if (emit && (paved ? slip > 0.22 || spray > 0.1 : dirt > 0.05)) {
          const slot = e.nextPuff++ % puffLimit;
          const puff = e.puffs[slot];
          e.puffPosition.setXYZ(
            slot,
            tireX,
            groundHeight(s.map, tireX, tireZ, true, s.rideHeight) + 0.008 + 0.16,
            tireZ,
          );
          const burn = paved ? (spray > 0.1 ? 0 : s.drift) : .55;
          e.earth.setX(slot, paved ? 0 : 1);
          puff.vy = 0;
          const feel = s.map === "kaido" && inWild(tireX, tireZ) ? wildFeel(tireX, tireZ) : null, wet = !!feel && feel.water > .035, sticky = !wet && !!feel && feel.mud > .3;
          e.earth.needsUpdate = true;
          puff.exhaust = false;
          puff.grow = 1.15 + burn * 2.7;
          puff.duration = spray > 0.1 ? 0.72 : 2.1 + burn * 1.1;
          puff.life = puff.duration;
          puff.opacity = spray > 0.1 ? 0.12 + spray * 0.26 : 0.23 + slip * 0.32;
          puff.opacity = paved ? puff.opacity * (1 + burn * .8) : .10 + dirt * .34;
          puff.vx = s.vx * (0.095 + burn * .12) + (Math.random() - 0.5) * (0.28 + burn * 1.5);
          puff.vz = s.vz * (0.095 + burn * .12) + (Math.random() - 0.5) * (0.28 + burn * 1.5);
          if(!paved){
            const spread=(side?1:-1)*(.4+1.1*dirt);
            puff.vx+=cos*spread+s.windX;
            puff.vz+=-sin*spread+s.windZ;
          }
          if (feel && !wet && !sticky) puff.opacity *= feel.sand > .4 ? .8 : 1;
          if (wet || sticky || spray>.16 && paved) {
            // A sheet of drops leaves each wheel, outwards and up, and falls again.
            const force = Math.min(1, s.speed / 55), many = c.quality === "low" ? 2 : 4;
            for (let q = 0; q < many; q++) {
              const k = q ? e.nextPuff++ % puffLimit : slot, b = e.puffs[k], out = (side ? 1 : -1) * (.8 + Math.random() * 2.6) * force, back = Math.random() * 2.2;
              const water=wet||spray>.16&&paved;
              const front = water && q % 2 ? spec.rear-spec.front : 0;
              const px=tireX+front*sin,pz=tireZ+front*cos;
              e.puffPosition.setXYZ(k,px,groundHeight(s.map,px,pz,true,s.rideHeight)+.12+(wet?feel!.water:0),pz);
              e.earth.setX(k, water ? 3 : 2);
              b.exhaust = false; b.grow = water ? 1.5 : .85; b.duration = b.life = .55 + Math.random() * .45; b.opacity = (water ? .65 : .95) * (.35 + .65 * force);
              b.vx = s.vx * .42 + cos * out + sin * back; b.vz = s.vz * .42 - sin * out + cos * back; b.vy = (1.6 + Math.random() * 3.4) * (.35 + .65 * force);
            }
          }
        }
      }
      if (emit) e.nextEmission = now + (c.quality === "low" ? 0.15 : 0.067 - .037 * s.drift);
    } else {
      for (const contact of e.contact) contact.valid = false;
    }

    if (e.marks.visible || slip > 0.1) {
      let visible = false;
      for (let i = 0; i < segmentLimit; i++) {
        const alpha =
          e.darkness[i] * (1 - T.MathUtils.smoothstep(now - e.born[i], 22, 32));
        e.markOpacity.array.fill(alpha, i * 6, i * 6 + 6);
        visible ||= alpha > 0;
      }
      e.markOpacity.needsUpdate = true;
      e.marks.visible = visible;
    }
    // Share a fixed pool and draw call with the tire spray. Spawn at the
    // interpolated outlets, then let exhaust disperse in world coordinates.
    const running = c.engine && !s.crashed && performance.now() >= (c.startUntil ?? 0);
    if (running && now >= e.nextExhaust) {
      const startup = performance.now() - (c.startUntil ?? 0) < 1300;
      const throttle = c.keys.has("KeyW") || c.keys.has("ArrowUp");
      const power = startup ? 1 : throttle ? .7 : .22;
      const pulse = .83 + .17 * Math.sin(now * 29);
      const yaw = T.MathUtils.lerp(s.previousYaw, s.yaw, s.alpha);
      const x = T.MathUtils.lerp(s.previousX, s.x, s.alpha);
      const z = T.MathUtils.lerp(s.previousZ, s.z, s.alpha);
      const rear = vehicleSpecs[c.car].halfLength + .015;
      const sin = Math.sin(yaw), cos = Math.cos(yaw);
      const flow = (1.05 + power * 1.8) * pulse;
      const pipes = tailpipes[c.car];
      for (const offset of new Set([pipes.x[0], pipes.x[pipes.x.length - 1]])) {
        const slot = e.nextPuff++ % puffLimit;
        const puff = e.puffs[slot];
        const px = x + rear * sin + offset * cos;
        const pz = z + rear * cos - offset * sin;
        e.puffPosition.setXYZ(slot,px,groundHeight(s.map,px,pz,true,s.rideHeight) + pipes.y - .02,pz);
        puff.exhaust = true;
        puff.vy = 0;
        e.earth.setX(slot, 0);
        puff.duration = (c.car==="bmw-e30"?1.38:.95) - .58 * Math.min(1, s.speed / 90);
        puff.life = puff.duration;
        puff.opacity = (c.car==="bmw-e30"?-2.2:1)*(.115 + .23 * power) * pulse * (1 - .6 * Math.min(1, s.speed / 130));
        puff.vx = flow * sin + s.vx * .54 + (Math.random() - .5) * .31;
        puff.vz = flow * cos + s.vz * .54 + (Math.random() - .5) * .31;
      }
      e.nextExhaust = now + (c.car==="bmw-e30"?.52:1)* (c.quality === "low" ? .087 : .046);
    }
    if (running || e.cloud.visible || slip > 0.22 || spray > 0.1) {
      let visible = false;
      for (let i = 0; i < puffLimit; i++) {
        const puff = e.puffs[i];
        if (puff.life <= 0) continue;
        puff.life = Math.max(0, puff.life - dt);
        e.puffOpacity.setX(i, puff.opacity * (puff.life / puff.duration) ** 1.3);
        const age = puff.duration - puff.life;
        e.spread.setX(i, puff.exhaust ? .125 + age * .95 : .52 + age * puff.grow);
        e.puffPosition.setXYZ(
          i,
          e.puffPosition.getX(i) + puff.vx * dt,
          e.puffPosition.getY(i) + dt * (puff.vy ? (puff.vy -= 9.2 * dt) : puff.exhaust ? .11 + age * .72 : .43),
          e.puffPosition.getZ(i) + puff.vz * dt,
        );
        visible ||= puff.life > 0;
      }
      e.puffOpacity.needsUpdate =
        e.puffPosition.needsUpdate =
        e.spread.needsUpdate =
          true;
      (e.cloud.material.uniforms.light.value as T.Color).setRGB(.64, .66, .68).multiplyScalar(c.time === "night" ? .16 : c.time === "evening" ? .72 : 1);
      e.cloud.visible = visible;
    }
  });
  return (
    <>
      <primitive object={effects.marks} />
      <primitive object={effects.cloud} />
    </>
  );
}
