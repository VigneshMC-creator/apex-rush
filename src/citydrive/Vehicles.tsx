import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as T from "three";
import {
  vehicles,
  trafficPose,
  elevation,
  porscheBodyOffset,
  frontWheelAngle,
  tireContactHeight,
  vehicleSpecs,
  slope,
  type Car,
  type Drive,
  type RoadMap,
} from "./physics";
import type { Controls } from "./DriveScene";
import { OptionalAsset } from "./OptionalAsset";
import { radiatorTexture } from "./Scenery";
import { automotivePaint, exteriorGlass, rubberDetail } from "./VehicleFinish";
import {
  partitionFaces,
  splitWheelGeometry,
  wheelCenters,
} from "./PorscheWheels";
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
const roadCameras = ["chase", "front", "side", "orbit", "fpv", "cockpit"] as const;
export function vehicleCameras(car: Car): readonly View[] {
  return car === "porsche" ? cameras : roadCameras;
}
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
export function useShadow() {
  const map = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext("2d")!,
      data = ctx.createImageData(128, 128);
    for (let i = 0; i < 128 ** 2; i++) {
      const x = ((i % 128) - 64) / 64,
        y = (Math.floor(i / 128) - 64) / 64;
      data.data[i * 4 + 3] =
        215 * Math.max(0, 1 - (x ** 4 + y ** 4) ** 0.55) ** 1.75;
    }
    ctx.putImageData(data, 0, 0);
    return new T.CanvasTexture(canvas);
  }, []);
  useEffect(() => () => map.dispose(), [map]);
  return map;
}
const trafficVariants = {
  "bmw-e30": [9, 20],
} as const;
type TrafficVariantId = keyof typeof trafficVariants;
const variantRanges: Record<TrafficVariantId, number> = {
  "bmw-e30": 70,
};
type TrafficProps = {
  map: RoadMap;
  sim: { current: Drive };
  night: boolean;
};

export function Traffic(props: TrafficProps) {
  const ready = useRef(new Map<number, number>()).current;
  return (
    <>
      <TrafficBand {...props} near replacements={ready} />
      <TrafficBand {...props} near={false} replacements={ready} />
      {props.map === "city" &&
        (Object.keys(trafficVariants) as TrafficVariantId[]).map((variant) => (
          <OptionalAsset key={variant}>
            <TrafficVariant id={variant} sim={props.sim} replacements={ready} />
          </OptionalAsset>
        ))}
    </>
  );
}

function TrafficVariant({
  id,
  sim,
  replacements,
}: {
  id: TrafficVariantId;
  sim: TrafficProps["sim"];
  replacements: Map<number, number>;
}) {
  const { scene } = useGLTF(`./traffic-variants/${id}.glb`);
  const ids = trafficVariants[id];
  const meshes = useMemo(() => {
    scene.updateMatrixWorld(true);
    const parts: { mesh: T.Mesh; local: T.Matrix4 }[] = [];
    scene.traverse((object) => {
      if (!(object instanceof T.Mesh)) return;
      if (!object.geometry.hasAttribute("normal")) {
        object.geometry.computeVertexNormals();
        if (object.material instanceof T.MeshStandardMaterial) {
          object.material.flatShading = false;
          object.material.needsUpdate = true;
        }
      }
      parts.push({ mesh: object, local: object.matrixWorld.clone() });
    });
    return parts;
  }, [scene]);
  const batches = useRef<T.InstancedMesh[]>([]);
  const transform = useMemo(() => new T.Object3D(), []);
  const instance = useMemo(() => new T.Matrix4(), []);
  const pose = useMemo(() => ({ x: 0, z: 0, yaw: 0, vx: 0, vz: 0 }), []);
  useLayoutEffect(() => {
    for (const index of ids) replacements.set(index, variantRanges[id]);
    for (const batch of batches.current) {
      batch.count = 0;
      batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
    }
    return () => {
      for (const index of ids) replacements.delete(index);
    };
  }, [id, ids, replacements]);
  useFrame(({ camera }) => {
    let count = 0;
    for (const index of ids) {
      trafficPose("city", index, sim.current.renderTime, pose);
      const distance =
        (camera.position.x - pose.x) ** 2 + (camera.position.z - pose.z) ** 2;
      if (distance > variantRanges[id] ** 2) continue;
      transform.position.set(pose.x, elevation(pose.z), pose.z);
      transform.rotation.set(
        0,
        pose.yaw + Math.PI / 2,
        -Math.atan(Math.cos(pose.yaw) * slope(pose.z)),
        "YXZ",
      );
      transform.updateMatrix();
      for (const [i, batch] of batches.current.entries()) {
        instance.multiplyMatrices(transform.matrix, meshes[i].local);
        batch.setMatrixAt(count, instance);
      }
      count++;
    }
    for (const batch of batches.current) {
      batch.count = count;
      if (count) {
        batch.instanceMatrix.needsUpdate = true;
        batch.computeBoundingSphere();
      }
    }
  });
  return meshes.map(({ mesh }, index) => (
    <instancedMesh
      key={mesh.uuid}
      ref={(batch) => {
        if (batch) batches.current[index] = batch;
      }}
      args={[mesh.geometry, mesh.material, ids.length]}
      dispose={null}
    />
  ));
}

