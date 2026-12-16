import { drawCockpitDisplay, operateCockpitDisplay, resizeCockpitDisplay } from "../citydrive/CockpitDisplay";
import { setCabinNeon } from "../citydrive/CabinNeon";
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as T from "three";

import type { Controls } from "../citydrive/DriveScene";
import type { Drive } from "../citydrive/physics";
import { badgeTexture } from "./Badge";
import ranges from "./wheel.json";
import {
  WindshieldEffects,
  type WindshieldSurface,
} from "../citydrive/WindshieldEffects";

// Model space is metres, +X forward, +Z passenger side. The export batches
// disconnected parts by material. Ranges are half-open offsets in each index buffer.
const hub = new T.Vector3(-2.042, 0.639, -0.34);
const axis = new T.Vector3(-1, 0.29, 0).normalize();

function createWindshieldSurface(
  geometry: T.BufferGeometry,
  matrix: T.Matrix4,
): WindshieldSurface {
  const position = geometry.getAttribute("position");
  const index = geometry.index;
  const sourceTriangles: [T.Vector3, T.Vector3, T.Vector3][] = [];
  let minY = Infinity,
    maxY = -Infinity,
    minZ = Infinity,
    maxZ = -Infinity;
  const vertex = (i: number) =>
    new T.Vector3().fromBufferAttribute(position, i).applyMatrix4(matrix);
  const count = index?.count ?? position.count;
  for (let i = 0; i < count; i += 3) {
    const a = vertex(index ? index.getX(i) : i);
    const b = vertex(index ? index.getX(i + 1) : i + 1);
    const c = vertex(index ? index.getX(i + 2) : i + 2);
    const center = (a.x + b.x + c.x) / 3;
    const centerY = (a.y + b.y + c.y) / 3;
    const normal = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    if (center <= -2.2 || centerY <= 0.71 || Math.abs(normal.y) < 0.65)
      continue;
    sourceTriangles.push([a, b, c]);
    for (const point of [a, b, c]) {
      minY = Math.min(minY, point.y);
      maxY = Math.max(maxY, point.y);
      minZ = Math.min(minZ, point.z);
      maxZ = Math.max(maxZ, point.z);
    }
  }
  if (!sourceTriangles.length || maxY - minY < 0.08 || maxZ - minZ < 0.5)
    throw new Error("Could not locate the Porsche windshield surface");

  const positions: number[] = [];
  const uvs: number[] = [];
  for (const triangle of sourceTriangles) {
    for (const point of triangle) {
      positions.push(point.x + 0.004, point.y, point.z);
      uvs.push(
        (point.z - minZ) / (maxZ - minZ),
        (point.y - minY) / (maxY - minY),
      );
    }
  }
  const overlay = new T.BufferGeometry();
  overlay.setAttribute(
    "position",
    new T.Float32BufferAttribute(positions, 3),
  );
  overlay.setAttribute("uv", new T.Float32BufferAttribute(uvs, 2));
  overlay.computeVertexNormals();
  overlay.computeBoundingSphere();

  const pointAt = (y: number, z: number) => {
    let nearest: T.Vector3 | undefined;
    let nearestDistance = Infinity;
    for (const triangle of sourceTriangles) {
      const [a, b, c] = triangle;
      const denominator =
        (b.y - c.y) * (a.z - c.z) + (c.z - b.z) * (a.y - c.y);
      if (Math.abs(denominator) < 1e-8) continue;
      const wa =
        ((b.y - c.y) * (z - c.z) + (c.z - b.z) * (y - c.y)) /
        denominator;
      const wb =
        ((c.y - a.y) * (z - c.z) + (a.z - c.z) * (y - c.y)) /
        denominator;
      const wc = 1 - wa - wb;
      if (wa >= -0.002 && wb >= -0.002 && wc >= -0.002) {
        return new T.Vector3(
          a.x * wa + b.x * wb + c.x * wc + 0.004,
          y,
          z,
        );
      }
      for (const point of triangle) {
        const distance = (point.y - y) ** 2 + (point.z - z) ** 2;
        if (distance < nearestDistance) {
          nearestDistance = distance;
          nearest = point;
        }
      }
    }
    if (!nearest) throw new Error("Could not sample Porsche windshield glass");
    return new T.Vector3(nearest.x + 0.004, y, z);
  };
  return { geometry: overlay, minY, maxY, minZ, maxZ, pointAt };
}

