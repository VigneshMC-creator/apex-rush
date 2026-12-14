import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as T from "three";
import { partitionFaces } from "./PorscheWheels";
import {
  tireContactHeight,
  vehicleSpecs,
  type Drive,
  type ExteriorCar,
} from "./physics";
import { useShadow } from "./Vehicles";
import type { Controls } from "./DriveScene";

function prepareCar(scene: T.Group, id: ExteriorCar) {
  const spec = vehicleSpecs[id];
  scene.updateMatrixWorld(true);
  const bounds = new T.Box3().setFromObject(scene);
  const center = bounds.getCenter(new T.Vector3());
  const offset = new T.Matrix4().makeTranslation(
    -center.x,
    -bounds.min.y,
    -center.z,
  );
  // The source exports use three different forward axes.
  const chassis = new T.Matrix4()
    .makeRotationY(
      id === "ferrari-laferrari"
        ? Math.PI
        : id === "bmw-e30"
          ? -Math.PI / 2
          : Math.PI / 2,
    )
    .multiply(offset);
  const root = new T.Group();
  root.name = id;
  const wheels = [spec.front, spec.rear].flatMap((axle, index) =>
    [-1, 1].map((side) => {
      const steering = new T.Group();
      const roll = new T.Group();
      steering.name = index === 0 ? "Front wheel" : "Rear wheel";
      steering.position.set(side * spec.track, spec.radius, -axle);
      steering.add(roll);
      root.add(steering);
      return { steering, roll, front: index === 0 };
    }),
  );
  const geometries: T.BufferGeometry[] = [];
  const lamps: { material: T.MeshStandardMaterial; rear: boolean }[] = [];
  scene.traverse((object) => {
    if (!(object instanceof T.Mesh)) return;
    const matrix = new T.Matrix4().multiplyMatrices(
      chassis,
      object.matrixWorld,
    );
    const original = object.material as T.MeshStandardMaterial;
    let material = original;
    if (
      /^(Front_headlights|Rear_headlights|break_lights\.|tail_lights|run_lights)/i.test(
        original.name,
      )
    ) {
      material = original.clone();
      const rear = !original.name.startsWith("Front_headlights");
      material.emissive.set(rear ? "#e91916" : "#ddefef");
      lamps.push({ material, rear });
    }
    const split =
      id !== "ferrari-laferrari" ||
      /^(tread|rim|disc|disk|black)/i.test(original.name);
    if (!split) {
      const mesh = new T.Mesh(object.geometry, material);
      mesh.applyMatrix4(matrix);
      root.add(mesh);
      return;
    }
    const groups = partitionFaces(object.geometry, 5, (point) => {
      point.applyMatrix4(matrix);
      const index = (point.z < 0 ? 0 : 2) + Number(point.x > 0);
      const pivot = wheels[index].steering.position;
      const lateral = Math.abs(point.x - pivot.x);
      const radial = (point.y - pivot.y) ** 2 + (point.z - pivot.z) ** 2;
      return lateral < 0.148 && radial < (spec.radius + 0.012) ** 2 ? index : 4;
    });
    groups.forEach((geometry, index) => {
      if (!geometry) return;
      geometries.push(geometry);
      const mesh = new T.Mesh(geometry, material);
      mesh.applyMatrix4(matrix);
      if (index === 4) root.add(mesh);
      else {
        mesh.position.sub(wheels[index].steering.position);
        wheels[index].roll.add(mesh);
      }
    });
  });
  return { root, wheels, geometries, lamps };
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
  const { scene } = useGLTF(`./traffic-variants/${id}.glb`);
  const car = useMemo(() => prepareCar(scene, id), [scene, id]);
  const contact = useMemo(() => new T.Vector3(), []);
  const shadow = useShadow();
  useEffect(
    () => () => {
      for (const geometry of car.geometries) geometry.dispose();
      for (const lamp of car.lamps) lamp.material.dispose();
    },
    [car],
  );
  useFrame(() => {
    const drive = sim.current;
    const distance = T.MathUtils.lerp(
      drive.previousWheelDistance,
      drive.wheelDistance,
      drive.alpha,
    );
    const radius = vehicleSpecs[id].radius;
    car.root.updateWorldMatrix(true, false);
    for (const { steering, roll, front } of car.wheels) {
      steering.rotation.y = front ? drive.steer : 0;
      roll.rotation.x = (-distance / radius) % (2 * Math.PI);
      contact.copy(steering.position);
      contact.y = radius;
      car.root.localToWorld(contact);
      const ground = tireContactHeight(
        drive.map,
        contact.x,
        contact.z,
        drive.yaw + steering.rotation.y,
      );
      steering.position.y =
        radius + T.MathUtils.clamp(ground + radius - contact.y, -0.18, 0.16);
    }
    for (const { material, rear } of car.lamps)
      material.emissiveIntensity =
        rear && drive.braking
          ? 4
          : Number(controls.current.lights) * (rear ? 1.25 : 3);
  });
  return (
    <primitive object={car.root} position={[0, -0.72, 0]} dispose={null} />
  );
}
