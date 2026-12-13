import { useMemo, useLayoutEffect, useRef } from "react";
import { District } from "./District";
import { Text } from "@react-three/drei";
import * as T from "three";
import { buildings } from "./physics";
function texture(windows = false) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const x = c.getContext("2d")!;
  x.fillStyle = windows ? "#8a8c89" : "#34383c";
  x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) {
    x.fillStyle = i % 2 ? "#ffffff0b" : "#00000012";
    x.fillRect((i * 73.13) % 256, (i * 31.71) % 256, 2, 2);
  }
  if (windows)
    for (let a = 0; a < 4; a++)
      for (let b = 0; b < 5; b++) {
        x.fillStyle = "#283d4c";
        x.fillRect(a * 64 + 12, b * 51 + 8, 40, 31);
        x.fillStyle = "#7191a4";
        x.fillRect(a * 64 + 13, b * 51 + 9, 38, 3);
      }
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
export function City({
  map = "city",
  night = false,
}: {
  map?: "city" | "highway" | "country";
  night?: boolean;
}) {
  const asphalt = useMemo(() => {
      const t = texture();
      t.repeat.set(80, 80);
      return t;
    }, []),
    wall = useMemo(() => texture(true), []);
  useLayoutEffect(
    () => () => {
      asphalt.dispose();
      wall.dispose();
    },
    [asphalt, wall],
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
      o.position.set(x, 3, z);
      o.updateMatrix();
      poles.current?.setMatrixAt(i, o.matrix);
      o.position.y = 6;
      o.updateMatrix();
      bulbs.current?.setMatrixAt(i, o.matrix);
    }
    for (const r of [poles, bulbs])
      if (r.current) r.current.instanceMatrix.needsUpdate = true;
  }, [map]);
  const trees = useRef<T.InstancedMesh>(null),
    trunks = useRef<T.InstancedMesh>(null),
    marks = useRef<T.InstancedMesh>(null);
  useLayoutEffect(() => {
    const o = new T.Object3D();
    for (let i = 0; i < 128; i++) {
      const b = buildings[i % 64];
      o.position.set(b.x + (i < 64 ? -15 : 15), 1.5, b.z + 12);
      o.updateMatrix();
      trunks.current?.setMatrixAt(i, o.matrix);
      o.position.y = 3.5;
      for (let j = 0; j < 4; j++) {
        o.position.x = b.x + (i < 64 ? -15 : 15) + Math.sin(j * 2.4) * 0.85;
        o.position.z = b.z + 12 + Math.cos(j * 2.4) * 0.85;
        o.position.y = 3.5 + j * 0.48;
        o.scale.set(1.1 - j * 0.12, 0.8, 1 - j * 0.1);
        o.updateMatrix();
        trees.current?.setMatrixAt(i * 4 + j, o.matrix);
      }
      o.scale.set(1, 1, 1);
    }
    let j = 0;
    for (let i = -4; i <= 4; i++)
      for (let k = -23; k <= 23; k++) {
        if (k % 6 === 0 || Math.abs(k % 6) === 1 || Math.abs(k % 6) === 5)
          continue;
        o.position.set(i * 48, 0.025, k * 8);
        o.rotation.y = 0;
        o.updateMatrix();
        marks.current?.setMatrixAt(j++, o.matrix);
        o.position.set(k * 8, 0.026, i * 48);
        o.rotation.y = Math.PI / 2;
        o.updateMatrix();
        marks.current?.setMatrixAt(j++, o.matrix);
      }
    if (marks.current) marks.current.count = j;
    for (const r of [trees, trunks, marks])
      if (r.current) r.current.instanceMatrix.needsUpdate = true;
  }, []);
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[400, 400]} />
        <meshStandardMaterial map={asphalt} roughness={0.98} />
      </mesh>
      {map === "city" && <District wall={wall} night={night} />}
      {map === "city" &&
        buildings.map((b, i) => (
          <group key={i}>
            {i % 8 === 0 && (
              <Text
                position={[b.x, b.h * 0.7, b.z + b.w / 2 + 0.08]}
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
            <meshStandardMaterial map={asphalt} roughness={0.98} />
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
        args={[undefined, undefined, 846]}
      >
        <boxGeometry args={[0.12, 0.012, 3]} />
        <meshStandardMaterial color="#e5e1c7" />
      </instancedMesh>
      <instancedMesh ref={trunks} args={[undefined, undefined, 128]} castShadow>
        <cylinderGeometry args={[0.16, 0.24, 3, 8]} />
        <meshStandardMaterial color="#66503b" />
      </instancedMesh>
      <instancedMesh ref={trees} args={[undefined, undefined, 512]} castShadow>
        <icosahedronGeometry args={[1.65, 1]} />
        <meshStandardMaterial color="#42683a" roughness={1} />
      </instancedMesh>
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
              position={[side * (map === "city" ? 9.5 : 6), 5.7, z]}
              intensity={65}
              distance={19}
              color="#ffe4bd"
            />
          )),
        )}
    </>
  );
}
