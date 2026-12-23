import { useEffect, useState } from "react";
import * as T from "three";
import { noiseGlsl } from "./Townscape";

type SurfaceMaps = { color: T.Texture; normal: T.Texture };

export function useSurfaceMaps(
  surface: "road" | "concrete" | "grass",
  repeatX: number,
  repeatY: number,
) {
  const [maps, setMaps] = useState<SurfaceMaps>();
  useEffect(() => {
    let current = true;
    const loader = new T.TextureLoader();
    const configure = (texture: T.Texture, color: boolean) => {
      texture.colorSpace = color ? T.SRGBColorSpace : T.NoColorSpace;
      texture.wrapS = texture.wrapT = T.RepeatWrapping;
      texture.anisotropy = 16;
      return texture;
    };
    const load = (name: "color" | "normal") =>
      loader.loadAsync(
        import.meta.env.BASE_URL + "surfaces/" + surface + "-" + name + ".webp",
      );
    let loaded: SurfaceMaps | undefined;
    void Promise.allSettled([load("color"), load("normal")]).then(
      ([color, normal]) => {
        if (
          current &&
          color.status === "fulfilled" &&
          normal.status === "fulfilled"
        ) {
          loaded = {
            color: configure(color.value, true),
            normal: configure(normal.value, false),
          };
          setMaps(loaded);
        } else {
          if (color.status === "fulfilled") color.value.dispose();
          if (normal.status === "fulfilled") normal.value.dispose();
        }
      },
    );
    return () => {
      current = false;
      loaded?.color.dispose();
      loaded?.normal.dispose();
    };
  }, [surface]);
  useEffect(() => {
    if (!maps) return;
    maps.color.repeat.set(repeatX, repeatY);
    maps.normal.repeat.set(repeatX, repeatY);
  }, [maps, repeatX, repeatY]);
  return maps;
}

/** Paving slabs with joints and a granite kerb, laid out in world space. */
export function pavingSlabs(shader: Parameters<T.Material["onBeforeCompile"]>[0]) {
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", "#include <common>\nvarying vec3 slabPoint, slabFace;")
    .replace("#include <begin_vertex>", `#include <begin_vertex>
      #ifdef USE_INSTANCING
        slabPoint = (modelMatrix * instanceMatrix * vec4(position, 1.)).xyz;
      #else
        slabPoint = (modelMatrix * vec4(position, 1.)).xyz;
      #endif
      slabFace = normal;`);
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", "#include <common>\nvarying vec3 slabPoint, slabFace;" + noiseGlsl)
    .replace("#include <map_fragment>", `{
      float top = step(.5, slabFace.y), near = 1. - smoothstep(22., 95., length(vViewPosition));
      vec2 at = top > .5 ? slabPoint.xz : vec2(abs(slabFace.x) > .5 ? slabPoint.z : slabPoint.x, slabPoint.y);
      #ifdef USE_MAP
        // Only the scan's texture is wanted here. Its tan colour is left out.
        vec3 scan = texture2D(map, at * .55).rgb, mean = max(textureLod(map, at, 11.).rgb, vec3(.01));
        diffuseColor.rgb *= clamp(pow(dot(scan / mean, vec3(.3333)), 1.5), .35, 1.7);
      #endif
      // The outer 0.3 m of every block is kerb stone, cut in longer pieces.
      vec2 block = abs(mod(slabPoint.xz, 48.) - 24.);
      float kerb = max(1. - top, smoothstep(16.68, 16.70, max(block.x, block.y)));
      vec2 size = mix(vec2(.6), vec2(.9), kerb), cell = at / size, w = fwidth(cell) + .001;
      cell.x += .5 * mod(floor(cell.y), 2.) * (1. - kerb);
      vec2 joint = min(fract(cell), 1. - fract(cell));
      float gap = min(smoothstep(0., w.x + .022, joint.x), kerb > .5 ? 1. : smoothstep(0., w.y + .022, joint.y));
      float tone = .84 + .28 * landHash(floor(cell) + 3.);
      diffuseColor.rgb *= mix(1., mix(.55, 1., gap) * tone, near);
      diffuseColor.rgb *= mix(vec3(.62, .61, .59), vec3(.92, .92, .90), kerb);
      // Rain marks, gum and worn paths.
      diffuseColor.rgb *= .80 + .30 * landNoise(slabPoint.xz * .33) - .16 * smoothstep(.72, .9, landNoise(slabPoint.xz * 5.3)) * near;
    }`);
}

// Each park is split into sloped strips. Use the same world-space UV across them.
export function parkGrassUV(shader: Parameters<T.Material["onBeforeCompile"]>[0]) {
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", "#include <common>\nvarying float lawnSurface;")
    .replace(
    "#include <uv_vertex>",
    `#include <uv_vertex>
    lawnSurface = step(0.5, normal.y);
    #ifdef USE_INSTANCING
      vec2 terrainUV = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xz;
      terrainUV = vec2(terrainUV.x, -terrainUV.y) * 0.5;
      #ifdef USE_MAP
        vMapUv = mix(vMapUv, terrainUV, lawnSurface);
      #endif
      #ifdef USE_NORMALMAP
        vNormalMapUv = mix(vNormalMapUv, terrainUV, lawnSurface);
      #endif
    #endif`,
  );
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", "#include <common>\nvarying float lawnSurface;")
    .replace(
      "#include <color_fragment>",
      "#include <color_fragment>\ndiffuseColor.rgb = mix(vec3(0.15, 0.145, 0.126), diffuseColor.rgb, lawnSurface);",
    );
}
