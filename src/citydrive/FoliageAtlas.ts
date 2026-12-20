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

export function crownTexture() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const random = seededRandom(512);
  ctx.fillStyle = "#6f735c";
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 980; i++) {
    const x = random() * size;
    const y = random() * size;
    const length = 3 + random() * 9;
    const angle = random() * Math.PI;
    const tint = Math.round(138 + 115 * random());
    ctx.fillStyle = `rgb(${tint * 0.96},${tint},${tint * 0.88})`;
    const wrapX = x < length ? size : x > size - length ? -size : 0;
    const wrapY = y < length ? size : y > size - length ? -size : 0;
    for (const dx of wrapX ? [0, wrapX] : [0]) {
      for (const dy of wrapY ? [0, wrapY] : [0]) {
        ctx.beginPath();
        ctx.ellipse(x + dx, y + dy, length, length * 0.36, angle, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

export function broadleafAtlas() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  const random = seededRandom(137);
  function leaf(x: number, y: number, angle: number, length: number) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    const width = length * (0.17 + random() * 0.1);
    const tint = Math.floor(83 + random() * 51);
    const shade = ctx.createLinearGradient(0, -width, 0, width);
    shade.addColorStop(
      0,
      `rgb(${Math.round(tint * 0.67)},${tint},${Math.round(tint * 0.43)})`,
    );
    shade.addColorStop(
      0.48,
      `rgb(${Math.round(tint * 0.83)},${Math.min(185, tint + 27)},${Math.round(tint * 0.53)})`,
    );
    shade.addColorStop(
      1,
      `rgb(${Math.round(tint * 0.37)},${Math.round(tint * 0.72)},${Math.round(tint * 0.31)})`,
    );
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(
      length * 0.3,
      -width * 1.12,
      length * 0.62,
      -width,
      length,
      0,
    );
    ctx.bezierCurveTo(length * 0.72, width * 0.52, length * 0.29, width, 0, 0);
    ctx.fill();
    ctx.lineWidth = 0.65;
    ctx.strokeStyle = "#b5bb6b65";
    ctx.beginPath();
    ctx.moveTo(1, 0);
    ctx.quadraticCurveTo(length * 0.49, -width * 0.21, length * 0.91, 0);
    ctx.stroke();
    ctx.lineWidth = 0.35;
    ctx.strokeStyle = "#d9d69955";
    ctx.beginPath();
    for (let j = 2; j <= 5; j++) {
      for (const side of [-1, 1]) {
        const t = j / 8;
        ctx.moveTo(length * t, -width * 0.08);
        ctx.lineTo(length * (t + 0.13), side * width * Math.sin(t * Math.PI) * 0.49);
      }
    }
    ctx.stroke();
    ctx.restore();
  }

  for (let stem = 0; stem < 6; stem++) {
    const angle = -Math.PI * (0.16 + (0.68 * stem) / 5);
    const endX = 254 + Math.cos(angle) * (169 + random() * 32);
    const endY = 310 + Math.sin(angle) * (189 + random() * 24);
    const startX = 249 + (random() - 0.5) * 67;
    const startY = 380 + (random() - 0.5) * 47;
    ctx.strokeStyle = stem % 2 ? "#556442" : "#5e6443";
    ctx.lineWidth = 2.8 - stem * 0.16;
    ctx.beginPath();
    ctx.moveTo(256, 471);
    ctx.quadraticCurveTo(startX, startY, endX, endY);
    ctx.stroke();
    const direction = Math.atan2(endY - startY, endX - startX);
    for (let i = 0; i < 15; i++) {
      const t = (i + random() * 0.8) / 15;
      const x = startX + (endX - startX) * t + (random() - 0.5) * 56;
      const y = startY + (endY - startY) * t + (random() - 0.5) * 46;
      const side = i % 2 ? -1 : 1;
      leaf(
        x,
        y,
        direction + side * (0.25 + random() * 1.18),
        24 + random() * 54,
      );
    }
  }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
