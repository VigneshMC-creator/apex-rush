import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as T from "three";
import {
  frontWheelAngle,
  tireContactHeight,
  vehicleSpecs,
  type Drive,
  type ExteriorCar,
} from "./physics";
import { outside, useShadow } from "./Vehicles";
import { automotivePaint, exteriorGlass, rubberDetail } from "./VehicleFinish";
import { createVehicleReflection } from "./VehicleReflection";
import type { Controls } from "./DriveScene";
import { partitionFaces } from "./PorscheWheels";
import ferrariWheelFaces from "./ferrari-wheel.json";

const ferrariWheelPivot = new T.Vector3(-0.307, 0.658, -0.466);
const ferrariWheelAxis = new T.Vector3(0, 0.235, 1).normalize();

function prepareCar(scene: T.Group, id: ExteriorCar) {
  const root = scene.clone(true);
  root.name = id;
  root.updateMatrixWorld(true);
  const steeringWheel = new T.Group();
  steeringWheel.name = "Ferrari cockpit steering wheel";
  steeringWheel.position.copy(ferrariWheelPivot);
  const wheels = Array.from({ length: 4 }, (_, index) => {
    const axle = root.getObjectByName("axle_" + index);
    const spin = axle?.getObjectByName("spin_" + index);
    const radius = axle?.userData.radius;
    if (!axle || !spin || typeof radius !== "number" || radius <= 0)
      throw new Error("Incomplete wheel rig for " + id);
    return { axle, spin, radius, height: axle.position.y, front: index < 2 };
  });
  const lamps: { material: T.MeshStandardMaterial; rear: boolean }[] = [];
  const glazing: { mesh: T.Mesh; cabin: T.MeshStandardMaterial; tinted: T.MeshStandardMaterial }[] = [];
  const owned = new Set<T.Material | T.BufferGeometry>();
  const finishes = new Map<T.MeshStandardMaterial, T.MeshStandardMaterial>();
  const wheelMeshes = new Set<T.Object3D>();
  for (const wheel of wheels) {
    wheel.spin.traverse((object) => {
      if (!(object instanceof T.Mesh) || !(object.material instanceof T.MeshStandardMaterial)) return;
      wheelMeshes.add(object);
      if (id === "ferrari-laferrari" && !object.material.name.startsWith("tread.")) return;
      object.material = rubberDetail(object.material, object, wheel.spin, wheel.radius);
      owned.add(object.material);
    });
  }
  root.traverse((object) => {
    if (!(object instanceof T.Mesh) || wheelMeshes.has(object)) return;
    const original = object.material;
    if (!(original instanceof T.MeshStandardMaterial)) return;
    // Half-open index ranges belong to the rotating hardware in the garage GLB.
    const ranges = id === "ferrari-laferrari"
      ? (ferrariWheelFaces as Record<string, number[]>)[original.name]
      : undefined;
    if (ranges) {
      let range = 0;
      const [body, moving] = partitionFaces(object.geometry, 2, (_, offset) => {
        while (range < ranges.length && offset >= ranges[range + 1]) range += 2;
        return Number(range < ranges.length && offset >= ranges[range]);
      });
      if (body && moving) {
        const part = new T.Mesh(moving, original);
        part.applyMatrix4(object.matrixWorld);
        part.position.sub(ferrariWheelPivot);
        steeringWheel.add(part);
        object.geometry = body;
        owned.add(body);
        owned.add(moving);
      }
    }
    for (const map of [original.map, original.normalMap, original.roughnessMap]) {
      if (map && map.anisotropy < 8) {
        map.anisotropy = 8;
        map.needsUpdate = true;
      }
    }
    object.castShadow = !original.transparent;
    object.receiveShadow = !original.transparent;
    if (/^(Glass|Glasses|Engine_glass)$/i.test(original.name)) {
      const tinted = exteriorGlass(original);
      owned.add(tinted);
      object.material = tinted;
      const cabin = original.name === "Glasses" ? original.clone() : original;
      if (cabin !== original) {
        cabin.color.set("#c3d0d6");
        cabin.transparent = true;
        cabin.opacity = 0.08;
        cabin.depthWrite = false;
        owned.add(cabin);
      }
      glazing.push({ mesh: object, cabin, tinted });
    } else if (/^body$/i.test(original.name)) {
      let finish = finishes.get(original);
      if (!finish) {
        finish = automotivePaint(original);
        finishes.set(original, finish);
        owned.add(finish);
      }
      object.material = finish;
    } else if (
      /^(Front_headlights|Rear_headlights|break_lights\.|tail_lights|run_lights)/i.test(
        original.name,
      )
    ) {
      const material = original.clone();
      const rear = !original.name.startsWith("Front_headlights");
      material.emissive.set(rear ? "#e91916" : "#ddefef");
      object.material = material;
      owned.add(material);
      lamps.push({ material, rear });
    }
  });
  if (steeringWheel.children.length) root.add(steeringWheel);
  const reflective = [...finishes.values(), ...glazing.map(({ tinted }) => tinted)];
  return { root, wheels, lamps, glazing, owned, steeringWheel, reflective };
}

