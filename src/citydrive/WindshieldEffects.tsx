import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as T from "three";
import type { Controls } from "./DriveScene";
import { seededRandom } from "./LookoutCorridor";

function rainCanvas(canvas: HTMLCanvasElement, seed: number) {
  const ctx = canvas.getContext("2d")!;
  const random = seededRandom(seed);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "rgba(190, 218, 228, 0.012)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < 600; i++) {
    const x = random() * canvas.width;
    const y = random() * canvas.height;
    const radius = 0.5 + random() ** 2 * 2.3;
    const drop = ctx.createRadialGradient(
      x - radius * 0.35,
      y - radius * 0.4,
      radius * 0.1,
      x,
      y,
      radius * 1.55,
    );
    drop.addColorStop(0, "rgba(250, 254, 255, 0.82)");
    drop.addColorStop(0.42, "rgba(203, 226, 238, 0.4)");
    drop.addColorStop(1, "rgba(106, 137, 153, 0.04)");
    ctx.fillStyle = drop;
    ctx.beginPath();
    ctx.ellipse(x, y, radius * 0.72, radius * 1.28, -0.14, 0, Math.PI * 2);
    ctx.fill();
    if (radius > 1.1) {
      ctx.strokeStyle = "rgba(247, 252, 255, 0.45)";
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.moveTo(x - radius * 0.24, y - radius * 0.35);
      ctx.lineTo(x + radius * 0.05, y - radius * 0.72);
      ctx.stroke();
    }
  }
}

function wipeTrail(
  ctx: CanvasRenderingContext2D,
  rootX: number,
  rootY: number,
  length: number,
  angle: number,
) {
  ctx.save();
  ctx.translate(rootX, rootY);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(length * 0.43, -1.5);
  ctx.quadraticCurveTo(length * 0.72, -3, length, -2);
  ctx.strokeStyle = "rgba(255,255,255,0.96)";
  ctx.lineWidth = 15;
  ctx.lineCap = "round";
  ctx.stroke();
  ctx.restore();
}

function windshieldPath(ctx: CanvasRenderingContext2D) {
  ctx.beginPath();
  ctx.moveTo(140, 58);
  ctx.lineTo(620, 48);
  ctx.lineTo(660, 200);
  ctx.lineTo(190, 205);
  ctx.closePath();
}

function drawWiper(
  ctx: CanvasRenderingContext2D,
  rootX: number,
  rootY: number,
  length: number,
  angle: number,
) {
  ctx.save();
  ctx.translate(rootX, rootY);
  ctx.rotate(angle);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.shadowColor = "rgba(0,0,0,0.48)";
  ctx.shadowBlur = 2;
  ctx.shadowOffsetY = 1;

  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(length * 0.56, -0.5);
  ctx.strokeStyle = "rgba(35, 44, 49, 0.98)";
  ctx.lineWidth = 5;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(length * 0.43, -1);
  ctx.quadraticCurveTo(length * 0.72, -3, length, -2.5);
  ctx.strokeStyle = "rgba(13, 19, 22, 0.99)";
  ctx.lineWidth = 9;
  ctx.stroke();

  ctx.shadowBlur = 0;
  ctx.beginPath();
  ctx.moveTo(length * 0.45, -4);
  ctx.quadraticCurveTo(length * 0.72, -6, length * 0.98, -5.5);
  ctx.strokeStyle = "rgba(181, 194, 198, 0.52)";
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(length * 0.45, 3);
  ctx.quadraticCurveTo(length * 0.72, 1, length * 0.98, 1.5);
  ctx.strokeStyle = "rgba(5, 9, 11, 0.96)";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, 5, 0, Math.PI * 2);
  ctx.fillStyle = "#20282c";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, 2, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(183, 197, 203, 0.75)";
  ctx.fill();
  ctx.restore();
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
    canvas.width = 660;
    canvas.height = 248;
    const drops = document.createElement("canvas");
    drops.width = canvas.width;
    drops.height = canvas.height;
    const mask = document.createElement("canvas");
    mask.width = canvas.width;
    mask.height = canvas.height;
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    texture.generateMipmaps = false;
    texture.minFilter = T.LinearFilter;
    texture.magFilter = T.LinearFilter;
    return {
      canvas,
      ctx: canvas.getContext("2d")!,
      drops,
      mask,
      maskCtx: mask.getContext("2d")!,
      texture,
      cameraOffset: new T.Vector3(),
      windshieldRotation: new T.Quaternion().setFromEuler(
        new T.Euler(-0.28, 0, 0),
      ),
      active: false,
      startedAt: 0,
      nextDraw: 0,
    };
  }, []);
  useEffect(
    () => () => {
      state.texture.dispose();
    },
    [state],
  );
  useFrame(({ clock }) => {
    const c = controls.current;
    const active = c.mode === "cockpit" && c.wipers;
    if (group.current) {
      state.cameraOffset.set(0.1, 0.04, -1.12).applyQuaternion(camera.quaternion);
      group.current.position.copy(camera.position).add(state.cameraOffset);
      group.current.quaternion
        .copy(camera.quaternion)
        .multiply(state.windshieldRotation);
      group.current.visible = active;
    }
    if (!active) {
      state.active = false;
      state.nextDraw = 0;
      return;
    }
    if (!state.active) {
      state.startedAt = clock.elapsedTime;
      rainCanvas(state.drops, Math.floor(clock.elapsedTime * 1000) + 71);
      state.maskCtx.clearRect(0, 0, state.mask.width, state.mask.height);
    }
    state.active = true;
    const sweep =
      0.02 +
      ((Math.sin((clock.elapsedTime - state.startedAt) * 2.6) + 1) * 0.5) *
        0.38;
    if (clock.elapsedTime < state.nextDraw) return;
    state.nextDraw = clock.elapsedTime + 1 / 20;

    const rootX = 300;
    const rootY = 176;
    const bladeLength = 344;
    wipeTrail(
      state.maskCtx,
      rootX,
      rootY,
      bladeLength,
      -sweep,
    );
    state.ctx.clearRect(0, 0, state.canvas.width, state.canvas.height);
    state.ctx.drawImage(state.drops, 0, 0);
    state.ctx.globalCompositeOperation = "destination-out";
    state.ctx.drawImage(state.mask, 0, 0);
    state.ctx.globalCompositeOperation = "source-over";
    state.ctx.globalCompositeOperation = "destination-in";
    windshieldPath(state.ctx);
    state.ctx.fillStyle = "#fff";
    state.ctx.fill();
    state.ctx.globalCompositeOperation = "source-over";
    state.ctx.save();
    windshieldPath(state.ctx);
    state.ctx.clip();
    drawWiper(state.ctx, rootX, rootY, bladeLength, -sweep);
    state.ctx.restore();
    state.texture.needsUpdate = true;
  });
  return (
    <group ref={group} visible={false}>
      <mesh renderOrder={20}>
        <planeGeometry args={[1.65, 0.62]} />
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
