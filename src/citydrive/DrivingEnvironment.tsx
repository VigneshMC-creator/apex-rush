import { Environment } from "@react-three/drei";
import { useEffect, useMemo } from "react";
import * as T from "three";
import { skyDirection } from "./SkyDirection";
import type { RoadMap } from "./physics";
import type { Settings } from "./settings";

// Linear, high-dynamic-range sky and ground radiance for the car materials.
// The rolling local reflection probe adds the actual scenery when available.
export function DrivingEnvironment({ time, weather, map }: Pick<Settings, "time" | "weather"> & { map: RoadMap }) {
  const texture = useMemo(() => {
    const width = 256, height = 128;
    const pixels = new Uint16Array(width * height * 4);
    const sun = new T.Vector3(...skyDirection(time)).normalize();
    const night = time === "night", evening = time === "evening";
    const overcast = weather !== "clear";
    const ground = map === "snow" ? new T.Color(.43, .49, .56)
      : map === "dunes" ? new T.Color(.26, .17, .095) : new T.Color(.085, .083, .075);
    const horizon = night ? new T.Color(.048, .064, .098)
      : evening ? new T.Color(.95, .44, .19) : new T.Color(.90, .96, 1.03);
    const zenith = night ? new T.Color(.016, .024, .046)
      : evening ? new T.Color(.11, .15, .32) : new T.Color(.36, .53, .78);
    const solar = night ? new T.Color(.32, .38, .5)
      : evening ? new T.Color(1, .48, .18) : new T.Color(1, .92, .77);
    const direction = new T.Vector3(), color = new T.Color();
    if (overcast && !night) {
      horizon.setRGB(.61, .66, .73);
      zenith.setRGB(.43, .49, .56);
    }
    for (let row = 0; row < height; row++) {
      const elevation = ((row + .5) / height - .5) * Math.PI;
      const y = Math.sin(elevation), radius = Math.cos(elevation);
      for (let column = 0; column < width; column++) {
        const longitude = ((column + .5) / width - .5) * Math.PI * 2;
        direction.set(Math.cos(longitude) * radius, y, Math.sin(longitude) * radius);
        if (y < 0) {
          color.copy(horizon).lerp(ground, T.MathUtils.smoothstep(-y, 0, .19));
          if (night) color.multiplyScalar(.2);
        } else {
          color.copy(horizon).lerp(zenith, Math.pow(y, .55));
          const clouds = Math.sin(direction.x * 15 + direction.z * 11)
            * Math.cos(direction.z * 18 - y * 9) + .35 * Math.sin(direction.x * 31 + y * 22);
          if (!night) color.multiplyScalar(1 + T.MathUtils.smoothstep(clouds, .4, 1.15) * .22);
          const distance = 1 - direction.dot(sun);
          const halo = Math.exp(-distance * 33) * (night ? .12 : overcast ? .13 : 1.1);
          const disc = Math.exp(-distance * 2600) * (night ? 1 : overcast ? .25 : 13);
          color.r += solar.r * (halo + disc);
          color.g += solar.g * (halo + disc);
          color.b += solar.b * (halo + disc);
        }
        const i = (row * width + column) * 4;
        pixels[i] = T.DataUtils.toHalfFloat(color.r);
        pixels[i + 1] = T.DataUtils.toHalfFloat(color.g);
        pixels[i + 2] = T.DataUtils.toHalfFloat(color.b);
        pixels[i + 3] = T.DataUtils.toHalfFloat(1);
      }
    }
    const environment = new T.DataTexture(pixels, width, height, T.RGBAFormat, T.HalfFloatType);
    environment.mapping = T.EquirectangularReflectionMapping;
    environment.colorSpace = T.LinearSRGBColorSpace;
    environment.minFilter = environment.magFilter = T.LinearFilter;
    environment.needsUpdate = true;
    return environment;
  }, [map, time, weather]);
  useEffect(() => () => texture.dispose(), [texture]);
  return <Environment map={texture} />;
}
