import * as T from "three";
import { seededRandom } from "./LookoutCorridor";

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
  return texture;
}
