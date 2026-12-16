import { drawMap, pin } from "../citydrive/Navigation";
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as T from "three";

import type { Controls } from "../citydrive/DriveScene";
import { MAX_SPEED_KMH, type Drive } from "../citydrive/physics";
import { badgeTexture } from "./Badge";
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
  const badgeMap = badgeTexture(),
    badge = new T.Mesh(
      new T.PlaneGeometry(0.064, 0.064),
      new T.MeshBasicMaterial({
        map: badgeMap,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    );
  badge.position.set(-2.072, 0.631, -0.34).sub(hub);
  badge.quaternion.setFromRotationMatrix(
    new T.Matrix4().makeBasis(
      new T.Vector3(0, 0, 1),
      new T.Vector3(0.29, 1, 0).normalize(),
      axis,
    ),
  );
  wheel.add(badge);
  owned.add(badge.geometry);
  owned.add(badge.material);
  owned.add(badgeMap);
  const accent = new T.PointLight(0x689eff, 0.04, 0.62, 1.5);
  accent.position.set(-1.97, 0.57, 0.2);
  const stripMaterial = new T.MeshBasicMaterial({
    color: "#75b8ff",
    toneMapped: false,
  });
  owned.add(stripMaterial);
  const dashStrip = new T.Group();
  dashStrip.name = "Dashboard neon";
  for (const points of [
    [
      [-1.899, 0.584, -0.594],
      [-1.907, 0.583, -0.546],
      [-1.903, 0.584, -0.465],
    ],
    [
      [-1.903, 0.584, -0.198],
      [-1.91, 0.584, -0.12],
      [-1.91, 0.584, 0.08],
      [-1.906, 0.584, 0.32],
      [-1.899, 0.586, 0.51],
      [-1.894, 0.591, 0.594],
    ],
  ]) {
    const curve = new T.CatmullRomCurve3(
      points.map(([x, y, z]) => new T.Vector3(x, y, z)),
    );
    const tube = new T.TubeGeometry(curve, 24, 0.0028, 5, false);
    owned.add(tube);
    dashStrip.add(new T.Mesh(tube, stripMaterial));
  }
  body.add(wheel, fill, accent, dashStrip);
  wheel.position.copy(hub);
  wheel.name = "Porsche cockpit steering wheel";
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
  const doorStrips = [-1, 1].map((side) => {
    const curve = new T.CatmullRomCurve3([
      new T.Vector3(-2.0, 0.59, side * 0.666),
      new T.Vector3(-2.115, 0.59, side * 0.669),
      new T.Vector3(-2.23, 0.59, side * 0.674),
      new T.Vector3(-2.46, 0.59, side * 0.675),
      new T.Vector3(-2.575, 0.59, side * 0.669),
      new T.Vector3(-2.69, 0.59, side * 0.66),
    ]);
    const tube = new T.TubeGeometry(curve, 22, 0.0032, 5, false);
    owned.add(tube);
    const strip = new T.Mesh(tube, stripMaterial);
    strip.name = side < 0 ? "Driver door neon" : "Passenger door neon";
    strip.visible = false;
    if (side < 0) {
      hinge.add(strip);
      strip.position.sub(hinge.position);
    } else body.add(strip);
    return strip;
  });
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

    let mat = o.material as T.MeshStandardMaterial;
    if (mat.name === "windows_dots") {
      const glass = mat.clone();
      glass.color.set("#9eb8c5");
      glass.transparent = true;
      glass.opacity = 0.38;
      glass.depthWrite = false;
      glass.roughness = 0.095;
      glass.metalness = 0.08;
      glass.side = T.DoubleSide;
      mat = glass;
      o.material = glass;
      owned.add(glass);
    }
    for (const t of [mat.map, mat.normalMap, mat.roughnessMap])
      if (t && t.anisotropy < 4) {
        t.anisotropy = 4;
        t.needsUpdate = true;
      }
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
      if (id === 31) return; // omit the original hub crest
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
    accent,
    dashStrip,
    doorStrips,
    stripMaterial,
    hinge,
    displayMesh,
    fill,
    body,
    wheel,
    mirrors,
    ctx,
    screen,
    mirrorAt: -Infinity,
    mirrorFrustum: new T.Frustum(),
    mirrorClip: new T.Matrix4(),
    mirrorBounds: new T.Sphere(),
    nextMirror: 0,
    next: 0,
    signal: false,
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
  useFrame(({ gl, scene, clock, camera }, dt) => {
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
    if ((c.mode !== "cockpit" && c.mode !== "wide") || c.car !== "porsche")
      return;
    car.fill.intensity = c.interior
      ? 1.85
      : c.time === "night"
        ? 0.29
        : c.time === "evening"
          ? 0.73
          : 0.94;
    car.fill.color.setHex(c.time === "evening" ? 0xffce9e : 0xfff4e7);
    car.accent.intensity = c.dashNeon ? (c.interior ? 0.24 : 0.065) : 0;
    car.dashStrip.visible = c.dashNeon;
    for (const strip of car.doorStrips) strip.visible = c.doorNeon;
    car.stripMaterial.color.setHex(c.interior ? 0x9cefff : 0x5199e6);
    car.wheel.quaternion.setFromAxisAngle(axis, s.renderSteeringWheel);
    const signal = !!c.signalOn;
    if (clock.elapsedTime >= car.next || signal !== car.signal) {
      car.signal = signal;
      car.next = clock.elapsedTime + 0.1;
      const x = car.ctx;
      x.fillStyle = "#080d14";
      x.fillRect(0, 336, 1024, 176);
      x.save();
      const centerX = 285,
        centerY = 425,
        dialRadius = 75;
      const start = 0.8 * Math.PI;
      const span = 1.4 * Math.PI;
      x.lineWidth = 2.5;
      x.strokeStyle = "#536778";
      x.beginPath();
      x.arc(centerX, centerY, dialRadius + 1, start, start + span);
      x.stroke();
      x.textAlign = "center";
      x.textBaseline = "middle";
      x.font = "bold 13px Arial";
      for (let tick = 0; tick <= MAX_SPEED_KMH; tick += 10) {
        const angle = start + (tick / MAX_SPEED_KMH) * span;
        const cos = Math.cos(angle),
          sin = Math.sin(angle);
        const major = tick % 50 === 0;
        const inner = dialRadius - (major ? 10 : 5);
        x.lineWidth = major ? 2.7 : 1.3;
        x.strokeStyle = major ? "#e6f5ff" : "#8b9ba9";
        x.beginPath();
        x.moveTo(centerX + inner * cos, centerY + inner * sin);
        x.lineTo(centerX + dialRadius * cos, centerY + dialRadius * sin);
        x.stroke();
        if (major) {
          x.fillStyle = "#e6f5ff";
          x.fillText(String(tick), centerX + 54 * cos, centerY + 54 * sin);
        }
      }
      const angle = start + (s.speed / MAX_SPEED_KMH) * span;
      x.strokeStyle = "#ff4a4a";
      x.lineWidth = 3.5;
      x.beginPath();
      x.moveTo(centerX, centerY);
      x.lineTo(centerX + 63 * Math.cos(angle), centerY + 63 * Math.sin(angle));
      x.stroke();
      x.fillStyle = "#f5f9ff";
      x.beginPath();
      x.arc(centerX, centerY, 5, 0, 2 * Math.PI);
      x.fill();
      x.font = "bold 24px Arial";
      x.fillText(String(Math.round(s.speed)), centerX, 462);
      x.font = "bold 14px Arial";
      x.fillText("KM/H", centerX, 485);
      x.font = "bold 65px Arial";
      x.fillText(c.engine ? (s.gear < 0 ? "R" : "D" + s.gear) : "P", 739, 428);
      x.font = "26px Arial";
      x.fillStyle = "#9eb7cc";
      x.fillText(
        c.keys.has("Space") ? "HANDBRAKE" : c.lights ? "LIGHTS" : "GEAR",
        739,
        480,
      );
      x.restore();
      x.textAlign = "start";
      x.fillStyle = "#091420";
      x.fillRect(0, 0, 1024, 336);
      drawMap(x, c, s);
      x.fillStyle = "#10151b";
      x.fillRect(490, 0, 534, 336);
      x.fillStyle = "white";
      x.font = "bold 76px Arial";
      x.fillText(Math.round(s.speed) + " km/h", 530, 107);
      const track = c.apple.track;
      x.font = track ? "34px Arial" : "44px Arial";
      x.fillStyle = "#73dcff";
      x.fillText(
        (!c.engine ? "P" : s.gear < 0 ? "R" : "D" + s.gear) +
          "    " +
          c.temp +
          "°C    " +
          (track || !c.localTitle ? "" : c.music ? "▶" : "Ⅱ"),
        530,
        track ? 152 : 201,
      );
      if (track) {
        x.fillStyle = "#fff";
        x.font = "bold 36px Arial";
        x.fillText(track.title, 530, 207, 457);
      }
      if (c.signalOn) {
        x.fillStyle = "#6bff90";
        x.fillText(c.left ? "◀" : "▶", 440, 315);
      }
      x.fillStyle = "#e73559";
      x.fillRect(493, 229, 531, 107);
      x.fillStyle = "white";
      x.font = "bold 57px Arial";
      x.fillText(track ? "♫ Now Playing" : "♫ Apple Music", 526, 302);
      if (c.media) {
        const grad = x.createLinearGradient(0, 0, 990, 330);
        grad.addColorStop(0, "#451c35");
        grad.addColorStop(1, "#100f1b");
        x.fillStyle = grad;
        x.fillRect(0, 0, 1024, 336);
        x.fillStyle = "#fb3f65";
        x.fillRect(0, 0, 18, 336);
        x.font = "bold 51px Arial";
        x.fillText("♫ Apple Music", 54, 66);
        x.fillStyle = "#cad0db";
        x.font = "40px Arial";
        x.fillText("Audio", 526, 71);
        x.fillText("Back", 729, 71);
        x.fillStyle = "#fff";
        x.font = "bold 54px Arial";
        const localTitle =
          !track && !c.apple.configured ? c.localTitle : undefined;
        x.fillText(localTitle || c.apple.title, 78, 144, 760);
        x.fillStyle = "#bbc2cd";
        x.font = "35px Arial";
        x.fillText(
          localTitle
            ? c.music
              ? "Local audio · Playing"
              : "Local audio · Paused"
            : c.apple.subtitle,
          78,
          189,
          855,
        );
        if (track?.source === "tab") {
          x.fillStyle = "#fb7993";
          x.font = "bold 35px Arial";
          x.fillText("Playback in Apple Music tab", 78, 272, 820);
        } else {
          x.fillStyle = "#df2851";
          x.fillRect(234, 205, 540, 109);
          x.fillStyle = "#fff";
          x.textAlign = "center";
          x.font = "bold 55px Arial";
          x.fillText(c.apple.label, 512, 280);
          if (!c.apple.configured) {
            x.font = "bold 36px Arial";
            x.fillText(
              c.localTitle ? (c.music ? "Pause" : "Play") : "Files",
              147,
              272,
            );
          }
          if (c.apple.label === "Play" || c.apple.label === "Pause") {
            x.fillText("◀◀", 123, 288);
            x.fillText("▶▶", 900, 288);
          }
          x.textAlign = "start";
        }
      }
      car.screen.needsUpdate = true;
    }
    const fps = c.renderFps ?? 60;
    const interval =
      fps < 33 ? 0.33 : fps < 48 ? 0.15 : c.quality === "high" ? 0.055 : 0.08;
    if (clock.elapsedTime - car.mirrorAt < interval || !car.mirrors.length)
      return;
    camera.updateMatrixWorld();
    car.mirrorFrustum.setFromProjectionMatrix(
      car.mirrorClip.multiplyMatrices(
        camera.projectionMatrix,
        camera.matrixWorldInverse,
      ),
    );
    let selected = -1;
    for (let i = 0; i < car.mirrors.length; i++) {
      const index = (car.nextMirror + i) % car.mirrors.length;
      const { mesh } = car.mirrors[index];
      mesh.updateWorldMatrix(true, false);
      if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
      car.mirrorBounds
        .copy(mesh.geometry.boundingSphere!)
        .applyMatrix4(mesh.matrixWorld);
      if (car.mirrorFrustum.intersectsSphere(car.mirrorBounds)) {
        selected = index;
        break;
      }
    }
    if (selected === -1) return;
    car.nextMirror = (selected + 1) % car.mirrors.length;
    car.mirrorAt = clock.elapsedTime;
    const { cam, side, target } = car.mirrors[selected];
    const far = fps < 33 ? 66 : fps < 48 ? 100 : 156;
    if (cam.far !== far) {
      cam.far = far;
      cam.updateProjectionMatrix();
    }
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
          (controls.current.mode !== "cockpit" &&
            controls.current.mode !== "wide") ||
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
          else if (v < 110 && u > 460) c.openAudio?.();
          else if (c.apple.showingTab) return;
          else if (v > 200 && u < 235 && !c.apple.configured) c.toggleMusic?.();
          else if (v > 200)
            c.appleAction?.(u < 247 ? "previous" : u > 777 ? "next" : "toggle");
          return;
        }
        if (u >= 490 && v >= 229) {
          c.media = true;
          return;
        }
        if (u < 490) {
          const scale = c.destination
            ? Math.min(
                2.25,
                193 / (Math.abs(s.x - c.destination.x) + 4),
                98 / (Math.abs(s.z - c.destination.z) + 4),
              )
            : 1.43;
          c.destination =
            c.map === "city"
              ? pin(s.x + (u - 240) / scale, s.z + (v - 147) / scale)
              : { x: 0, z: -183, name: "V City" };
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
