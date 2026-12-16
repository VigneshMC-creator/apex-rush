import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as T from "three";
import {
  elevation,
  buildings,
  cityJunctions,
  signalPhase,
  type Drive,
} from "./physics";

const signalCount = cityJunctions.length * 4;

export function Junctions({ sim }: { sim: { current: Drive } }) {
  const stripe = useMemo(
    () => new T.PlaneGeometry(0.68, 2.5).rotateX(-Math.PI / 2),
    [],
  );
  useEffect(() => () => stripe.dispose(), [stripe]);
  const zebra = useRef<T.InstancedMesh>(null),
    posts = useRef<T.InstancedMesh>(null),
    housings = useRef<T.InstancedMesh>(null),
    lamps = useRef<T.InstancedMesh>(null);
  const colors = useMemo(
    () => ({
      active: ["#fa243b", "#ffb349", "#1be387"].map((v) => new T.Color(v)),
      inactive: ["#441e25", "#3e3020", "#1d392c"].map((v) => new T.Color(v)),
    }),
    [],
  );
  useLayoutEffect(() => {
    const o = new T.Object3D();
    for (let i = 0; i < signalCount; i++) {
      const a = ((i % 4) * Math.PI) / 2,
        c = Math.cos(a),
        s = Math.sin(a),
        { x, z } = cityJunctions[Math.floor(i / 4)];
      const grade = elevation(z);
      o.rotation.y = a;
      for (let j = 0; j < 7; j++) {
        const u = (j - 3) * 1.35;
        o.position.set(x + c * u + 7 * s, 0.036 + grade, z - s * u + 7 * c);
        o.updateMatrix();
        zebra.current!.setMatrixAt(i * 7 + j, o.matrix);
      }
      const px = x + c * 6 + 8 * s;
      const pz = z - s * 6 + 8 * c;
      o.position.set(px, 1.55 + grade, pz);
      o.updateMatrix();
      posts.current!.setMatrixAt(i, o.matrix);
      o.position.y = 3.47 + grade;
      o.updateMatrix();
      housings.current!.setMatrixAt(i, o.matrix);
      for (let lamp = 0; lamp < 3; lamp++) {
        o.position.set(
          px + s * 0.117,
          3.74 + grade - lamp * 0.26,
          pz + c * 0.117,
        );
        o.updateMatrix();
        lamps.current!.setMatrixAt(i * 3 + lamp, o.matrix);
      }
    }
    for (const r of [zebra, posts, housings, lamps]) {
      r.current!.instanceMatrix.needsUpdate = true;
      r.current!.computeBoundingSphere();
    }
  }, []);
  const prior = useRef(-1);
  useFrame(() => {
    const t = sim.current.renderTime;
    const phases = [signalPhase(t, false), signalPhase(t, true)];
    const code = phases[0] * 3 + phases[1];
    if (prior.current === code) return;
    prior.current = code;
    for (let i = 0; i < signalCount; i++) {
      for (let lamp = 0; lamp < 3; lamp++) {
        const palette =
          lamp === phases[i % 2] ? colors.active : colors.inactive;
        lamps.current!.setColorAt(i * 3 + lamp, palette[lamp]);
      }
    }
    lamps.current!.instanceColor!.needsUpdate = true;
  });
  return (
    <>
      <instancedMesh ref={zebra} args={[stripe, undefined, signalCount * 7]}>
        <meshStandardMaterial color="#f3f1e8" />
      </instancedMesh>
      <instancedMesh ref={posts} args={[undefined, undefined, signalCount]}>
        <boxGeometry args={[0.12, 3.1, 0.12]} />
        <meshStandardMaterial color="#4e585c" roughness={0.68} />
      </instancedMesh>
      <instancedMesh ref={housings} args={[undefined, undefined, signalCount]}>
        <boxGeometry args={[0.31, 0.87, 0.23]} />
        <meshStandardMaterial color="#222729" roughness={0.76} />
      </instancedMesh>
      <instancedMesh ref={lamps} args={[undefined, undefined, signalCount * 3]}>
        <circleGeometry args={[0.096, 12]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
    </>
  );
}

// A single dynamic batch handles clothing, skin, limbs and companion animals.
// The far representation only needs a silhouette and a head.
export function Crowd({ sim }: { sim: { current: Drive } }) {
  const batch = useRef<T.InstancedMesh>(null);
  const lastPose = useRef(-1);
  const o = useMemo(() => new T.Object3D(), []);
  const colors = useMemo(
    () =>
      [
        "#aa5347",
        "#576d89",
        "#848850",
        "#cd9851",
        "#427975",
        "#d9d4c1",
        "#1e2937",
        "#754b39",
        "#a57051",
        "#dfae89",
        "#edc49d",
        "#352b23",
        "#334967",
        "#efeee6",
        "#99643b",
        "#292626",
        "#e3ad60",
        "#714453",
      ].map((v) => new T.Color(v)),
    [],
  );
  useLayoutEffect(() => {
    const m = batch.current!;
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    m.boundingSphere = new T.Sphere(new T.Vector3(), 450);
  }, []);
  useFrame(({ camera }) => {
    const m = batch.current!,
      t = sim.current.renderTime;
    const sample = Math.floor(t * 30);
    if (lastPose.current === sample) return;
    lastPose.current = sample;
    let n = 0;
    function part(
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      color: number,
      pitch = 0,
      roll = 0,
    ) {
      o.position.set(x, y, z);
      o.rotation.set(pitch, 0, roll);
      o.scale.set(w, h, d);
      o.updateMatrix();
      m.setMatrixAt(n, o.matrix);
      m.setColorAt(n++, colors[color]);
    }
    for (let i = 0; i < 250; i++) {
      const child = i % 8 === 1,
        parent = child ? i - 1 : i,
        b = buildings[(parent * 37) % buildings.length];
      const a = parent * 2.31 + t * 0.12,
        size = child ? 0.68 : 0.96 + 0.07 * Math.sin(i),
        coat = i % 6,
        skin = 7 + (i % 4);
      let x = b.x + (parent % 3 ? 13 : -13),
        z = b.z + Math.sin(a) * 11,
        dir = Math.cos(a) > 0 ? 1 : -1,
        walking = true;
      if (parent < 32) {
        const phase = t % 16;
        dir = (Math.floor(t / 16) + parent) % 2 ? 1 : -1;
        x = b.x + 17;
        z = b.z + 24 + dir * (Math.min(1, phase / 7) * 16 - 8);
        walking = phase < 7;
      }
      if (child) x += 0.68;
      const dist = (x - camera.position.x) ** 2 + (z - camera.position.z) ** 2;
      if (dist > 116 ** 2) continue;
      const stride = walking
        ? Math.sin(t * (child ? 7 : 5.6) + i) * Math.abs(Math.cos(a))
        : 0;
      const base =
        elevation(z) +
        (parent < 32 && Math.abs(z - b.z - 24) < 7 ? 0.04 : 0.17);
      function piece(
        dx: number,
        dy: number,
        dz: number,
        w: number,
        h: number,
        d: number,
        c: number,
        p = 0,
        r = 0,
      ) {
        part(
          x + dx * size,
          base + dy * size,
          z + dz * dir * size,
          w * size,
          h * size,
          d * size,
          c,
          p * dir,
          r,
        );
      }
      if (dist > 49 ** 2) {
        piece(0, 0.74, 0, 0.249, 0.77, 0.2, coat);
        piece(0, 1.59, 0, 0.15, 0.19, 0.15, skin);
        continue;
      }
      const bounce = 0.028 * Math.abs(stride);
      piece(0, 1.17 + bounce, 0, 0.263, 0.409, 0.18, coat);
      piece(0, 0.894 + bounce, 0, 0.228, 0.17, 0.16, 12);
      piece(0, 1.55 + bounce, 0, 0.097, 0.115, 0.095, skin);
      piece(0, 1.685 + bounce, 0, 0.136, 0.178, 0.148, skin);
      const hood = i % 3 === 0;
      piece(
        0,
        1.744 + bounce,
        -0.045,
        hood ? 0.174 : 0.144,
        hood ? 0.211 : 0.128,
        0.161,
        hood ? coat : 11,
      );
      if (hood) piece(0, 1.51 + bounce, -0.12, 0.193, 0.2, 0.147, coat);
      if (child || i % 5 === 0)
        piece(0, 1.22 + bounce, -0.174, 0.21, 0.266, 0.12, 17);
      for (const side of [-1, 1]) {
        const swing = side * stride,
          knee = 0.19 * swing,
          foot = 0.35 * swing,
          lift = Math.max(0, -swing) * 0.12;
        piece(
          0.11 * side,
          0.663 + bounce,
          knee * 0.5,
          0.113,
          0.284,
          0.126,
          12,
          -swing * 0.46,
        );
        piece(
          0.11 * side,
          0.31 + lift * 0.6,
          (knee + foot) * 0.5,
          0.09,
          0.26 - lift * 0.35,
          0.105,
          12,
          -swing * 0.32,
        );
        piece(0.11 * side, 0.078 + lift, foot + 0.048, 0.104, 0.085, 0.188, 6);
        piece(
          0.253 * side,
          1.24 + bounce,
          -knee * 0.48,
          0.082,
          0.235,
          0.099,
          coat,
          swing * 0.51,
          side * 0.1,
        );
        piece(
          0.27 * side,
          0.963 + bounce,
          -foot * 0.63 + 0.04,
          0.075,
          0.196,
          0.083,
          coat,
          swing * 0.36 - 0.3,
        );
        piece(
          0.27 * side,
          0.813 + bounce,
          -foot * 0.82 + 0.07,
          0.067,
          0.091,
          0.065,
          skin,
        );
        if (dist < 24 ** 2) {
          piece(0.046 * side, 1.71 + bounce, 0.135, 0.014, 0.012, 0.011, 11);
          piece(0.11 * side, 0.04 + lift, foot + 0.052, 0.108, 0.037, 0.19, 13);
        }
      }
      if (i % 5 === 2 && dist < 55 ** 2) {
        const cat = i % 2 === 0,
          fur = cat ? 15 : 14,
          f = cat ? 0.67 : 0.93,
          px = x - 0.86,
          pz = z - 0.48 * dir;
        function pet(
          h: number,
          d: number,
          w: number,
          ry: number,
          rz: number,
          c: number,
          p = 0,
          dx = 0,
        ) {
          part(
            px + dx * f,
            base + h * f,
            pz + d * dir * f,
            w * f,
            ry * f,
            rz * f,
            c,
            p * dir,
          );
        }
        pet(0.37, 0, 0.145, 0.18, 0.37, fur);
        pet(0.56, 0.29, 0.15, 0.17, 0.16, fur);
        pet(0.523, 0.42, 0.089, 0.074, 0.114, cat ? 13 : 16);
        pet(0.54, 0.523, 0.037, 0.034, 0.024, 15);
        for (const side of [-1, 1]) {
          pet(
            cat ? 0.714 : 0.56,
            0.26,
            0.056,
            cat ? 0.1 : 0.132,
            0.069,
            11,
            0,
            side * 0.12,
          );
          for (const end of [-1, 1])
            pet(
              0.185,
              end * 0.186,
              0.052,
              0.205,
              0.059,
              fur,
              Math.sin(t * 9 + i) * side * end * 0.48,
              side * 0.084,
            );
        }
        pet(
          0.524,
          -0.357,
          0.043,
          0.212,
          0.051,
          fur,
          cat ? -0.17 : -0.62,
          0.088 * Math.sin(t * 7),
        );
      }
    }
    m.count = n;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });
  return (
    <instancedMesh ref={batch} args={[undefined, undefined, 7000]}>
      <icosahedronGeometry args={[1, 0]} />
      <meshStandardMaterial roughness={0.82} />
    </instancedMesh>
  );
}
