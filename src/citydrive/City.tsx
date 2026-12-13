import { Landscape } from "./Landscape";
import { useMemo, useLayoutEffect, useRef } from "react";
import { District } from "./District";
import { Text } from "@react-three/drei";
import * as T from "three";
import { elevation, slope, buildings } from "./physics";
import { asphaltTexture, facade } from "./Scenery";
export function City({
  map = "city",
  night = false,
}: {
  map?: "city" | "highway" | "country";
  night?: boolean;
}) {
  const asphalt = useMemo(() => {
      const t = asphaltTexture();

      return t;
    }, []),
    wall = useMemo(() => facade(), []),
    lights = useMemo(() => facade(true), []);
  useLayoutEffect(
    () => () => {
      asphalt.dispose();
      wall.dispose();
      lights.dispose();
    },
    [asphalt, wall, lights],
  );
  const poles = useRef<T.InstancedMesh>(null),
    bulbs = useRef<T.InstancedMesh>(null);
  useLayoutEffect(() => {
    const o = new T.Object3D();
    for (let i = 0; i < 24; i++) {
      const side = i % 2 ? 1 : -1;
      const z = ((Math.floor(i / 2) % 8) - 3.5) * 48 + (i >= 16 ? 8 : 0);
      const x =
        map === "city" ? side * 9.5 : side * (map === "highway" ? 10 : 6);
      o.position.set(x, 3 + (map === "city" ? elevation(z) : 0), z);
      o.updateMatrix();
      poles.current?.setMatrixAt(i, o.matrix);
      o.position.y += 3;
      o.updateMatrix();
      bulbs.current?.setMatrixAt(i, o.matrix);
    }
    for (const r of [poles, bulbs])
      if (r.current) r.current.instanceMatrix.needsUpdate = true;
  }, [map]);
  const marks = useRef<T.InstancedMesh>(null);
  useLayoutEffect(() => {
    const o = new T.Object3D();
    let j = 0;
    for (let i = -6; i <= 6; i++)
      for (let k = -35; k <= 35; k++) {
        if (k % 6 === 0 || Math.abs(k % 6) === 1 || Math.abs(k % 6) === 5)
          continue;
        if (k >= -24) {
          o.position.set(i * 48, 0.032 + elevation(k * 8), k * 8);
          o.rotation.x = -Math.atan(slope(k * 8));
          o.rotation.y = 0;
          o.updateMatrix();
          marks.current?.setMatrixAt(j++, o.matrix);
        }
        if (i < -4) continue;
        o.rotation.x = 0;
        o.position.set(k * 8, 0.026 + elevation(i * 48), i * 48);
        o.rotation.y = Math.PI / 2;
        o.updateMatrix();
        marks.current?.setMatrixAt(j++, o.matrix);
      }
    if (marks.current) marks.current.count = j;
    for (const r of [marks])
      if (r.current) r.current.instanceMatrix.needsUpdate = true;
  }, [map]);
  const roads = useMemo(() => {
    const g = new T.PlaneGeometry(600, 504, 1, 504);
    for (let j = 0; j < g.attributes.position.count; j++)
      g.attributes.position.setZ(
        j,
        elevation(48 - g.attributes.position.getY(j)),
      );
    g.computeVertexNormals();
    return g;
  }, []);
  useLayoutEffect(() => () => roads.dispose(), [roads]);
  return (
    <>
      {map === "city" && (
        <mesh
          position={[0, 0, 48]}
          geometry={roads}
          rotation={[-Math.PI / 2, 0, 0]}
          receiveShadow
        >
          <meshStandardMaterial
            map={asphalt}
            roughness={0.84}
            bumpMap={asphalt}
            bumpScale={0.018}
          />
        </mesh>
      )}
      {map === "city" && <District wall={wall} lights={lights} night={night} />}
      {map === "city" &&
        buildings.map((b, i) => (
          <group key={i}>
            {i % 8 === 0 && (
              <Text
                position={[
                  b.x,
                  elevation(b.z) + b.h * 0.7,
                  b.z + b.w / 2 + 0.08,
                ]}
                fontSize={0.65}
                color="#e8d9bb"
              >
                VIGNESH {i % 3 === 0 ? "VILLAS" : "RESIDENCY"}
              </Text>
            )}
          </group>
        ))}
      {map !== "city" && (
        <>
          <mesh
            position={[0, 0.015, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            receiveShadow
          >
            <planeGeometry args={[400, 400]} />
            <meshStandardMaterial
              color={map === "country" ? "#52643d" : "#74776e"}
            />
          </mesh>
          <mesh
            position={[0, 0.021, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            receiveShadow
          >
            <planeGeometry args={[map === "highway" ? 18 : 9, 400]} />
            <meshStandardMaterial
              map={asphalt}
              roughness={0.84}
              bumpMap={asphalt}
              bumpScale={0.018}
            />
          </mesh>
          {[-1, 1].map((side) => (
            <mesh
              key={side}
              position={[side * (map === "highway" ? 9 : 4.5), 0.035, 0]}
            >
              <boxGeometry args={[0.15, 0.02, 400]} />
              <meshStandardMaterial color="#eee7ce" />
            </mesh>
          ))}
        </>
      )}
      <instancedMesh
        visible={map === "city"}
        ref={marks}
        args={[undefined, undefined, 1000]}
      >
        <boxGeometry args={[0.12, 0.012, 3]} />
        <meshStandardMaterial color="#e5e1c7" />
      </instancedMesh>
      <Landscape city={map === "city"} />{" "}
      <instancedMesh ref={poles} args={[undefined, undefined, 24]}>
        <cylinderGeometry args={[0.065, 0.11, 6, 8]} />
        <meshStandardMaterial color="#606970" />
      </instancedMesh>
      <instancedMesh ref={bulbs} args={[undefined, undefined, 24]}>
        <boxGeometry args={[0.65, 0.15, 0.3]} />
        <meshStandardMaterial
          color="#d5d9dc"
          emissive="#ffdfaa"
          emissiveIntensity={night ? 6 : 0}
        />
      </instancedMesh>
      {night &&
        [-1, 1].flatMap((side) =>
          [-72, -24, 24, 72].map((z) => (
            <pointLight
              key={side + ":" + z}
              position={[
                side * (map === "city" ? 9.5 : 6),
                5.7 + (map === "city" ? elevation(z) : 0),
                z,
              ]}
              intensity={65}
              distance={19}
              color="#ffe4bd"
            />
          )),
        )}
    </>
  );
}
