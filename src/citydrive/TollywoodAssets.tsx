import {usePorscheFile} from "./PorscheFiles";
import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as T from "three";
import { OptionalAsset } from "./OptionalAsset";
import { buildings, elevation, groundHeight, isPark } from "./physics";
import { lookoutParkTrees, modelBuildingsOnRoute } from "./LookoutCorridor";

export const modelBuildingBlocks = new Set(
  buildings.filter((block) =>
    modelBuildingsOnRoute.some(({ x, z }) => x === block.x && z === block.z),
  ),
);

type Placement = {
  x: number;
  y: number;
  z: number;
  height: number;
  width?: number;
  yaw?: number;
};

function ModelInstances({
  id,
  placements,
  castShadow,
  sway = false,
}: {
  id: string;
  placements: Placement[];
  castShadow?: boolean;
  sway?: boolean;
}) {
  const { scene } = usePorscheFile(`./tollywood/${id}.glb`);
  const models = useMemo(() => {
    scene.updateMatrixWorld(true);
    const bounds = new T.Box3().setFromObject(scene);
    const center = bounds.getCenter(new T.Vector3());
    const size = bounds.getSize(new T.Vector3());
    const base = new T.Matrix4().makeTranslation(
      -center.x,
      -bounds.min.y,
      -center.z,
    );
    const parts: { mesh: T.Mesh; local: T.Matrix4 }[] = [];
    scene.traverse((mesh) => {
      if (mesh instanceof T.Mesh)
        parts.push({ mesh, local: base.clone().multiply(mesh.matrixWorld) });
    });
    return { parts, size };
  }, [scene]);
  const batches = useRef<T.InstancedMesh[]>([]);
  const applyWind = useRef<((time: number) => void) | undefined>(undefined);
  useFrame(({ clock }) => applyWind.current?.(clock.elapsedTime));
  useLayoutEffect(() => {
    const transform = new T.Object3D();
    const instance = new T.Matrix4();
    const { size } = models;
    const breeze = sway
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : null;
    const update = (time: number) => {
      for (const [i, at] of placements.entries()) {
        const scale = at.height / size.y;
        transform.position.set(at.x, at.y, at.z);
        transform.rotation.y = at.yaw ?? 0;
        transform.scale.set(
          at.width === undefined ? scale : at.width / size.x,
          scale,
          at.width === undefined ? scale : at.width / size.z,
        );
        transform.updateMatrix();
        if (breeze && !breeze.matches) {
          const phase = at.x * 0.043 + at.z * 0.031;
          const gust =
            0.019 * Math.sin(time * 1.75 + phase) +
            0.008 * Math.sin(time * 3.7 - phase * 1.3);
          // Shear the asset from its ground pivot so the crown moves and the roots stay put.
          transform.matrix.elements[4] = scale * gust;
          transform.matrix.elements[6] =
            scale * (gust * 0.45 + 0.005 * Math.sin(time * 1.4 - phase));
        }
        models.parts.forEach(({ local }, index) => {
          batches.current[index].setMatrixAt(
            i,
            instance.multiplyMatrices(transform.matrix, local),
          );
        });
      }
      for (const batch of batches.current) batch.instanceMatrix.needsUpdate = true;
    };
    update(0);
    for (const batch of batches.current) {
      if (sway) batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
      batch.computeBoundingSphere();
      if (sway && batch.boundingSphere) batch.boundingSphere.radius += 0.25;
    }
    applyWind.current = sway ? update : undefined;
    return () => {
      applyWind.current = undefined;
    };
  }, [models, placements, sway]);
  return models.parts.map(({ mesh }, i) => (
    <instancedMesh
      key={mesh.uuid}
      ref={(batch) => {
        if (batch) batches.current[i] = batch;
      }}
      args={[mesh.geometry, mesh.material, placements.length]}
      castShadow={castShadow}
      receiveShadow
      dispose={null}
    />
  ));
}

