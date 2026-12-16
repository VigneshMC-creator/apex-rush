import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import * as T from "three";
import type { Controls } from "./DriveScene";
import { MAX_SPEED_KMH, type Drive, type ExteriorCar } from "./physics";
import { seededRandom } from "./LookoutCorridor";

export const garageSeats = {
  "bmw-e30": { eye: [-0.35, 0.45, 0.29], pitch: -0.13, dialY: 0.23 },
  "toyota-fortuner": { eye: [0.36, 0.81, 0.22], pitch: -0.15, dialY: 0.57 },
  "ferrari-laferrari": { eye: [-0.30, 0.14, 0.12], pitch: -0.07, dialY: 0.035 },
} as const;

function drawCluster(
  ctx: CanvasRenderingContext2D,
  car: ExteriorCar,
  drive: Drive,
  running: boolean,
) {
  const suv = car === "toyota-fortuner";
  const ferrari = car === "ferrari-laferrari";
  const accent = suv ? "#85c7ff" : ferrari ? "#ffbc48" : "#ff9668";
  const speed = Math.round(drive.speed);
  const gear = running ? (drive.gear < 0 ? "R" : "D" + drive.gear) : "P";
  ctx.fillStyle = suv ? "#0a1728" : "#100f10";
  ctx.fillRect(0, 0, 512, 192);
  ctx.lineWidth = 2;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  function dial(x: number, value: number, max: number, label: string) {
    const start = Math.PI * 0.77;
    const span = Math.PI * 1.46;
    const radius = 68;
    ctx.strokeStyle = "#4a555e";
    ctx.beginPath();
    ctx.arc(x, 91, radius, start, start + span);
    ctx.stroke();
    for (let i = 0; i <= 10; i++) {
      const angle = start + (i * span) / 10;
      const dx = Math.cos(angle), dy = Math.sin(angle);
      ctx.strokeStyle = i % 2 === 0 ? "#d4dbe5" : "#838891";
      ctx.beginPath();
      ctx.moveTo(x + (radius - 8) * dx, 91 + (radius - 8) * dy);
      ctx.lineTo(x + radius * dx, 91 + radius * dy);
      ctx.stroke();
    }
    const needle = start + span * Math.min(1, value / max);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, 91);
    ctx.lineTo(x + Math.cos(needle) * 54, 91 + Math.sin(needle) * 54);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.font = "18px system-ui";
    ctx.fillStyle = "#e6e8ee";
    ctx.fillText(label, x, 161);
  }
  if (!ferrari) {
    dial(100, speed, MAX_SPEED_KMH, "km/h");
    dial(412, running ? (drive.speed % 35) + 8 : 0, 44, "RPM");
  } else {
    ctx.strokeStyle = accent;
    ctx.lineWidth = 7;
    ctx.strokeRect(21, 24, 470, 9);
    ctx.fillStyle = accent;
    ctx.fillRect(21, 24, 470 * Math.min(speed / MAX_SPEED_KMH, 1), 9);
  }
  ctx.fillStyle = "#f6f7fa";
  ctx.font = ferrari ? "bold italic 76px system-ui" : "bold 65px system-ui";
  ctx.fillText(String(speed), 256, 91);
  ctx.font = "23px system-ui";
  ctx.fillStyle = accent;
  ctx.fillText(ferrari ? `${gear}   km/h` : gear, 256, 147);
}

