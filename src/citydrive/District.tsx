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
import { useSurfaceMaps } from "./SurfaceMaps";
import { modelBuildingBlocks } from "./TollywoodAssets";
import { seededRandom } from "./LookoutCorridor";
import { concreteTexture } from "./Scenery";

// Batch the static street geometry by material while retaining per-instance colors.
export function District({
  wall,
  lights,
  night,
}: {
  wall: T.Texture;
  lights: T.Texture;
  night: boolean;
}) {
  const solid = useRef<T.InstancedMesh>(null),
    tower = useRef<T.InstancedMesh>(null),
    glass = useRef<T.InstancedMesh>(null),
    paving = useRef<T.InstancedMesh>(null),
    parkGround = useRef<T.InstancedMesh>(null);
  const concrete = useMemo(concreteTexture, []);
  const pavementMaps = useSurfaceMaps("concrete", 17, 1.7);
  const grass = useMemo(() => {
    const random = seededRandom(228);
    const data = new Uint8Array(128 * 128 * 4);
    for (let j = 0; j < 128; j++) {
      for (let i = 0; i < 128; i++) {
        const broad =
          Math.sin((i * Math.PI) / 16) * Math.cos((j * Math.PI) / 16);
        const grain = random() * 29;
        const offset = (j * 128 + i) * 4;
        data.set(
          [
            140 + broad * 14 + grain,
            160 + broad * 13 + grain,
            112 + broad * 16 + grain,
            255,
          ],
          offset,
        );
      }
    }
    const map = new T.DataTexture(data, 128, 128);
    map.colorSpace = T.SRGBColorSpace;
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.minFilter = T.LinearMipmapLinearFilter;
    map.magFilter = T.LinearFilter;
    map.generateMipmaps = true;
    map.repeat.set(11, 2);
    map.needsUpdate = true;
    return map;
  }, []);
  useEffect(
    () => () => {
      concrete.dispose();
      grass.dispose();
    },
    [concrete, grass],
  );
  useLayoutEffect(() => {
    const o = new T.Object3D(),
      color = new T.Color();
    const list = [
      solid.current!,
      tower.current!,
      glass.current!,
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
    buildings.forEach(({ x, z, w, h }, i) => {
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
      const villa = i % 3 === 0;
      const park = isPark(buildings[i]);
      const slabDepth = 0.38;
      for (let k = 0; k < sidewalkStrips; k++) {
        const a = z - blockHalfWidth + sidewalkStripLength * k;
        const [lo, hi] = sidewalkStrip(z, k);
        const top = (lo + hi) / 2 - base + sidewalkHeight;
        const kind = park ? 4 : 3;
        box(
          x,
          top - slabDepth / 2,
          a + sidewalkStripLength / 2,
          blockHalfWidth * 2,
          slabDepth,
          sidewalkStripLength,
          park ? (k % 3 === 0 ? "#82985f" : "#899d62") : "#b0ada6",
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
      if (modelBuildingBlocks.has(buildings[i])) return;
      box(
        x,
        0.16 + h / 2,
        z,
        w,
        h,
        w,
        villa ? "#eadbc1" : i % 2 ? "#cad8de" : "#f4ece0",
        villa ? 0 : 1,
      );
      box(x, h + 0.36, z, w + 0.6, 0.4, w + 0.6, "#46505a");
      for (let side = 0; side < 4; side++) {
        const a = (side * Math.PI) / 2,
          s = Math.sin(a),
          c = Math.cos(a);
        const facade = (
          y: number,
          u: number,
          offset: number,
          width: number,
          height: number,
          depth: number,
          tint: string,
          kind = 0,
        ) =>
          box(
            x + c * u + s * (w / 2 + offset),
            y,
            z - s * u + c * (w / 2 + offset),
            width,
            height,
            depth,
            tint,
            kind,
            a,
          );
        if (villa) {
          facade(2, 0, 0.04, 2.4, 3.7, 0.14, "#634836");
          for (const sign of [-1, 1]) {
            facade(
              2.3,
              sign * w * 0.29,
              0.06,
              w * 0.27,
              2.6,
              0.16,
              "#325161",
              2,
            );
            facade(2.3, sign * w * 0.29, 0.19, 0.12, 2.6, 0.15, "#ac9577");
          }
          facade(4.1, 0, 0.62, w + 0.4, 0.23, 1.65, "#ece6da");
          if (h > 6) facade(5.75, 0, 0.04, w * 0.76, 1.85, 0.15, "#335065", 2);
        } else {
          facade(1.72, 0, 0.08, w * 0.74, 3, 0.2, "#274555", 2);
          facade(3.38, 0, 0.65, w * 0.8, 0.18, 1.5, "#374351");
          for (let j = 1; j < 5; j++)
            facade(
              0.16 + (h * j) / 5,
              0,
              0.09,
              w + 0.25,
              0.12,
              0.26,
              "#a1adb1",
            );
        }
      }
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
        ref={tower}
        args={[undefined, undefined, 125]}
        castShadow
        receiveShadow
      >
        <boxGeometry />
        <meshStandardMaterial
          map={wall}
          emissiveMap={lights}
          emissive="white"
          emissiveIntensity={night ? 0.89 : 0}
        />
      </instancedMesh>
      <instancedMesh
        ref={paving}
        args={[undefined, undefined, 1250]}
        receiveShadow
      >
        <boxGeometry />
        <meshStandardMaterial
          map={pavementMaps?.color ?? concrete}
          normalMap={pavementMaps?.normal}
          normalScale={[0.3, 0.3]}
          roughness={0.92}
        />
      </instancedMesh>
      <instancedMesh
        ref={parkGround}
        args={[undefined, undefined, 64]}
        receiveShadow
      >
        <boxGeometry />
        <meshStandardMaterial map={grass} roughness={0.98} />
      </instancedMesh>
      <instancedMesh ref={glass} args={[undefined, undefined, 980]}>
        <boxGeometry />
        <meshStandardMaterial
          roughness={0.22}
          metalness={0.28}
          emissive="#ffcd91"
          emissiveIntensity={night ? 0.24 : 0}
        />
      </instancedMesh>
    </>
  );
}
