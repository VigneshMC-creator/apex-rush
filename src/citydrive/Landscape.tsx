import { useLayoutEffect, useMemo, useRef } from "react";
import * as T from "three";
import { buildings, elevation, isPark, parking, benchParts } from "./physics";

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
    // Rounded crown normals soften the silhouette lighting without adding faces.
    const normals = g.getAttribute("normal");
    const normal = new T.Vector3();
    for (let i = 0; i < p.count; i++) {
      normal.fromBufferAttribute(p, i).normalize();
      normals.setXYZ(i, normal.x, normal.y, normal.z);
    }
    return g;
  }, []);
  const frond = useMemo(() => {
    const geometry = new T.BufferGeometry();
    const vertices: number[] = [];
    for (let i = 0; i < 11; i++) {
      const t = i / 11,
        end = (i + 1.3) / 11;
      const width = 0.28 * Math.sin(Math.PI * (0.12 + t * 0.87));
      for (const side of [-1, 1]) {
        vertices.push(
          t,
          0.57 * t - 0.82 * t * t,
          0,
          end,
          0.57 * end - 0.82 * end * end,
          0,
          end + 0.025,
          0.57 * t - 0.82 * t * t - 0.055,
          width * side,
        );
      }
    }
    geometry.setAttribute(
      "position",
      new T.Float32BufferAttribute(vertices, 3),
    );
    geometry.computeVertexNormals();
    return geometry;
  }, []);
  useLayoutEffect(
    () => () => {
      crown.dispose();
      frond.dispose();
    },
    [crown, frond],
  );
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
    function palm(x: number, z: number, id: number) {
      const height = 5.1 + 1.7 * Math.sin(id * 6.8) ** 2;
      const lean = Math.sin(id * 12.1) * 0.57;
      item(
        0,
        x + lean / 2,
        height / 2,
        z,
        0.2,
        height,
        0.2,
        "#746650",
        0,
        0,
        -Math.atan2(lean, height),
      );
      for (let i = 0; i < 10; i++) {
        const size = 2.7 + 0.8 * Math.sin(i * 3.6 + id) ** 2;
        item(
          4,
          x + lean,
          height,
          z,
          size,
          size,
          size,
          i % 3 ? "#48632d" : "#738848",
          0,
          (i * Math.PI) / 5 + id,
          0.11 * Math.sin(i * 3.4),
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
          for (const v of [-14, 0, 14]) {
            const side = Math.sign(x);
            const offset = side * (13.2 + 3 * Math.sin(i + v));
            if ((i + v) % 3 === 0) palm(offset, z + v, i + v);
            else tree(offset, z + v, i + v);
            for (let n = 0; n < 5; n++)
              item(
                1,
                side * (9.55 + 0.55 * n),
                0.28,
                z + v + 2.6 * n,
                0.53,
                0.31 + 0.16 * Math.cos(i * n),
                0.67,
                n % 2 ? "#526638" : "#3d522d",
              );
          }
        return;
      }
      if (isPark(b)) {
        for (let side of [-1, 1]) {
          for (let j = 0; j < 3; j++)
            tree(x + side * (9 + j * 1.8), z + j * 10 - 10, i + j + side);

          const { seat, back, feet } = benchParts(x + side * 7, z + 14, 3);
          for (const part of [seat, back, ...feet]) {
            item(
              2,
              part.x,
              part.y - elevation(part.z),
              part.z,
              part.width,
              part.height,
              part.depth,
              part === seat || part === back ? "#a27046" : "#444039",
            );
          }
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
      {[800, 3400, 1700, 120, 320].map((limit, k) => (
        <instancedMesh
          key={k}
          castShadow={k < 2 || k === 4}
          receiveShadow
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
          ) : k === 3 ? (
            <torusGeometry args={[0.33, 0.034, 5, 20]} />
          ) : (
            <primitive object={frond} attach="geometry" />
          )}
          <meshStandardMaterial
            roughness={0.89}
            side={k === 4 ? T.DoubleSide : T.FrontSide}
          />
        </instancedMesh>
      ))}
    </>
  );
}
