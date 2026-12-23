import { usePorscheFile, exterior, grille } from "./PorscheFiles";
import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as T from "three";
import {
  porscheBodyOffset,
  frontWheelAngle,
  tireContactHeight,
  vehicleSpecs,
  type Car,
  type Drive,
} from "./physics";
import type { Controls } from "./DriveScene";
import { radiatorTexture } from "./Scenery";
import { automotivePaint, exteriorGlass, paintDetail, rearWindowHeater, rubberDetail, scratchFinish } from "./VehicleFinish";
import { createVehicleReflection } from "./VehicleReflection";
import { bodyFiller } from "./BodyFiller";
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
  "drone",
] as const;
export type View = (typeof cameras)[number];
export function vehicleCameras(_car: Car): readonly View[] { return cameras; }
export function outside(view: View) {
  return view !== "wide" && view !== "cockpit" && view !== "fpv";
}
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
export function Exterior({
  controls,
  sim,
  remote=false,
}: {
  remote?:boolean;
  controls: { current: Controls };
  sim: { current: Drive };
}) {
  const file = usePorscheFile(exterior),
    intake = usePorscheFile(grille),
    shade = useRef<T.Mesh>(null),
    shadow = useShadow();
  const car = useMemo(() => {
    const scratches=scratchFinish();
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
    const reflection = remote?null:createVehicleReflection();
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
        paintDetail(m, 100);
        scratches.apply(m);
        paints.add(m);
        m.roughness = 0.32;
        m.metalness = 0.54;
      }
      if (name === "windows") {
        m.roughness = 0.095;
        m.metalness = 0.08;
        if (o.name === "windows_main_windows_0") rearWindowHeater(m);
      }
      if (name === "rim_chrome") {
        m.metalness = .92;
        m.roughness = .30;
        m.envMapIntensity = 1.05;
      }
      if (o.name === "headlights_flash_lights_0") lamps.push(m);
      if (name === "red_light_main") tail.push(m);
      if (name === "windows" || name === "body_main") {
        reflective.push(m);
        m.envMap = null;
        m.envMapIntensity = name === "windows" ? 1.15 : 1.12;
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
        lamp.emissive.set("#ff7800");
        lamp.emissiveMap = null;
        lamp.toneMapped = false;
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
    const filler = bodyFiller(body, wheelCenters.map(w => ({position: w.pivot, radius: w.radius})), "z", () => false);
    if (filler) { body.add(filler.mesh); indices.push(filler.geometry); }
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
      paints,scratches,
      reflection,
      owned,
      grilleMap,
      filler,
      lamps,
      tail,
      signals,
      wheels,
      indices,
      reflective,
      contactPoint: new T.Vector3(),
      bodyUp: new T.Vector3(),
    };
  }, [file, intake,remote]);
  useEffect(
    () => () => {
      car.reflection?.dispose();
      car.grilleMap.dispose();
      car.filler?.material.dispose();
      car.owned.forEach((m) => m.dispose());
      car.indices.forEach((geometry) => geometry.dispose());
    },
    [car],
  );
  useFrame(({ gl, scene, clock }) => {
    const c = controls.current;
    const active = outside(c.mode) && c.car === "porsche";
    car.body.visible = active;
    shade.current!.visible = remote && active;
    if (!active) return;
    const s = sim.current;
    car.body.updateWorldMatrix(true, false);
    car.scratches.update(car.body,s.scratches);
    car.bodyUp.setFromMatrixColumn(car.body.matrixWorld, 1).normalize();
    for (const wheel of car.wheels) {
      const offset = wheel.pivot.z;
      wheel.roll.rotation.z = (-s.wheelTravel(offset, !wheel.steering) / wheel.radius) % (Math.PI * 2);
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
    if (shade.current) {
      car.reflection?.update(gl, scene, clock.elapsedTime, c, car.body, shade.current, car.reflective, vehicleSpecs.porsche.height);
    }
    for (const m of car.paints) m.color.set(c.paint.porsche);
    for (const material of car.lamps) {
      material.emissive.set("#d6ecff");
      material.emissiveIntensity = c.lights ? 8.5 : 0;
      material.opacity = c.lights ? 0.95 : 0.2;
    }
    for (const material of car.tail) {
      material.emissive.set("#ff2517");
      material.emissiveIntensity = s.braking ? 9 : c.lights ? 3 : 0.65;
    }
    for (let side = 0; side < 2; side++) {
      const on = c.signalOn && (side === 0 ? c.left : c.right);
      for (const material of car.signals[side])
        material.emissiveIntensity = on ? 12 : 0;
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
