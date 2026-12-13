import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as T from "three";

import type { Controls } from "../citydrive/DriveScene";
import type { Drive } from "../citydrive/physics";
import ranges from "./wheel.json";

// Model space is metres, +X forward, +Z passenger side. The export batches
// disconnected parts by material. Ranges are half-open offsets in each index buffer.
const hub = new T.Vector3(-2.042, 0.639, -0.34);
const axis = new T.Vector3(-1, 0.29, 0).normalize();
function prepare(file: { scene: T.Group }) {
  const fill = new T.PointLight(0xfff4e7, 0.85, 1.6, 1.4);
  fill.position.set(-2.36, 0.96, -0.17);
  const body = new T.Group(),
    wheel = new T.Group(),
    owned = new Set<{ dispose(): void }>();
  body.add(wheel, fill);
  wheel.position.copy(hub);
  let displayMesh: T.Mesh | undefined;
  const mirrors: {
    mesh: T.Mesh;
    target: T.WebGLRenderTarget;
    cam: T.PerspectiveCamera;
    side: number;
  }[] = [];
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!,
    screen = new T.CanvasTexture(canvas);
  screen.colorSpace = T.SRGBColorSpace;
  screen.generateMipmaps = false;
  screen.minFilter = T.LinearFilter;
  owned.add(screen);
  // The donor scene poses door_2 open. Both doors use body-space vertices.
  // Restore the common closed transform before extracting the door and glass.
  const source = file.scene.clone();
  const left = source.getObjectByName("door_2")!,
    right = source.getObjectByName("door_1")!;
  const hinge = new T.Group();
  const angle = -Math.PI / 4,
    half = Math.sin(angle) / (1 - Math.cos(angle));
  const { x, z } = left.position;
  hinge.position.set((x + half * z) * 0.005, 0, (z - half * x) * 0.005);
  body.add(hinge);
  left.position.copy(right.position);
  left.quaternion.copy(right.quaternion);
  source.updateMatrixWorld(true);
  const doorMeshes = new Set<T.Object3D>();
  left.traverse((m) => doorMeshes.add(m));
  source.traverse((o) => {
    function mount(m: T.Mesh) {
      if (doorMeshes.has(o)) {
        hinge.add(m);
        m.position.sub(hinge.position);
      } else body.add(m);
    }
    if (!(o instanceof T.Mesh)) return;
    const id = o.userData.sourceMesh;

    const mat = o.material as T.MeshStandardMaterial;
    if (
      [
        "tires",
        "brakes",
        "Discs",
        "rim_black",
        "rim_chrome",
        "pipes_chrom",
        "number_plate1",
        "headlights_pattern",
        "windows",
        "invisible_all",
        "reflectors",
        "red_light_main",
        "hedlights_grid",
        "headlights_plastic_ring",
      ].includes(mat.name) ||
      o.name.includes("mirror_cover")
    )
      return;
    const geo = o.geometry as T.BufferGeometry;
    function part(indices?: number[]) {
      const g = indices ? new T.BufferGeometry() : geo;
      if (indices) {
        owned.add(g);
        for (const [key, a] of Object.entries(geo.attributes))
          g.setAttribute(key, a);
        g.setIndex(indices);
      }
      const mesh = new T.Mesh(g, mat);
      mesh.applyMatrix4(o.matrixWorld);
      mount(mesh);
      return mesh;
    }
    const cuts = (ranges as Record<number, number[]>)[id];
    if (cuts) {
      const ix = geo.index!.array,
        moving: number[] = [],
        fixed: number[] = [];
      let k = 0;
      for (let j = 0; j < ix.length; j++) {
        if (j === cuts[k]) k++;
        (k % 2 ? moving : fixed).push(ix[j]);
      }
      if (fixed.length) part(fixed);
      const m = part(moving);
      wheel.add(m);
      m.position.sub(hub);
      return;
    }
    if (mat.name === "Mirror" || o.name.startsWith("monitors_seconds")) {
      const g = geo.clone().applyMatrix4(o.matrixWorld);
      owned.add(g);
      const pos = g.attributes.position,
        uv = new T.BufferAttribute(new Float32Array(pos.count * 2), 2);
      const mirror = mat.name === "Mirror";
      g.computeBoundingBox();
      const b = g.boundingBox!,
        side = mirror ? Math.round(b.min.z) : 0;
      let target!: T.WebGLRenderTarget;
      let map: T.Texture = screen;
      if (mirror) {
        target = new T.WebGLRenderTarget(384, side ? 224 : 100);
        owned.add(target);
        map = target.texture;
      }
      const live = new T.Mesh(
        g,
        new T.MeshBasicMaterial({ map, side: T.DoubleSide, toneMapped: false }),
      );
      owned.add(live.material);
      mount(live);
      if (mirror) {
        mirrors.push({
          mesh: live,
          target,
          cam: new T.PerspectiveCamera(
            side ? 42 : 22,
            target.width / target.height,
            0.1,
            290,
          ),
          side,
        });
      } else {
        displayMesh = live;
        const fixed: number[] = [],
          display: number[] = [],
          ix = g.index!.array;
        for (let j = 0; j < ix.length; j += 3) {
          const a = ix[j],
            y = pos.getY(a),
            z = pos.getZ(a);
          if (y > 0.9) continue;
          const dest =
            y < 0.72 && z > -0.124 && pos.getX(a) < -1.82 ? display : fixed;
          dest.push(a, ix[j + 1], ix[j + 2]);
        }
        // The two cluster displays and center console share a material in the export.
        const cluster = g.clone();
        cluster.setIndex(fixed);
        owned.add(cluster);
        const dialUV = new T.BufferAttribute(
          new Float32Array(pos.count * 2),
          2,
        );
        for (let j = 0; j < pos.count; j++)
          dialUV.setXY(
            j,
            (pos.getZ(j) + 0.559) / 0.438,
            (((pos.getY(j) - 0.629) / 0.123) * 176) / 512,
          );
        cluster.setAttribute("uv", dialUV);
        body.add(new T.Mesh(cluster, live.material));
        g.setIndex(display);
      }
      for (let j = 0; j < pos.count; j++) {
        const z = pos.getZ(j),
          y = pos.getY(j);
        uv.setXY(
          j,
          mirror ? (b.max.z - z) / (b.max.z - b.min.z) : (z + 0.122) / 0.34,
          mirror
            ? (y - b.min.y) / (b.max.y - b.min.y)
            : (176 + ((y - 0.595) / 0.111) * 336) / 512,
        );
      }
      g.setAttribute("uv", uv);
      return;
    }
    part();
  });
  return {
    hinge,
    displayMesh,
    fill,
    body,
    wheel,
    mirrors,
    ctx,
    screen,
    frame: 0,
    next: 0,
    dispose: () => owned.forEach((x) => x.dispose()),
  };
}
export function Porsche({
  controls,
  sim,
}: {
  controls: { current: Controls };
  sim: { current: Drive };
}) {
  const file = useGLTF("./porsche_911_with_interior.glb");
  const car = useMemo(() => prepare(file), [file]);
  useEffect(() => car.dispose, [car]);
  useFrame(({ gl, scene, clock }, dt) => {
    const c = controls.current,
      s = sim.current;
    if (c.engine || s.speed > 0.1) c.door = false;
    car.hinge.rotation.y = T.MathUtils.damp(
      car.hinge.rotation.y,
      c.door ? -Math.PI / 4 : 0,
      9,
      dt,
    );
    if (Math.abs(car.hinge.rotation.y) < 0.0001) car.hinge.rotation.y = 0;
    if (c.mode !== "cockpit" || c.car !== "porsche") return;
    car.fill.intensity = c.interior ? 2 : c.time === "night" ? 0.13 : 0.72;
    car.wheel.quaternion.setFromAxisAngle(axis, s.steer * 5);
    if (clock.elapsedTime >= car.next) {
      car.next = clock.elapsedTime + 0.1;
      const x = car.ctx;
      x.fillStyle = "#080d14";
      x.fillRect(0, 336, 1024, 176);
      x.fillStyle = c.engine ? "#edf8ff" : "#576571";
      x.font = "bold 65px Arial";
      x.textAlign = "center";
      x.fillText(String(Math.round(s.speed)), 285, 452);
      x.fillText(c.engine ? (s.gear < 0 ? "R" : "D" + s.gear) : "P", 739, 452);
      x.font = "26px Arial";
      x.fillText("KM/H", 285, 486);
      x.fillText(c.lights ? "LIGHTS" : "GEAR", 739, 486);
      x.textAlign = "start";
      x.fillStyle = "#091420";
      x.fillRect(0, 0, 1024, 336);
      x.strokeStyle = "#365069";
      x.lineWidth = 6;
      for (let i = -4; i <= 4; i++) {
        if (c.map !== "city" && i !== 0) continue;
        const a = 234 + (48 * i - s.x) * 1.15,
          b = 165 + (48 * i - s.z) * 1.15;
        x.beginPath();
        x.moveTo(a, 0);
        x.lineTo(a, 336);
        if (c.map === "city") {
          x.moveTo(0, b);
          x.lineTo(490, b);
        }
        x.stroke();
      }
      if (c.destination) {
        const dx = c.destination.x - s.x,
          dz = c.destination.z - s.z;
        x.strokeStyle = "#ffba59";
        x.lineWidth = 10;
        x.beginPath();
        x.moveTo(234, 165);
        x.lineTo(234 + dx * 1.15, 165);
        x.lineTo(234 + dx * 1.15, 165 + dz * 1.15);
        x.stroke();
        if (Math.hypot(dx, dz) < 6) c.destination = undefined;
      }
      x.save();
      x.translate(234, 165);
      x.rotate(-s.yaw);
      x.fillStyle = "#50dfff";
      x.beginPath();
      x.moveTo(0, -34);
      x.lineTo(24, 24);
      x.lineTo(0, 14);
      x.lineTo(-24, 24);
      x.fill();
      x.restore();
      x.fillStyle = "#10151b";
      x.fillRect(490, 0, 534, 336);
      x.fillStyle = "white";
      x.font = "bold 76px Arial";
      x.fillText(Math.round(s.speed) + " km/h", 530, 107);
      x.font = "44px Arial";
      x.fillStyle = "#73dcff";
      x.fillText(
        (!c.engine ? "P" : s.gear < 0 ? "R" : "D" + s.gear) +
          "    " +
          c.temp +
          "°C    " +
          (c.music ? "▶" : "Ⅱ"),
        530,
        201,
      );
      x.fillStyle = "#ddd";
      x.fillText(
        c.destination
          ? Math.round(
              Math.abs(s.x - c.destination.x) + Math.abs(s.z - c.destination.z),
            ) + " m"
          : c.map.toUpperCase() + "  /  " + (c.engine ? "ON" : "OFF"),
        115,
        315,
      );
      if ((c.left || c.right) && Math.floor(clock.elapsedTime * 2) % 2) {
        x.fillStyle = "#6bff90";
        x.fillText(c.left ? "◀" : "▶", 440, 315);
      }
      x.fillStyle = "#e73559";
      x.fillRect(493, 229, 531, 107);
      x.fillStyle = "white";
      x.font = "bold 57px Arial";
      x.fillText("♫ Apple Music", 526, 302);
      if (c.media) {
        x.fillStyle = "#13121d";
        x.fillRect(0, 0, 1024, 336);
        x.fillStyle = "#fb3f65";
        x.fillRect(0, 0, 18, 336);
        x.font = "bold 51px Arial";
        x.fillText("♫ Apple Music", 54, 66);
        x.fillStyle = "#cad0db";
        x.font = "40px Arial";
        x.fillText("Library ↗", 500, 71);
        x.fillText("Back", 729, 71);
        x.fillStyle = "#fff";
        x.font = "bold 54px Arial";
        x.fillText(c.apple.title, 68, 149, 800);
        x.fillStyle = "#bbc2cd";
        x.font = "35px Arial";
        x.fillText(c.apple.subtitle, 78, 193, 780);
        x.fillStyle = "#df2851";
        x.fillRect(247, 210, 530, 116);
        x.fillStyle = "#fff";
        x.textAlign = "center";
        x.font = "bold 55px Arial";
        x.fillText(c.apple.label, 512, 288);
        if (c.apple.label === "Play" || c.apple.label === "Pause") {
          x.fillText("◀◀", 123, 288);
          x.fillText("▶▶", 900, 288);
        }
        x.textAlign = "start";
      }
      car.screen.needsUpdate = true;
    }
    const stride =
      c.quality === "high" && gl.getPixelRatio() >= 1
        ? 1
        : c.quality === "low"
          ? 3
          : 2;
    const tick = car.frame++,
      m = car.mirrors[Math.floor(tick / stride) % 3];
    if (!m || tick % stride) return;
    const { cam, side, target } = m;
    cam.position.set(-2, side ? 0.78 : 0.98, side * 0.91);
    if (side < 0) {
      cam.position.sub(car.hinge.position);
      car.hinge.localToWorld(cam.position);
    } else car.body.localToWorld(cam.position);
    cam.rotation.set(
      -0.06,
      s.yaw + Math.PI + side * 0.23 + (side < 0 ? 2 * car.hinge.rotation.y : 0),
      0,
      "YXZ",
    );
    const prev = gl.getRenderTarget(),
      auto = gl.shadowMap.autoUpdate;
    car.body.visible = false;
    gl.shadowMap.autoUpdate = false;
    try {
      gl.setRenderTarget(target);
      gl.render(scene, cam);
    } finally {
      gl.setRenderTarget(prev);
      gl.shadowMap.autoUpdate = auto;
      car.body.visible = true;
    }
  });
  return (
    <primitive
      onClick={(e: import("@react-three/fiber").ThreeEvent<MouseEvent>) => {
        if (
          controls.current.mode !== "cockpit" ||
          e.delta > 5 ||
          e.object !== car.displayMesh ||
          !e.uv
        )
          return;
        const c = controls.current,
          s = sim.current,
          u = e.uv.x * 1024,
          v = (1 - e.uv.y) * 512;
        if (c.media) {
          if (v < 110 && u > 700) c.media = false;
          else if (v < 110 && u > 460) c.apple.openLibrary();
          else if (v > 200)
            c.appleAction?.(u < 247 ? "previous" : u > 777 ? "next" : "toggle");
          return;
        }
        if (u >= 490 && v >= 229) {
          c.media = true;
          return;
        }
        if (u < 490) {
          const snap = (a: number) =>
            T.MathUtils.clamp(Math.round(a / 48) * 48, -144, 144);
          c.destination = {
            x: c.map === "city" ? snap(s.x + (u - 234) / 1.15) : 0,
            z: snap(s.z + (v - 165) / 1.15),
          };
        } else if (u > 855) c.toggleMusic?.();
        else
          c.setTemp?.(T.MathUtils.clamp(c.temp + (v < 170 ? 1 : -1), 16, 28));
      }}
      object={car.body}
      rotation-y={Math.PI / 2}
      position={[0, -0.56, -2.29]}
    />
  );
}
