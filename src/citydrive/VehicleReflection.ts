import * as T from "three";
import type { Controls } from "./DriveScene";
import {shadersWarming,startShaders} from "./ShaderWarmup";

export function createVehicleReflection() {
  const makeTargets = (size: number, type: T.TextureDataType) => Array.from({ length: 2 }, () =>
    new T.WebGLCubeRenderTarget(size, {
      type,
      generateMipmaps: true,
      minFilter: T.LinearMipmapLinearFilter,
    }),
  );
  let targets = makeTargets(128, T.UnsignedByteType);
  const probe = new T.CubeCamera(0.3, 380, targets[0]);
  const position = new T.Vector3();
  let sceneKey = "";
  let nextCapture = 0;
  let nextFace = 0;
  let face = 6;
  let buffer = 0;
  let resolution = 128;
  let configured = false;
  let warm: ReturnType<typeof startShaders> | null = null;
  return {
    dispose: () => targets.forEach(target => target.dispose()),
    update(
      gl: T.WebGLRenderer,
      scene: T.Scene,
      now: number,
      controls: Controls,
      body: T.Object3D,
      shadow: T.Object3D,
      materials: T.MeshStandardMaterial[],
      height: number,
    ) {
      if (!body.parent || !materials.length) return;
      const key = `${controls.time}/${controls.map}/${controls.weather}/${controls.quality}`;
      const changed = key !== sceneKey;
      if (changed) {
        sceneKey = key;
        // Immediately switch to the current sky environment while a new cube
        // is captured. Never retain reflections from a previous region or time.
        for (const material of materials) {
          if (material.envMap) {
            material.envMap = null;
            material.needsUpdate = true;
          }
        }
        face = 6;
        warm = null;
      }
      // Reserve extra render passes for wet asphalt and lower-end devices.
      if (controls.weather !== "clear" || controls.quality === "low") return;
      const desiredResolution = controls.quality === "high" ? 256 : 128;
      if (!configured || resolution !== desiredResolution) {
        const type = gl.extensions.has("EXT_color_buffer_float") ? T.HalfFloatType : T.UnsignedByteType;
        targets.forEach(target => target.dispose());
        targets = makeTargets(desiredResolution, type);
        probe.renderTarget = targets[0];
        buffer = 0;
        resolution = desiredResolution;
        configured = true;
      }
      if (shadersWarming()) { sceneKey = ""; return; }
      if (!warm) {
        const before = gl.getRenderTarget();
        gl.setRenderTarget(targets[buffer], 0);
        try { warm = startShaders(gl, scene, probe.children[0] as T.Camera); } finally { gl.setRenderTarget(before); }
        probe.position.set(1e9, 0, 1e9);
      }
      if (!warm.ready()) return;
      const fps = controls.renderFps ?? 60;
      body.parent.getWorldPosition(position);
      const moved = (position.x - probe.position.x) ** 2 + (position.z - probe.position.z) ** 2;
      if (moved > 1e12 || (face === 6 && fps >= (controls.quality==="high"?30:40) &&
        now >= nextCapture && moved > 6 ** 2)) {
        nextCapture = now + (controls.quality === "high" ? .65 : 1.12);
        probe.position.copy(position);
        probe.position.y += height * 0.32;
        if (probe.coordinateSystem !== gl.coordinateSystem) {
          probe.coordinateSystem = gl.coordinateSystem;
          probe.updateCoordinateSystem();
        }
        probe.updateMatrixWorld(true);
        face = 0;
        nextFace = now;
      }
      if (face === 6 || now < nextFace) return;
      // Grass, leaves and lamps are far too small to see in a curved panel.
      const tiny: T.Object3D[] = [];
      for (const root of scene.children) for (const o of root.name === "Kaido open world" || root.name === "Flora" ? root.children : [root])
        if (o.visible && (o.name === "Roadside" || o.name === "Traffic" || (o as T.Mesh).geometry?.attributes.spot)) tiny.push(o);
      for (const o of tiny) o.visible = false;
      const target = targets[buffer];
      const previousTarget = gl.getRenderTarget();
      const previousFace = gl.getActiveCubeFace();
      const previousMip = gl.getActiveMipmapLevel();
      const auto = gl.shadowMap.autoUpdate;
      const xr = gl.xr.enabled;
      const bodyVisible = body.visible;
      const shadowVisible = shadow.visible;
      body.visible = shadow.visible = false;
      gl.shadowMap.autoUpdate = false;
      gl.xr.enabled = false;
      target.texture.generateMipmaps = face === 5;
      try {
        gl.setRenderTarget(target, face);
        gl.render(scene, probe.children[face] as T.Camera);
        if (face === 5) {
          target.texture.needsPMREMUpdate = true;
          for (const material of materials) {
            if (!material.envMap) material.needsUpdate = true;
            material.envMap = target.texture;
          }
          buffer = 1 - buffer;
        }
        face++;
        nextFace = now + (fps < 45 ? 0.05 : 0.022);
      } finally {
        gl.setRenderTarget(previousTarget, previousFace, previousMip);
        gl.shadowMap.autoUpdate = auto;
        gl.xr.enabled = xr;
        body.visible = bodyVisible;
        shadow.visible = shadowVisible;
        for (const o of tiny) o.visible = true;
      }
    },
  };
}
