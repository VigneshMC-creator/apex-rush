import { useLayoutEffect, useMemo, useRef } from "react";
import * as T from "three";
import { buildings, elevation, isPark, parking } from "./physics";

export function Landscape({ city }: { city: boolean }) {
  const refs = useRef<T.InstancedMesh[]>([]);
  const crown = useMemo(() => {
    const g = new T.IcosahedronGeometry(1, 1),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = p.getX(i),
        b = p.getY(i),
        c = p.getZ(i),
        k = 1 + 0.19 * Math.sin(a * 23 + b * 7 + c * 37);
      p.setXYZ(i, a * k, b * k, c * k);
    }
    g.computeVertexNormals();
    return g;
  }, []);
  useLayoutEffect(() => () => crown.dispose(), [crown]);
  useLayoutEffect(() => {
    const m = refs.current,
      o = new T.Object3D(),
      col = new T.Color();
    for (const batch of m) batch.count = 0;
    function item(
      k: number,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      color: string,
      rx = 0,
      ry = 0,
      rz = 0,
    ) {
      const b = m[k];
      o.position.set(x, y + (city ? elevation(z) : 0), z);
      o.rotation.set(rx, ry, rz);
      o.scale.set(w, h, d);
      o.updateMatrix();
      b.setMatrixAt(b.count, o.matrix);
      b.setColorAt(b.count++, col.set(color));
    }
    function tree(x: number, z: number, id: number) {
      const s = 0.75 + Math.sin(id * 37) ** 2 * 0.6;
      item(0, x, 1.82 * s, z, 0.18 * s, 3.68 * s, 0.18 * s, "#69503e");
      for (let j = 0; j < 7; j++) {
        const a = j * 2.39 + id,
          h = (3.24 + j * 0.32) * s,
          r = (1.48 - 0.15 * j) * s;
        if (j < 3)
          item(
            0,
            x + 0.52 * Math.cos(a) * s,
            h * 0.81,
            z - 0.52 * Math.sin(a) * s,
            0.081 * s,
            1.8 * s,
            0.081 * s,
            "#614738",
            0,
            a,
            -0.79,
          );
        item(
          1,
          x + r * Math.cos(a),
          h,
          z - r * Math.sin(a),
          1.46 * s,
          1.16 * s,
          1.4 * s,
          [
            "#29432b",
            "#365930",
            "#476832",
            "#55723b",
            "#618344",
            "#76904a",
            "#729348",
          ][j],
          a,
          a,
          0,
        );
      }
    }
    function cycle(x: number, z: number, color: string) {
      for (const side of [-1, 1]) {
        item(3, x + 0.54 * side, 0.5, z, 1, 1, 1, "#22242a");
        for (let j = 0; j < 5; j++)
          item(
            2,
            x + 0.54 * side,
            0.5,
            z,
            0.012,
            0.64,
            0.012,
            "#a2afbc",
            0,
            0,
            j * 0.628,
          );
        item(
          2,
          x + 0.28 * side,
          0.54,
          z,
          0.6,
          0.054,
          0.054,
          color,
          0,
          0,
          side * 0.31,
        );
      }
      item(2, x - 0.32, 0.75, z, 0.046, 0.69, 0.05, color, 0, 0, 0.4);
      item(2, x + 0.43, 0.83, z, 0.05, 0.73, 0.05, color, 0, 0, 0.28);
      item(2, x, 0.93, z, 0.79, 0.05, 0.046, color);
      item(2, x + 0.12, 0.74, z, 0.045, 0.68, 0.045, color, 0, 0, -0.64);
      item(2, x - 0.44, 1.09, z, 0.27, 0.075, 0.17, "#30241f");
      item(2, x + 0.32, 1.18, z, 0.048, 0.052, 0.49, "#272931");
    }
    buildings.forEach((b, i) => {
      if (city && b === parking) return;
      const { x, z } = b;
      if (!city) {
        if (Math.abs(x) === 24)
          for (const v of [-14, 0, 14])
            tree(Math.sign(x) * (14 + 3 * Math.sin(i + v)), z + v, i + v);
        return;
      }
      if (isPark(b)) {
        for (let side of [-1, 1]) {
          for (let j = 0; j < 3; j++)
            tree(x + side * (9 + j * 1.8), z + j * 10 - 10, i + j + side);

          item(2, x + side * 7, 0.59, z + 14, 3, 0.13, 0.57, "#a27046");
          for (const v of [-1, 1])
            item(
              2,
              x + side * 7 + v,
              0.39,
              z + 14,
              0.13,
              0.44,
              0.46,
              "#444039",
            );
          cycle(x + side * 4, z + 15, side > 0 ? "#c44429" : "#13747a");
        }
      } else {
        tree(x + (i % 2 ? 14 : -14), z + 11, i);
        if (i % 3 === 0) tree(x - 13, z - 12, i + 1);
        for (const side of [-1, 1]) {
          item(2, x, 0.182, z + side * 15.3, 29, 0.059, 1.08, "#688348");
          for (let j = -3; j <= 3; j++)
            item(
              1,
              x + j * 4.4,
              0.42,
              z + side * 15.3,
              0.94,
              0.41,
              0.53,
              j % 2 ? "#536f39" : "#416333",
            );
        }
        if (i % 6 === 2) cycle(x + 9, z + 13, "#ac4631");
      }
    });
    for (const b of m) {
      b.instanceMatrix.needsUpdate = true;
      if (b.instanceColor) b.instanceColor.needsUpdate = true;
      b.computeBoundingSphere();
    }
  }, [city]);
  return (
    <>
      {[800, 3400, 1700, 120].map((limit, k) => (
        <instancedMesh
          key={k}
          args={[undefined, undefined, limit]}
          ref={(m) => {
            if (m) refs.current[k] = m;
          }}
        >
          {k === 0 ? (
            <cylinderGeometry args={[0.62, 1, 1, 6]} />
          ) : k === 1 ? (
            <primitive object={crown} attach="geometry" />
          ) : k === 2 ? (
            <boxGeometry />
          ) : (
            <torusGeometry args={[0.33, 0.034, 5, 20]} />
          )}
          <meshStandardMaterial roughness={0.89} />
        </instancedMesh>
      ))}
    </>
  );
}
