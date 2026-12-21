import * as T from "three";
import type { Controls } from "./DriveScene";

export function createVehicleReflection() {
  const targets = Array.from({ length: 2 }, () =>
    new T.WebGLCubeRenderTarget(128, {
      generateMipmaps: true,
      minFilter: T.LinearMipmapLinearFilter,
    }),
  );
  const probe = new T.CubeCamera(0.3, 380, targets[0]);
  const position = new T.Vector3();
  let sceneKey = "";
  let nextCapture = 0;
  let nextFace = 0;
  let face = 6;
  let buffer = 0;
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
      // Give the wet-road reflection the extra scene pass during rain.
      // Paint still uses the scene environment or its last complete capture.
      if (!body.parent || !materials.length || controls.weather !== "clear" || controls.quality === "low") return;
      const key = controls.time + controls.map + controls.weather;
      const fps = controls.renderFps ?? 60;
      body.parent.getWorldPosition(position);
      const moved = (position.x - probe.position.x) ** 2 + (position.z - probe.position.z) ** 2;
      if (key !== sceneKey || (face === 6 && fps >= (controls.quality==="high"?28:40) &&
        now >= nextCapture && moved > 7 ** 2)) {
        sceneKey = key;
        nextCapture = now + (controls.quality === "high" ? .48 : 1.12);
        probe.position.copy(position);
        probe.position.y += height * 0.28;
        if (probe.coordinateSystem !== gl.coordinateSystem) {
          probe.coordinateSystem = gl.coordinateSystem;
          probe.updateCoordinateSystem();
        }
        probe.updateMatrixWorld(true);
        face = 0;
        nextFace = now;
      }
      if (face === 6 || now < nextFace) return;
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
      }
    },
  };
}
