import { useEffect, useRef, memo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Sky, Environment, Lightformer } from "@react-three/drei";
import * as T from "three";
import { engineAudio, clickAudio } from "./audio";
import { Drive, type Car, type RoadMap } from "./physics";
import { CityLife } from "./CityLife";
import { City } from "./City";
import { Cabin, type CabinMotion } from "../game/Cabin";
import { FrameBudget } from "./FrameBudget";
import { Porsche } from "../game/Porsche";
export type Controls = {
  apple: import("./apple").ApplePlayer;
  media?: boolean;
  appleAction?: (command: "previous" | "next" | "toggle") => void;
  door?: boolean;
  destination?: { x: number; z: number };
  setTemp?: (v: number) => void;
  toggleMusic?: () => void;
  temp: number;
  music: boolean;
  quality: string;
  car: Car;
  mode: "cockpit" | "fpv";
  keys: Set<string>;
  reset: number;
  left: boolean;
  right: boolean;
  wipers: boolean;
  lights: boolean;
  interior: boolean;
  startUntil?: number;
  engine: boolean;
  map: RoadMap;
  time: "day" | "evening" | "night";
};
function DriveSceneImpl({
  controls,
  hud,
  map,
  time,
  onReady,
  car,
}: {
  map: RoadMap;
  time: Controls["time"];
  car: Car;
  onReady: () => void;
  controls: { current: Controls };
  hud: { current: HTMLDivElement | null };
}) {
  const sim = useRef(new Drive(map)),
    cabin = useRef<T.Group>(null),
    rig = useRef<T.Group>(null),
    sun = useRef<T.DirectionalLight>(null),
    motion = useRef<CabinMotion>({
      steer: 0,
      speed: 0,
      x: 0,
      z: 0,
      yaw: 0,
      gear: 1,
      left: false,
      right: false,
      wipers: false,
      lights: false,
      interior: false,
    }),
    beam = useRef<T.SpotLight>(null),
    beam2 = useRef<T.SpotLight>(null),
    blink = useRef(-1),
    ready = useRef(false),
    last = useRef(0),
    timer = useRef(0),
    look = useRef({ x: 0, y: 0 }),
    focus = useRef(0),
    head = useRef({ x: 0, y: 0 }),
    scratch = useRef({
      q: new T.Quaternion(),
      e: new T.Euler(),
      v: new T.Vector3(),
    });
  const { camera, gl, scene } = useThree();
  useEffect(() => {
    const c = gl.domElement;
    const move = (e: PointerEvent) => {
      if (e.buttons & 1) {
        head.current.x = T.MathUtils.clamp(
          head.current.x - e.movementX * 0.003,
          -1.15,
          1.15,
        );
        head.current.y = T.MathUtils.clamp(
          head.current.y - e.movementY * 0.003,
          -0.28,
          0.32,
        );
      }
    };
    const reset = () => {
      head.current.x = head.current.y = 0;
    };
    c.addEventListener("pointermove", move);
    c.addEventListener("dblclick", reset);
    const light = sun.current;
    if (light) scene.add(light.target);
    const spots = [beam.current, beam2.current];
    for (const spot of spots)
      if (spot && rig.current) {
        spot.target.position.set(spot.position.x, -0.65, -24);
        rig.current.add(spot.target);
      }
    return () => {
      c.removeEventListener("pointermove", move);
      c.removeEventListener("dblclick", reset);
      if (light) scene.remove(light.target);
      for (const spot of spots) if (spot) spot.target.removeFromParent();
    };
  }, [gl, scene]);
  useFrame((_, dt) => {
    const c = controls.current,
      s = sim.current,
      k = c.keys;
    if (last.current !== c.reset) {
      head.current.x = head.current.y = 0;
      c.door = false;
      c.media = false;
      s.reset(c.map);
      c.destination = undefined;
      last.current = c.reset;
    }
    s.map = c.map;
    const gas =
        Number(k.has("KeyW") || k.has("ArrowUp")) -
        Number(k.has("KeyS") || k.has("ArrowDown")),
      turn =
        Number(k.has("KeyA") || k.has("ArrowLeft")) -
        Number(k.has("KeyD") || k.has("ArrowRight"));
    s.step(
      {
        gas: c.engine && performance.now() >= (c.startUntil ?? 0) ? gas : 0,
        turn,
        drift: k.has("Space"),
        boost: k.has("ShiftLeft") || k.has("ShiftRight"),
      },
      c.car,
      dt,
    );
    if (!ready.current) {
      ready.current = true;
      onReady();
    }
    motion.current.steer = s.steer;
    motion.current.speed = s.speed / 3.6;
    const m = motion.current;
    m.x = s.x;
    m.z = s.z;
    m.yaw = s.yaw;
    m.gear = s.gear;
    m.left = c.left;
    m.right = c.right;
    m.wipers = c.wipers;
    m.lights = c.lights;
    m.interior = c.interior;
    if (beam.current) beam.current.intensity = c.lights ? 1800 : 0;
    if (beam2.current) beam2.current.intensity = c.lights ? 1800 : 0;
    if (cabin.current) cabin.current.visible = c.mode === "cockpit";
    const g = rig.current;
    if (g) {
      const a0 = s.alpha;
      g.position.set(
        T.MathUtils.lerp(s.previousX, s.x, a0),
        0.72,
        T.MathUtils.lerp(s.previousZ, s.z, a0),
      );
      g.rotation.set(
        T.MathUtils.lerp(s.previousPitch, s.pitch, a0),
        T.MathUtils.lerp(s.previousYaw, s.yaw, a0),
        T.MathUtils.lerp(s.previousRoll, s.roll, a0),
        "YXZ",
      );
      const a = scratch.current;
      look.current.x = T.MathUtils.damp(look.current.x, head.current.x, 16, dt);
      look.current.y = T.MathUtils.damp(look.current.y, head.current.y, 16, dt);
      focus.current = T.MathUtils.damp(
        focus.current,
        c.media && c.mode === "cockpit" && car === "porsche" && s.speed < 1
          ? 1
          : 0,
        7,
        dt,
      );
      const zoom = focus.current;
      a.v.set(
        c.mode === "cockpit" ? (car === "porsche" ? -0.34 : -0.38) : 0,
        c.mode === "cockpit" ? (car === "porsche" ? 0.333 : 0.65) : 0.85,
        c.mode === "cockpit" ? (car === "porsche" ? 0.31 : 0.19) : -1.65,
      );
      g.updateWorldMatrix(true, false);
      camera.position.copy(g.localToWorld(a.v));
      camera.quaternion
        .copy(g.quaternion)
        .multiply(
          a.q.setFromEuler(
            a.e.set(
              look.current.y * (1 - zoom) -
                0.17 * zoom -
                (car === "porsche" && c.mode === "cockpit" ? 0.14 : 0),
              look.current.x * (1 - zoom) - 0.46 * zoom,
              0,
              "YXZ",
            ),
          ),
        );
    }
    if (camera instanceof T.PerspectiveCamera) {
      const fov = T.MathUtils.damp(
        camera.fov,
        (car === "porsche" && c.mode === "cockpit"
          ? 69 - 39 * focus.current
          : 65) + Math.min(10, s.speed / 25),
        4,
        Math.min(dt, 0.05),
      );
      if (Math.abs(fov - camera.fov) > 0.001) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
    }
    if (sun.current) {
      sun.current.position.set(s.x + 30, 55, s.z - 25);
      sun.current.target.position.set(s.x, 0, s.z);
      sun.current.target.updateMatrixWorld();
    }
    timer.current += dt;
    if (timer.current >= 0.1) {
      timer.current = 0;
      engineAudio(c.engine, s.speed / 3.6, gas);
      const phase = Math.floor(performance.now() / 500);
      if ((c.left || c.right) && phase !== blink.current) {
        blink.current = phase;
        clickAudio();
      }
      if (hud.current)
        hud.current.textContent =
          Math.round(s.speed) +
          " km/h  ·  " +
          (!c.engine ? "P" : s.gear < 0 ? "R" : s.gear) +
          "  ·  Drift " +
          Math.floor(s.score) +
          (s.impact > 0.15 ? " · IMPACT" : "");
    }
  });
  return (
    <>
      {time === "night" ? (
        <color attach="background" args={["#101b30"]} />
      ) : (
        <Sky
          sunPosition={time === "evening" ? [40, 5, -25] : [40, 35, -25]}
          turbidity={time === "evening" ? 6 : 2}
          rayleigh={1}
        />
      )}
      <fog
        attach="fog"
        args={[
          time === "night"
            ? "#101b30"
            : time === "evening"
              ? "#c79b79"
              : "#b5c9d5",
          100,
          260,
        ]}
      />
      <hemisphereLight
        args={["#dceaff", "#6b6559", time === "night" ? 0.38 : 0.65]}
      />
      <directionalLight
        ref={sun}
        position={[30, 55, -25]}
        intensity={time === "night" ? 0.16 : time === "evening" ? 1 : 1.6}
        color={time === "evening" ? "#ffb475" : "#ffffff"}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-40}
        shadow-camera-right={40}
        shadow-camera-top={40}
        shadow-camera-bottom={-40}
        shadow-normalBias={0.025}
      />
      <Environment resolution={64}>
        <Lightformer
          intensity={time === "night" ? 0.3 : 2}
          position={[0, 5, -4]}
          scale={[8, 4, 1]}
        />
      </Environment>
      <City map={map} night={time === "night"} />
      <CityLife key={map + time} sim={sim} map={map} night={time === "night"} />
      <FrameBudget controls={controls} />
      <group ref={rig}>
        <group ref={cabin}>
          {car === "porsche" ? (
            <Porsche controls={controls} sim={sim} />
          ) : (
            <Cabin motion={motion} />
          )}
        </group>
        <spotLight
          ref={beam}
          position={[-0.65, -0.1, -2.1]}
          angle={0.48}
          penumbra={0.65}
          distance={85}
          intensity={0}
          color="#e6f3ff"
        />
        <spotLight
          ref={beam2}
          position={[0.65, -0.1, -2.1]}
          angle={0.48}
          penumbra={0.65}
          distance={85}
          intensity={0}
          color="#e6f3ff"
        />
      </group>
    </>
  );
}

export const DriveScene = memo(DriveSceneImpl);
