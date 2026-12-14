import { Landscape } from "./Landscape";
import { useMemo, useLayoutEffect, useRef } from "react";
import { TollywoodAssets } from "./TollywoodAssets";
import { District } from "./District";

import * as T from "three";
import { elevation, slope, buildings, benchParts } from "./physics";
import { asphaltTexture, facade, SignLabel } from "./Scenery";
import { useSurfaceMaps } from "./SurfaceMaps";
import { useRoadOcclusion } from "./useRoadOcclusion";
import { roadOcclusionArea } from "./LookoutCorridor";
import { RouteDetails } from "./RouteDetails";
import { tollywoodLookout } from "./Navigation";
const lookoutBench = benchParts(0, -196.4, 2.4);
function Lookout() {
  const { x, z } = tollywoodLookout;
  return (
    <>
      <mesh
        position={[x, elevation(z) + 0.017, z - 2.5]}
        rotation-x={-Math.PI / 2}
        receiveShadow
      >
        <planeGeometry args={[11, 4.7]} />
        <meshStandardMaterial color="#686965" roughness={0.92} />
      </mesh>
      {[-5, 0, 5].map((offset) => (
        <mesh
          key={offset}
          position={[x + offset, elevation(z) + 0.5, z - 5.5]}
          castShadow
        >
          <boxGeometry args={[0.18, 1, 0.18]} />
          <meshStandardMaterial color="#4b3c30" roughness={0.94} />
        </mesh>
      ))}
      <mesh position={[x, elevation(z) + 0.86, z - 5.5]}>
        <boxGeometry args={[10.2, 0.17, 0.15]} />
        <meshStandardMaterial color="#654c37" roughness={0.93} />
      </mesh>
      {Object.entries(lookoutBench).flatMap(([key, part]) =>
        (Array.isArray(part) ? part : [part]).map((piece, i) => (
          <mesh key={key + i} position={[piece.x, piece.y, piece.z]} castShadow>
            <boxGeometry args={[piece.width, piece.height, piece.depth]} />
            <meshStandardMaterial
              color={key === "feet" ? "#363739" : "#79553a"}
              roughness={0.88}
            />
          </mesh>
        )),
      )}
      <mesh position={[x - 3.6, elevation(z) + 1.5, z - 5.5]}>
        <boxGeometry args={[2.55, 0.65, 0.13]} />
        <meshStandardMaterial color="#263631" />
      </mesh>
      <SignLabel
        position={[x - 3.6, elevation(z) + 1.5, z - 5.41]}
        height={0.32}
      >
        TOLLYWOOD LOOKOUT
      </SignLabel>
    </>
  );
}

export function City({
  map = "city",
  night = false,
}: {
  map?: "city" | "highway" | "country";
  night?: boolean;
}) {
  const occlusion = useRoadOcclusion(map === "city");
  const roadMaps = useSurfaceMaps(
    "road",
    map === "city" ? 250 : map === "highway" ? 7.5 : 3.75,
    map === "city" ? 210 : 166.7,
  );
  const asphalt = useMemo(() => asphaltTexture(), []),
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
    const vertices = g.attributes.position;
    const wear = new Float32Array(vertices.count * 3);
    const occlusionUV = new Float32Array(vertices.count * 2);
    const { minX, maxX, minZ, maxZ } = roadOcclusionArea;
    for (let j = 0; j < vertices.count; j++) {
      const z = 48 - vertices.getY(j);
      vertices.setZ(j, elevation(z));
      occlusionUV.set(
        [(vertices.getX(j) - minX) / (maxX - minX), (maxZ - z) / (maxZ - minZ)],
        j * 2,
      );
      const tint =
        1.12 + 0.09 * Math.sin(z * 0.052) + 0.038 * Math.cos(z * 0.171);
      wear.set([tint, tint, tint], j * 3);
    }
    g.setAttribute("uv1", new T.BufferAttribute(occlusionUV, 2));
    g.setAttribute("color", new T.BufferAttribute(wear, 3));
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
            map={roadMaps?.color ?? asphalt}
            roughness={0.88}
            aoMap={occlusion}
            aoMapIntensity={1.15}
            normalMap={roadMaps?.normal}
            normalScale={[0.42, 0.42]}
            bumpMap={roadMaps ? null : asphalt}
            bumpScale={0.005}
            vertexColors
          />
        </mesh>
      )}
      {map === "city" && (
        <>
          <District wall={wall} lights={lights} night={night} />
          <Lookout />
          <RouteDetails dusk={night} />
          <TollywoodAssets />
        </>
      )}
      {map === "city" &&
        buildings.map((b, i) => (
          <group key={i}>
            {i % 8 === 0 && (
              <SignLabel
                position={[
                  b.x,
                  elevation(b.z) + b.h * 0.7,
                  b.z + b.w / 2 + 0.08,
                ]}
                height={0.65}
                color="#e8d9bb"
              >
                {`VIGNESH ${i % 3 === 0 ? "VILLAS" : "RESIDENCY"}`}
              </SignLabel>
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
              map={roadMaps?.color ?? asphalt}
              roughness={0.88}
              normalMap={roadMaps?.normal}
              normalScale={[0.42, 0.42]}
              bumpMap={roadMaps ? null : asphalt}
              bumpScale={0.005}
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
