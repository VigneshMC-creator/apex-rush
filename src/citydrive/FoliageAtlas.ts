import * as T from "three";
import { seededRandom } from "./LookoutCorridor";

export function barkTexture() {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const image = ctx.createImageData(size, size);
  const random = seededRandom(238);
  for (let y = 0; y < size; y++) {
    const along = (y / size) * Math.PI * 2;
    for (let x = 0; x < size; x++) {
      const around = (x / size) * Math.PI * 2;
      const bend = 0.72 * Math.sin(along + 3 * around) + 0.3 * Math.sin(3 * along);
      const grain = 23 * around + bend + Math.sin(5 * around);
      const fissure = Math.pow(0.5 + 0.5 * Math.cos(grain), 12);
      const flake = Math.sin(24 * around + 6 * along + bend);
      const value = 184 - 91 * fissure + 34 * flake + 32 * (random() - 0.5);
      const pixel = (y * size + x) * 4;
      image.data[pixel] = value;
      image.data[pixel + 1] = value * 0.95;
      image.data[pixel + 2] = value * 0.87;
      image.data[pixel + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.repeat.set(1, 2);
  texture.anisotropy = 4;
  return texture;
}

