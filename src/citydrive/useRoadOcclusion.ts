import { useEffect, useState } from "react";
import * as T from "three";

export function useRoadOcclusion(enabled: boolean) {
  const [map, setMap] = useState<T.DataTexture | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let texture: T.DataTexture | undefined;
    const worker = new Worker(
      new URL("./roadOcclusion.worker.ts", import.meta.url),
      {
        type: "module",
      },
    );
    worker.onmessage = ({ data }) => {
      texture = new T.DataTexture(data.pixels, data.width, data.height);
      texture.channel = 1;
      texture.minFilter = texture.magFilter = T.LinearFilter;
      texture.needsUpdate = true;
      setMap(texture);
      worker.terminate();
    };
    return () => {
      worker.terminate();
      texture?.dispose();
      setMap(null);
    };
  }, [enabled]);
  return map;
}
