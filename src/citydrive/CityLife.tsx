import { Traffic } from "./Traffic";
import { StreetSigns } from "./Navigation";
import { Ridge, SignLabel } from "./Scenery";
import { useRef, useMemo } from "react";
import { Crowd, Junctions } from "./Population";
import { useFrame } from "@react-three/fiber";

import * as T from "three";
import { cityBounds, elevation, type Drive, type RoadMap } from "./physics";
const cityCenterZ = (cityBounds.north + cityBounds.south) / 2;
const cityDepth = cityBounds.south - cityBounds.north;
const southGrade = elevation(cityBounds.south);

export function CityLife({
  map,
  night,
  lamps,
  sim,
}: {
  map: RoadMap;
  night: boolean;
  lamps: number;
  sim: { current: Drive };
}) {
  const birds = useRef<(T.Group | null)[]>([]);

  const hills = useMemo(
    () =>
      Array.from({ length: 32 }, (_, i) => {
        const a = (i * Math.PI) / 16;
        return {
          x: Math.cos(a) * 410,
          z: cityCenterZ + Math.sin(a) * (cityDepth / 2 + 118),
          h: 12 + Math.sin(i * 17) ** 2 * 17,
        };
      }),
    [],
  );
  useFrame(({ clock }) => {
    if (night) return;
    const t = clock.elapsedTime;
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
        <planeGeometry args={[1000, 1100]} />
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
          <Ridge dusk={night} />
        </>
      )}
      {map === "city" ? (
        <>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * (cityBounds.east + 8), 3, cityCenterZ]}>
              <boxGeometry args={[1, 15, cityDepth + 16]} />
              <meshStandardMaterial color="#696556" />
            </mesh>
          ))}
          <mesh position={[0, 3, cityBounds.north - 8]}>
            <boxGeometry args={[2 * (cityBounds.east + 8), 15, 1]} />
            <meshStandardMaterial color="#696556" />
          </mesh>
          <mesh position={[0, southGrade + 0.31, cityBounds.south + 7]}>
            <boxGeometry args={[2 * (cityBounds.east + 8), 0.62, 0.48]} />
            <meshStandardMaterial color="#8c8a7e" roughness={0.92} />
          </mesh>
          <mesh
            rotation={[-Math.PI / 2 + Math.atan2(southGrade, 48), 0, 0]}
            position={[0, southGrade / 2 - 0.015, cityBounds.south + 36]}
            receiveShadow
          >
            <planeGeometry
              args={[2 * (cityBounds.east + 12), Math.hypot(48, southGrade)]}
            />
            <meshStandardMaterial color="#66774e" roughness={1} />
          </mesh>
        </>
      ) : (
        <SignLabel position={[0, 4, -183]} height={1}>
          V CITY / RETURN
        </SignLabel>
      )}
      <Traffic map={map} sim={sim} night={lamps} />
      {map === "city" && (
        <>
          <SignLabel position={[-19, 2.7, 9]} height={0.53} color="white">
            P / EXIT
          </SignLabel>
          <SignLabel
            position={[-24, 0.041, 19]}
            rotation={[-Math.PI / 2, 0, 0]}
            height={1.15}
            color="white"
          >
            EXIT
          </SignLabel>
          <Crowd sim={sim} />
          <Junctions sim={sim} />
          <StreetSigns />
        </>
      )}
      {!night &&
        Array.from({ length: 15 }, (_, i) => (
          <group
            key={i}
            ref={(g) => {
              birds.current[i] = g;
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
