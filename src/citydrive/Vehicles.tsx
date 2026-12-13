import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as T from "three";
import {
  vehicles,
  trafficPose,
  elevation,
  slope,
  type Drive,
  type RoadMap,
} from "./physics";
import type { Controls } from "./DriveScene";
export const cameras = [
  "cockpit",
  "chase",
  "front",
  "side",
  "orbit",
  "fpv",
  "wide",
] as const;
export type View = (typeof cameras)[number];
export function outside(view: View) {
  return view !== "wide" && view !== "cockpit" && view !== "fpv";
}
const paints = [
  "#116bd8",
  "#ccd3da",
  "#aa282e",
  "#f3f5ed",
  "#354f61",
  "#e5af28",
];
const material: Record<string, string> = {
  paint: "#ffffff",
  glass: "#19354a",
  trim: "#1e2328",
  tyre: "#16191c",
  chrome: "#73797e",
  alloy: "#313840",
  brake: "#c64b2a",
  lamp: "#e3f9ff",
  rear: "#cb1527",
  plate: "#edead5",
};
function useShadow() {
  const map = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext("2d")!,
      data = ctx.createImageData(128, 128);
    for (let i = 0; i < 128 ** 2; i++) {
      const x = ((i % 128) - 64) / 64,
        y = (Math.floor(i / 128) - 64) / 64;
      data.data[i * 4 + 3] =
        203 * Math.max(0, 1 - (x ** 4 + y ** 4) ** 0.55) ** 1.6;
    }
    ctx.putImageData(data, 0, 0);
    return new T.CanvasTexture(canvas);
  }, []);
  useEffect(() => () => map.dispose(), [map]);
  return map;
}
export function Traffic(props: {
  map: RoadMap;
  sim: { current: Drive };
  night: boolean;
}) {
  return (
    <>
      <TrafficBand {...props} near />
      <TrafficBand {...props} near={false} />
    </>
  );
}
function TrafficBand({
  map,
  sim,
  night,
  near,
}: {
  map: RoadMap;
  sim: { current: Drive };
  night: boolean;
  near: boolean;
}) {
  const { scene } = useGLTF(near ? "./near.glb" : "./traffic.glb");
  const shadow = useShadow(),
    shade = useRef<T.InstancedMesh>(null);
  const pieces = useMemo(
    () =>
      scene.children
        .filter((o): o is T.Mesh => o instanceof T.Mesh)
        .map((m) => {
          if (!m.geometry.attributes.normal) m.geometry.computeVertexNormals();
          return m;
        }),
    [scene],
  );
  const batches = useRef<T.InstancedMesh[]>([]);
  const temp = useMemo(
    () => ({
      o: new T.Object3D(),
      pose: { x: 0, z: 0, yaw: 0, vx: 0, vz: 0 },
      offset: new T.Matrix4().makeTranslation(2.29, 0.16, 0),
    }),
    [],
  );
  useLayoutEffect(() => {
    pieces.forEach((m, k) => {
      const batch = batches.current[k];
      batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
      if (m.name === "paint")
        for (let i = 0; i < vehicles; i++)
          batch.setColorAt(i, new T.Color(paints[i % paints.length]));
    });
  }, [pieces]);
  useFrame(({ camera }) => {
    const { o, pose: p, offset } = temp;
    let count = 0;
    for (let i = 0; i < (map === "city" ? vehicles : 6); i++) {
      trafficPose(map, i, sim.current.renderTime, p);
      const d = (camera.position.x - p.x) ** 2 + (camera.position.z - p.z) ** 2;
      if (d > 172 ** 2 || d < 24 ** 2 !== near) continue;
      o.position.set(p.x, map === "city" ? elevation(p.z) : 0, p.z);
      o.rotation.set(
        map === "city" ? -Math.atan(slope(p.z)) : 0,
        p.yaw - Math.PI / 2,
        0,
      );
      o.scale.set(1, 1, 1);
      o.position.y += 0.041;
      o.updateMatrix();
      shade.current!.setMatrixAt(count, o.matrix);
      o.position.y -= 0.041;
      o.scale.set(0.91, 1, 0.97);
      o.updateMatrix();
      o.matrix.multiply(offset);
      for (let j = 0; j < pieces.length; j++) {
        const m = batches.current[j];
        m.setMatrixAt(count, o.matrix);
        if (m.instanceColor && m.userData[count] !== i) {
          m.setColorAt(count, new T.Color(paints[i % paints.length]));
          m.instanceColor.needsUpdate = true;
          m.userData[count] = i;
        }
      }
      count++;
    }
    shade.current!.count = count;
    shade.current!.instanceMatrix.needsUpdate = true;
    for (const m of batches.current) {
      m.count = count;
      m.instanceMatrix.needsUpdate = true;
    }
  });
  return (
    <>
      <instancedMesh
        ref={shade}
        args={[undefined, undefined, vehicles]}
        frustumCulled={false}
      >
        <boxGeometry args={[5.8, 0.002, 3.2]} />
        <meshBasicMaterial map={shadow} transparent depthWrite={false} />
      </instancedMesh>
      {pieces.map((m, i) => (
        <instancedMesh
          key={m.name}
          ref={(v) => {
            if (v) batches.current[i] = v;
          }}
          args={[m.geometry, undefined, vehicles]}
          frustumCulled={false}
        >
          <meshStandardMaterial
            side={T.DoubleSide}
            color={material[m.name]}
            metalness={m.name === "paint" ? 0.4 : 0.16}
            roughness={m.name === "tyre" ? 0.85 : 0.29}
            emissive={
              m.name === "rear"
                ? "#ff1520"
                : m.name === "lamp"
                  ? "#fff6d8"
                  : "#000"
            }
            emissiveIntensity={night ? 1.6 : 0.18}
          />
        </instancedMesh>
      ))}
    </>
  );
}
export function Exterior({ controls }: { controls: { current: Controls } }) {
  const file = useGLTF("./exterior.glb"),
    shade = useRef<T.Mesh>(null),
    shadow = useShadow();
  const car = useMemo(() => {
    const body = file.scene.clone();

    const paints = new Set<T.MeshStandardMaterial>(),
      owned = new Set<T.MeshStandardMaterial>();
    const target = new T.WebGLCubeRenderTarget(128, {
      generateMipmaps: true,
      minFilter: T.LinearMipmapLinearFilter,
    });
    const probe = new T.CubeCamera(0.3, 380, target);
    const lamps: T.MeshStandardMaterial[] = [],
      tail: T.MeshStandardMaterial[] = [];
    body.traverse((o) => {
      if (!(o instanceof T.Mesh)) return;
      const name = o.material.name;
      if (
        ![
          "body_main",
          "windows",
          "rim_chrome",
          "lights",
          "red_light_main",
        ].includes(name)
      )
        return;
      const m = (o.material = o.material.clone() as T.MeshStandardMaterial);
      owned.add(m);
      if (name === "body_main") {
        paints.add(m);
        m.roughness = 0.19;
        m.metalness = 0.44;
      }
      if (name === "windows") {
        m.color.set("#213345");
        m.roughness = 0.13;
        m.metalness = 0.44;
      }
      if (name === "lights") lamps.push(m);
      if (name === "red_light_main") tail.push(m);
      if (name === "windows" || name === "body_main") {
        m.envMap = target.texture;
        m.envMapIntensity = 0.86;
      }
    });
    return { body, paints, probe, owned, target, lamps, tail, sceneKey: "" };
  }, [file]);
  useEffect(
    () => () => {
      car.target.dispose();
      car.owned.forEach((m) => m.dispose());
    },
    [car],
  );
  useFrame(({ gl, scene }) => {
    const c = controls.current;
    const active = outside(c.mode) && c.car === "porsche";
    car.body.visible = active;
    shade.current!.visible = active;
    if (!active) return;
    if (car.sceneKey !== c.time + c.map) {
      car.sceneKey = c.time + c.map;
      car.body.visible = shade.current!.visible = false;
      car.body.parent!.getWorldPosition(car.probe.position);
      car.probe.position.y += 0.85;
      const auto = gl.shadowMap.autoUpdate;
      gl.shadowMap.autoUpdate = false;
      try {
        car.probe.update(gl, scene);
      } finally {
        gl.shadowMap.autoUpdate = auto;
        car.body.visible = shade.current!.visible = true;
      }
    }
    for (const m of car.paints) m.color.set(c.paint || "#1263ea");
    for (const m of car.lamps)
      m.emissive.setHex(c.lights ? 0xc4ddff : 0x000000);
    for (const m of car.tail)
      m.emissive.setHex(
        c.keys.has("KeyS") || c.keys.has("ArrowDown")
          ? 0xff0301
          : c.lights
            ? 0x630000
            : 0x150000,
      );
  });
  return (
    <>
      <mesh ref={shade} rotation-x={-Math.PI / 2} position={[0, -0.67, 0]}>
        <planeGeometry args={[3.6, 6.6]} />
        <meshBasicMaterial map={shadow} transparent depthWrite={false} />
      </mesh>
      <primitive
        object={car.body}
        position={[0, -0.56, -2.29]}
        rotation-y={Math.PI / 2}
      />
    </>
  );
}
