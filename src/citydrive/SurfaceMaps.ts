import { useEffect, useState } from "react";
import * as T from "three";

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
