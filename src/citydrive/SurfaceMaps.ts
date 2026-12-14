import { useEffect, useState } from "react";
import * as T from "three";

type SurfaceMaps = { color: T.Texture; normal: T.Texture };

export function useSurfaceMaps(
  surface: "road" | "concrete",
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
      texture.anisotropy = 4;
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
