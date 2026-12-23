import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as T from "three";
import {
  countryHalf, buildings, tunnelClearance, type RoadMap, elevation, groundHeight, isPark, parking, benchParts, indexScenery, parkLinkAt,
  type Drive, type SceneryCollider,
} from "./physics";
import type { Controls } from "./DriveScene";
import { createFlora } from "./Flora";
import { lookoutParkTrees, seededRandom } from "./LookoutCorridor";
import { natureScans, useScans } from "./Scans";
import type { Planted } from "./Woods";

type Solid = { matrix: T.Matrix4; color: T.Color };
/** Half the road, with its shoulder, on the two straight roads. */
const verge = { highway: 10.4, country: countryHalf + 0.9 };

/** Trees, hedges, benches and bicycles, with the solids the car can hit. */
function layout(map: RoadMap) {
  const city = map === "city", planted: Planted[] = [], scenery: SceneryCollider[] = [];
  const boxes: Solid[] = [], wheels: Solid[] = [], o = new T.Object3D(), random = seededRandom(1933);
  const ground = (x: number, z: number) => (city ? groundHeight("city", x, z) : 0);
  function solid(list: Solid[], x: number, y: number, z: number, w: number, h: number, d: number, color: string, turn = 0) {
    o.position.set(x, y + (city ? elevation(z) : 0), z);
    o.rotation.set(0, 0, turn);
    o.scale.set(w, h, d);
    o.updateMatrix();
    list.push({ matrix: o.matrix.clone(), color: new T.Color(color) });
  }
  function plant(kind: Planted["kind"], x: number, z: number, height: number, trunk: number) {
    if ((city && parkLinkAt(x, z, 1.4)) || !tunnelClearance(map, x, z, kind === 3 ? 1.6 : 4.5)) return;
    if (trunk) scenery.push({ x, z, halfX: trunk, halfZ: trunk });
    planted.push({ x, y: ground(x, z), z, height, kind, turn: random() * 6.28, tone: random() });
  }
  const tree = (x: number, z: number) => plant(1, x, z, city ? 6.2 + random() * 2.2 : 8.5 + random() * 5, 0.22);
  const palm = (x: number, z: number) => plant(0, x, z, city ? 8.5 + random() * 3 : 9.5 + random() * 4.5, 0.2);
  const shrub = (x: number, z: number, height: number) => plant(3, x, z, height, 0);
  function cycle(x: number, z: number, color: string) {
    if (!tunnelClearance(map, x, z, 1.2)) return;
    scenery.push({ x, z, halfX: 0.84, halfZ: 0.18 });
    for (const side of [-1, 1]) {
      solid(wheels, x + 0.54 * side, 0.5, z, 1, 1, 1, "#22242a");
      for (let j = 0; j < 5; j++) solid(boxes, x + 0.54 * side, 0.5, z, 0.012, 0.64, 0.012, "#a2afbc", j * 0.628);
      solid(boxes, x + 0.28 * side, 0.54, z, 0.6, 0.054, 0.054, color, side * 0.31);
    }
    solid(boxes, x - 0.32, 0.75, z, 0.046, 0.69, 0.05, color, 0.4);
    solid(boxes, x + 0.43, 0.83, z, 0.05, 0.73, 0.05, color, 0.28);
    solid(boxes, x, 0.93, z, 0.79, 0.05, 0.046, color);
    solid(boxes, x + 0.12, 0.74, z, 0.045, 0.68, 0.045, color, -0.64);
    solid(boxes, x - 0.44, 1.09, z, 0.27, 0.075, 0.17, "#30241f");
    solid(boxes, x + 0.32, 1.18, z, 0.048, 0.052, 0.49, "#272931");
  }
  if (city)
    buildings.forEach((b, i) => {
      if (b === parking) return;
      const { x, z } = b;
      if (isPark(b)) {
        const lookout = x === -24 && z === -24;
        if (lookout) for (const at of lookoutParkTrees) (at.kind === "palm" ? palm : tree)(at.x, at.z);
        for (const side of [-1, 1]) {
          if (!lookout) for (let j = 0; j < 3; j++) tree(x + side * (9 + j * 1.8), z + j * 10 - 10);
          for (let j = 0; j < 5; j++) shrub(x + side * (14.6 + random()), z - 13 + j * 5.6 + random() * 2, 0.9 + random() * 0.7);
          if (parkLinkAt(x + side * 7, z + 14, 2)) continue;
          const { seat, back, feet } = benchParts(x + side * 7, z + 14, 3);
          scenery.push({ x: seat.x, z: seat.z, halfX: seat.width / 2, halfZ: 0.33 });
          for (const part of [seat, back, ...feet])
            solid(boxes, part.x, part.y - elevation(part.z), part.z, part.width, part.height, part.depth, part === seat || part === back ? "#a27046" : "#444039");
          cycle(x + side * 4, z + 15, side > 0 ? "#c44429" : "#13747a");
        }
        return;
      }
      tree(x + (i % 2 ? 14 : -14), z + 11);
      if (i % 3 === 0) (i % 2 ? palm : tree)(x - 13.4, z - 12);
      // A clipped hedge in a planted strip on both long sides of the block.
      for (const side of [-1, 1]) {
        solid(boxes, x, 0.19, z + side * 15.3, 27, 0.07, 1.1, "#4d3f2c");
        for (let j = -6; j <= 6; j++) shrub(x + j * 2.05, z + side * 15.3, 0.82 + random() * 0.24);
      }
      if (i % 6 === 2) cycle(x + 9, z + 13, "#ac4631");
    });
  else {
    const edge = verge[map === "highway" ? "highway" : "country"];
    for (const side of [-1, 1]) {
      // An avenue beside the road, then loose woodland behind it.
      for (let z = -184; z <= 184; z += 14) {
        const x = side * (edge + 3.4 + random() * 2.6);
        if (random() < 0.34) palm(x, z + random() * 4);
        else tree(x, z + random() * 4);
        for (let j = 0; j < 3; j++) shrub(side * (edge + 1.8 + random() * 5), z + random() * 13, 0.7 + random() * 1.1);
      }
      for (let k = 0; k < (map === "country" ? 420 : 150); k++) {
        const x = side * (edge + 9 + random() ** 1.3 * 175), z = (random() - 0.5) * 390;
        const clump = Math.sin(x * 0.041 + side) * Math.cos(z * 0.037) + Math.sin(x * 0.019 - z * 0.023);
        // On the highway the first rows of buildings start 20 m from the road.
        if (clump < 0.1 || (map === "highway" && Math.abs(x) < 125)) continue;
        if (random() < 0.16) palm(x, z);
        else if (random() < 0.24) shrub(x, z, 1.4 + random() * 1.6);
        else tree(x, z);
      }
    }
  }
  return { planted, scenery, boxes, wheels };
}

