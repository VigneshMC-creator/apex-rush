import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as T from "three";
import {
  tireContactHeight,
  vehicleSpecs,
  type Drive,
  type ExteriorCar,
} from "./physics";
import { useShadow } from "./Vehicles";
import type { Controls } from "./DriveScene";

function prepareCar(scene: T.Group, id: ExteriorCar) {
  const root = scene.clone(true);
  root.name = id;
  const wheels = Array.from({ length: 4 }, (_, index) => {
    const axle = root.getObjectByName("axle_" + index);
    const spin = axle?.getObjectByName("spin_" + index);
    const radius = axle?.userData.radius;
    if (!axle || !spin || typeof radius !== "number" || radius <= 0)
      throw new Error("Incomplete wheel rig for " + id);
    return { axle, spin, radius, height: axle.position.y, front: index < 2 };
  });
  const lamps: { material: T.MeshStandardMaterial; rear: boolean }[] = [];
  root.traverse((object) => {
    if (!(object instanceof T.Mesh) || Array.isArray(object.material)) return;
    const original = object.material;
    if (
      original instanceof T.MeshStandardMaterial &&
      /^(Front_headlights|Rear_headlights|break_lights\.|tail_lights|run_lights)/i.test(
        original.name,
      )
    ) {
      const material = original.clone();
      const rear = !original.name.startsWith("Front_headlights");
      material.emissive.set(rear ? "#e91916" : "#ddefef");
      object.material = material;
      lamps.push({ material, rear });
    }
  });
  return { root, wheels, lamps };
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
  const shadow = useShadow();
  useEffect(
    () => () => {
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
    car.root.updateWorldMatrix(true, false);
    for (const { axle, spin, radius, height, front } of car.wheels) {
      axle.rotation.y = front ? drive.steer : 0;
      spin.rotation.x = (-distance / radius) % (2 * Math.PI);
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
        height + T.MathUtils.clamp(ground + radius - contact.y, -0.16, 0.16);
    }
    for (const { material, rear } of car.lamps)
      material.emissiveIntensity =
        rear && drive.braking
          ? 4
          : Number(controls.current.lights) * (rear ? 1.25 : 3);
  });
  const { halfWidth, halfLength } = vehicleSpecs[id];
  return (
    <>
      <mesh position={[0, -0.688, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[halfWidth * 2.8, halfLength * 2.38]} />
        <meshBasicMaterial map={shadow} transparent depthWrite={false} />
      </mesh>
      <primitive object={car.root} position={[0, -0.72, 0]} dispose={null} />
    </>
  );
}
