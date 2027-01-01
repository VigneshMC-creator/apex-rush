import {leatherNormal} from "../citydrive/CabinFinish";
import { drawCockpitDisplay, operateCockpitDisplay, resizeCockpitDisplay } from "../citydrive/CockpitDisplay";
import { setCabinNeon } from "../citydrive/CabinNeon";
import { cockpit, usePorscheFile } from "../citydrive/PorscheFiles";
import { shadersWarming } from "../citydrive/ShaderWarmup";
import { useFrame } from "@react-three/fiber";
import { CabinLamp, lightCabin } from "../citydrive/CabinLamp";
import { useEffect, useMemo, useRef } from "react";
import * as T from "three";

import type { Controls } from "../citydrive/DriveScene";
import type { Drive } from "../citydrive/physics";
import { badgeTexture, brandOf, type Brand } from "./Badge";
import { visorSpace, withoutPieces } from "./pieces";
import ranges from "./wheel.json";
import {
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

function prepare(file: { scene: T.Group },brand:Brand) {
  const fill = new CabinLamp(0xfff4e7, 0.85, 1.6, 1.4);
  fill.position.set(-2.36, 0.96, -0.17);
  const body = new T.Group(),
    wheel = new T.Group(),
    owned = new Set<{ dispose(): void }>();
  const badgeMap = badgeTexture(brand),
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
  const accent = new CabinLamp(0x689eff, 0.04, 0.62, 1.5);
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
  const rearTarget = new T.WebGLRenderTarget(768, 320);
  const rearCamera = new T.PerspectiveCamera(54, 2.4, 0.15, 120);
  owned.add(rearTarget);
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
  const panels=new Map<T.MeshStandardMaterial,T.MeshPhysicalMaterial>();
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
    if(mat.name==="body_main"){
      let paint=panels.get(mat);
      if(!paint){
        paint=new T.MeshPhysicalMaterial({side:mat.side,aoMap:mat.aoMap,
          metalness:.62,roughness:.225,clearcoat:1,clearcoatRoughness:.025,envMapIntensity:1.92});
        panels.set(mat,paint);owned.add(paint);
      }
      mat=paint;
    }
    if (mat.name === "windows_dots") {
      const glass = mat.clone();
      glass.color.set("#bbd8e5");
      glass.transparent = true;
      glass.opacity = 0.16;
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
    if (mat.name === "upholstery" || mat.name === "pl_leather_int") {
      if(!mat.normalMap && geo.attributes.uv){
        mat=mat.clone();owned.add(mat);mat.normalMap=leatherNormal();
        mat.normalScale.set(.25,.25);
      }
      // Fold the sun visors and their clips away: they hung in the driver's view.
      part(withoutPieces(geo, o.matrixWorld, visorSpace));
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
      const map = mirror ? rearTarget.texture : screen;
      const live = new T.Mesh(
        g,
        new T.MeshBasicMaterial({ map, side: T.DoubleSide, toneMapped: false }),
      );
      owned.add(live.material);
      mount(live);
      if (mirror) {
        // Project the mirror's own field of view into the shared rear image.
        // Sampling per fragment avoids bending the image across large triangles.
        live.material.customProgramCacheKey = () => "rear-feed-" + side;
        live.material.onBeforeCompile = shader => {
          shader.uniforms.mirrorAngle = { value: side * 0.23 };
          shader.uniforms.mirrorScale = { value: side
            ? new T.Vector2(0.6825, 0.3839) : new T.Vector2(0.691, 0.1944) };
          shader.vertexShader = "uniform float mirrorAngle; uniform vec2 mirrorScale;\n" + shader.vertexShader;
          shader.fragmentShader = "uniform float mirrorAngle; uniform vec2 mirrorScale;\n" +
            shader.fragmentShader.replace("#include <map_fragment>", `
              vec2 ray = (2.0 * vMapUv - 1.0) * mirrorScale;
              float a = cos(mirrorAngle), b = sin(mirrorAngle);
              vec2 projected = vec2(a * ray.x - b, ray.y) / (a + b * ray.x);
              vec2 feed = 0.5 + 0.5 * projected / vec2(1.22286, 0.509525);
              diffuseColor *= texture2D(map, feed);
            `);
        };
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
  lightCabin(body, [fill, accent]);
  return {
    panels,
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
    rearCamera,
    rearTarget,
    ctx,
    screen,
    next: 0,
    signal: false,
    dispose: () => { owned.forEach((x) => x.dispose()); },
  };
}
export function Porsche({
  controls,
  sim,
}: {
  controls: { current: Controls };
  sim: { current: Drive };
}) {
  const file = usePorscheFile(cockpit);
  const car = useMemo(() => prepare(file,brandOf(controls.current.car)), [file]);
  const carRoot = useRef<T.Group>(null);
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
    if ((c.mode !== "cockpit" && c.mode !== "wide"))
      return;
    for(const panel of car.panels.values())panel.color.set(c.paint[c.car]);
    car.fill.intensity = c.interior
      ? 2.25
      : c.time === "night"
        ? 0.29
        : c.time === "evening"
          ? .62
          : .50;
    car.fill.color.setHex(c.time === "evening" ? 0xffce9e : 0xfff4e7);
    car.accent.intensity = c.dashNeon ? (c.interior ? 0.72 : 0.24) : 0;
    car.dashStrip.visible = c.dashNeon;
    for (const strip of car.doorStrips) strip.visible = c.doorNeon;
    setCabinNeon(car.stripMaterial.color, c.neonColor, clock.elapsedTime);
    car.accent.color.copy(car.stripMaterial.color);
    car.fill.update();
    car.accent.update();
    car.wheel.quaternion.setFromAxisAngle(axis, s.renderSteeringWheel);
    const signal = !!c.signalOn;
    if (clock.elapsedTime >= car.next || signal !== car.signal) {
      car.signal = signal;
      car.next = clock.elapsedTime + 0.05;
      resizeCockpitDisplay(car.ctx, c);
      drawCockpitDisplay(car.ctx, c, s);
      car.screen.needsUpdate = true;
    }
    // One capture for every driving frame, using the interpolated chassis pose.
    const cam = car.rearCamera, target = car.rearTarget;
    const fps = c.renderFps ?? 60;
    const width=c.quality==="high"?(fps>=25?960:640):c.quality==="low"||fps<25?480:768;
    if (target.width !== width) target.setSize(width, width * 5 / 12);
    const far = width <= 480 ? 72 : width <= 768 ? 108 : 148;
    if (cam.far !== far) {
      cam.far = far;
      cam.updateProjectionMatrix();
    }
    const chassis = carRoot.current?.parent;
    // Drawing before the shaders are ready would freeze the loading screen.
    if (!chassis || shadersWarming()) return;
    cam.position.set(0, 0.35, 0.24);
    chassis.localToWorld(cam.position);
    chassis.getWorldQuaternion(cam.quaternion);
    cam.rotateY(Math.PI);
    cam.rotateX(-0.06);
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

    </group>
  );
}
