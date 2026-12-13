import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as T from "three";
import { elevation, parking, type Drive } from "./physics";
import type { Controls } from "./DriveScene";

const segmentLimit = 420;
const puffLimit = 90;
const vertexShader = `
  attribute float amount;
  attribute float spread;
  uniform float viewport;
  varying float opacity;
  void main() {
    vec4 p = modelViewMatrix * vec4(position, 1.0);
    opacity = amount;
    gl_PointSize = clamp(spread * viewport / max(-p.z, 0.2), 1.0, 110.0);
    gl_Position = projectionMatrix * p;
  }`;
const fragmentShader = `
  varying float opacity;
  void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    float cloud = length(p) + sin(10.0*p.x + 3.0*p.y) * 0.065
      + sin(12.0*p.y - 2.0*p.x) * 0.07;
    float alpha = opacity * (1.0 - smoothstep(0.06, 0.95, cloud));
    gl_FragColor = vec4(0.64, 0.66, 0.68, alpha);
    #include <colorspace_fragment>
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
    float fade = 1.0 - smoothstep(0.65, 1.0, abs(edge));
    gl_FragColor = vec4(0.04, 0.043, 0.046, opacity * fade);
    #include <colorspace_fragment>
  }`;

function ground(map: Drive["map"], z: number) {
  return map === "city" ? elevation(z) + 0.009 : 0.029;
}
function onAsphalt(map: Drive["map"], x: number, z: number) {
  if (map !== "city") return Math.abs(x) < (map === "highway" ? 9 : 4.5);
  const nearStreet = (n: number) => Math.abs(n - 48 * Math.round(n / 48)) < 7.2;
  return (
    nearStreet(x) ||
    nearStreet(z) ||
    (Math.abs(x - parking.x) < 17 && Math.abs(z - parking.z) < 17)
  );
}

export function TireEffects({
  sim,
  controls,
}: {
  sim: { current: Drive };
  controls: { current: Controls };
}) {
  const gl = useThree((state) => state.gl);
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
      spread = intensity(puffLimit);
    const cloudGeometry = new T.BufferGeometry()
      .setAttribute("position", puffPosition)
      .setAttribute("amount", puffOpacity)
      .setAttribute("spread", spread);
    const cloudMaterial = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader,
      fragmentShader,
      uniforms: { viewport: { value: 1 } },
    });
    const marks = new T.Mesh(markGeometry, markMaterial);
    const cloud = new T.Points(cloudGeometry, cloudMaterial);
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
      born: new Float32Array(segmentLimit).fill(-100),
      darkness: new Float32Array(segmentLimit),
      puffs: Array.from({ length: puffLimit }, () => ({
        life: 0,
        opacity: 0,
        vx: 0,
        vz: 0,
      })),
      contact: [-1, 1].map(() => ({ x: 0, z: 0, valid: false })),
      nextMark: 0,
      nextPuff: 0,
      lastReset: -1,
      nextEmission: 0,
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
    if (e.lastReset !== c.reset) {
      e.lastReset = c.reset;
      e.markOpacity.array.fill(0);
      e.puffOpacity.array.fill(0);
      e.markOpacity.needsUpdate = e.puffOpacity.needsUpdate = true;
      e.born.fill(-100);
      for (const puff of e.puffs) puff.life = 0;
      for (const contact of e.contact) contact.valid = false;
      e.marks.visible = e.cloud.visible = false;
    }

    const slip = s.tireSlip;
    const emit = now >= e.nextEmission;
    if (slip > 0.1) {
      const x = T.MathUtils.lerp(s.previousX, s.x, s.alpha);
      const z = T.MathUtils.lerp(s.previousZ, s.z, s.alpha);
      const yaw = T.MathUtils.lerp(s.previousYaw, s.yaw, s.alpha);
      const sin = Math.sin(yaw),
        cos = Math.cos(yaw);
      for (let side = 0; side < 2; side++) {
        const lateral = side ? 0.78 : -0.78;
        const tireX = x + 1.19 * sin + lateral * cos;
        const tireZ = z + 1.19 * cos - lateral * sin;
        const last = e.contact[side];
        const dx = tireX - last.x,
          dz = tireZ - last.z;
        const distance = Math.hypot(dx, dz);
        const asphalt = onAsphalt(s.map, tireX, tireZ);
        if (last.valid && asphalt && distance >= 0.22 && distance < 3.5) {
          const slot = e.nextMark++ % segmentLimit;
          const edgeX = (dz / distance) * 0.118,
            edgeZ = (-dx / distance) * 0.118;
          const y0 = ground(s.map, last.z),
            y1 = ground(s.map, tireZ);
          const i = slot * 6;
          e.markPosition.setXYZ(i, last.x - edgeX, y0, last.z - edgeZ);
          e.markPosition.setXYZ(i + 1, last.x + edgeX, y0, last.z + edgeZ);
          e.markPosition.setXYZ(i + 2, tireX + edgeX, y1, tireZ + edgeZ);
          e.markPosition.setXYZ(i + 3, last.x - edgeX, y0, last.z - edgeZ);
          e.markPosition.setXYZ(i + 4, tireX + edgeX, y1, tireZ + edgeZ);
          e.markPosition.setXYZ(i + 5, tireX - edgeX, y1, tireZ - edgeZ);
          e.markPosition.needsUpdate = true;
          e.born[slot] = now;
          e.darkness[slot] = 0.25 + slip * 0.5;
        }
        if (!last.valid || !asphalt || distance >= 0.22)
          Object.assign(last, { x: tireX, z: tireZ, valid: asphalt });
        if (emit && slip > 0.22 && asphalt) {
          const slot = e.nextPuff++ % puffLimit;
          const puff = e.puffs[slot];
          e.puffPosition.setXYZ(
            slot,
            tireX,
            ground(s.map, tireZ) + 0.16,
            tireZ,
          );
          puff.life = 1.9;
          puff.opacity = 0.23 + slip * 0.32;
          puff.vx = s.vx * 0.095 + (Math.random() - 0.5) * 0.28;
          puff.vz = s.vz * 0.095 + (Math.random() - 0.5) * 0.28;
        }
      }
      if (emit) e.nextEmission = now + (c.quality === "low" ? 0.15 : 0.067);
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
    if (e.cloud.visible || slip > 0.22) {
      let visible = false;
      for (let i = 0; i < puffLimit; i++) {
        const puff = e.puffs[i];
        if (puff.life <= 0) continue;
        puff.life = Math.max(0, puff.life - dt);
        e.puffOpacity.setX(i, puff.opacity * (puff.life / 1.9) ** 1.3);
        e.spread.setX(i, 0.52 + (1.9 - puff.life) * 1.08);
        e.puffPosition.setXYZ(
          i,
          e.puffPosition.getX(i) + puff.vx * dt,
          e.puffPosition.getY(i) + dt * 0.43,
          e.puffPosition.getZ(i) + puff.vz * dt,
        );
        visible ||= puff.life > 0;
      }
      e.puffOpacity.needsUpdate =
        e.puffPosition.needsUpdate =
        e.spread.needsUpdate =
          true;
      e.cloud.material.uniforms.viewport.value = gl.domElement.height;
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