export function PlayerVehicle({
  id,
  controls,
  sim,
}: {
  id: ExteriorCar;
  controls: { current: Controls };
  sim: { current: Drive };
}) {
  const { scene } = useGLTF(`./garage/${id}.glb`);
  const car = useMemo(() => prepareCar(scene, id), [scene, id]);
  const contact = useMemo(() => new T.Vector3(), []);
  const up = useMemo(() => new T.Vector3(), []);
  const shadow = useShadow();
  const shade = useRef<T.Mesh>(null);
  const reflection = useMemo(createVehicleReflection, []);
  useEffect(() => reflection.dispose, [reflection]);
  useEffect(
    () => () => {
      for (const material of car.owned) material.dispose();
    },
    [car],
  );
  useFrame(({ gl, scene, clock }) => {
    const drive = sim.current;
    const mode = controls.current.mode;
    const insideFerrari = id === "ferrari-laferrari" && mode === "cockpit";
    const exterior = outside(mode);
    car.root.visible = exterior || insideFerrari;
    if (shade.current) shade.current.visible = exterior;
    if (!car.root.visible) return;
    for (const { mesh, cabin, tinted } of car.glazing)
      mesh.material = insideFerrari ? cabin : tinted;
    if (insideFerrari)
      car.steeringWheel.quaternion.setFromAxisAngle(ferrariWheelAxis, drive.renderSteeringWheel);
    car.root.updateWorldMatrix(true, false);
    up.setFromMatrixColumn(car.root.matrixWorld, 1).normalize();
    for (const { axle, spin, radius, height, front } of car.wheels) {
      const offset = axle.position.x;
      axle.rotation.y = front ? frontWheelAngle(drive.renderSteer, vehicleSpecs[id].wheelbase, offset) : 0;
      spin.rotation.x = (-drive.wheelTravel(offset) / radius) % (2 * Math.PI);
      contact.copy(axle.position);
      contact.y = height;
      contact.applyMatrix4(car.root.matrixWorld);
      const ground = tireContactHeight(
        drive.map,
        contact.x,
        contact.z,
        drive.yaw + axle.rotation.y,
      );
      axle.position.y =
        height + T.MathUtils.clamp((ground + radius - contact.y) / Math.max(up.y, 0.8), -0.16, 0.16);
    }
    for (const { material, rear } of car.lamps)
      material.emissiveIntensity =
        rear && drive.braking
          ? 4
          : Number(controls.current.lights) * (rear ? 1.25 : 3);
    if (exterior && shade.current)
      reflection.update(gl, scene, clock.elapsedTime, controls.current, car.root, shade.current, car.reflective, vehicleSpecs[id].height);
  });
  const { halfWidth, halfLength } = vehicleSpecs[id];
  return (
    <>
      <mesh ref={shade} position={[0, -0.688, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[halfWidth * 2.8, halfLength * 2.38]} />
        <meshBasicMaterial map={shadow} transparent depthWrite={false} />
      </mesh>
      <primitive object={car.root} position={[0, -0.72, 0]} dispose={null} />
    </>
  );
}
