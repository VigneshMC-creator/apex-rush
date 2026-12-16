import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as T from "three";
import type { Controls } from "./DriveScene";
import { seededRandom } from "./LookoutCorridor";

function rainCanvas(canvas: HTMLCanvasElement, seed: number) {
  const ctx = canvas.getContext("2d")!;
  const random = seededRandom(seed);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "rgba(190, 218, 228, 0.025)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < 220; i++) {
    const x = random() * canvas.width;
    const y = random() * canvas.height;
    const radius = 1 + random() * 3.2;
    const drop = ctx.createRadialGradient(
      x - radius * 0.35,
      y - radius * 0.4,
      radius * 0.1,
      x,
      y,
      radius * 1.8,
    );
    drop.addColorStop(0, "rgba(248, 253, 255, 0.86)");
    drop.addColorStop(0.35, "rgba(196, 224, 238, 0.38)");
    drop.addColorStop(1, "rgba(128, 164, 184, 0.08)");
    ctx.fillStyle = drop;
    ctx.beginPath();
    ctx.ellipse(x, y, radius * 0.72, radius * 1.45, -0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.33)";
    ctx.lineWidth = 0.55;
    ctx.beginPath();
    ctx.moveTo(x - radius * 0.3, y - radius * 0.5);
    ctx.lineTo(x + radius * 0.05, y - radius * 0.95);
    ctx.stroke();
  }
}

function wipeTrail(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  length: number,
  angle: number,
) {
  ctx.save();
  ctx.globalCompositeOperation = "destination-out";
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length);
  ctx.strokeStyle = "rgba(0,0,0,1)";
  ctx.lineWidth = 19;
  ctx.lineCap = "round";
  ctx.stroke();
  ctx.restore();
}

function drawWiper(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  length: number,
  angle: number,
) {
  const endX = x + Math.cos(angle) * length;
  const endY = y + Math.sin(angle) * length;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(endX, endY);
  ctx.strokeStyle = "rgba(18, 24, 28, 0.85)";
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(endX - Math.sin(angle) * 0.018, endY + Math.cos(angle) * 0.018);
  ctx.lineTo(endX + Math.sin(angle) * 0.018, endY - Math.cos(angle) * 0.018);
  ctx.strokeStyle = "rgba(211, 224, 230, 0.88)";
  ctx.lineWidth = 2;
  ctx.stroke();
}

export function WindshieldEffects({
  controls,
}: {
  controls: { current: Controls };
}) {
  const { camera } = useThree();
  const group = useRef<T.Group>(null);
  const state = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 288;
    const drops = document.createElement("canvas");
    drops.width = canvas.width;
    drops.height = canvas.height;
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    texture.generateMipmaps = false;
    texture.minFilter = T.LinearFilter;
    texture.magFilter = T.LinearFilter;
    return {
      canvas,
      ctx: canvas.getContext("2d")!,
      drops,
      dropsCtx: drops.getContext("2d")!,
      texture,
      cameraOffset: new T.Vector3(),
      active: false,
      nextDraw: 0,
    };
  }, []);
  useEffect(() => () => state.texture.dispose(), [state]);
  useFrame(({ clock }) => {
    const c = controls.current;
    const active = c.mode === "cockpit" && c.wipers;
    if (group.current) {
      state.cameraOffset.set(0, 0.12, -1.12).applyQuaternion(camera.quaternion);
      group.current.position.copy(camera.position).add(state.cameraOffset);
      group.current.quaternion.copy(camera.quaternion);
      group.current.visible = active;
    }
    if (!active) {
      state.active = false;
      return;
    }
    if (clock.elapsedTime < state.nextDraw) return;
    state.nextDraw = clock.elapsedTime + 1 / 24;
    if (!state.active) rainCanvas(state.drops, Math.floor(clock.elapsedTime * 1000) + 71);
    state.active = true;

    const sweep = Math.sin(clock.elapsedTime * 3.4) * 0.82;
    wipeTrail(state.dropsCtx, 54, 268, 263, -0.3 - sweep);
    wipeTrail(state.dropsCtx, 458, 268, 263, Math.PI + 0.3 + sweep);
    state.ctx.clearRect(0, 0, state.canvas.width, state.canvas.height);
    state.ctx.drawImage(state.drops, 0, 0);
    drawWiper(state.ctx, 54, 268, 263, -0.3 - sweep);
    drawWiper(state.ctx, 458, 268, 263, Math.PI + 0.3 + sweep);
    state.texture.needsUpdate = true;
  });
  return (
    <group ref={group} visible={false}>
      <mesh renderOrder={20}>
        <planeGeometry args={[1.5, 0.72]} />
        <meshBasicMaterial
          map={state.texture}
          transparent
          depthWrite={false}
          depthTest={false}
          side={T.DoubleSide}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}