function TrafficBand({
  map,
  sim,
  night,
  near,
  replacements,
}: TrafficProps & { near: boolean; replacements: Map<number, number> }) {
  const { scene } = useGLTF(near ? "./near.glb" : "./traffic.glb");
  const shadow = useShadow(),
    shade = useRef<T.InstancedMesh>(null);
  const pieces = useMemo(
    () =>
      scene.children
        .filter((o): o is T.Mesh => o instanceof T.Mesh)
        .flatMap(({ name, geometry }) => {
          if (!geometry.attributes.normal) geometry.computeVertexNormals();
          if (!near || !["tyre", "alloy", "chrome"].includes(name))
            return [{ name, geometry, wheel: -1, owned: false }];

          const parts = splitWheelGeometry(
            geometry,
            new T.Matrix4(),
            (point, wheel) =>
              name !== "chrome" ||
              (Math.abs(point.z) > 0.86 &&
                Math.hypot(point.x - wheel.x, point.y - wheel.y) <
                  wheel.radius),
          );
          const result = parts.wheels.flatMap((piece, wheel) =>
            piece ? [{ name, geometry: piece, wheel, owned: true }] : [],
          );
          if (parts.body)
            result.push({ name, geometry: parts.body, wheel: -1, owned: true });
          return result;
        }),
    [scene, near],
  );
  useEffect(
    () => () => {
      for (const piece of pieces) if (piece.owned) piece.geometry.dispose();
    },
    [pieces],
  );
  const batches = useRef<T.InstancedMesh[]>([]);
  const temp = useMemo(
    () => ({
      o: new T.Object3D(),
      pose: { x: 0, z: 0, yaw: 0, vx: 0, vz: 0 },
      offset: new T.Matrix4().makeTranslation(2.29, 0.16, 0),
      spun: new T.Matrix4(),
      rotation: new T.Matrix4(),
      rotatedPivot: new T.Vector3(),
      originalPivot: new T.Vector3(),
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
    const {
      o,
      pose: p,
      offset,
      spun,
      rotation,
      rotatedPivot,
      originalPivot,
    } = temp;
    let count = 0,
      shadowCount = 0;
    for (let i = 0; i < (map === "city" ? vehicles : 6); i++) {
      trafficPose(map, i, sim.current.renderTime, p);
      const d = (camera.position.x - p.x) ** 2 + (camera.position.z - p.z) ** 2;
      if (d > 118 ** 2 || d < 22 ** 2 !== near) continue;
      o.position.set(p.x, map === "city" ? elevation(p.z) : 0, p.z);
      o.rotation.set(
        map === "city" ? -Math.atan(slope(p.z)) : 0,
        p.yaw - Math.PI / 2,
        0,
      );
      o.scale.set(1, 1, 1);
      o.position.y += 0.041;
      o.updateMatrix();
      shade.current!.setMatrixAt(shadowCount++, o.matrix);
      const replacementRange = replacements.get(i);
      if (replacementRange !== undefined && d <= replacementRange ** 2)
        continue;
      o.position.y -= 0.041;
      o.scale.set(0.91, 1, 0.97);
      o.updateMatrix();
      o.matrix.multiply(offset);
      // The heading convention makes the path coordinate increase in the
      // forward direction. It stays constant while stopped at a light.
      const traveled = p.x * Math.sin(p.yaw) + p.z * Math.cos(p.yaw);
      let previousWheel = -1;
      for (let j = 0; j < pieces.length; j++) {
        const m = batches.current[j];
        const { wheel } = pieces[j];
        if (wheel >= 0 && wheel !== previousWheel) {
          const { pivot, radius } = wheelCenters[wheel];
          rotation.makeRotationZ(-traveled / radius);
          spun.copy(o.matrix);
          spun.multiply(rotation);
          originalPivot.copy(pivot).applyMatrix4(o.matrix);
          rotatedPivot.copy(pivot).applyMatrix4(spun);
          spun.elements[12] += originalPivot.x - rotatedPivot.x;
          spun.elements[13] += originalPivot.y - rotatedPivot.y;
          spun.elements[14] += originalPivot.z - rotatedPivot.z;
        }
        m.setMatrixAt(count, wheel < 0 ? o.matrix : spun);
        previousWheel = wheel;
        if (m.instanceColor && m.userData[count] !== i) {
          m.setColorAt(count, new T.Color(paints[i % paints.length]));
          m.instanceColor.needsUpdate = true;
          m.userData[count] = i;
        }
      }
      count++;
    }
    shade.current!.count = shadowCount;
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
          key={m.name + m.wheel}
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
export function Exterior({
  controls,
  sim,
}: {
  controls: { current: Controls };
  sim: { current: Drive };
}) {
  const file = useGLTF("./exterior.glb"),
    intake = useGLTF("./porsche-front-grille.glb"),
    shade = useRef<T.Mesh>(null),
    shadow = useShadow();
  const car = useMemo(() => {
    const body = file.scene.clone();
    body.name = "Porsche exterior";
    const grille = intake.scene.clone();
    const grilleMap = radiatorTexture();
    const grilleMaterial = new T.MeshStandardMaterial({
      map: grilleMap,
      roughness: 0.72,
      metalness: 0.15,
      side: T.DoubleSide,
    });
    grille.traverse((part) => {
      if (part instanceof T.Mesh) {
        if (!part.geometry.hasAttribute("normal"))
          part.geometry.computeVertexNormals();
        part.name = "Porsche front grille backing";
        part.material = grilleMaterial;
        part.receiveShadow = true;
      }
    });
    body.add(grille);
    body.updateMatrixWorld(true);
    const wheelParts: T.Mesh<T.BufferGeometry, T.Material>[] = [];
    const rubberMeshes: { mesh: T.Mesh; i: number }[] = [];
    const indices: T.BufferGeometry[] = [];
    const wheels = wheelCenters.map((wheel, i) => {
      const steer = new T.Group();
      const roll = new T.Group();
      steer.name = "Porsche steering pivot " + i;
      roll.name = "Porsche wheel " + i;
      steer.position.copy(wheel.pivot);
      steer.add(roll);
      return { ...wheel, steer, roll };
    });

    const reflective: T.MeshStandardMaterial[] = [];
    const paints = new Set<T.MeshStandardMaterial>(),
      owned = new Set<T.MeshStandardMaterial>();
    owned.add(grilleMaterial);
    const target = new T.WebGLCubeRenderTarget(128, {
      generateMipmaps: true,
      minFilter: T.LinearMipmapLinearFilter,
    });
    const probe = new T.CubeCamera(0.3, 380, target);
    const lamps: T.MeshStandardMaterial[] = [],
      tail: T.MeshStandardMaterial[] = [],
      signals: [T.MeshStandardMaterial[], T.MeshStandardMaterial[]] = [[], []];
    let signalMesh:
      T.Mesh<T.BufferGeometry, T.MeshStandardMaterial> | undefined;
    body.traverse((o) => {
      if (!(o instanceof T.Mesh) || Array.isArray(o.material)) return;
      const mesh = o as T.Mesh<T.BufferGeometry, T.Material>;
      const name = o.material.name;
      o.castShadow = !o.material.transparent;
      o.receiveShadow = !o.material.transparent;
      if (o.name === "lights_pattern_all_headlights_pattern_0") {
        signalMesh = o as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
      }
      if (
        ["tires", "rim_black", "Discs", "brakes"].includes(name) ||
        o.name === "wheel_rim_rim_chrome_0" ||
        o.name === "logo_all_LOGO1_0"
      ) {
        wheelParts.push(mesh);
      }
      if (
        !["body_main", "windows", "rim_chrome", "red_light_main"].includes(
          name,
        ) &&
        o.name !== "headlights_flash_lights_0"
      )
        return;
      const source = o.material as T.MeshStandardMaterial;
      const m = (o.material =
        name === "windows" ? exteriorGlass(source)
          : name === "body_main" ? automotivePaint(source)
            : source.clone());
      owned.add(m);
      if (name === "body_main") {
        paints.add(m);
        m.roughness = 0.26;
        m.metalness = 0.44;
      }
      if (name === "windows") {
        m.color.set("#213345");
        m.roughness = 0.13;
        m.metalness = 0.44;
      }
      if (o.name === "headlights_flash_lights_0") lamps.push(m);
      if (name === "red_light_main") tail.push(m);
      if (name === "windows" || name === "body_main") {
        reflective.push(m);
        m.envMap = null;
        m.envMapIntensity = name === "windows" ? 1.05 : 0.98;
      }
    });
    if (signalMesh) {
      const mesh = signalMesh;
      const [remaining, left, right] = partitionFaces(
        mesh.geometry,
        3,
        ({ x, y, z }) => {
          // Low front bumper and lower rear corner LED elements in the GLB,
          // in centimetres. The brake light bar uses its own emissive material.
          const front = x > -38 && z < 34 && Math.abs(y) > 49;
          const rear = x < -395 && z < 58.5 && Math.abs(y) > 46;
          return front || rear ? (y > 0 ? 1 : 2) : 0;
        },
      );
      if (remaining) {
        mesh.geometry = remaining;
        indices.push(remaining);
      }
      [left, right].forEach((geometry, side) => {
        if (!geometry) return;
        const lamp = mesh.material.clone();
        lamp.color.set("#561e03");
        lamp.emissive.set("#ff790b");
        lamp.emissiveIntensity = 0;
        lamp.opacity = 1;
        lamp.transparent = false;
        lamp.depthWrite = true;
        owned.add(lamp);
        indices.push(geometry);
        signals[side].push(lamp);
        const indicator = new T.Mesh(geometry, lamp);
        indicator.name = "Porsche signal " + side;
        mesh.add(indicator);
      });
    }
    for (const part of wheelParts) {
      const logo = part.material.name === "LOGO1";
      const local = part.matrixWorld.clone();
      const { wheels: groups, body: rest } = splitWheelGeometry(
        part.geometry,
        local,
        (point, wheel) =>
          !logo ||
          (Math.abs(point.z) > 0.88 &&
            Math.hypot(point.x - wheel.x, point.y - wheel.y) < 0.1),
      );
      groups.forEach((geometry, i) => {
        if (!geometry) return;
        indices.push(geometry);
        const wheel = wheels[i];
        const mesh = new T.Mesh(geometry, part.material);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.applyMatrix4(local);
        mesh.position.sub(wheel.pivot);
        (part.material.name === "brakes" ? wheel.steer : wheel.roll).add(mesh);
        if (part.material.name === "tires") rubberMeshes.push({ mesh, i });
      });
      if (rest) {
        indices.push(rest);
        part.geometry = rest;
      } else part.removeFromParent();
    }
    for (const wheel of wheels) body.add(wheel.steer);
    body.updateMatrixWorld(true);
    for (const { mesh, i } of rubberMeshes) {
      const { roll, radius } = wheels[i];
      const material = rubberDetail(mesh.material as T.MeshStandardMaterial, mesh, roll, radius, "z");
      mesh.material = material;
      owned.add(material);
    }

    return {
      body,
      paints,
      probe,
      owned,
      target,
      grilleMap,
      lamps,
      tail,
      signals,
      wheels,
      indices,
      reflective,
      sceneKey: "",
      nextProbe: 0,
      captureFace: 6,
      contactPoint: new T.Vector3(),
      bodyUp: new T.Vector3(),
    };
  }, [file, intake]);
  useEffect(
    () => () => {
      car.target.dispose();
      car.grilleMap.dispose();
      car.owned.forEach((m) => m.dispose());
      car.indices.forEach((geometry) => geometry.dispose());
    },
    [car],
  );
  useFrame(({ gl, scene, clock }) => {
    const c = controls.current;
    const active = outside(c.mode) && c.car === "porsche";
    car.body.visible = active;
    shade.current!.visible = active;
    if (!active) return;
    const s = sim.current;
    car.body.updateWorldMatrix(true, false);
    car.bodyUp.setFromMatrixColumn(car.body.matrixWorld, 1).normalize();
    for (const wheel of car.wheels) {
      const offset = wheel.pivot.z;
      wheel.roll.rotation.z = (-s.wheelTravel(offset) / wheel.radius) % (Math.PI * 2);
      wheel.steer.rotation.y = wheel.steering
        ? frontWheelAngle(s.renderSteer, vehicleSpecs.porsche.wheelbase, offset)
        : 0;
      const center = car.contactPoint
        .copy(wheel.pivot)
        .applyMatrix4(car.body.matrixWorld);
      const pavement = tireContactHeight(
        s.map,
        center.x,
        center.z,
        s.yaw + wheel.steer.rotation.y,
      );
      // Articulate the wheel in suspension travel while the chassis follows
      // the average road plane. Compare the tire's loaded radius in world space.
      const travel =
        (pavement + wheel.radius - center.y) / Math.max(0.8, car.bodyUp.y);
      wheel.steer.position.y = wheel.pivot.y + T.MathUtils.clamp(travel, -0.19, 0.19);
    }
    const sceneKey = c.time + c.map;
    const now = clock.elapsedTime;
    const moved =
      (s.x - car.probe.position.x) ** 2 + (s.z - car.probe.position.z) ** 2;
    if (
      sceneKey !== car.sceneKey ||
      (car.captureFace === 6 &&
        c.quality !== "low" &&
        now >= car.nextProbe &&
        moved > 18 ** 2)
    ) {
      car.sceneKey = sceneKey;
      car.nextProbe = now + (c.quality === "high" ? 1.8 : 3);
      car.body.parent!.getWorldPosition(car.probe.position);
      car.probe.position.y += 0.85;
      if (car.probe.coordinateSystem !== gl.coordinateSystem) {
        car.probe.coordinateSystem = gl.coordinateSystem;
        car.probe.updateCoordinateSystem();
      }
      car.probe.updateMatrixWorld(true);
      car.captureFace = 0;
    }
    if (car.captureFace < 6) {
      // Capture one face per frame to avoid six full-city passes in one frame.
      // Publish the prefiltered environment only after all faces are ready.
      const face = car.captureFace++;
      const previousTarget = gl.getRenderTarget();
      const previousFace = gl.getActiveCubeFace();
      const previousMip = gl.getActiveMipmapLevel();
      const auto = gl.shadowMap.autoUpdate;
      const xr = gl.xr.enabled;
      car.body.visible = shade.current!.visible = false;
      gl.shadowMap.autoUpdate = false;
      gl.xr.enabled = false;
      car.target.texture.generateMipmaps = face === 5;
      try {
        gl.setRenderTarget(car.target, face);
        gl.render(scene, car.probe.children[face] as T.Camera);
        if (face === 5) {
          car.target.texture.needsPMREMUpdate = true;
          for (const material of car.reflective) {
            if (material.envMap) continue;
            material.envMap = car.target.texture;
            material.needsUpdate = true;
          }
        }
      } finally {
        gl.setRenderTarget(previousTarget, previousFace, previousMip);
        gl.shadowMap.autoUpdate = auto;
        gl.xr.enabled = xr;
        car.body.visible = shade.current!.visible = true;
      }
    }
    for (const m of car.paints) m.color.set(c.paint || "#e8e9e5");
    for (const material of car.lamps) {
      material.emissive.set("#d6ecff");
      material.emissiveIntensity = c.lights ? 8.5 : 0;
      material.opacity = c.lights ? 0.95 : 0.2;
    }
    for (const material of car.tail) {
      material.emissive.set("#ff2517");
      material.emissiveIntensity = s.braking ? 9 : c.lights ? 3 : 0;
    }
    for (let side = 0; side < 2; side++) {
      const on = c.signalOn && (side === 0 ? c.left : c.right);
      for (const material of car.signals[side])
        material.emissiveIntensity = on ? 5 : 0;
    }
  });
  return (
    <>
      <mesh ref={shade} rotation-x={-Math.PI / 2} position={[0, -0.67, 0]}>
        <planeGeometry args={[2.95, 5.7]} />
        <meshBasicMaterial map={shadow} transparent depthWrite={false} />
      </mesh>
      <primitive
        object={car.body}
        position={[0, porscheBodyOffset.height, porscheBodyOffset.length]}
        rotation-y={Math.PI / 2}
      />
    </>
  );
}
