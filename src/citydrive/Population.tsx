import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as T from "three";
import { buildings, green, type Drive } from "./physics";

export function Junctions({ sim }: { sim: { current: Drive } }) {
  const zebra = useRef<T.InstancedMesh>(null),
    posts = useRef<T.InstancedMesh>(null),
    lamps = useRef<T.InstancedMesh>(null);
  useLayoutEffect(() => {
    const o = new T.Object3D();
    for (let i = 0; i < 324; i++) {
      const a = ((i % 4) * Math.PI) / 2,
        c = Math.cos(a),
        s = Math.sin(a),
        x = ((Math.floor(i / 4) % 9) - 4) * 48,
        z = (Math.floor(i / 36) - 4) * 48;
      o.rotation.y = a;
      for (let j = 0; j < 7; j++) {
        const u = (j - 3) * 1.35;
        o.position.set(x + c * u + 7 * s, 0.036, z - s * u + 7 * c);
        o.updateMatrix();
        zebra.current!.setMatrixAt(i * 7 + j, o.matrix);
      }
      o.position.set(x + c * 6 + 8 * s, 1.65, z - s * 6 + 8 * c);
      o.updateMatrix();
      posts.current!.setMatrixAt(i, o.matrix);
      o.position.y = 3.4;
      o.updateMatrix();
      lamps.current!.setMatrixAt(i, o.matrix);
    }
    for (const r of [zebra, posts, lamps]) {
      r.current!.instanceMatrix.needsUpdate = true;
      r.current!.computeBoundingSphere();
    }
  }, []);
  const last = useRef(-1);
  useFrame(() => {
    const t = sim.current.renderTime,
      phase = green(t, true) ? 1 : green(t, false) ? 2 : 0;
    if (last.current === phase) return;
    last.current = phase;
    const red = new T.Color("#ff2538"),
      go = new T.Color("#20ffc0");
    for (let i = 0; i < 324; i++)
      lamps.current!.setColorAt(i, green(t, i % 2 === 1) ? go : red);
    lamps.current!.instanceColor!.needsUpdate = true;
  });
  return (
    <>
      <instancedMesh ref={zebra} args={[undefined, undefined, 2268]}>
        <boxGeometry args={[0.68, 0.014, 2.5]} />
        <meshStandardMaterial color="#e6e3d9" />
      </instancedMesh>
      <instancedMesh ref={posts} args={[undefined, undefined, 324]}>
        <boxGeometry args={[0.13, 3.3, 0.13]} />
        <meshStandardMaterial color="#34414a" />
      </instancedMesh>
      <instancedMesh ref={lamps} args={[undefined, undefined, 324]}>
        <boxGeometry args={[0.34, 0.44, 0.18]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
    </>
  );
}
export function Crowd({ sim }: { sim: { current: Drive } }) {
  const parts = useRef<T.InstancedMesh[]>([]);
  const o = useMemo(() => new T.Object3D(), []);
  useLayoutEffect(() => {
    const palette = ["#ba654b", "#507999", "#728459", "#e1c28e"].map(
      (v) => new T.Color(v),
    );
    for (let i = 0; i < 250; i++)
      parts.current[0].setColorAt(i, palette[i % 4]);
    for (const m of parts.current) {
      m.boundingSphere = new T.Sphere(new T.Vector3(), 300);
      m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    }
  }, []);
  useFrame(({ camera }) => {
    const t = sim.current.renderTime;
    let near = 0;
    for (let i = 0; i < 250; i++) {
      const b = buildings[i % 64],
        a = t * 0.13 + i * 2.4,
        size = i % 7 === 0 ? 0.72 : 1;
      let x = b.x + (i < 128 ? 13 : -13),
        z = b.z + Math.sin(a) * 12,
        dir = Math.sign(Math.cos(a)),
        walking = true;
      if (i < 32) {
        const cycle = t % 16,
          progress = Math.min(1, cycle / 7);
        dir = (Math.floor(t / 16) + i) % 2 ? 1 : -1;
        x = b.x + 17;
        z = b.z + 24 + dir * (progress * 16 - 8);
        walking = cycle < 7;
      }
      const detailed =
        (camera.position.x - x) ** 2 + (camera.position.z - z) ** 2 < 85 ** 2;
      const swing = walking ? Math.sin(t * 5 + i) * 0.46 : 0;
      for (let j = 0; j < (detailed ? 6 : 2); j++) {
        const side = j % 2 ? 1 : -1,
          arm = j >= 4;
        const angle = j < 2 ? 0 : swing * side * (arm ? -1 : 1);
        o.position.set(
          x + (j < 2 ? 0 : side * (arm ? 0.224 : 0.093) * size),
          0.16 +
            size *
              (j === 0
                ? detailed
                  ? 1.14
                  : 0.78
                : j === 1
                  ? 1.64
                  : arm
                    ? 1.14
                    : 0.47),
          z - 0.3 * size * Math.sin(angle),
        );
        o.rotation.x = angle;
        o.scale.set(size, size * (!detailed && j === 0 ? 1.9 : 1), size);
        o.updateMatrix();
        parts.current[j].setMatrixAt(j < 2 ? i : near, o.matrix);
      }
      if (detailed) near++;
    }
    parts.current.forEach((m, j) => {
      m.count = j < 2 ? 250 : near;
      m.instanceMatrix.needsUpdate = true;
    });
  });
  return (
    <>
      {["white", "#b78c6c", "#303945", "#303945", "#725950", "#725950"].map(
        (color, j) => (
          <instancedMesh
            key={j}
            ref={(m) => {
              if (m) parts.current[j] = m;
            }}
            args={[undefined, undefined, 250]}
          >
            <capsuleGeometry
              args={
                j === 0
                  ? [0.17, 0.43, 2, 6]
                  : j === 1
                    ? [0.134, 0.04, 2, 6]
                    : [0.072, 0.54, 2, 6]
              }
            />
            <meshStandardMaterial color={color} />
          </instancedMesh>
        ),
      )}
    </>
  );
}
