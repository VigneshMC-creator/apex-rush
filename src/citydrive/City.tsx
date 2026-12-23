import { useFrame } from "@react-three/fiber";
import { Landscape } from "./Landscape";
import { useMemo, useLayoutEffect, useRef } from "react";
import { TollywoodAssets, modelBuildingBlocks } from "./TollywoodAssets";
import { District } from "./District";
import { HighwayScenery } from "./HighwayScenery";

import * as T from "three";
import {
  elevation,tunnelClearance,
  slope,
  buildings,
  benchParts,
  countryHalf,
  isPark,
  parking,
  cityBounds,
  cityGrid,
  parkLinks,
  linkCenter,
  groundHeight,
  vehicleSpecs,
  type Drive,
} from "./physics";
import { asphaltTexture, SignLabel } from "./Scenery";
import { naturalGround } from "./NaturalGround";
import { natureScans, useScans } from "./Scans";
import { Town } from "./Town";
import type { TownBuilding } from "./Townscape";
import { useSurfaceMaps } from "./SurfaceMaps";
import { useRoadOcclusion } from "./useRoadOcclusion";
import { roadOcclusionArea } from "./LookoutCorridor";
import { RouteDetails } from "./RouteDetails";
import { tollywoodLookout } from "./Navigation";
import { roadVehicle, createRoadReflection, roadFinish } from "./WetRoad";
import type { Controls } from "./DriveScene";
const plots: TownBuilding[] = buildings.flatMap((b, i) => {
  if (isPark(b) || b === parking || modelBuildingBlocks.has(b)) return [];
  const y = elevation(b.z) + 0.16;
  return [{
    x: b.x, z: b.z, y, street: y, halfX: b.w / 2, halfZ: b.w / 2, height: b.h,
    // Low houses are brick. Taller blocks mix stone, brick and glass.
    style: b.h < 9 ? (i % 2 ? 1 : 3) : [0, 2, 1, 0, 3][i % 5],
    tint: (i * 0.618) % 1, plain: i % 8 === 0,
  }];
});
const roadCenterZ = (cityBounds.north + cityBounds.south) / 2;
const roadLength = cityBounds.south - cityBounds.north + 24;
const roadWidth = cityBounds.east - cityBounds.west + 24;
function linkRibbon(
  link: (typeof parkLinks)[number],
  offsets: [number, number],
  paint = false,
) {
  const position: number[] = [], uv: number[] = [], indices: number[] = [];
  const count = 64, widths = paint ? 1 : 14;
  for (let i = 0; i <= count; i++) {
    const x = 48 + (48 * i) / count;
    for (let j = 0; j <= widths; j++) {
      const z = linkCenter(x, link) + T.MathUtils.lerp(offsets[0], offsets[1], j / widths);
      position.push(x, groundHeight("city", x, z, false) + (paint ? 0.07 : 0.055), z);
      uv.push(x / roadWidth, -z / roadLength);
    }
    if (i < count && (!paint || offsets[0] > 1 || offsets[1] < -1 || i % 8 < 4)) {
      for (let j = 0; j < widths; j++) {
        const n = i * (widths + 1) + j, next = n + widths + 1;
        indices.push(n, n + 1, next, n + 1, next + 1, next);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
const lookoutBench = benchParts(0, -196.4, 2.4);
function Lookout() {
  const { x, z } = tollywoodLookout;
  return (
    <>
      <mesh
        position={[x, elevation(z) + 0.017, z - 2.5]}
        rotation-x={-Math.PI / 2}
        receiveShadow
      >
        <planeGeometry args={[11, 4.7]} />
        <meshStandardMaterial color="#686965" roughness={0.92} />
      </mesh>
      {[-5, 0, 5].map((offset) => (
        <mesh
          key={offset}
          position={[x + offset, elevation(z) + 0.5, z - 5.5]}
          castShadow
        >
          <boxGeometry args={[0.18, 1, 0.18]} />
          <meshStandardMaterial color="#4b3c30" roughness={0.94} />
        </mesh>
      ))}
      <mesh position={[x, elevation(z) + 0.86, z - 5.5]}>
        <boxGeometry args={[10.2, 0.17, 0.15]} />
        <meshStandardMaterial color="#654c37" roughness={0.93} />
      </mesh>
      {Object.entries(lookoutBench).flatMap(([key, part]) =>
        (Array.isArray(part) ? part : [part]).map((piece, i) => (
          <mesh key={key + i} position={[piece.x, piece.y, piece.z]} castShadow>
            <boxGeometry args={[piece.width, piece.height, piece.depth]} />
            <meshStandardMaterial
              color={key === "feet" ? "#363739" : "#79553a"}
              roughness={0.79}
            />
          </mesh>
        )),
      )}
      <mesh position={[x - 3.6, elevation(z) + 1.5, z - 5.5]}>
        <boxGeometry args={[2.55, 0.65, 0.13]} />
        <meshStandardMaterial color="#263631" />
      </mesh>
      <SignLabel
        position={[x - 3.6, elevation(z) + 1.5, z - 5.41]}
        height={0.32}
      >
        TOLLYWOOD LOOKOUT
      </SignLabel>
    </>
  );
}

export function City({
  map = "city",
  night = false,
  sim,
  controls,
  onScenery,
}: {
  onScenery: () => void;
  map?: "city" | "highway" | "country";
  night?: boolean;
  sim: { current: Drive };
  controls: { current: Controls };
}) {
  const lamps=useRef<T.PointLight[]>([]);
  const pools=useRef<T.InstancedMesh>(null),poolMaterial=useRef<T.MeshBasicMaterial>(null);
  const lampGlow=useMemo(()=>{
    const canvas=document.createElement("canvas");canvas.width=canvas.height=128;
    const ctx=canvas.getContext("2d")!,gradient=ctx.createRadialGradient(64,64,0,64,64,64);
    gradient.addColorStop(0,"#fff0cbcb");gradient.addColorStop(.35,"#ffd29b84");
    gradient.addColorStop(.78,"#e8aa4f21");gradient.addColorStop(1,"#d99c4200");
    ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);
    const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
    return texture;
  },[]);
  useLayoutEffect(()=>()=>lampGlow.dispose(),[lampGlow]);
  const lampPositions=useMemo(()=>{
    const result:{x:number;z:number;y:number;heading:number}[]=[];
    if(map==="city"){
      for(let road=cityGrid.west;road<=cityGrid.east;road++)for(let row=cityGrid.north;row<cityGrid.south;row++){
        const z=row*48+24;
        for(const side of [-1,1]){
          const x=road*48+side*9.5;
          if(tunnelClearance(map,x,z,1.2))result.push({x,z,y:groundHeight(map,x,z),heading:0});
        }
      }
      for(let row=cityGrid.north;row<=cityGrid.south;row++)for(let road=cityGrid.west;road<cityGrid.east;road++){
        const x=road*48+24,z=row*48+9.5;
        if(tunnelClearance(map,x,z,1.2))result.push({x,z,y:groundHeight(map,x,z),heading:Math.PI/2});
      }
    }else for(let z=-168;z<=168;z+=24)for(const side of [-1,1]){
      const x=side*(map==="highway"?10.4:countryHalf+1.5);
      if(tunnelClearance(map,x,z,1.4))result.push({x,z,y:0,heading:0});
    }
    return result;
  },[map]);
  const lightUpdate=useRef(-1);
  const wet = useMemo(() => ({ value: 0 }), []);
  const rearLights = useMemo(roadVehicle, []);
  const roadTime = useMemo(() => ({ value: 0 }), []);
  const reflection = useMemo(createRoadReflection, []);
  const reflectionView = useRef({ mode: "", resume: 0 });
  useLayoutEffect(() => reflection.dispose, [reflection]);
  const finish = useMemo(() => roadFinish(roadTime, wet, reflection, rearLights), [roadTime, wet, reflection, rearLights]);
  const links = useMemo(() => parkLinks.map(link => ({
    name: link.name,
    asphalt: linkRibbon(link, [-3.25, 3.25]),
    stripes: [[-2.94, -2.84], [-0.045, 0.045], [2.84, 2.94]].map(
      ([a, b]) => linkRibbon(link, [a, b], true),
    ),
  })), []);
  useLayoutEffect(() => () => {
    for (const link of links) {
      link.asphalt.dispose();
      link.stripes.forEach(geometry => geometry.dispose());
    }
  }, [links]);
  useFrame(({ clock, gl, scene, camera }) => {
    const car = sim.current, c = controls.current;
    rearLights.update(car,c);
    wet.value = car.wetness;
    roadTime.value = clock.elapsedTime;
    const { mode, renderFps } = controls.current;
    if (reflectionView.current.mode !== mode) {
      reflectionView.current.mode = mode;
      reflectionView.current.resume = clock.elapsedTime + 0.85;
      reflection.enabled.value = 0;
    }
    if (clock.elapsedTime >= reflectionView.current.resume && (renderFps ?? 60) >= 35)
      reflection.update(gl, scene, camera, sim.current, clock.elapsedTime);
    else reflection.enabled.value = 0;
    if(clock.elapsedTime-lightUpdate.current>.18||lightUpdate.current<0){
      lightUpdate.current=clock.elapsedTime;
      const {x,z}=car,nightLevel=c.time==="night"?1:c.time==="evening"?.42:0;
      if(poolMaterial.current)poolMaterial.current.opacity=nightLevel*.16;
      const nearby=lampPositions.map(p=>({p,d:(p.x-x)**2+(p.z-z)**2})).sort((a,b)=>a.d-b.d).slice(0,4);
      lamps.current.forEach((lamp,i)=>{
        const candidate=nearby[i];
        if(!candidate){lamp.intensity=0;return}
        const {p,d}=candidate;
        lamp.position.set(p.x,p.y+5.85,p.z);
        lamp.intensity=nightLevel*1180*(1-T.MathUtils.smoothstep(Math.sqrt(d),27,65));
      });
    }
  });
  const occlusion = useRoadOcclusion(false);
  const roadMaps = useSurfaceMaps(
    "road",
    map === "city" ? 250 : map === "highway" ? 7.5 : 5.25,
    map === "city" ? roadLength / 2.4 : 166.7,
  );
  const asphalt = useMemo(() => asphaltTexture(), []);
  useLayoutEffect(
    () => () => {
      asphalt.dispose();
    },
    [asphalt],
  );
  const poles = useRef<T.InstancedMesh>(null),
    bulbs = useRef<T.InstancedMesh>(null);
  useLayoutEffect(() => {
    const o = new T.Object3D();
    lampPositions.forEach((p,i)=>{
      o.position.set(p.x,p.y+3,p.z);o.rotation.set(0,p.heading,0);
      o.updateMatrix();poles.current?.setMatrixAt(i,o.matrix);
      o.position.y+=3;o.updateMatrix();bulbs.current?.setMatrixAt(i,o.matrix);
      o.position.y=(map==="city"?elevation(p.z):0)+.042;
      o.rotation.set(-Math.PI/2-(map==="city"?Math.atan(slope(p.z)):0),0,0);
      o.scale.set(17,22,1);o.updateMatrix();pools.current?.setMatrixAt(i,o.matrix);o.scale.set(1,1,1);
    });
    if(poles.current)poles.current.count=lampPositions.length;
    if(bulbs.current)bulbs.current.count=lampPositions.length;
    if(pools.current)pools.current.count=lampPositions.length;
    for (const r of [poles, bulbs, pools])
      if (r.current) r.current.instanceMatrix.needsUpdate = true;
  }, [lampPositions]);
  const marks = useRef<T.InstancedMesh>(null);
  useLayoutEffect(() => {
    const o = new T.Object3D();
    let j = 0;
    for (let i = cityGrid.west; i <= cityGrid.east; i++) {
      for (let k = cityGrid.north * 6; k <= cityGrid.south * 6; k++) {
        if (Math.abs(k % 6) % 5 < 2) continue;
        const z = k * 8;
        o.position.set(i * 48, 0.032 + elevation(z), z);
        o.rotation.set(-Math.atan(slope(z)), 0, 0);
        o.updateMatrix();
        marks.current?.setMatrixAt(j++, o.matrix);
      }
    }
    for (let i = cityGrid.north; i <= cityGrid.south; i++) {
      for (let k = cityGrid.west * 6; k <= cityGrid.east * 6; k++) {
        if (Math.abs(k % 6) % 5 < 2) continue;
        const z = i * 48;
        o.position.set(k * 8, 0.026 + elevation(z), z);
        o.rotation.set(0, Math.PI / 2, 0);
        o.updateMatrix();
        marks.current?.setMatrixAt(j++, o.matrix);
      }
    }
    if (marks.current) marks.current.count = j;
    for (const r of [marks])
      if (r.current) r.current.instanceMatrix.needsUpdate = true;
  }, [map]);
  const roads = useMemo(() => {
    const g = new T.PlaneGeometry(roadWidth, roadLength, 1, roadLength);
    const vertices = g.attributes.position;
    const wear = new Float32Array(vertices.count * 3);
    const occlusionUV = new Float32Array(vertices.count * 2);
    const { minX, maxX, minZ, maxZ } = roadOcclusionArea;
    for (let j = 0; j < vertices.count; j++) {
      const z = roadCenterZ - vertices.getY(j);
      vertices.setZ(j, elevation(z));
      occlusionUV.set(
        [(vertices.getX(j) - minX) / (maxX - minX), (maxZ - z) / (maxZ - minZ)],
        j * 2,
      );
      const tint =
        3.24 + 0.10 * Math.sin(z * 0.052) + 0.08 * Math.cos(z * 0.171);
      wear.set([tint * 0.91, tint, tint * 1.06], j * 3);
    }
    g.setAttribute("uv1", new T.BufferAttribute(occlusionUV, 2));
    g.setAttribute("color", new T.BufferAttribute(wear, 3));
    g.computeVertexNormals();
    return g;
  }, []);
  useLayoutEffect(() => () => roads.dispose(), [roads]);
  return (
    <>
      {map === "city" && (
        <mesh
          position={[0, 0, roadCenterZ]}
          geometry={roads}
          rotation={[-Math.PI / 2, 0, 0]}
          receiveShadow
        >
          <meshStandardMaterial
            map={roadMaps?.color ?? asphalt}
            roughness={0.79}
            aoMap={occlusion}
            aoMapIntensity={0.91}
            normalMap={roadMaps?.normal}
            normalScale={[0.72, 0.72]}
            bumpMap={roadMaps ? null : asphalt}
            bumpScale={0.005}
            vertexColors={!!roadMaps}
            onBeforeCompile={finish}
          />
        </mesh>
      )}
      {map === "city" && (
        <>
          <District />
          <Town list={plots} controls={controls} />
          <Lookout />
          <RouteDetails dusk={night} />
          <TollywoodAssets />
          {links.map(link => (
            <group key={link.name}>
              <mesh geometry={link.asphalt} receiveShadow>
                <meshStandardMaterial color={roadMaps ? new T.Color(2.95, 3.24, 3.43) : "#a9aaa4"} map={roadMaps?.color ?? asphalt}
                  normalMap={roadMaps?.normal} normalScale={[0.72, 0.72]} roughness={0.79}
                  onBeforeCompile={finish}
                />
              </mesh>
              {link.stripes.map((geometry, i) => (
                <mesh key={i} geometry={geometry} receiveShadow>
                  <meshStandardMaterial color={i === 1 ? "#e4b959" : "#e5e4dc"} roughness={0.9} />
                </mesh>
              ))}
            </group>
          ))}
        </>
      )}
      {map === "city" &&
        buildings.map((b, i) => (
          <group key={i}>
            {i % 8 === 0 && (
              <SignLabel
                position={[
                  b.x,
                  elevation(b.z) + b.h * 0.7,
                  b.z + b.w / 2 + 0.16,
                ]}
                height={0.65}
                color={
                  i === 0 ? "#52efff" : i === 8 ? "#ff63d3" : "#e8d9bb"
                }
                glow={i === 0 || i === 8}
              >
                {`VIGNESH ${i % 3 === 0 ? "VILLAS" : "RESIDENCY"}`}
              </SignLabel>
            )}
          </group>
        ))}
      {map !== "city" && (
        <>
          <RoadsideGround />
          {map === "highway" && <HighwayScenery night={night} controls={controls}/>}
          <mesh
            position={[0, 0.021, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            receiveShadow
          >
            <planeGeometry args={[map === "highway" ? 18 : countryHalf * 2, 400]} />
            <meshStandardMaterial
              color={roadMaps ? new T.Color(2.95, 3.24, 3.43) : "#ffffff"}
              map={roadMaps?.color ?? asphalt}
              roughness={0.79}
              normalMap={roadMaps?.normal}
              normalScale={[0.72, 0.72]}
              bumpMap={roadMaps ? null : asphalt}
              bumpScale={0.005}
              onBeforeCompile={finish}
            />
          </mesh>
          {[-1, 1].map((side) => (
            <mesh
              key={side}
              position={[side * (map === "highway" ? 9 : countryHalf), 0.035, 0]}
            >
              <boxGeometry args={[0.15, 0.02, 400]} />
              <meshStandardMaterial color="#eee7ce" />
            </mesh>
          ))}
        </>
      )}
      <instancedMesh
        visible={map === "city"}
        ref={marks}
        args={[undefined, undefined, 1000]}
      >
        <boxGeometry args={[0.12, 0.012, 3]} />
        <meshStandardMaterial color="#e5e1c7" />
      </instancedMesh>
      <Landscape map={map} sim={sim} controls={controls} onScenery={onScenery} />
      <instancedMesh ref={poles} args={[undefined, undefined, 550]}>
        <cylinderGeometry args={[0.065, 0.11, 6, 8]} />
        <meshStandardMaterial color="#606970" />
      </instancedMesh>
      <instancedMesh ref={bulbs} args={[undefined, undefined, 550]}>
        <boxGeometry args={[0.65, 0.15, 0.3]} />
        <meshStandardMaterial
          color="#d5d9dc"
          emissive="#ffdfaa"
          emissiveIntensity={night ? 10 : 0}
        />
      </instancedMesh>
      <instancedMesh ref={pools} args={[undefined,undefined,550]} visible={night} renderOrder={2}>
        <planeGeometry/>
        <meshBasicMaterial ref={poolMaterial} map={lampGlow} transparent depthWrite={false} toneMapped={false}
          blending={T.AdditiveBlending} opacity={0}/>
      </instancedMesh>
      {Array.from({length:4},(_,i)=><pointLight key={i} ref={v=>{if(v)lamps.current[i]=v}} distance={48} decay={2} color="#ffe5bb" intensity={0}/>)}
    </>
  );
}

function RoadsideGround() {
  const scans = useScans(natureScans);
  const ground = useMemo(() => naturalGround("dry", scans), [scans]);
  useLayoutEffect(() => () => ground.dispose(), [ground]);
  return (
    <mesh position={[0, 0.015, 0]} rotation-x={-Math.PI / 2} material={ground} receiveShadow>
      <planeGeometry args={[1100, 1100]} />
    </mesh>
  );
}
