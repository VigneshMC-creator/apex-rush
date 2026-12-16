import { useEffect, useMemo, useRef } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import * as T from "three";
import type { Controls } from "./DriveScene";
import type { Drive, ExteriorCar } from "./physics";
import { drawCockpitDisplay, operateCockpitDisplay, resizeCockpitDisplay } from "./CockpitDisplay";
import { setCabinNeon } from "./CabinNeon";
import { seededRandom } from "./LookoutCorridor";

export const garageSeats = {
  "bmw-e30": { eye: [-0.35, 0.45, 0.29], pitch: -0.13, dialY: 0.23 },
  "ferrari-laferrari": { eye: [-0.30, 0.14, 0.12], pitch: -0.07, dialY: 0.035 },
} as const;

function screenRegion(bottom: number, top: number, left = 0, right = 1) {
  const geometry = new T.PlaneGeometry();
  const uv = geometry.getAttribute("uv");
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, T.MathUtils.lerp(left, right, uv.getX(i)), T.MathUtils.lerp(bottom, top, uv.getY(i)));
  return geometry;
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
  const neon = useMemo(() => new T.MeshBasicMaterial({ toneMapped: false }), []);
  const instruments = useMemo(() => screenRegion(0, 176 / 512, 0.16, 0.84), []);
  const infotainment = useMemo(() => screenRegion(176 / 512, 1), []);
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
    canvas.width = 1024;
    canvas.height = 512;
    const screen = new T.CanvasTexture(canvas);
    screen.colorSpace = T.SRGBColorSpace;
    screen.generateMipmaps = false;
    screen.minFilter = T.LinearFilter;
    return { ctx: canvas.getContext("2d")!, screen };
  }, []);
  useEffect(() => () => {
    screen.dispose();
    grain.dispose();
    neon.dispose();
    instruments.dispose();
    infotainment.dispose();
  }, [grain, screen, neon, instruments, infotainment]);
  useFrame(({ clock }) => {
    const c = controls.current;
    if (shell.current) shell.current.visible = c.mode === "cockpit";
    if (c.mode !== "cockpit") return;
    if (wheel.current) wheel.current.rotation.z = sim.current.renderSteeringWheel;
    if (dash.current) dash.current.visible = c.dashNeon;
    if (doors.current) doors.current.visible = c.doorNeon;
    setCabinNeon(neon.color, c.neonColor, clock.elapsedTime);
    if (clock.elapsedTime < nextDraw.current) return;
    nextDraw.current = clock.elapsedTime + 1 / 12;
    resizeCockpitDisplay(ctx, c);
    drawCockpitDisplay(ctx, c, sim.current);
    screen.needsUpdate = true;
  });
  const ferrari = id === "ferrari-laferrari";
  const { eye, dialY } = garageSeats[id];
  const x = eye[0];
  const upholstery = "#242222";
  const centerX = 0.12;
  const centerY = ferrari ? dialY - 0.024 : dialY;
  const centerZ = ferrari ? -0.57 : -0.449;
  const screenWidth = ferrari ? 0.36 : 0.45;
  const clickScreen = (event: ThreeEvent<MouseEvent>) => {
    if (controls.current.mode !== "cockpit" || event.delta > 5 || !event.uv) return;
    operateCockpitDisplay(
      controls.current,
      sim.current,
      event.uv.x * 1024,
      (1 - event.uv.y) * 512,
    );
  };
  return (
    <group ref={shell} visible={false}>
      {!ferrari && (
        <>
          <RoundedBox
            args={[1.48, 0.26, 0.49]}
            radius={0.045}
            smoothness={2}
            position={[0, dialY - 0.20, -0.68]}
          >
            <meshStandardMaterial color={upholstery} roughness={0.83} bumpMap={grain} bumpScale={0.002} />
          </RoundedBox>
          <mesh position={[0, dialY - 0.44, -0.87]}>
            <boxGeometry args={[1.44, 0.45, 0.11]} />
            <meshStandardMaterial color="#1d1e21" roughness={0.96} />
          </mesh>
          <mesh position={[0, dialY - 0.58, -0.2]}>
            <boxGeometry args={[1.4, 0.04, 1.44]} />
            <meshStandardMaterial color="#161718" roughness={1} />
          </mesh>
          <RoundedBox
            args={[Math.abs(centerX - x) + 0.459, 0.178, 0.065]}
            radius={0.022}
            smoothness={2}
            position={[(centerX + x) / 2, dialY, -0.484]}
          >
            <meshStandardMaterial color="#1b1c20" roughness={0.78} />
          </RoundedBox>
          <group ref={wheel} position={[x, dialY - 0.15, -0.33]}>
            <mesh>
              <torusGeometry args={[0.155, 0.018, 8, 44]} />
              <meshStandardMaterial color="#232428" roughness={0.8} bumpMap={grain} bumpScale={0.0015} />
            </mesh>
            <mesh>
              <boxGeometry args={[0.29, 0.035, 0.024]} />
              <meshStandardMaterial color={"#302f31"} roughness={0.62} />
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
            args={[1.29, 0.062, 1.34]}
            position={[0, dialY + 0.404, 0.27]}
            radius={0.025}
            smoothness={2}
          >
            <meshStandardMaterial color="#39393c" roughness={0.94} />
          </RoundedBox>
          {[-1, 1].map((side) => (
            <group key={side} position-x={side * (0.71)}>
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
                <meshStandardMaterial color={"#363537"} roughness={0.92} />
              </RoundedBox>
              <mesh position={[-side * 0.07, dialY - 0.196, 0.02]}>
                <boxGeometry args={[0.011, 0.022, 0.63]} />
                <meshStandardMaterial color={"#3a3636"} roughness={0.5} />
              </mesh>
            </group>
          ))}
          <pointLight position={[x, dialY + 0.13, -0.13]} intensity={0.48} distance={1.2} />
        </>
      )}
      {ferrari && <pointLight position={[-0.24, 0.18, 0.02]} intensity={0.5} distance={1.15} />}
      <mesh
        geometry={instruments}
        position={[x, dialY, ferrari ? -0.50 : -0.449]}
        scale={ferrari ? [0.25, 0.064, 1] : [0.393, 0.10, 1]}
      >
        <meshBasicMaterial map={screen} toneMapped={false} />
      </mesh>
      {ferrari && (
        <RoundedBox
          args={[screenWidth + 0.032, 0.158, 0.04]}
          radius={0.012}
          smoothness={2}
          position={[centerX, centerY, centerZ - 0.022]}
        >
          <meshStandardMaterial color="#171a1e" roughness={0.55} />
        </RoundedBox>
      )}
      <mesh
        name="Garage cockpit navigation display"
        geometry={infotainment}
        position={[centerX, centerY, centerZ + 0.002]}
        scale={[screenWidth, 0.145, 1]}
        onClick={clickScreen}
      >
        <meshBasicMaterial map={screen} toneMapped={false} />
      </mesh>
      <mesh ref={dash} position={[0, dialY - 0.13, ferrari ? -0.59 : -0.422]}>
        <boxGeometry args={[1.27, 0.004, 0.006]} />
        <primitive object={neon} attach="material" />
      </mesh>
      <group ref={doors}>
        {[-1, 1].map((side) => (
          <mesh key={side} position={[side * (0.655), dialY - 0.128, -0.012]}>
            <boxGeometry args={[0.006, 0.004, 1.22]} />
            <primitive object={neon} attach="material" />
          </mesh>
        ))}
      </group>
    </group>
  );
}
