import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as T from "three";
import type { Controls } from "./DriveScene";
import type { Drive } from "./physics";
import { seededRandom } from "./LookoutCorridor";

export type WindshieldSurface = {
  geometry: T.BufferGeometry;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  pointAt: (y: number, z: number) => T.Vector3;
};

type Drop = {
  u: number;
  v: number;
  radius: number;
  drift: number;
  active: boolean;
  respawn: number;
};

function tube(points: T.Vector3[], radius: number) {
  return new T.TubeGeometry(
    new T.CatmullRomCurve3(points),
    28,
    radius,
    6,
    false,
  );
}

function createWiper(surface: WindshieldSurface) {
  const width = surface.maxZ - surface.minZ;
  const height = surface.maxY - surface.minY;
  const pivotY = surface.minY + height * 0.045;
  const pivotZ = surface.minZ + width * 0.27;
  const pivot = surface.pointAt(pivotY, pivotZ);
  const up = surface
    .pointAt(surface.minY + height * 0.78, pivotZ)
    .sub(pivot)
    .normalize();
  const lateral = new T.Vector3(0, 0, 1);
  const normal = up.clone().cross(lateral).normalize();
  const basis = new T.Matrix4().makeBasis(normal, up, lateral);
  const orientation = new T.Quaternion().setFromRotationMatrix(basis);
  const length = width * 0.72;
  const arm = tube(
    [
      new T.Vector3(0.006, 0, 0),
      new T.Vector3(0.006, 0.014, length * 0.12),
      new T.Vector3(0.006, 0.025, length * 0.32),
      new T.Vector3(0.006, 0.021, length * 0.43),
    ],
    0.0045,
  );
  const bladePoints: T.Vector3[] = [];
  const spinePoints: T.Vector3[] = [];
  for (let i = 0; i <= 16; i++) {
    const t = 0.31 + (0.69 * i) / 16;
    const z = length * t;
    const bow = Math.sin(Math.PI * (t - 0.31) / 0.69) * 0.014;
    bladePoints.push(new T.Vector3(0.006, 0.017 + bow, z));
    spinePoints.push(new T.Vector3(0.01, 0.024 + bow, z));
  }
  return {
    pivot,
    orientation,
    up,
    pivotY,
    pivotZ,
    length,
    arm,
    blade: tube(bladePoints, 0.0065),
    spine: tube(spinePoints, 0.0022),
    cap: new T.SphereGeometry(0.012, 12, 8),
  };
}

