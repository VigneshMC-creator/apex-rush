import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as T from "three";
import {
  isPark,
  elevation,
  parking,
  buildings,
  blockHalfWidth,
  sidewalkHeight,
  sidewalkStrip,
  sidewalkStripLength,
  sidewalkStrips,
  benchParts,
} from "./physics";
import { parkGrassUV, pavingSlabs, useSurfaceMaps } from "./SurfaceMaps";
import { concreteTexture } from "./Scenery";

// Batch the static street geometry by material while retaining per-instance colors.
export function District() {
  const solid = useRef<T.InstancedMesh>(null),
    paving = useRef<T.InstancedMesh>(null),
    parkGround = useRef<T.InstancedMesh>(null);
  const concrete = useMemo(concreteTexture, []);
  const pavementMaps = useSurfaceMaps("concrete", 17, 1.7);
  const grass = useSurfaceMaps("grass", 1, 1);
  useEffect(() => () => concrete.dispose(), [concrete]);
  useLayoutEffect(() => {
    const o = new T.Object3D(),
      color = new T.Color();
    const list = [
      solid.current!,
      paving.current!,
      parkGround.current!,
    ];
    for (const m of list) m.count = 0;
    let base = 0;
    function box(
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      tint: string,
      kind = 0,
      yaw = 0,
    ) {
      const m = list[kind];
      o.position.set(x, y + base, z);
      o.rotation.y = yaw;
      o.scale.set(w, h, d);
      o.updateMatrix();
      m.setMatrixAt(m.count, o.matrix);
      m.setColorAt(m.count++, color.set(tint));
    }
    buildings.forEach(({ x, z, w }, i) => {
      base = elevation(z);
      if (buildings[i] === parking) {
        for (const row of [14, 29]) {
          for (let col = 0; col <= 9; col++)
            box(x - 13.5 + 3 * col, 0.029, row, 0.105, 0.01, 5.9, "#fcf5dc");
          box(
            x,
            0.029,
            row + (row === 14 ? -2.95 : 2.95),
            27,
            0.01,
            0.1,
            "#fcf5dc",
          );
        }
        for (const s of [-1, 1]) {
          box(x + s * 9.5, 0.08, 7.1, 15, 0.16, 0.3, "#e9b449");
          box(x + s * 2.05, 0.029, 12, 0.11, 0.01, 10, "#e9b449");
          box(x + s * 17, 0.08, z, 0.3, 0.16, 34, "#d2d2c8");
          box(x + s * 15, 1.7, 34, 0.12, 3.4, 0.12, "#3a4650");
        }
        box(-19, 1.4, 8.8, 0.09, 2.8, 0.09, "#424854");
        box(-19, 2.7, 8.88, 4, 0.94, 0.12, "#134169");
        box(x, 0.029, 15, 0.25, 0.01, 2, "#f0f0df");
        for (const side of [-1, 1])
          box(
            x + side * 0.36,
            0.029,
            14.4,
            0.24,
            0.01,
            1.25,
            "#f0f0df",
            0,
            side * 0.7,
          );
        return;
      }
      const park = isPark(buildings[i]);
      const slabDepth = 0.38;
      for (let k = 0; k < sidewalkStrips; k++) {
        const a = z - blockHalfWidth + sidewalkStripLength * k;
        const [lo, hi] = sidewalkStrip(z, k);
        const top = (lo + hi) / 2 - base + sidewalkHeight;
        const kind = park ? 2 : 1;
        box(
          x,
          top - slabDepth / 2,
          a + sidewalkStripLength / 2,
          blockHalfWidth * 2,
          slabDepth,
          sidewalkStripLength,
          park ? "#d5dfc5" : "#b0ada6",
          kind,
        );
        o.matrix.elements[9] = hi - lo;
        list[kind].setMatrixAt(list[kind].count - 1, o.matrix);
        if (park) {
          box(
            x,
            top,
            a + sidewalkStripLength / 2,
            3,
            0.025,
            sidewalkStripLength,
            "#cab898",
          );
          o.matrix.elements[9] = hi - lo;
          list[0].setMatrixAt(list[0].count - 1, o.matrix);
        }
      }
      if (isPark(buildings[i])) return;
      box(x, -1.35, z, w, 3, w, "#665e54");
      if (i % 2 === 0) {
        const { seat, back, feet } = benchParts(x + 12, z - 14);
        for (const part of [seat, back, ...feet]) {
          box(
            part.x,
            part.y - base,
            part.z,
            part.width,
            part.height,
            part.depth,
            part === seat || part === back ? "#805638" : "#33383c",
          );
        }
      }
    });
    for (const m of list) {
      m.instanceMatrix.needsUpdate = true;
      m.instanceColor!.needsUpdate = true;
      m.computeBoundingSphere();
    }
  }, []);
  return (
    <>
      <instancedMesh
        ref={solid}
        args={[undefined, undefined, 5500]}
        castShadow
        receiveShadow
      >
        <boxGeometry />
        <meshStandardMaterial />
      </instancedMesh>
      <instancedMesh
        ref={paving}
        args={[undefined, undefined, buildings.length * sidewalkStrips]}
        receiveShadow
      >
        <boxGeometry />
        <meshStandardMaterial
          map={pavementMaps?.color ?? concrete}
          normalMap={pavementMaps?.normal}
          normalScale={[0.3, 0.3]}
          roughness={0.92}
          onBeforeCompile={pavingSlabs}
        />
      </instancedMesh>
      <instancedMesh
        ref={parkGround}
        args={[undefined, undefined, 64]}
        receiveShadow
      >
        <boxGeometry />
        <meshStandardMaterial
          map={grass?.color}
          normalMap={grass?.normal}
          normalScale={[0.62, 0.62]}
          color={grass ? "#accb94" : "#566b37"}
          roughness={0.96}
          onBeforeCompile={parkGrassUV}
        />
      </instancedMesh>
    </>
  );
}
