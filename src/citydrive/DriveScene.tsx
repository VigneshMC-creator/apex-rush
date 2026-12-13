import { Suspense } from "react";
import { Exterior, outside, type View } from "./Vehicles";
import { DrivingSky } from "./Scenery";
import { useEffect, useRef, memo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import * as T from "three";
import { engineAudio, clickAudio } from "./audio";
import {
  exitAt,
  elevation,
  slope,
  Drive,
  type Car,
  type RoadMap,
} from "./physics";
import { CityLife } from "./CityLife";
import { City } from "./City";
import { Cabin, type CabinMotion } from "../game/Cabin";
import { TireEffects } from "./TireEffects";
import { FrameBudget } from "./FrameBudget";
import { Porsche } from "../game/Porsche";
export type Controls = {
  apple: import("./apple").ApplePlayer;
  media?: boolean;
  center?: () => void;
  localTitle?: string;
  openAudio?: () => void;
  appleAction?: (command: "previous" | "next" | "toggle") => void;
  travel?: (map: RoadMap) => void;
  door?: boolean;
  destination?: import("./Navigation").Point;
  setTemp?: (v: number) => void;
  toggleMusic?: () => void;
  temp: number;
  music: boolean;
  quality: string;
  car: Car;
  mode: View;
  paint?: string;
  here?: { x: number; z: number };
  keys: Set<string>;
  reset: number;
  left: boolean;
  right: boolean;
  signalStarted?: number;
  signalOn?: boolean;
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
    previousSignalStart = useRef(0),
    beamTarget = useRef<T.Object3D>(null),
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
  const view = useRef<Controls["mode"]>("cockpit");
  const { camera, gl, scene } = useThree();
  useEffect(() => {
    const c = gl.domElement;
    const fingers = new Map<number, { x: number; y: number }>();
    const down = (e: PointerEvent) => {
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      c.setPointerCapture(e.pointerId);
    };
    const up = (e: PointerEvent) => {
      fingers.delete(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      const last = fingers.get(e.pointerId);
      if (last && e.buttons & 1) {
        const dx = e.clientX - last.x,
          dy = e.clientY - last.y;
        last.x = e.clientX;
        last.y = e.clientY;
        const sensitivity = e.pointerType === "touch" ? 0.006 : 0.003;
        head.current.x = T.MathUtils.clamp(
          head.current.x - dx * sensitivity,
          controls.current.mode === "orbit" ? -20 : -1.15,
          controls.current.mode === "orbit" ? 20 : 1.15,
        );
        head.current.y = T.MathUtils.clamp(
          head.current.y - dy * sensitivity,
          -0.28,
          0.32,
        );
      }
    };
    const reset = () => {
      head.current.x = head.current.y = 0;
    };
    controls.current.center = reset;
    c.addEventListener("pointerdown", down);
    c.addEventListener("pointerup", up);
    c.addEventListener("lostpointercapture", up);
    c.addEventListener("pointercancel", up);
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
      c.removeEventListener("pointerdown", down);
      c.removeEventListener("pointerup", up);
      c.removeEventListener("lostpointercapture", up);
      c.removeEventListener("pointercancel", up);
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
    if (c.mode !== view.current) {
      view.current = c.mode;
      head.current.x = head.current.y = look.current.x = look.current.y = 0;
      focus.current = 0;
    }
    if (last.current !== c.reset) {
      head.current.x = head.current.y = 0;
      c.door = false;
      c.media = false;
      s.reset(c.map);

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
    c.here = s;
    const nextMap = exitAt(c.map, s.x, s.z);
    if (nextMap) c.travel?.(nextMap);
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
    const signalPhase =
      c.left || c.right
        ? Math.floor((performance.now() - (c.signalStarted ?? 0)) / 440)
        : -1;
    c.signalOn = signalPhase >= 0 && signalPhase % 2 === 0;
    if (
      signalPhase !== blink.current ||
      (c.signalStarted ?? 0) !== previousSignalStart.current
    ) {
      blink.current = signalPhase;
      previousSignalStart.current = c.signalStarted ?? 0;
      if (signalPhase >= 0) clickAudio();
    }
    for (const lamp of [beam.current, beam2.current]) {
      if (!lamp || !beamTarget.current) continue;
      lamp.target = beamTarget.current;
      lamp.intensity = c.lights ? 1750 : 0;
    }
    if (cabin.current)
      cabin.current.visible = c.mode === "cockpit" || c.mode === "wide";
    const g = rig.current;
    if (g) {
      const a0 = s.alpha;
      g.position.set(
        T.MathUtils.lerp(s.previousX, s.x, a0),
        0.72,
        T.MathUtils.lerp(s.previousZ, s.z, a0),
      );
      const grade = map === "city" ? slope(g.position.z) : 0;
      if (map === "city") g.position.y += elevation(g.position.z);
      g.rotation.set(
        T.MathUtils.lerp(s.previousPitch, s.pitch, a0) -
          Math.atan(grade * Math.cos(s.yaw)),
        T.MathUtils.lerp(s.previousYaw, s.yaw, a0),
        T.MathUtils.lerp(s.previousRoll, s.roll, a0) -
          Math.atan(grade * Math.sin(s.yaw)),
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
        c.mode === "cockpit"
          ? car === "porsche"
            ? 0.333
            : 0.65
          : c.mode === "wide"
            ? 0.34
            : 0.85,
        c.mode === "cockpit"
          ? car === "porsche"
            ? 0.31
            : 0.19
          : c.mode === "wide"
            ? 0.64
            : -1.65,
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
                (car === "porsche" && c.mode === "cockpit"
                  ? 0.14
                  : c.mode === "wide"
                    ? 0.24
                    : 0),
              look.current.x * (1 - zoom) - 0.46 * zoom,
              0,
              "YXZ",
            ),
          ),
        );
      if (outside(c.mode)) {
        const theta =
          g.rotation.y +
          (c.mode === "front"
            ? Math.PI + 0.5
            : c.mode === "side"
              ? Math.PI / 2
              : c.mode === "orbit"
                ? 0.74
                : 0) +
          look.current.x;
        const radius =
          (c.mode === "chase" ? 6.6 : 5.25) *
          Math.max(1, 1.25 / ((camera as T.PerspectiveCamera).aspect || 1));
        camera.position.set(
          g.position.x + radius * Math.sin(theta),
          g.position.y +
            radius *
              (c.mode === "chase" ? 0.31 : c.mode === "side" ? 0.12 : 0.19) +
            look.current.y * 3,
          g.position.z + radius * Math.cos(theta),
        );
        camera.position.y = Math.max(
          camera.position.y,
          (map === "city" ? elevation(camera.position.z) : 0) + 0.62,
        );
        camera.lookAt(g.position.x, g.position.y + 0.02, g.position.z);
      }
    }
    if (camera instanceof T.PerspectiveCamera) {
      const fov = T.MathUtils.damp(
        camera.fov,
        (car === "porsche" && c.mode === "cockpit"
          ? 69 - Math.min(39, Math.max(9, camera.aspect * 24)) * focus.current
          : outside(c.mode)
            ? 47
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
      sun.current.position.set(
        s.x + (time === "evening" ? -13 : 30),
        time === "evening" ? 10 : 55,
        s.z - (time === "evening" ? 55 : 25),
      );
      sun.current.target.position.set(s.x, 0, s.z);
      sun.current.target.updateMatrixWorld();
    }
    timer.current += dt;
    if (timer.current >= 0.1) {
      timer.current = 0;
      engineAudio(c.engine, s.speed / 3.6, gas);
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
        <DrivingSky sunset={time === "evening"} />
      )}
      <fog
        attach="fog"
        args={[
          time === "night"
            ? "#101b30"
            : time === "evening"
              ? "#c79b79"
              : "#b5c9d5",
          78,
          415,
        ]}
      />
      <hemisphereLight
        args={[
          time === "evening" ? "#c7d6ff" : "#e1efff",
          time === "evening" ? "#886177" : "#86818b",
          time === "night" ? 0.55 : 1.02,
        ]}
      />
      <directionalLight
        ref={sun}
        position={[30, 55, -25]}
        intensity={time === "night" ? 0.16 : time === "evening" ? 1.55 : 1.9}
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
      <City map={map} night={time !== "day"} />
      <CityLife key={map + time} sim={sim} map={map} night={time !== "day"} />
      <FrameBudget controls={controls} />
      <TireEffects sim={sim} controls={controls} />
      <group ref={rig}>
        <Suspense fallback={null}>
          <Exterior controls={controls} sim={sim} />
        </Suspense>
        <group ref={cabin}>
          {car === "porsche" ? (
            <Porsche controls={controls} sim={sim} />
          ) : (
            <Cabin motion={motion} />
          )}
        </group>
        <object3D ref={beamTarget} position={[0, -1.9, -25]} />
        <spotLight
          ref={beam}
          position={[-0.65, -0.1, -2.1]}
          angle={0.28}
          penumbra={0.65}
          distance={85}
          intensity={0}
          color="#e6f3ff"
        />
        <spotLight
          ref={beam2}
          position={[0.65, -0.1, -2.1]}
          angle={0.28}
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
