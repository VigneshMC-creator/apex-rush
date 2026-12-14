import {
  corridorBridgeZ,
  modelBuildingsOnRoute,
  roadOcclusionArea,
} from "./LookoutCorridor";
import { buildings, elevation, isPark, parking } from "./physics";

type Bounds = {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
};
const width = 192;
const height = 384;
const reach = 23;
const area = roadOcclusionArea;
const rays = Array.from({ length: 12 }, (_, index) => {
  const azimuth = index * 2.399963 + 0.1;
  const y = 0.12 + (index % 4) * 0.21;
  const radial = Math.sqrt(1 - y * y);
  return [
    1 / (radial * Math.cos(azimuth)),
    1 / y,
    1 / (radial * Math.sin(azimuth)),
  ] as const;
});

function hits(
  box: Bounds,
  x: number,
  y: number,
  z: number,
  inverse: (typeof rays)[number],
) {
  const a = (box.minX - x) * inverse[0];
  const b = (box.maxX - x) * inverse[0];
  const c = (box.minY - y) * inverse[1];
  const d = (box.maxY - y) * inverse[1];
  const e = (box.minZ - z) * inverse[2];
  const f = (box.maxZ - z) * inverse[2];
  const entry = Math.max(Math.min(a, b), Math.min(c, d), Math.min(e, f), 0);
  const exit = Math.min(Math.max(a, b), Math.max(c, d), Math.max(e, f), reach);
  return entry < exit ? entry : reach;
}

const occluders: Bounds[] = buildings.flatMap((block) => {
  const { x, z, w } = block;
  if (block === parking || isPark(block) || Math.abs(x) > 73) return [];
  const h =
    modelBuildingsOnRoute.find((model) => model.x === x && model.z === z)
      ?.height ?? block.h;
  const y = elevation(z) + 0.16;
  return [
    {
      minX: x - w / 2,
      maxX: x + w / 2,
      minZ: z - w / 2,
      maxZ: z + w / 2,
      minY: y - 0.25,
      maxY: y + h,
    },
  ];
});
const deckY = elevation(corridorBridgeZ + 2) + 5.5;
occluders.push({
  minX: -10.8,
  maxX: 10.8,
  minZ: corridorBridgeZ - 1.35,
  maxZ: corridorBridgeZ + 1.35,
  minY: deckY - 0.27,
  maxY: deckY + 0.27,
});
for (const center of [-9.6, 9.6]) {
  occluders.push({
    minX: center - 0.46,
    maxX: center + 0.46,
    minZ: corridorBridgeZ - 0.925,
    maxZ: corridorBridgeZ + 0.925,
    minY: elevation(corridorBridgeZ),
    maxY: deckY,
  });
}

// Bake a hemisphere of short rays into the road's secondary UV set. The
// mesh still receives live directional shadows from the normal render pass.
const pixels = new Uint8Array(width * height * 4);
for (let row = 0; row < height; row++) {
  const v = row / (height - 1);
  const z = area.maxZ - v * (area.maxZ - area.minZ);
  const y = elevation(z) + 0.035;
  const relevant = occluders.filter(
    (box) => z > box.minZ - reach && z < box.maxZ + reach,
  );
  for (let col = 0; col < width; col++) {
    const u = col / (width - 1);
    const x = area.minX + u * (area.maxX - area.minX);
    let blocked = 0;
    for (const ray of rays) {
      let near = reach;
      for (const box of relevant) {
        if (x > box.minX - near && x < box.maxX + near)
          near = Math.min(near, hits(box, x, y, z, ray));
      }
      blocked += (1 - near / reach) ** 1.25;
    }
    // Fade the tile edges to avoid a lighting seam on the rest of the city.
    const fade = Math.min(1, 14 * Math.min(u, v, 1 - u, 1 - v));
    const value = Math.round(
      255 * (1 - ((fade * blocked) / rays.length) * 0.88),
    );
    const offset = (row * width + col) * 4;
    pixels.set([value, value, value, 255], offset);
  }
}
self.postMessage({ pixels, width, height }, { transfer: [pixels.buffer] });
