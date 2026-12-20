import { galvanizedSteel } from "./Rail";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as T from "three";
import { buildings, elevation, groundHeight, isPark, parking } from "./physics";
import {
  cityDetailLayer,
  corridorBridgeZ as bridgeZ,
  onLookoutCorridor,
  seededRandom,
} from "./LookoutCorridor";

import { modelBuildingBlocks } from "./TollywoodAssets";

type Instance = { matrix: T.Matrix4; color: T.Color };
const lamps = Array.from({ length: 12 }, (_, i) => ({
  side: i % 2 ? 1 : -1,
  z: -179 + Math.floor(i / 2) * 32 + (i % 2) * 9,
}));

function detailLayout() {
  const stone: Instance[] = [],
    metal: Instance[] = [],
    glass: Instance[] = [];
  const dummy = new T.Object3D();
  function box(
    list: Instance[],
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    depth: number,
    color: string,
  ) {
    dummy.position.set(x, y, z);
    dummy.scale.set(width, height, depth);
    dummy.updateMatrix();
    list.push({ matrix: dummy.matrix.clone(), color: new T.Color(color) });
  }
  const random = seededRandom(114);
  for (const [i, block] of buildings.entries()) {
    const { x, z, w, h } = block;
    if (
      !onLookoutCorridor(x, z) ||
      isPark(block) ||
      block === parking ||
      modelBuildingBlocks.has(block)
    )
      continue;
    const base = elevation(z) + 0.16;
    const side = -Math.sign(x);
    const face = x + side * (w / 2 + 0.14);
    const villa = i % 3 === 0;
    const wall = villa ? "#c7bba1" : "#adb1ac";
    box(stone, face, base + 0.34, z, 0.19, 0.68, w, "#68665e");
    for (const edge of [-1, 1])
      box(
        stone,
        face,
        base + h * 0.5,
        z + edge * (w / 2 - 0.15),
        0.28,
        h,
        0.34,
        wall,
      );

    if (villa) {
      // A stone plinth and recessed, separately framed windows break up the villa façades.
      const glassWidth = w * 0.27;
      for (const sideWindow of [-1, 1]) {
        const windowZ = z + w * 0.29 * sideWindow;
        const y = base + 2.18;
        for (const edge of [-1, 1]) {
          box(
            stone,
            face + side * 0.06,
            y,
            windowZ + edge * (glassWidth / 2 + 0.08),
            0.17,
            2.71,
            0.15,
            wall,
          );
          box(
            stone,
            face + side * 0.09,
            y + edge * 1.36,
            windowZ,
            0.23,
            0.13,
            glassWidth + 0.33,
            wall,
          );
        }
        box(
          metal,
          face + side * 0.105,
          y,
          windowZ,
          0.1,
          2.53,
          0.055,
          "#39464a",
        );
        box(
          metal,
          face + side * 0.105,
          y + 0.55,
          windowZ,
          0.1,
          0.055,
          glassWidth,
          "#39464a",
        );
      }
      box(stone, face + side * 0.12, base + 0.1, z, 0.39, 0.18, 2.7, "#a19b8b");
      box(stone, face, base + h - 0.04, z, 0.25, 0.16, w + 0.04, wall);
    } else {
      const bay = w / 5,
        storey = h / 6;
      for (let col = 1; col < 5; col++) {
        box(
          stone,
          face,
          base + h / 2,
          z - w / 2 + col * bay,
          0.25,
          h - 0.1,
          bay * 0.105,
          wall,
        );
      }
      for (let floor = 1; floor < 7; floor++) {
        box(
          stone,
          face + side * 0.1,
          base + storey * floor - 0.03,
          z,
          0.4,
          0.15,
          w,
          wall,
        );
      }
      for (let i = -3; i <= 3; i++) {
        const pane = (w * 0.74) / 7;
        box(
          glass,
          face + side * 0.035,
          base + 1.55,
          z + i * pane,
          0.075,
          2.5,
          pane - 0.06,
          random() > 0.5 ? "#495c61" : "#34484f",
        );
        box(
          metal,
          face + side * 0.08,
          base + 1.55,
          z + (i - 0.5) * pane,
          0.12,
          2.56,
          0.06,
          "#303a3c",
        );
      }
    }
  }
  return [stone, metal, glass];
}

