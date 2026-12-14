export const cityDetailLayer = 2;

// Central Street and the approach from the parking bay share these blocks.
export function onLookoutCorridor(x: number, z: number) {
  return Math.abs(x) <= 44 && z >= -196 && z <= 32;
}

export function seededRandom(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export const lookoutParkTrees = [
  { kind: "park-tree", x: -34, z: -34, height: 5.3, yaw: 0.15 },
  { kind: "broadleaf", x: -35, z: -23 },
  { kind: "park-tree-2", x: -36, z: -11, height: 5.1, yaw: 1.7 },
  { kind: "palm", x: -13, z: -35 },
  { kind: "park-tree", x: -13, z: -23, height: 5.7, yaw: 1.1 },
  { kind: "broadleaf", x: -13, z: -12 },
] as const;

export const modelBuildingsOnRoute = [
  { id: "villa", x: 24, z: -24, height: 6.4 },
  { id: "concrete-tower", x: 24, z: -72, height: 15.4 },
  { id: "night-apartment", x: -24, z: -120, height: 12.8 },
  { id: "factory", x: 24, z: -120, height: 7.1 },
] as const;

export { corridorBridgeCenter as corridorBridgeZ } from "./physics";
export const roadOcclusionArea = {
  minX: -42,
  maxX: 42,
  minZ: -200,
  maxZ: 38,
};