function segmentDistance(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
) {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSq = dx * dx + dy * dy;
  const t =
    lengthSq > 0
      ? T.MathUtils.clamp(((px - ax) * dx + (py - ay) * dy) / lengthSq, 0, 1)
      : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

export function WindshieldEffects({
  surface,
  controls,
  sim,
}: {
  surface: WindshieldSurface;
  controls: { current: Controls };
  sim: { current: Drive };
}) {
  const sweep = useRef<T.Group>(null);
  const rainSurface = useRef<T.Mesh>(null);
  const wiper = useMemo(() => createWiper(surface), [surface]);
  const state = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 512;
    const ctx = canvas.getContext("2d")!;
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    texture.generateMipmaps = false;
    texture.minFilter = T.LinearFilter;
    texture.magFilter = T.LinearFilter;
    const dropSprite = document.createElement("canvas");
    dropSprite.width = 64;
    dropSprite.height = 64;
    const spriteCtx = dropSprite.getContext("2d")!;
    const bead = spriteCtx.createRadialGradient(23, 21, 2, 32, 32, 29);
    bead.addColorStop(0, "rgba(241, 250, 254, 0.12)");
    bead.addColorStop(0.54, "rgba(165, 195, 207, 0.10)");
    bead.addColorStop(0.78, "rgba(26, 43, 52, 0.28)");
    bead.addColorStop(0.91, "rgba(226, 242, 248, 0.48)");
    bead.addColorStop(1, "rgba(202, 228, 238, 0)");
    spriteCtx.fillStyle = bead;
    spriteCtx.beginPath();
    spriteCtx.ellipse(32, 32, 18, 26, -0.12, 0, Math.PI * 2);
    spriteCtx.fill();
    spriteCtx.strokeStyle = "rgba(247, 253, 255, 0.68)";
    spriteCtx.lineWidth = 2;
    spriteCtx.beginPath();
    spriteCtx.arc(29, 28, 17, 3.75, 5.05);
    spriteCtx.stroke();
    spriteCtx.strokeStyle = "rgba(9, 21, 28, 0.25)";
    spriteCtx.lineWidth = 1.5;
    spriteCtx.beginPath();
    spriteCtx.arc(34, 36, 19, 0.2, 1.15);
    spriteCtx.stroke();
    const random = seededRandom(78231);
    const drops: Drop[] = Array.from({ length: 300 }, () => ({
      u: random(),
      v: random(),
      radius: 0.65 + random() ** 2 * 2.2,
      drift: (random() - 0.5) * 0.018,
      active: true,
      respawn: 0,
    }));
    return {
      canvas,
      ctx,
      texture,
      dropSprite,
      drops,
      random,
      nextDraw: 0,
      lastDraw: 0,
      lastAngle: null as number | null,
      wasWiping: false,
      wipeStartedAt: 0,
    };
  }, []);

  useEffect(
    () => () => {
      state.texture.dispose();
      wiper.arm.dispose();
      wiper.blade.dispose();
      wiper.spine.dispose();
      wiper.cap.dispose();
    },
    [state, wiper],
  );

  useFrame(({ clock }, dt) => {
    const c = controls.current;
    const inCockpit = c.mode === "cockpit" || c.mode === "wide";
    const wiping = inCockpit && c.wipers;
    if (rainSurface.current) rainSurface.current.visible = inCockpit && (c.weather === "rain"||c.weather === "rain-4k");
    if (sweep.current) sweep.current.visible = wiping;
    if (wiping && !state.wasWiping) {
      state.wipeStartedAt = clock.elapsedTime;
      state.lastAngle = null;
    } else if (!wiping) {
      state.lastAngle = null;
    }
    state.wasWiping = wiping;
    if (!inCockpit) return;

    const angle = wiping
      ? -((1 - Math.cos((clock.elapsedTime - state.wipeStartedAt) * 2.25)) / 2) *
        0.72
      : 0;
    if (sweep.current) sweep.current.rotation.x = angle;
    if (c.weather === "clear") return;
    if (clock.elapsedTime < state.nextDraw) return;
    const elapsed = Math.min(
      Math.max(dt, clock.elapsedTime - state.lastDraw),
      0.08,
    );
    state.lastDraw = clock.elapsedTime;
    state.nextDraw = clock.elapsedTime + 1 / 30;

    const { ctx, canvas, dropSprite, drops, random } = state;
    const speed = T.MathUtils.clamp(Math.abs(sim.current.speed) / 150, 0, 1);
    const flow = speed > 0.035 ? 0.035 + speed * 0.35 : -0.035;
    const width = surface.maxZ - surface.minZ;
    const height = surface.maxY - surface.minY;
    const bladePoint = (sweepAngle: number, t: number) => {
      const z = wiper.length * t;
      const y = 0.017 + Math.sin(Math.PI * (t - 0.31) / 0.69) * 0.014;
      const rotatedY = y * Math.cos(sweepAngle) - z * Math.sin(sweepAngle);
      const rotatedZ = y * Math.sin(sweepAngle) + z * Math.cos(sweepAngle);
      const modelY = wiper.pivotY + wiper.up.y * rotatedY;
      const modelZ = wiper.pivotZ + wiper.up.z * rotatedY + rotatedZ;
      return {
        x: ((modelZ - surface.minZ) / width) * canvas.width,
        y: (1 - (modelY - surface.minY) / height) * canvas.height,
      };
    };

    if (wiping && state.lastAngle !== null) {
      const samples = 5;
      for (let sample = 1; sample <= samples; sample++) {
        const sweptAngle =
          state.lastAngle + ((angle - state.lastAngle) * sample) / samples;
        const a = bladePoint(sweptAngle, 0.31);
        const b = bladePoint(sweptAngle, 1);
        for (const drop of drops) {
          if (!drop.active) continue;
          const x = drop.u * canvas.width;
          const y = (1 - drop.v) * canvas.height;
          if (
            segmentDistance(x, y, a.x, a.y, b.x, b.y) <
            Math.max(3, drop.radius * 2.4)
          ) {
            drop.active = false;
            drop.respawn = 0.5 + random() * 1.8;
          }
        }
      }
    }
    state.lastAngle = wiping ? angle : null;

    for (const drop of drops) {
      if (!drop.active) {
        drop.respawn -= elapsed;
        if (drop.respawn <= 0) {
          drop.active = true;
          drop.u = random();
          drop.v = speed > 0.035 ? 0 : 1;
          drop.radius = 0.65 + random() ** 2 * 2.2;
          drop.drift = (random() - 0.5) * 0.018;
        }
        continue;
      }
      drop.v += flow * elapsed * (0.55 + drop.radius * 0.18);
      drop.u += drop.drift * elapsed;
      if (drop.v > 1.04 || drop.v < -0.04 || drop.u < 0 || drop.u > 1) {
        drop.u = random();
        drop.v = speed > 0.035 ? 0 : 1;
      }
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const drop of drops) {
      if (!drop.active) continue;
      const x = drop.u * canvas.width;
      const y = (1 - drop.v) * canvas.height;
      const stretch = 1 + speed * 1.25;
      const radius = drop.radius;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.12 + drop.drift * 8);
      const size = radius * 4.5;
      ctx.drawImage(dropSprite, -size / 2, -size / 2, size, size * stretch);
      ctx.restore();
    }
    state.texture.needsUpdate = true;
  });

  return (
    <>
      <mesh
        ref={rainSurface}
        name="Porsche windshield droplets"
        geometry={surface.geometry}
        renderOrder={12}
        frustumCulled={false}
      >
        <meshBasicMaterial
          map={state.texture}
          transparent
          depthWrite={false}
          depthTest={false}
          side={T.DoubleSide}
          toneMapped={false}
        />
      </mesh>
      <group position={wiper.pivot} quaternion={wiper.orientation}>
        <group ref={sweep} name="Porsche windshield wiper" visible={false}>
          <mesh geometry={wiper.arm} renderOrder={13}>
            <meshStandardMaterial
              color="#343a3d"
              metalness={0.55}
              roughness={0.42}
              depthTest={false}
              side={T.DoubleSide}
            />
          </mesh>
          <mesh geometry={wiper.blade} renderOrder={13}>
            <meshStandardMaterial
              color="#121719"
              metalness={0.08}
              roughness={0.64}
              depthTest={false}
              side={T.DoubleSide}
            />
          </mesh>
          <mesh geometry={wiper.spine} renderOrder={13}>
            <meshStandardMaterial
              color="#768087"
              metalness={0.72}
              roughness={0.38}
              depthTest={false}
            />
          </mesh>
          <mesh geometry={wiper.cap} position={[0.01, 0, 0]} renderOrder={13}>
            <meshStandardMaterial
              color="#252b2e"
              metalness={0.44}
              roughness={0.48}
              depthTest={false}
            />
          </mesh>
        </group>
      </group>
    </>
  );
}