export function Landscape({ map, sim, controls, onScenery }: {
  map: RoadMap; sim: { current: Drive }; controls: { current: Controls }; onScenery: () => void;
}) {
  const gl = useThree((state) => state.gl), scans = useScans(natureScans);
  const plan = useMemo(() => layout(map), [map]);
  const flora = useMemo(() => {
    const city = map === "city", edge = map === "highway" ? 12.4 : verge.country;
    const made = createFlora(gl, scans, {
      palm: true,
      tint: city ? undefined : new T.Color(1.12, 1, 0.78),
      grass: (x, z, tone, out) => {
        if (city) {
          // Only the parks have grass, and their paths stay clear.
          const block = { x: Math.floor(x / 48) * 48 + 24, z: Math.floor(z / 48) * 48 + 24 };
          if (!isPark(block) || Math.abs(x - block.x) > 16.4 || Math.abs(z - block.z) > 16.4 || Math.abs(x - block.x) < 1.9 || parkLinkAt(x, z, 0.8)) return;
          out.tall = 0.16 + tone * 0.16;
          out.y = groundHeight("city", x, z) - 0.02;
          return;
        }
        const away = Math.abs(x) - edge;
        if (away < 0.35 || !tunnelClearance(map, x, z, 0.4) || (map === "highway" && away > 6 && Math.abs(x) < 125)) return;
        const lush = 0.5 + 0.5 * Math.sin(x * 0.11 + z * 0.07) * Math.cos(z * 0.13 - x * 0.05);
        out.tall = (0.22 + 0.62 * lush * (0.4 + tone)) * Math.min(1, 0.45 + away * 0.3);
        out.tone = 0.35 + tone * 0.65;
        out.y = -0.02;
      },
    });
    made.plant("all", plan.planted);
    return made;
  }, [gl, scans, plan, map]);
  useEffect(() => () => flora.dispose(), [flora]);
  useEffect(() => {
    const index = indexScenery(plan.scenery);
    sim.current.scenery = index;
    return () => {
      if (sim.current.scenery === index) sim.current.scenery = indexScenery([]);
    };
  }, [plan, sim]);
  useFrame(({ clock }) => {
    if (sim.current.map === map && flora.update(sim.current, controls.current, clock.elapsedTime)) onScenery();
  });
  return (
    <>
      <primitive object={flora.group} dispose={null} />
      <Solids items={plan.boxes}><boxGeometry /></Solids>
      <Solids items={plan.wheels}><torusGeometry args={[0.33, 0.034, 5, 20]} /></Solids>
    </>
  );
}

function Solids({ items, children }: { items: Solid[]; children: React.ReactNode }) {
  const mesh = useRef<T.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m) return;
    items.forEach(({ matrix, color }, i) => { m.setMatrixAt(i, matrix); m.setColorAt(i, color); });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }, [items]);
  if (!items.length) return null;
  return (
    <instancedMesh key={items.length} ref={mesh} args={[undefined, undefined, items.length]} castShadow receiveShadow>
      {children}
      <meshStandardMaterial roughness={0.89} />
    </instancedMesh>
  );
}