export function GarageCockpit({
  id,
  controls,
  sim,
}: {
  id: ExteriorCar;
  controls: { current: Controls };
  sim: { current: Drive };
}) {
  const shell = useRef<T.Group>(null);
  const wheel = useRef<T.Group>(null);
  const dash = useRef<T.Mesh>(null);
  const doors = useRef<T.Group>(null);
  const nextDraw = useRef(0);
  const grain = useMemo(() => {
    const size = 128;
    const random = seededRandom(992);
    const pixels = new Uint8Array(size * size * 4);
    for (let i = 0; i < pixels.length; i += 4) {
      const shade = 94 + random() * 73;
      pixels.set([shade, shade, shade, 255], i);
    }
    const texture = new T.DataTexture(pixels, size, size);
    texture.wrapS = texture.wrapT = T.RepeatWrapping;
    texture.repeat.set(4, 3);
    texture.minFilter = T.LinearMipmapLinearFilter;
    texture.magFilter = T.LinearFilter;
    texture.generateMipmaps = true;
    texture.needsUpdate = true;
    return texture;
  }, []);
  const { ctx, screen } = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 192;
    const screen = new T.CanvasTexture(canvas);
    screen.colorSpace = T.SRGBColorSpace;
    screen.generateMipmaps = false;
    screen.minFilter = T.LinearFilter;
    return { ctx: canvas.getContext("2d")!, screen };
  }, []);
  useEffect(() => () => {
    screen.dispose();
    grain.dispose();
  }, [grain, screen]);
  useFrame(({ clock }) => {
    const c = controls.current;
    if (shell.current) shell.current.visible = c.mode === "cockpit";
    if (c.mode !== "cockpit") return;
    if (wheel.current) wheel.current.rotation.z = sim.current.renderSteeringWheel;
    if (dash.current) dash.current.visible = c.dashNeon;
    if (doors.current) doors.current.visible = c.doorNeon;
    if (clock.elapsedTime < nextDraw.current) return;
    nextDraw.current = clock.elapsedTime + 1 / 12;
    drawCluster(ctx, id, sim.current, c.engine);
    screen.needsUpdate = true;
  });
  const suv = id === "toyota-fortuner";
  const ferrari = id === "ferrari-laferrari";
  const { eye, dialY } = garageSeats[id];
  const x = eye[0];
  const accent = suv ? "#6cbcff" : ferrari ? "#faad59" : "#ff9464";
  const upholstery = suv ? "#26292d" : "#242222";
  const panelHeight = dialY - 0.23;
  return (
    <group ref={shell} visible={false}>
      {!ferrari && (
        <>
          <RoundedBox
            args={[suv ? 1.68 : 1.48, 0.26, 0.49]}
            radius={0.045}
            smoothness={2}
            position={[0, dialY - 0.20, -0.68]}
          >
            <meshStandardMaterial color={upholstery} roughness={0.83} bumpMap={grain} bumpScale={0.002} />
          </RoundedBox>
          <mesh position={[0, dialY - 0.44, -0.87]}>
            <boxGeometry args={[suv ? 1.65 : 1.44, 0.45, 0.11]} />
            <meshStandardMaterial color="#1d1e21" roughness={0.96} />
          </mesh>
          <mesh position={[0, dialY - 0.58, -0.2]}>
            <boxGeometry args={[suv ? 1.58 : 1.4, 0.04, 1.44]} />
            <meshStandardMaterial color="#161718" roughness={1} />
          </mesh>
          <group position={[suv ? -0.10 : 0.12, panelHeight, -0.405]}>
            <RoundedBox args={[0.285, suv ? 0.176 : 0.13, 0.046]} radius={0.014} smoothness={2}>
              <meshStandardMaterial color={suv ? "#424951" : "#222325"} roughness={0.65} />
            </RoundedBox>
            <mesh position={[0, suv ? 0.016 : -0.013, 0.025]}>
              <planeGeometry args={[0.215, suv ? 0.091 : 0.037]} />
              <meshStandardMaterial
                color={suv ? "#152c40" : "#23160c"}
                emissive={suv ? "#204c71" : "#7f3c12"}
                emissiveIntensity={0.34}
                roughness={0.45}
              />
            </mesh>
            {[-1, 1].map((side) => (
              <mesh key={side} rotation-x={Math.PI / 2} position={[side * 0.109, -0.055, 0.032]}>
                <cylinderGeometry args={[0.013, 0.013, 0.014, 12]} />
                <meshStandardMaterial color={suv ? "#838a92" : "#74706b"} roughness={0.54} />
              </mesh>
            ))}
            {!suv && [0.019, 0.032, 0.045].map((y) => (
              <mesh key={y} position={[0, y, 0.028]}>
                <boxGeometry args={[0.208, 0.0035, 0.007]} />
                <meshStandardMaterial color="#101114" roughness={0.8} />
              </mesh>
            ))}
          </group>
          <RoundedBox
            args={[0.47, 0.19, 0.14]}
            radius={0.035}
            smoothness={2}
            position={[x, dialY, -0.525]}
          >
            <meshStandardMaterial color="#1b1c20" roughness={0.78} />
          </RoundedBox>
          <group ref={wheel} position={[x, dialY - 0.15, -0.33]}>
            <mesh>
              <torusGeometry args={[suv ? 0.162 : 0.155, 0.018, 8, 44]} />
              <meshStandardMaterial color="#232428" roughness={0.8} bumpMap={grain} bumpScale={0.0015} />
            </mesh>
            <mesh>
              <boxGeometry args={[0.29, 0.035, 0.024]} />
              <meshStandardMaterial color={suv ? "#686e74" : "#302f31"} roughness={0.62} />
            </mesh>
            <mesh position={[0, -0.052, 0]}>
              <boxGeometry args={[0.041, 0.14, 0.025]} />
              <meshStandardMaterial color="#28292c" roughness={0.75} />
            </mesh>
            <RoundedBox args={[0.116, 0.082, 0.042]} radius={0.022} smoothness={2}>
              <meshStandardMaterial color="#25262a" roughness={0.79} />
            </RoundedBox>
          </group>
          <RoundedBox
            args={[suv ? 1.42 : 1.29, 0.062, 1.34]}
            position={[0, dialY + 0.404, 0.27]}
            radius={0.025}
            smoothness={2}
          >
            <meshStandardMaterial color="#39393c" roughness={0.94} />
          </RoundedBox>
          {[-1, 1].map((side) => (
            <group key={side} position-x={side * (suv ? 0.78 : 0.71)}>
              <RoundedBox
                args={[0.126, 0.32, 1.3]}
                position={[0, dialY - 0.25, -0.01]}
                radius={0.047}
                smoothness={2}
              >
                <meshStandardMaterial color={upholstery} roughness={0.79} bumpMap={grain} bumpScale={0.002} />
              </RoundedBox>
              <RoundedBox
                args={[0.065, 0.62, 0.08]}
                position={[-side * 0.045, dialY + 0.15, -0.55]}
                rotation={[0.64, 0, side * 0.16]}
                radius={0.024}
                smoothness={2}
              >
                <meshStandardMaterial color={suv ? "#4a4c4f" : "#363537"} roughness={0.92} />
              </RoundedBox>
              <mesh position={[-side * 0.07, dialY - 0.196, 0.02]}>
                <boxGeometry args={[0.011, 0.022, 0.63]} />
                <meshStandardMaterial color={suv ? "#596068" : "#3a3636"} roughness={0.5} />
              </mesh>
            </group>
          ))}
          <pointLight position={[x, dialY + 0.13, -0.13]} intensity={0.48} distance={1.2} />
        </>
      )}
      {ferrari && <pointLight position={[-0.24, 0.18, 0.02]} intensity={0.5} distance={1.15} />}
      <mesh position={[x, dialY, ferrari ? -0.50 : -0.449]}>
        <planeGeometry args={ferrari ? [0.22, 0.083] : [0.393, 0.148]} />
        <meshBasicMaterial map={screen} toneMapped={false} />
      </mesh>
      <mesh ref={dash} position={[0, dialY - 0.13, ferrari ? -0.59 : -0.422]}>
        <boxGeometry args={[suv ? 1.49 : 1.27, 0.004, 0.006]} />
        <meshBasicMaterial color={accent} toneMapped={false} />
      </mesh>
      <group ref={doors}>
        {[-1, 1].map((side) => (
          <mesh key={side} position={[side * (suv ? 0.72 : 0.655), dialY - 0.128, -0.012]}>
            <boxGeometry args={[0.006, 0.004, 1.22]} />
            <meshBasicMaterial color={accent} toneMapped={false} />
          </mesh>
        ))}
      </group>
    </group>
  );
}