function FacadeDepth() {
  const batches = useMemo(detailLayout, []);
  const meshes = useRef<T.InstancedMesh[]>([]);
  useLayoutEffect(() => {
    batches.forEach((batch, i) => {
      const mesh = meshes.current[i];
      mesh.layers.set(cityDetailLayer);
      batch.forEach(({ matrix, color }, n) => {
        mesh.setMatrixAt(n, matrix);
        mesh.setColorAt(n, color);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    });
  }, [batches]);
  return batches.map((batch, i) => (
    <instancedMesh
      key={i}
      ref={(mesh) => {
        if (mesh) meshes.current[i] = mesh;
      }}
      args={[undefined, undefined, batch.length]}
      receiveShadow
    >
      <boxGeometry />
      <meshStandardMaterial
        roughness={i === 2 ? 0.2 : i === 1 ? 0.43 : 0.92}
        metalness={i === 1 ? 0.58 : i === 2 ? 0.22 : 0}
      />
    </instancedMesh>
  ));
}

function stripGeometry(
  strips: ReadonlyArray<{
    x: number;
    z: number;
    width: number;
    length: number;
    horizontal?: boolean;
  }>,
) {
  const positions: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  for (const { x, z, width, length, horizontal } of strips) {
    const start = positions.length / 3;
    const segments = Math.max(1, Math.ceil(length / 0.9));
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      for (const [side, u] of [
        [-1, 0],
        [1, 1],
      ]) {
        const px = x + (horizontal ? (t - 0.5) * length : (side * width) / 2);
        const pz = z + (horizontal ? (side * width) / 2 : (t - 0.5) * length);
        positions.push(px, groundHeight("city", px, pz) + 0.009, pz);
        uv.push(u, t);
      }
      if (i < segments) {
        const a = start + i * 2;
        indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  return g;
}

function overlayTexture(light: boolean) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  if (light) {
    const gradient = ctx.createRadialGradient(64, 64, 1, 64, 64, 64);
    gradient.addColorStop(0, "rgba(255,193,113,.34)");
    gradient.addColorStop(0.37, "rgba(255,182,99,.20)");
    gradient.addColorStop(1, "rgba(255,153,65,0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 128, 128);
  } else {
    const gradient = ctx.createLinearGradient(0, 0, 128, 0);
    gradient.addColorStop(0, "#292c2c00");
    gradient.addColorStop(0.35, "#26282856");
    gradient.addColorStop(0.64, "#1b1d1d64");
    gradient.addColorStop(1, "#292c2c00");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 128, 128);
    const random = seededRandom(351);
    for (let i = 0; i < 500; i++) {
      ctx.fillStyle = i % 2 ? "#181c1b30" : "#77796d31";
      ctx.fillRect(
        12 + 104 * random(),
        128 * random(),
        1 + random() * 5,
        1 + random() * 8,
      );
    }
  }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

function RouteSurfaces({ night }: { night: boolean }) {
  const details = useMemo(() => {
    const strips = [];
    for (const side of [-1, 1]) {
      for (let z = -184; z < 8; z += 16) {
        for (const track of [1.25, 3.05])
          strips.push({ x: side * track, z, width: 0.75, length: 16 });
      }
    }
    const pools = lamps.map(({ side, z }) => ({
      x: side * 3.65,
      z,
      width: 6.4,
      length: 12,
    }));
    return {
      wear: stripGeometry(strips),
      pools: stripGeometry(pools),
      wearMap: overlayTexture(false),
      poolMap: overlayTexture(true),
    };
  }, []);
  const wear = useRef<T.Mesh>(null);
  const pools = useRef<T.Mesh>(null);
  useLayoutEffect(() => {
    wear.current?.layers.set(cityDetailLayer);
    pools.current?.layers.set(cityDetailLayer);
    return () => {
      for (const resource of Object.values(details)) resource.dispose();
    };
  }, [details]);
  return (
    <>
      <mesh ref={wear} geometry={details.wear}>
        <meshBasicMaterial
          map={details.wearMap}
          transparent
          opacity={0.65}
          depthWrite={false}
          side={T.DoubleSide}
          polygonOffset
          polygonOffsetFactor={-1}
        />
      </mesh>
      <mesh
        ref={pools}
        geometry={details.pools}
        visible={night}
        renderOrder={1}
      >
        <meshBasicMaterial
          map={details.poolMap}
          transparent
          opacity={0.73}
          depthWrite={false}
          side={T.DoubleSide}
        />
      </mesh>
    </>
  );
}

function CorridorLamps({ dusk }: { dusk: boolean }) {
  const structure = useRef<T.InstancedMesh>(null);
  const bulbs = useRef<T.InstancedMesh>(null);
  useLayoutEffect(() => {
    const part = new T.Object3D();
    for (const [i, { side, z }] of lamps.entries()) {
      const x = side * 7.72;
      const y = groundHeight("city", x, z);
      part.position.set(x, y + 2.65, z);
      part.scale.set(0.14, 5.3, 0.14);
      part.updateMatrix();
      structure.current!.setMatrixAt(i * 2, part.matrix);
      part.position.set(side * 6.18, y + 5.18, z);
      part.scale.set(3.25, 0.08, 0.1);
      part.updateMatrix();
      structure.current!.setMatrixAt(i * 2 + 1, part.matrix);
      part.position.set(side * 4.62, y + 5.1, z);
      part.scale.set(0.55, 0.12, 0.19);
      part.updateMatrix();
      bulbs.current!.setMatrixAt(i, part.matrix);
    }
    for (const mesh of [structure.current!, bulbs.current!]) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }, []);
  return (
    <>
      <instancedMesh
        ref={structure}
        args={[undefined, undefined, lamps.length * 2]}
      >
        <boxGeometry />
        <meshStandardMaterial
          color="#464746"
          metalness={0.43}
          roughness={0.67}
        />
      </instancedMesh>
      <instancedMesh ref={bulbs} args={[undefined, undefined, lamps.length]}>
        <boxGeometry />
        <meshStandardMaterial
          color="#c1bda8"
          emissive="#ffc380"
          emissiveIntensity={dusk ? 2.4 : 0}
        />
      </instancedMesh>
    </>
  );
}

const bridgeDeck = elevation(bridgeZ + 2) + 5.5;

function CorridorFootbridge() {
  const steel=useMemo(galvanizedSteel,[]);
  useLayoutEffect(()=>()=>steel.dispose(),[steel]);
  const railing = useRef<T.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = railing.current!;
    const post = new T.Matrix4();
    for (let i = 0; i < 34; i++) {
      post.makeTranslation(
        -10.4 + (i % 17) * 1.3,
        bridgeDeck + 0.78,
        bridgeZ + (i < 17 ? -1.18 : 1.18),
      );
      mesh.setMatrixAt(i, post);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, []);
  return (
    <group>
      <mesh position={[0, bridgeDeck, bridgeZ]} castShadow receiveShadow>
        <boxGeometry args={[21.6, 0.54, 2.7]} />
        <meshStandardMaterial color="#8f8a80" roughness={0.92} />
      </mesh>
      {[-1, 1].map((side) => {
        const ground = groundHeight("city", side * 9.6, bridgeZ);
        const height = bridgeDeck - ground;
        return (
          <group key={side}>
            <mesh
              position={[side * 9.6, ground + height / 2, bridgeZ]}
              castShadow
            >
              <boxGeometry args={[0.92, height, 1.85]} />
              <meshStandardMaterial color="#858178" roughness={0.92} />
            </mesh>
            <mesh position={[0, bridgeDeck + 1.22, bridgeZ + side * 1.18]}>
              <boxGeometry args={[21, 0.085, 0.09]} />
              <meshStandardMaterial
                color="#959a97"
                metalness={0.48}
                roughness={0.64}
              />
            </mesh>
            <mesh position={[0, bridgeDeck + 0.55, bridgeZ + side * 1.18]}>
              <boxGeometry args={[21, 0.045, 0.046]} />
              <meshStandardMaterial
                color="#959a97"
                metalness={0.48}
                roughness={0.64}
              />
            </mesh>
          </group>
        );
      })}
      <instancedMesh ref={railing} args={[undefined, undefined, 34]}>
        <boxGeometry args={[0.065, 1.02, 0.065]} />
        <meshStandardMaterial
          map={steel} color="#cad1d5"
          metalness={0.52}
          roughness={0.69}
        />
      </instancedMesh>
    </group>
  );
}

export function RouteDetails({ dusk }: { dusk: boolean }) {
  return (
    <>
      <FacadeDepth />
      <CorridorFootbridge />
      <RouteSurfaces night={dusk} />
      <CorridorLamps dusk={dusk} />
    </>
  );
}
