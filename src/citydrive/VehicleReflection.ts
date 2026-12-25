import * as T from "three";
import type { Controls } from "./DriveScene";
import {shadersWarming,startShaders} from "./ShaderWarmup";

/** The live picture of the surroundings that lacquer and glass mirror. Two are kept
 * so one can fade into the next, and each remembers where it was taken. */
const mirror={mirrorA:{value:null as T.CubeTexture|null},mirrorB:{value:null as T.CubeTexture|null},mirrorMix:{value:0},mirrorOn:{value:0},
  mirrorFromA:{value:new T.Vector3()},mirrorFromB:{value:new T.Vector3()}};
/** A sharp mirror for the outermost surface. Reflections slide along the panels
 * as the car passes the scenery, instead of being painted onto them. */
export function mirrorCoat(material:T.MeshStandardMaterial){
  if(material.userData.mirrored)return;material.userData.mirrored=true;
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>key+"/mirror";
  material.onBeforeCompile=(s,gl)=>{
    compile.call(material,s,gl);Object.assign(s.uniforms,mirror);
    s.fragmentShader=s.fragmentShader.replace("#include <common>",`#include <common>
      uniform samplerCube mirrorA,mirrorB;uniform float mirrorMix,mirrorOn;uniform vec3 mirrorFromA,mirrorFromB;
      vec3 mirrored(samplerCube map,vec3 r,vec3 from){
        // Trees and barriers stand near the car, the sky does not.
        float near_=mix(11.,160.,smoothstep(.10,.55,abs(r.y)));vec3 d=r*near_+from;
        return textureCube(map,normalize(d)).rgb;
      }`).replace("#include <lights_fragment_maps>",`#include <lights_fragment_maps>
      #if defined(USE_ENVMAP) && defined(RE_IndirectSpecular)
      if(mirrorOn>.5){
        #ifdef USE_CLEARCOAT
          vec3 coat_=geometryClearcoatNormal;
        #else
          vec3 coat_=geometryNormal;
        #endif
        vec3 bounce_=inverseTransformDirection(reflect(-geometryViewDir,coat_),viewMatrix);
        vec3 seen_=min(mix(mirrored(mirrorA,bounce_,mirrorFromA),mirrored(mirrorB,bounce_,mirrorFromB),mirrorMix),vec3(24.))*envMapIntensity;
        #ifdef USE_CLEARCOAT
          clearcoatRadiance=seen_;
        #else
          radiance=mix(radiance,seen_,1.-smoothstep(.04,.16,material.roughness));
        #endif
      }
      #endif`);
  };
  material.needsUpdate=true;
}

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
  let configured = false, fadeFrom = 0;
  const taken = [new T.Vector3(), new T.Vector3()];
  let warm: ReturnType<typeof startShaders> | null = null;
  return {
    dispose: () => { mirror.mirrorOn.value = 0; mirror.mirrorA.value = mirror.mirrorB.value = null; targets.forEach(target => target.dispose()); },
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
      body.parent.getWorldPosition(position);
      // Ease towards the newest picture, and tell both how far the car has moved on.
      const age = T.MathUtils.clamp((now - fadeFrom) / .32, 0, 1), newest = 1 - buffer;
      mirror.mirrorMix.value = newest === 1 ? age : 1 - age;
      for (const [k, from] of [mirror.mirrorFromA.value, mirror.mirrorFromB.value].entries()) from.copy(position).sub(taken[k]).setY(0).clampLength(0, 16);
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
        mirror.mirrorOn.value = 0;
      }
      // Reserve extra render passes for wet asphalt and lower-end devices.
      if (controls.weather !== "clear" || controls.quality === "low") return;
      const desiredResolution = controls.quality === "high" ? 384 : 256;
      if (!configured || resolution !== desiredResolution) {
        const type = gl.extensions.has("EXT_color_buffer_float") ? T.HalfFloatType : T.UnsignedByteType;
        targets.forEach(target => target.dispose());
        targets = makeTargets(desiredResolution, type);
        mirror.mirrorOn.value = 0; mirror.mirrorA.value = targets[0].texture; mirror.mirrorB.value = targets[1].texture;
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
      const moved = (position.x - probe.position.x) ** 2 + (position.z - probe.position.z) ** 2;
      if (moved > 1e12 || (face === 6 && fps >= 16 &&
        now >= nextCapture && moved > 6 ** 2)) {
        nextCapture = now + (fps < 32 ? 1.8 : fps < 45 ? 1.1 : controls.quality === "high" ? .6 : .9);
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
          taken[buffer].copy(probe.position); fadeFrom = mirror.mirrorOn.value ? now : now - 1; mirror.mirrorOn.value = 1;
          buffer = 1 - buffer;
        }
        face++;
        nextFace = now + (fps < 32 ? 0.10 : fps < 45 ? 0.05 : 0.022);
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
