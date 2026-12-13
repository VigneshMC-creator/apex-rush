import { useRef, useMemo } from "react";
import { Crowd, Junctions } from "./Population";
import { useFrame } from "@react-three/fiber";
import { Text } from "@react-three/drei";
import * as T from "three";
import {
  vehicles,
  buildings,
  trafficPose,
  type Drive,
  type RoadMap,
} from "./physics";
export function CityLife({
  map,
  night,
  sim,
}: {
  map: RoadMap;
  night: boolean;
  sim: { current: Drive };
}) {
  const cars = useRef<T.Group[]>([]),
    pets = useRef<T.Group[]>([]),
    birds = useRef<T.Group[]>([]);
  const pose = useRef({ x: 0, z: 0, yaw: 0, vx: 0, vz: 0 });
  const hills = useMemo(
    () =>
      Array.from({ length: 32 }, (_, i) => {
        const a = (i * Math.PI) / 16;
        return {
          x: Math.cos(a) * 355,
          z: Math.sin(a) * 355,
          h: 12 + Math.sin(i * 17) ** 2 * 17,
        };
      }),
    [],
  );
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    for (let i = 0; i < cars.current.length; i++) {
      const g = cars.current[i];
      if (!g) continue;
      trafficPose(map, i, sim.current.renderTime, pose.current);
      g.position.set(pose.current.x, 0, pose.current.z);
      g.rotation.y = pose.current.yaw;
    }
    pets.current.forEach((pet, i) => {
      const a = t * 0.52 + i;
      pet.position.z = buildings[i * 2].z + Math.sin(a) * 7;
      pet.rotation.y = Math.cos(a) > 0 ? 0 : Math.PI;
      for (let j = 2; j < 6; j++)
        pet.children[j].rotation.x =
          Math.sin(t * 9 + i) * (j === 2 || j === 5 ? 0.5 : -0.5);
    });
    for (let i = 0; i < birds.current.length; i++) {
      const g = birds.current[i];
      if (!g) continue;
      g.position.set(
        Math.sin(t * 0.15 + i * 0.2) * 45,
        10 + (i % 3) * 2,
        Math.cos(t * 0.15 + i * 0.2) * 45,
      );
      g.rotation.y = t * 0.15 + i * 0.2;
      g.children[0].rotation.z = Math.sin(t * 8 + i) * 0.5;
      g.children[1].rotation.z = -Math.sin(t * 8 + i) * 0.5;
    }
  });
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.08, 0]}>
        <planeGeometry args={[850, 850]} />
        <meshStandardMaterial color="#637354" />
      </mesh>
      {hills.map((h, i) => (
        <mesh key={i} position={[h.x, h.h * 0.15, h.z]} scale={[65, h.h, 55]}>
          <icosahedronGeometry args={[1, 2]} />
          <meshStandardMaterial
            color={i % 2 ? "#667b70" : "#82918a"}
            roughness={1}
          />
        </mesh>
      ))}
      {map === "city" && (
        <>
          <Text
            position={[0, 18, -225]}
            fontSize={7}
            color="white"
            anchorX="center"
          >
            TOLLYWOOD
          </Text>
          <Text position={[0, 5, -185]} fontSize={2.5} color="#e6e6dc">
            WELCOME TO V CITY
          </Text>
        </>
      )}
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[s * 193, 1.3, 0]}>
            <boxGeometry args={[0.7, 2.6, 387]} />
            <meshStandardMaterial color="#96958a" />
          </mesh>
          <mesh position={[0, 1.3, s * 193]}>
            <boxGeometry args={[387, 2.6, 0.7]} />
            <meshStandardMaterial color="#96958a" />
          </mesh>
        </group>
      ))}
      {Array.from({ length: map === "city" ? vehicles : 6 }, (_, i) => (
        <group
          key={i}
          ref={(g) => {
            if (g) cars.current[i] = g;
          }}
        >
          <mesh position={[0, 0.56, 0]}>
            <boxGeometry args={[1.75, 0.65, 4]} />
            <meshStandardMaterial
              color={["#425a70", "#c5c7c8", "#7b3435"][i % 3]}
              roughness={0.35}
            />
          </mesh>
          <mesh position={[0, 1.04, 0.15]}>
            <boxGeometry args={[1.45, 0.48, 1.9]} />
            <meshStandardMaterial color="#263c49" roughness={0.2} />
          </mesh>
          {[-1, 1].flatMap((x) =>
            [-1, 1].map((z) => (
              <mesh
                key={x + ":" + z}
                position={[x * 0.84, 0.32, z * 1.27]}
                rotation={[0, 0, Math.PI / 2]}
              >
                <cylinderGeometry args={[0.32, 0.32, 0.19, 12]} />
                <meshStandardMaterial color="#17191b" />
              </mesh>
            )),
          )}
          {[-1, 1].map((x) => (
            <mesh key={x} position={[x * 0.6, 0.58, -2.01]}>
              <boxGeometry args={[0.35, 0.12, 0.03]} />
              <meshStandardMaterial
                color="#d32929"
                emissive="#ff2222"
                emissiveIntensity={night ? 2 : 0}
              />
            </mesh>
          ))}
        </group>
      ))}
      {map === "city" && (
        <>
          <Text position={[-19, 2.7, 9]} fontSize={0.53} color="white">
            P / EXIT
          </Text>
          <Text
            position={[-24, 0.041, 19]}
            rotation={[-Math.PI / 2, 0, 0]}
            fontSize={1.15}
            color="white"
          >
            EXIT
          </Text>
          <Crowd sim={sim} />
          <Junctions sim={sim} />
        </>
      )}
      {map === "city" &&
        buildings
          .filter((_, i) => i % 2 === 0)
          .map((b, i) => (
            <group
              ref={(p) => {
                if (p) pets.current[i] = p;
              }}
              key={"pet" + i}
              position={[b.x + 14, 0.16, b.z + 8]}
            >
              <mesh position={[0, 0.27, 0]}>
                <capsuleGeometry args={[0.12, 0.35, 2, 6]} />
                <meshStandardMaterial color="#986b45" />
              </mesh>
              <mesh position={[0, 0.4, 0.24]}>
                <sphereGeometry args={[0.13, 10, 8]} />
                <meshStandardMaterial color="#986b45" />
              </mesh>
              {[-1, 1].flatMap((x) =>
                [-1, 1].map((z) => (
                  <mesh key={x + ":" + z} position={[x * 0.09, 0.12, z * 0.15]}>
                    <capsuleGeometry args={[0.035, 0.15, 2, 4]} />
                    <meshStandardMaterial color="#785236" />
                  </mesh>
                )),
              )}
            </group>
          ))}
      {!night &&
        Array.from({ length: 15 }, (_, i) => (
          <group
            key={i}
            ref={(g) => {
              if (g) birds.current[i] = g;
            }}
          >
            {[-1, 1].map((s) => (
              <group key={s}>
                <mesh position={[s * 0.28, 0, 0]}>
                  <boxGeometry args={[0.85, 0.035, 0.28]} />
                  <meshStandardMaterial color="#303b40" />
                </mesh>
              </group>
            ))}
          </group>
        ))}
    </>
  );
}