const atGround = (
  x: number,
  z: number,
  height: number,
  yaw = 0,
): Placement => ({
  x,
  y: groundHeight("city", x, z),
  z,
  height,
  yaw,
});
const parkFlowers = buildings
  .filter((block) => isPark(block) && !(block.x === -24 && block.z === -24))
  .flatMap((block, index) => [
    atGround(block.x - 6, block.z - 6, 0.44, index * 0.8),
    atGround(block.x + 6, block.z + 5, 0.4, Math.PI + index * 0.6),
  ]);
const decor = [
  ...(["park-tree", "park-tree-2"] as const).map((id) => ({
    id,
    placements: lookoutParkTrees.flatMap((at) =>
      at.kind === id ? [atGround(at.x, at.z, at.height, at.yaw)] : [],
    ),
  })),
  {
    id: "flowers",
    placements: [
      atGround(-28.5, -11, 0.44),
      atGround(-19, -11, 0.44, Math.PI),
      atGround(-27.7, -36, 0.4, 1.2),
      ...parkFlowers,
    ],
  },
  {
    id: "street-lamp",
    placements: [
      atGround(-10, -66, 5.5, Math.PI / 2),
      atGround(10, -88, 5.5, -Math.PI / 2),
      atGround(-10, -112, 5.5, Math.PI / 2),
      atGround(10, -136, 5.5, -Math.PI / 2),
    ],
  },
  {
    id: "forest-ground",
    placements: [
      { x: -96, y: 0.4, z: -241, height: 9, width: 94 },
      { x: 65, y: 0.4, z: -252, height: 12, width: 108, yaw: Math.PI },
    ],
  },
  { id: "water-tower", placements: [{ x: 39, y: 0, z: -211, height: 33 }] },
];
const structures = modelBuildingsOnRoute.map(({ id, height, x, z }) => {
  const block = buildings.find((b) => b.x === x && b.z === z)!;
  const y = elevation(z) + 0.16;
  return { id, x, y, z, width: block.w, height };
});

type BuildingLook = { wall: T.Texture; lights: T.Texture; night: boolean };

function BuildingAsset({
  structure,
  look,
}: {
  structure: (typeof structures)[number];
  look: BuildingLook;
}) {
  const { id, x, y, z, width, height } = structure;
  const lod = useRef<T.LOD>(null);
  const near = useRef<T.Group>(null);
  const far = useRef<T.Group>(null);
  const placement = useMemo(
    () => [{ x: 0, y: 0, z: 0, width, height }],
    [width, height],
  );
  useLayoutEffect(() => {
    const building = lod.current!;
    const full = near.current!;
    const proxy = far.current!;
    building.addLevel(full, 0);
    building.addLevel(proxy, id === "night-apartment" ? 48 : 58, 0.18);
    return () => {
      building.removeLevel(0);
      building.removeLevel(id === "night-apartment" ? 48 : 58);
    };
  }, [id]);
  const shell = (
    <mesh position={[0, height / 2, 0]} receiveShadow>
      <boxGeometry args={[width, height, width]} />
      <meshStandardMaterial
        color="#a9a39a"
        map={look.wall}
        emissive="#fff3db"
        emissiveMap={look.lights}
        emissiveIntensity={look.night ? 0.58 : 0}
        roughness={0.85}
      />
    </mesh>
  );
  return (
    <lOD ref={lod} position={[x, y, z]}>
      <group ref={near}>
        <OptionalAsset fallback={shell}>
          <ModelInstances id={id} placements={placement} castShadow />
        </OptionalAsset>
      </group>
      <group ref={far}>{shell}</group>
    </lOD>
  );
}

export function TollywoodAssets(look: BuildingLook) {
  return (
    <>
      {structures.map((structure) => (
        <BuildingAsset key={structure.id} structure={structure} look={look} />
      ))}
      {decor.map(({ id, placements }) => (
        <OptionalAsset key={id}>
          <ModelInstances
            id={id}
            placements={placements}
            sway={id === "park-tree" || id === "park-tree-2"}
          />
        </OptionalAsset>
      ))}
    </>
  );
}
