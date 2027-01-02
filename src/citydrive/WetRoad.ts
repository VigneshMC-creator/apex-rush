import * as T from "three";
import { vehicleSpecs, groundHeight, tunnelBlend, type Drive } from "./physics";
import { skyDirection } from "./SkyDirection";
import { shadersWarming } from "./ShaderWarmup";
import { mirrorsBusy } from "./RearView";

export function createRoadReflection() {
  // Its smaller copies stand in for the blur of rough asphalt, without grain or blocks.
  const target = new T.WebGLRenderTarget(512, 288, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter });
  const image: { value: T.Texture | null } = { value: target.texture };
  const projection = { value: new T.Matrix4() };
  const enabled = { value: 0 };
  const ground = { value: new T.Vector4() };
  const camera = new T.PerspectiveCamera();
  // Wet roads mirror the car as well as the world.
  camera.layers.enable(3);
  const point = new T.Vector3(), normal = new T.Vector3(),
    direction = new T.Vector3(), up = new T.Vector3();
  const clip = new T.Plane();
  const clipVector = new T.Vector4(), corner = new T.Vector4();
  let next = 0, hdrChecked=false;
  const lastEye=new T.Vector3(),lastAim=new T.Quaternion();
  function update(gl: T.WebGLRenderer, scene: T.Scene, view: T.Camera, drive: Drive, now: number, level = drive.wetness, unseen: readonly T.Object3D[] = []) {
    if (shadersWarming() || level < 0.08 || !(view instanceof T.PerspectiveCamera)) {
      enabled.value = 0;
      return;
    }
    // A camera placed by hand while filming has to be in place before its mirror image.
    if(import.meta.env.DEV)(window as {lookFrom?:(c:T.Camera)=>void}).lookFrom?.(view);
    // Reproject between refreshes, but never reuse a stale view after a cut.
    if(enabled.value && now<next && lastEye.distanceToSquared(view.position)<.55
      && Math.abs(lastAim.dot(view.quaternion))>.998)return;
    // The mirrors in the car have this frame. The road waits for the next one.
    if(enabled.value && mirrorsBusy())return;
    lastEye.copy(view.position);lastAim.copy(view.quaternion);
    if(!hdrChecked){
      hdrChecked=true;
      if(gl.extensions.has("EXT_color_buffer_float"))target.texture.type=T.HalfFloatType;
    }
    next = now + (gl.getPixelRatio() < 0.75 ? 0.09 : 0.06);
    point.set(drive.x, groundHeight(drive.map, drive.x, drive.z, true, drive.rideHeight), drive.z);
    // Fit the local tangent plane along both axes, including banked corners.
    const {x,z,map,rideHeight:at}=drive;
    normal.set(groundHeight(map,x-1,z,true,at)-groundHeight(map,x+1,z,true,at),2,
      groundHeight(map,x,z-1,true,at)-groundHeight(map,x,z+1,true,at)).normalize();
    clip.setFromNormalAndCoplanarPoint(normal, point);
    ground.value.set(normal.x, normal.y, normal.z, clip.constant);
    camera.position.copy(view.position).addScaledVector(normal, -2 * clip.distanceToPoint(view.position));
    view.getWorldDirection(direction).reflect(normal);
    up.setFromMatrixColumn(view.matrixWorld, 1).reflect(normal);
    camera.up.copy(up);
    camera.lookAt(direction.add(camera.position));
    camera.updateMatrixWorld(true);
    camera.projectionMatrix.copy(view.projectionMatrix);
    projection.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    // Move the reflected camera's near plane to the road without compiling
    // a second globally clipped material for every object in the city.
    clip.applyMatrix4(camera.matrixWorldInverse);
    clipVector.set(clip.normal.x, clip.normal.y, clip.normal.z, clip.constant);
    const e = camera.projectionMatrix.elements;
    corner.set((Math.sign(clipVector.x) + e[8]) / e[0],
      (Math.sign(clipVector.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    const divisor=clipVector.dot(corner);
    if(Math.abs(divisor)<1e-5){enabled.value=0;return}
    clipVector.multiplyScalar(2/divisor);
    e[2] = clipVector.x;
    e[6] = clipVector.y;
    e[10] = clipVector.z + 0.999;
    e[14] = clipVector.w;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    const previous = gl.getRenderTarget(), previousFace = gl.getActiveCubeFace(),
      previousMip = gl.getActiveMipmapLevel(), shadows = gl.shadowMap.autoUpdate,
      xr = gl.xr.enabled;
    enabled.value = 0;
    image.value = null;
    gl.shadowMap.autoUpdate = false;
    gl.xr.enabled = false;
    // Blades, petals and the like are too small to make out in a road.
    const hidden=unseen.filter(o=>o.visible);for(const o of hidden)o.visible=false;
    try {
      gl.setRenderTarget(target);
      gl.render(scene, camera);
    } finally {
      for(const o of hidden)o.visible=true;
      gl.setRenderTarget(previous, previousFace, previousMip);
      gl.shadowMap.autoUpdate = shadows;
      gl.xr.enabled = xr;
      image.value = target.texture;
    }
    enabled.value = 1;
  }
  return { image, projection, enabled, ground, update, dispose: () => target.dispose() };
}

import type { Controls } from "./DriveScene";

// Shared by all driving surfaces. Project in road coordinates so the contact
// patch bends over crests and cannot detach when the suspension moves.
export function roadVehicle(){
  const value=new T.Vector4(),size=new T.Vector4(),light=new T.Vector4();
  return {value,size,light,update(s:Drive,c:Controls){
    const spec=vehicleSpecs[c.car],yaw=T.MathUtils.lerp(s.previousYaw,s.yaw,s.alpha);
    const x=T.MathUtils.lerp(s.previousX,s.x,s.alpha),z=T.MathUtils.lerp(s.previousZ,s.z,s.alpha);
    value.set(x+spec.halfLength*Math.sin(yaw),z+spec.halfLength*Math.cos(yaw),yaw,
      s.braking?(c.time==="day"?.05:.13):c.lights?.017:0);
    size.set(spec.halfWidth,spec.halfLength,spec.track,spec.front);
    const [sunX,sunY,sunZ]=skyDirection(c.time);
    const castLength=Math.min(spec.height / sunY, 4.5);
    light.set(-sunX*castLength,-sunZ*castLength,
      (c.time==="night"||c.weather!=="clear"?0:c.time==="evening"?.40:.53)*(1-tunnelBlend(s.map,x,z)),spec.rear);
  }};
}

export function roadFinish(
  time: { value: number },
  wet: { value: number },
  reflection: ReturnType<typeof createRoadReflection>,
  rearLights: ReturnType<typeof roadVehicle>,
  /** Falling rain. A road can shine without it, and then its film lies still. */
  rain: { value: number } = wet,
) {
  return (shader: Parameters<T.Material["onBeforeCompile"]>[0]) => {
    shader.uniforms.rearLights = rearLights;
    shader.uniforms.footprint = {value:rearLights.size};
    shader.uniforms.sunCast = {value:rearLights.light};
    shader.uniforms.roadTime = time;
    shader.uniforms.roadWetness = wet;
    shader.uniforms.roadRain = rain;
    shader.uniforms.roadMirror = reflection.image;
    shader.uniforms.roadProjection = reflection.projection;
    shader.uniforms.roadMirrorReady = reflection.enabled;
    shader.uniforms.roadPlane = reflection.ground;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 roadPoint;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nroadPoint = (modelMatrix * vec4(position, 1.)).xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec3 roadPoint;
        uniform float roadTime, roadWetness, roadMirrorReady, roadRain;
        uniform sampler2D roadMirror;
        uniform mat4 roadProjection;
        uniform vec4 roadPlane, rearLights, footprint, sunCast;
        float roadRandom(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        float roadNoise(vec2 p) {
          vec2 cell = floor(p), f = fract(p);
          f = f * f * (3. - 2. * f);
          return mix(mix(roadRandom(cell), roadRandom(cell + vec2(1., 0.)), f.x),
            mix(roadRandom(cell + vec2(0., 1.)), roadRandom(cell + vec2(1.)), f.x), f.y);
        }
        // Rings that spread where drops land in standing water. Returns the slope of the surface.
        vec2 roadRings(vec2 at) {
          vec2 slope = vec2(0.);
          for (int k = 0; k < 2; k++) {
            float size = k == 0 ? 3.6 : 6.1; vec2 p = at * size + float(k) * 7.7, cell = floor(p);
            float h = roadRandom(cell), beat = roadTime * (1.15 + .5 * h) + h * 13., age = fract(beat), turn = floor(beat);
            vec2 d = fract(p) - .5 - (vec2(roadRandom(cell + turn), roadRandom(cell + turn + 31.)) - .5) * .5;
            float r = length(d), off = r - age * .42, wave = sin(off * 62.) * exp(-abs(off) * 30.) * (1. - age) * (1. - age) * step(r, .5);
            slope += d / max(r, .01) * wave;
          }
          return slope;
        }
        // Distance to the nearest crack in a net of irregular plates.
        float roadPlates(vec2 p) {
          vec2 cell = floor(p), f = fract(p), nearest = vec2(0.); float best = 9.;
          for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
            vec2 g = vec2(float(i), float(j)), o = g + vec2(roadRandom(cell + g), roadRandom(cell + g + 19.7)) - f;
            float d = dot(o, o); if (d < best) { best = d; nearest = o; }
          }
          float edge = 9.;
          for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
            vec2 g = vec2(float(i), float(j)), o = g + vec2(roadRandom(cell + g), roadRandom(cell + g + 19.7)) - f, s = o - nearest;
            if (dot(s, s) > .0001) edge = min(edge, dot(.5 * (nearest + o), normalize(s)));
          }
          return edge;
        }`)
      // The scan's own light and dark areas repeat every few metres and read as
      // a grid. Dividing by a blurred copy keeps the stones and drops the grid.
      .replace("#include <map_fragment>", `#ifdef USE_MAP
        vec2 roadX = dFdx(vMapUv), roadY = dFdy(vMapUv), roadTexels = vec2(textureSize(map, 0));
        float roadBlur = max(1., 26. / max(.001, min(length(roadX * roadTexels), length(roadY * roadTexels))));
        diffuseColor.rgb *= texture2D(map, vMapUv).rgb * textureLod(map, vMapUv, 11.).rgb
          / max(textureGrad(map, vMapUv, roadX * roadBlur, roadY * roadBlur).rgb, vec3(.002));
      #endif`)
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
        vec2 roadXZ = roadPoint.xz;
        // Separate metres-scale resurfacing from the exposed millimetre-scale aggregate.
        float patchTone = .48*roadNoise(roadXZ*.13)+.34*roadNoise(roadXZ*.43)+.18*roadNoise(roadXZ*1.9)-.5;

        float footprintSize = max(length(dFdx(roadXZ)), length(dFdy(roadXZ)));
        // Filter both colour and specular detail at grazing angles.
        float grit = (roadNoise(roadXZ * 13.) - .5)*(1.-smoothstep(.025,.077,footprintSize));
        float nearby = 1. - smoothstep(8., 45., length(vViewPosition));
        float aggregate = roadNoise(roadXZ * 48.) - .5;
        float aggregateFade = 1. - smoothstep(.005,.021,footprintSize);
        float wear = roadNoise(roadXZ * vec2(.22,.078)) - .5;
        diffuseColor.rgb *= .98 + wear*.13 + patchTone*.27 + nearby*grit*.23 + aggregate*aggregateFade*.30;
        roughnessFactor = clamp(.85 + patchTone*.16 + grit*.06 + aggregate*aggregateFade*.09, .70, .99);
        // World-space seams with variable wear and antialiased edges.
        float gap = abs(fract((roadXZ.y + roadXZ.x*.31 + patchTone*.61 +
          (roadNoise(roadXZ*3.8)-.5)*.21 + grit*.047) / 11.)-.5)*11.;
        float aa = max(.006,fwidth(gap));
        float crack = (1.-smoothstep(.009,.017+aa,gap))*min(1.,.032/aa);
        diffuseColor.rgb *= 1.-crack*.66*smoothstep(.37,.68,roadNoise(roadXZ*.33))*nearby;
        // Tired stretches open into a net of fine cracks. Only worked out close by.
        float tired = smoothstep(.64, .80, roadNoise(roadXZ * .085 + 31.)) * smoothstep(.35, .62, roadNoise(roadXZ * .6 + 7.));
        if (nearby * tired > .02) {
          vec2 bent = roadXZ * 1.55 + (vec2(roadNoise(roadXZ * 3.1), roadNoise(roadXZ * 3.1 + 40.)) - .5) * .55;
          float net = roadPlates(bent), fine = max(.004, fwidth(bent.x) + fwidth(bent.y));
          float line = (1. - smoothstep(.010, .022 + fine, net)) * min(1., .05 / fine);
          diffuseColor.rgb *= 1. - line * .58 * tired * nearby;
          // Broken edges show pale, freshly bared stone.
          diffuseColor.rgb *= 1. + smoothstep(.020, .045, net) * (1. - smoothstep(.045, .10, net)) * .14 * tired * nearby;
        }
        float water = 0.;
        float stream = 0.;
        if (roadWetness > .01) {
          // Low spots collect rain and the long streaks follow the street grade.
          float pools = roadNoise(roadXZ * vec2(.34, .21) + 3.) * .60 + roadNoise(roadXZ * vec2(.9, .6)) * .28
            + roadNoise(roadXZ * 3.4) * .12;
          // Large pools that join up, damp stone between them, and only here and there a drier patch.
          water = smoothstep(.47, .60, pools) * roadWetness;
          stream = sin(roadXZ.x * 23. + sin(roadXZ.y * 4. - roadTime * 7.))
            * cos(roadXZ.y * 3.4 - roadTime * 5.3) * roadRain;
          // Water darkens asphalt by filling its pores. A dry, polished road keeps its grey.
          diffuseColor.rgb *= 1. - mix(.20, .46, roadRain) * roadWetness - water * .20;
          roughnessFactor = mix(roughnessFactor, mix(.20,.025,smoothstep(.42,.90,water)) + .008*stream, roadWetness);
        }`,
      )
      .replace("#include <lights_physical_fragment>", `#include <lights_physical_fragment>
        // Dry mineral aggregate absorbs grazing highlights. Restore the full
        // Fresnel lobe as rain fills its pores, keeping wet roads reflective.
        float asphaltSpecular = mix(.27, mix(1., mix(.34, .92, water), roadRain), roadWetness);
        material.specularColor *= asphaltSpecular;
        material.specularF90 *= asphaltSpecular;`)
      // A low sun on asphalt is a broad, soft sheen. Without this its middle burns out to a white patch.
      .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
        reflectedLight.directSpecular /= 1. + dot(reflectedLight.directSpecular, vec3(.333)) * mix(2.6, .35, roadWetness);`)
      .replace(
        "#include <normal_fragment_maps>",
        `#if defined(USE_NORMALMAP_TANGENTSPACE) && defined(USE_MAP)
          vec3 stones = texture2D(normalMap, vNormalMapUv).xyz
            - textureGrad(normalMap, vNormalMapUv, roadX * roadBlur, roadY * roadBlur).xyz;
          normal = normalize(tbn * vec3(stones.xy * 2. * normalScale * mix(1.25,.46,roadWetness), 1.));
        #else
          #include <normal_fragment_maps>
        #endif
        vec2 rings_ = vec2(0.);
        if (water > .01) {
          if (roadRain > .05 && nearby > .25) rings_ = roadRings(roadXZ) * water * roadRain * smoothstep(.25, .8, nearby);
          normal = normalize(normal + vec3(rings_ * .22, 0.));
        }`,
      )
      .replace(
        "#include <opaque_fragment>",
        `if (roadMirrorReady > 0.5 && roadWetness > .05) {
          vec4 reflected = roadProjection * vec4(roadPoint, 1.);
          vec2 mirrorUV = reflected.xy / max(reflected.w, .01) * .5 + .5;
          mirrorUV += rings_ * vec2(.020, .034);
          // The stones under the film bend the picture a little, more where it is thin.
          mirrorUV += normalize(normal).xy * .010 * (1. - .8 * water);
          float margin = min(min(mirrorUV.x, 1. - mirrorUV.x), min(mirrorUV.y, 1. - mirrorUV.y));
          float fade = step(.01,reflected.w)*smoothstep(0., .075, margin)
            * (1. - smoothstep(.30, 1.5, abs(dot(roadPlane, vec4(roadPoint, 1.)))))
            * (1. - smoothstep(60., 150., length(vViewPosition)));
          float fresnel = mix(.13, .07, roadRain) + mix(.62, .80, roadRain) * pow(1. - abs(dot(normal, normalize(vViewPosition))), mix(3., 3.8, roadRain));
          // Damp stone smears a reflection, mostly up and down, as on any wet street at night.
          float smear = mix(3.1, .9, water);
          vec2 spread = vec2(.0035, mix(.020, .046, roadRain)) * (1. - .6 * water);
          vec3 mirrorColor = textureLod(roadMirror, clamp(mirrorUV, 0., 1.), smear).rgb * .40;
          for (int i = 1; i < 3; i++) mirrorColor += .15 * (textureLod(roadMirror, clamp(mirrorUV + spread * float(i), 0., 1.), smear).rgb
            + textureLod(roadMirror, clamp(mirrorUV - spread * float(i), 0., 1.), smear).rgb);
          // Standing water reflects more sharply than merely damp aggregate.
          outgoingLight = mix(outgoingLight, mirrorColor * .92, fade * roadWetness * mix(mix(.34, .20, roadRain),1.,water) * fresnel);
        }
        // Twin pools of reflected light follow the actual road surface.
        vec2 deltaTail = roadXZ - rearLights.xy;
        if(dot(deltaTail,deltaTail)<100.){
          vec2 axis=vec2(sin(rearLights.z),cos(rearLights.z));
          vec2 rightAxis=vec2(axis.y,-axis.x);
          vec2 local=vec2(dot(deltaTail,rightAxis),dot(deltaTail,axis)+footprint.y);
          vec2 edge=abs(local)-footprint.xy+vec2(.10,.22);
          float bodyDistance=length(max(edge,0.))+min(max(edge.x,edge.y),0.);
          float under=1.-smoothstep(-.18,.46,bodyDistance);
          // Short dark tyre prints with a softer rubber contact halo.
          vec2 tyreDelta=vec2(abs(abs(local.x)-footprint.z),min(abs(local.y+footprint.w),abs(local.y+sunCast.w)));
          float tyreCore=1.-smoothstep(.065,.155,length(tyreDelta*vec2(.92,1.25)));
          float ambientShade=1.-smoothstep(.08,.82,bodyDistance);
          vec2 wheel=tyreDelta;
          float contact=exp(-dot(wheel*vec2(6.,4.2),wheel*vec2(6.,4.2)));
          vec2 drift=vec2(dot(sunCast.xy,rightAxis),dot(sunCast.xy,axis));
          float castAlong=clamp(dot(local,drift)/max(dot(drift,drift),.001),0.,1.);
          vec2 castEdge=abs(local-drift*castAlong)-footprint.xy*mix(vec2(.94,.92),vec2(.59,.55),castAlong);
          float castDistance=length(max(castEdge,0.))+min(max(castEdge.x,castEdge.y),0.);
          float penumbra=1.-smoothstep(-.10,.24+castAlong*.44,castDistance);
          outgoingLight*=(1.-ambientShade*.22)*(1.-under*.64)*(1.-contact*.72)*(1.-tyreCore*.65)*(1.-penumbra*sunCast.z);
        }
        if (rearLights.w > 0. && dot(deltaTail, deltaTail) < 49.) {
          vec2 back = vec2(sin(rearLights.z), cos(rearLights.z));
          float along = dot(deltaTail, back);
          float across = abs(dot(deltaTail, vec2(back.y,-back.x)));
          float moisture = roadWetness * (.6 + water * .4);
          float reach = 1.7 + moisture * 1.65;
          vec2 spot = vec2((across - .60) / (.66 + .12 * max(along,0.)),
                           (along - .34) / reach);
          float falloff = exp(-dot(spot,spot)) * smoothstep(-.48,.1,along);
          float grain = clamp(.9 + patchTone * .32 + grit * .48, .45, 1.35);
          outgoingLight += vec3(1.,.045,.018) * rearLights.w * falloff * grain * (1. + moisture);
        }
        #include <opaque_fragment>`,
      );
  };
}