function addKeychain(
  mirror: T.Mesh,
  body: T.Group,
  owned: Set<{ dispose(): void }>,
) {
  mirror.geometry.computeBoundingBox();
  const bounds = mirror.geometry.boundingBox!;
  const center = bounds.getCenter(new T.Vector3());
  const hanger = new T.Group();
  hanger.name = "Vignesh center-mirror keychain";
  hanger.position.set(center.x, bounds.min.y - 0.008, center.z);
  const swing = new T.Group();
  hanger.add(swing);

  const cord = new T.TubeGeometry(
    new T.CatmullRomCurve3([
      new T.Vector3(0, 0, 0),
      new T.Vector3(0, -0.025, 0.002),
      new T.Vector3(0, -0.06, 0),
    ]),
    10,
    0.0012,
    5,
    false,
  );
  const ring = new T.TorusGeometry(0.006, 0.0012, 6, 18);
  const plate = new T.BoxGeometry(0.068, 0.031, 0.006);
  const plaque = new T.Group();
  plaque.position.y = -0.09;
  plaque.rotation.y = -Math.PI / 2;
  const bodyMaterial = new T.MeshStandardMaterial({
    color: "#202930",
    metalness: 0.62,
    roughness: 0.38,
  });
  const chainMaterial = new T.MeshStandardMaterial({
    color: "#a9b5ba",
    metalness: 0.78,
    roughness: 0.3,
  });
  const labelCanvas = document.createElement("canvas");
  labelCanvas.width = 256;
  labelCanvas.height = 128;
  const ctx = labelCanvas.getContext("2d")!;
  ctx.fillStyle = "#101820";
  ctx.fillRect(0, 0, labelCanvas.width, labelCanvas.height);
  ctx.strokeStyle = "#72c9e8";
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, labelCanvas.width - 10, labelCanvas.height - 10);
  ctx.fillStyle = "#f4fbff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "bold 42px Arial";
  ctx.fillText("VIGNESH", 128, 67);
  const labelMap = new T.CanvasTexture(labelCanvas);
  labelMap.colorSpace = T.SRGBColorSpace;
  labelMap.generateMipmaps = false;
  labelMap.minFilter = T.LinearFilter;
  labelMap.magFilter = T.LinearFilter;
  const labelMaterial = new T.MeshBasicMaterial({
    map: labelMap,
    side: T.DoubleSide,
    toneMapped: false,
  });
  const face = new T.Mesh(new T.PlaneGeometry(0.061, 0.024), labelMaterial);
  face.position.z = 0.0032;
  plaque.add(new T.Mesh(plate, bodyMaterial), face);
  swing.add(
    new T.Mesh(cord, chainMaterial),
    new T.Mesh(ring, chainMaterial),
    plaque,
  );
  swing.children[1].position.y = -0.06;
  body.add(hanger);
  for (const resource of [
    cord,
    ring,
    plate,
    face.geometry,
    bodyMaterial,
    chainMaterial,
    labelMap,
    labelMaterial,
  ])
    owned.add(resource);
  return {
    swing,
    length: 0.11,
    speed: 0,
    velocityX: 0,
    velocityZ: 0,
  };
}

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
  let windshield: WindshieldSurface | undefined;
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
      if (t && t.anisotropy < 8) {
        t.anisotropy = 8;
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
    if (mat.name === "windows_dots" && !windshield)
      windshield = createWindshieldSurface(geo, o.matrixWorld);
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
  if (!windshield)
    throw new Error("Porsche glass material did not include a windshield");
  owned.add(windshield.geometry);
  const centerMirror = mirrors.find(({ side }) => side === 0)?.mesh;
  if (!centerMirror)
    throw new Error("Porsche center mirror was not found for the keychain");
  const keychain = addKeychain(centerMirror, body, owned);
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
    windshield,
    keychain,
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
  const carRoot = useRef<T.Group>(null);
  useEffect(() => car.dispose, [car]);
  useFrame(({ gl, scene, clock, camera }, dt) => {
    const c = controls.current,
      s = sim.current;
    const step = Math.min(dt, 0.05);
    const speed = s.speed / 3.6;
    const acceleration = T.MathUtils.clamp(
      (speed - car.keychain.speed) / Math.max(dt, 1 / 120),
      -8,
      8,
    );
    car.keychain.speed = speed;
    const speedSway =
      Math.min(1, speed / 30) * 0.55 * Math.sin(clock.elapsedTime * 2.4);
    const lateralAcceleration = T.MathUtils.clamp(
      (speed * speed * Math.tan(s.renderSteer)) / 2.45 + speedSway,
      -8,
      8,
    );
    const restoring = 9.81 / car.keychain.length;
    car.keychain.velocityX +=
      (-restoring * Math.sin(car.keychain.swing.rotation.x) -
        lateralAcceleration / car.keychain.length) *
      step;
    car.keychain.velocityZ +=
      (-restoring * Math.sin(car.keychain.swing.rotation.z) -
        acceleration / car.keychain.length) *
      step;
    const damping = Math.exp(-2.4 * step);
    car.keychain.velocityX *= damping;
    car.keychain.velocityZ *= damping;
    car.keychain.swing.rotation.x = T.MathUtils.clamp(
      car.keychain.swing.rotation.x + car.keychain.velocityX * step,
      -0.45,
      0.45,
    );
    car.keychain.swing.rotation.z = T.MathUtils.clamp(
      car.keychain.swing.rotation.z + car.keychain.velocityZ * step,
      -0.45,
      0.45,
    );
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
      ? 2.25
      : c.time === "night"
        ? 0.29
        : c.time === "evening"
          ? 1.05
          : 1.18;
    car.fill.color.setHex(c.time === "evening" ? 0xffce9e : 0xfff4e7);
    car.accent.intensity = c.dashNeon ? (c.interior ? 0.72 : 0.24) : 0;
    car.dashStrip.visible = c.dashNeon;
    for (const strip of car.doorStrips) strip.visible = c.doorNeon;
    setCabinNeon(car.stripMaterial.color, c.neonColor, clock.elapsedTime);
    car.accent.color.copy(car.stripMaterial.color);
    car.wheel.quaternion.setFromAxisAngle(axis, s.renderSteeringWheel);
    const signal = !!c.signalOn;
    if (clock.elapsedTime >= car.next || signal !== car.signal) {
      car.signal = signal;
      car.next = clock.elapsedTime + 0.1;
      resizeCockpitDisplay(car.ctx, c);
      drawCockpitDisplay(car.ctx, c, s);
      car.screen.needsUpdate = true;
    }
    const fps = c.renderFps ?? 60;
    const interval =
      fps < 24
        ? 0.36
        : fps < 36
          ? 0.09
          : fps < 48
            ? 0.065
            : c.quality === "high"
              ? 0.04
              : 0.055;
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
    const qualityScale =
        c.quality === "high" ? 1 : c.quality === "medium" ? 0.8 : 0.65,
      fpsScale = fps < 24 ? 0.6 : fps < 36 ? 0.8 : 1,
      mirrorScale = Math.min(qualityScale, fpsScale),
      width = Math.round((side ? 512 : 640) * mirrorScale),
      height = Math.round((side ? 288 : 180) * mirrorScale);
    if (target.width !== width || target.height !== height) {
      target.setSize(width, height);
      cam.aspect = width / height;
      cam.updateProjectionMatrix();
    }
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
    if (carRoot.current) carRoot.current.visible = false;
    gl.shadowMap.autoUpdate = false;
    try {
      gl.setRenderTarget(target);
      gl.render(scene, cam);
    } finally {
      gl.setRenderTarget(prev);
      gl.shadowMap.autoUpdate = auto;
      if (carRoot.current) carRoot.current.visible = true;
    }
  });
  return (
    <group
      ref={carRoot}
      rotation-y={Math.PI / 2}
      position={[0, -0.56, -2.29]}
    >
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
          operateCockpitDisplay(c, s, u, v);
      }}
        object={car.body}
      />
      <WindshieldEffects
        surface={car.windshield}
        controls={controls}
        sim={sim}
      />
    </group>
  );
}
