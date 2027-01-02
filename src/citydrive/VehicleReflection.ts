import * as T from "three";
import type { Controls } from "./DriveScene";
import {shadersWarming,startShaders} from "./ShaderWarmup";
import {badGlsl} from "./SafeShading";

/** The live picture of the surroundings that lacquer and glass mirror. Two are kept
 * so one can fade into the next, and each remembers where it was taken. */
const mirror={mirrorA:{value:null as T.CubeTexture|null},mirrorB:{value:null as T.CubeTexture|null},mirrorMix:{value:0},mirrorOn:{value:0},
  mirrorFromA:{value:new T.Vector3()},mirrorFromB:{value:new T.Vector3()},
  /** The open sky overhead. It keeps a line of light on the lacquer even under dark trees. */
  mirrorSky:{value:new T.Color(0,0,0)}};
const coated=new WeakSet<T.Material>();
/** A sharp mirror for the outermost surface. Reflections slide along the panels
 * as the car passes the scenery, instead of being painted onto them. */
export function mirrorCoat(material:T.MeshStandardMaterial){
  if(coated.has(material))return;coated.add(material);
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>key+"/mirror";
  material.onBeforeCompile=(s,gl)=>{
    compile.call(material,s,gl);Object.assign(s.uniforms,mirror);
    s.fragmentShader=s.fragmentShader.replace("#include <common>",`#include <common>
      uniform samplerCube mirrorA,mirrorB;uniform float mirrorMix,mirrorOn;uniform vec3 mirrorFromA,mirrorFromB,mirrorSky;
      float overhead(float up){return smoothstep(.10,.80,up);}
      ${badGlsl}
      vec3 mirrored(samplerCube map,vec3 r,vec3 from){
        // Trees and barriers stand near the car, the sky does not.
        float near_=mix(16.,155.,smoothstep(.04,.65,abs(r.y)));vec3 d=r*near_+from;
        vec3 c=textureCube(map,normalize(d),.12).rgb;
        // One bad pixel in the scene must never blacken the paint.
        return bad_(c)?vec3(.2):clamp(c,vec3(0.),vec3(24.));
      }
      vec3 sharp(vec3 r){
        if(mirrorMix<.004)return mirrored(mirrorA,r,mirrorFromA);if(mirrorMix>.996)return mirrored(mirrorB,r,mirrorFromB);
        return mix(mirrored(mirrorA,r,mirrorFromA),mirrored(mirrorB,r,mirrorFromB),mirrorMix);
      }
      vec3 soft(vec3 r,float level){vec3 c=mirrorMix>.5?textureLod(mirrorB,r,level).rgb:textureLod(mirrorA,r,level).rgb;return bad_(c)?vec3(.2):clamp(c,vec3(0.),vec3(8.));}`).replace("#include <lights_fragment_maps>",`
      #if defined(USE_ENVMAP) && defined(RE_IndirectSpecular)
      if(mirrorOn>.5){
        // Everything the car reflects comes straight from the live picture: one read
        // for the light around, one for the base and one for the lacquer. The usual
        // way reads and blends a dozen texels for each and costs far more.
        vec3 out_=inverseTransformDirection(geometryNormal,viewMatrix);
        // Lacquer mirrors more of the sky, but the colour below is not lit by more of it: that washes it out.
        iblIrradiance+=PI*(soft(out_,6.6)*min(envMapIntensity,1.62)+mirrorSky*.34*(.45+.55*out_.y));
        float rough_=clamp(material.roughness,.02,1.);
        vec3 lobe_=inverseTransformDirection(normalize(mix(reflect(-geometryViewDir,geometryNormal),geometryNormal,rough_*rough_)),viewMatrix);
        #ifdef USE_CLEARCOAT
          radiance+=soft(lobe_,clamp(8.6+2.*log2(rough_),2.5,7.))*envMapIntensity+mirrorSky*.42*overhead(lobe_.y);
          vec3 coat_=inverseTransformDirection(reflect(-geometryViewDir,geometryClearcoatNormal),viewMatrix);
          clearcoatRadiance+=sharp(coat_)*envMapIntensity+mirrorSky*1.7*overhead(coat_.y);
        #else
          radiance+=(rough_<.14?sharp(lobe_):soft(lobe_,clamp(8.6+2.*log2(rough_),0.,7.)))*envMapIntensity;
        #endif
      }else{
      #include <lights_fragment_maps>
      }
      #else
      #include <lights_fragment_maps>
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
    dispose: () => {
      // When the car is changed, the old one is taken apart after the new one has begun.
      // It may only take away its own pictures, or the new car mirrors nothing and turns black.
      if (mirror.mirrorA.value === targets[0].texture) { mirror.mirrorOn.value = 0; mirror.mirrorA.value = mirror.mirrorB.value = null; }
      targets.forEach(target => target.dispose());
    },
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
      if (configured && mirror.mirrorA.value !== targets[0].texture) { mirror.mirrorA.value = targets[0].texture; mirror.mirrorB.value = targets[1].texture; mirror.mirrorOn.value = 0; sceneKey = ""; }
      body.parent.getWorldPosition(position);
      // Ease towards the newest picture, and tell both how far the car has moved on.
      const age = T.MathUtils.smoothstep(now-fadeFrom,0,.34), newest = 1 - buffer;
      mirror.mirrorMix.value = newest === 1 ? age : 1 - age;
      for (const [k, from] of [mirror.mirrorFromA.value, mirror.mirrorFromB.value].entries()) from.copy(position).sub(taken[k]).setY(0).clampLength(0, 4);
      const key = `${controls.time}/${controls.map}/${controls.weather}/${controls.quality}`;
      const changed = key !== sceneKey;
      if (changed) {
        sceneKey = key;
        mirror.mirrorSky.value.set(controls.time==="night"?"#1b2436":controls.time==="evening"?"#8d6a5c":controls.weather==="clear"?"#7f95ab":"#7c858e").multiplyScalar(controls.time==="night"?.5:1);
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
      // The lightest setting keeps to the plain sky.
      if (controls.quality === "low") return;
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
        nextCapture = now + (fps < 57 ? 2.4 : 1.4);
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
      // Parked cars with the same paint are in this picture too. They read the finished one meanwhile, never the one being drawn.
      mirror.mirrorA.value = mirror.mirrorB.value = targets[1 - buffer].texture;
      try {
        gl.setRenderTarget(target, face);
        gl.render(scene, probe.children[face] as T.Camera);
        if (face === 5) {
          taken[buffer].copy(probe.position); fadeFrom = mirror.mirrorOn.value ? now : now - 1; mirror.mirrorOn.value = 1;
          buffer = 1 - buffer;
        }
        face++;
        nextFace = now + (fps < 57 ? .21 : .11);
      } finally {
        mirror.mirrorA.value = targets[0].texture; mirror.mirrorB.value = targets[1].texture;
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
