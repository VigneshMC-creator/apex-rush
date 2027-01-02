import {collide,overlap,Tumble,type Box} from "./Accident.ts";
import {laneHelp,type HelpLevel} from "./SteerHelp.ts";
import {airLoads} from "./Aerodynamics.ts";
import {fleetMass,fleetOf,isBike} from "./Fleet.ts";
import {cornering,gravity,handling,powerCurve,roadTexture,smooth,tyre,steeringLock,steeringRack,loadSensitivity,slipstream,impactSeverity} from "./Handling.ts";
import {tyreGrip,type TyreId} from "./WheelSets.ts";
import {inWild,nearestTrail,wildFeel,wildGround,wildDepth,wildNear,wildRadius,wildSolids} from "./WildMap.ts";
import {railwaySpec,railwayState,crossingGrade,railwayLandBlend} from "./Railway.ts";
import {fuelPumpAt,onGround,openVehicles,driveLimit,westLimit,laneOffset,nearestRoad,openGround,openSpawn,openSurface,openTraffic,openTrafficPose,openTrafficRoad,openTunnelBlend,railOffset,snapToRoad,solidsNear,terrainAt,treesIn,treeTile,trunkRadius,waterLevel,snowMask} from "./OpenWorldMap.ts";
import {lightFor,stopBack} from "./TrafficLights.ts";
export const cars = [
  "porsche",
  "bmw-e30",
  "amg",
  "bmw-x5m",
  "defender",
  "huracan",
  "audi-r8",
  "bmw-m2",
  "mercedes-e",
  "huracan-lp",
  "bmw-m4",
  "evo-ix",
  "raptor",
  "challenger",
  "mustang",
] as const;
export const MAX_SPEED_KMH = 250;
/** Road speed at which each gear reaches the shift point. */
export const shiftSpeeds = [0, 56, 96, 142, 190, 236, 285] as const;
export const shiftRpm = 7000;
/** Where each engine shifts under full power. The Porsche's flat six sings to nine. */
export const redline: Record<Car, number> = { porsche: 9000, "bmw-e30": 6800, amg: 7100, "bmw-x5m": 7000, defender: 6400, huracan: 8500, "audi-r8": 8500, "bmw-m2": 7200, "mercedes-e": 6300,
  "huracan-lp": 8500, "bmw-m4": 7200, "evo-ix": 7600, raptor: 6000, challenger: 6200, mustang: 7400 };
const maxMetersPerSecond = MAX_SPEED_KMH / 3.6;
export type Car = (typeof cars)[number];
/** Every car with a model of its own in public/garage. */
export type GarageCar = Exclude<Car, "porsche">;
export const vehicleSpecs = {
  porsche: {
    steer: 0.59,
    traction: 11.7,
    acceleration: 8.4,
    lateral: 9,
    wheelbase: 2.46,
    halfWidth: 0.94,
    halfLength: 2.25,
    front: 1.252,
    rear: -1.199,
    track: 0.781,
    radius: 0.345,
    height: 1.35,
  },
  "bmw-e30": {
    steer: 0.55,
    traction: 10.1,
    acceleration: 6.2,
    lateral: 7.7,
    wheelbase: 2.57,
    halfWidth: 0.86,
    halfLength: 2.16,
    front: 1.398,
    rear: -1.173,
    track: 0.73,
    radius: 0.28,
    height: 1.36,
  },
  "amg": {
    steer: 0.55,
    traction: 12.5,
    acceleration: 10.1,
    lateral: 9.5,
    wheelbase: 2.854,
    halfWidth: 1.0,
    halfLength: 2.35,
    front: 1.514,
    rear: -1.34,
    track: 0.81,
    radius: 0.33,
    height: 1.43,
  },
  "bmw-x5m": {
    steer: 0.55, traction: 11.8, acceleration: 9.4, lateral: 8.6, wheelbase: 2.966,
    halfWidth: 1.0, halfLength: 2.47, front: 1.572, rear: -1.394, track: 0.863, radius: 0.374, height: 1.77,
  },
  huracan: {
    steer: 0.57, traction: 13.2, acceleration: 11.2, lateral: 10.4, wheelbase: 2.65,
    halfWidth: 0.99, halfLength: 2.26, front: 1.18, rear: -1.472, track: 0.83, radius: 0.345, height: 1.12,
  },
  "audi-r8": {
    steer: 0.57, traction: 12.8, acceleration: 10.4, lateral: 9.8, wheelbase: 2.673,
    halfWidth: 0.96, halfLength: 2.21, front: 1.216, rear: -1.457, track: 0.802, radius: 0.323, height: 1.25,
  },
  "bmw-m2": {
    steer: 0.57, traction: 12.2, acceleration: 9.6, lateral: 9.3, wheelbase: 2.7,
    halfWidth: 0.93, halfLength: 2.23, front: 1.429, rear: -1.27, track: 0.779, radius: 0.337, height: 1.43,
  },
  "mercedes-e": {
    steer: 0.55, traction: 11.4, acceleration: 8.4, lateral: 8.4, wheelbase: 2.865,
    halfWidth: 0.93, halfLength: 2.43, front: 1.572, rear: -1.293, track: 0.802, radius: 0.329, height: 1.47,
  },
  "huracan-lp": {
    steer: 0.57, traction: 13, acceleration: 11, lateral: 10.2, wheelbase: 2.604,
    halfWidth: 0.96, halfLength: 2.23, front: 1.159, rear: -1.445, track: 0.823, radius: 0.331, height: 1.165,
  },
  "bmw-m4": {
    steer: 0.57, traction: 12.6, acceleration: 10, lateral: 9.8, wheelbase: 2.831,
    halfWidth: 1.0, halfLength: 2.43, front: 1.48, rear: -1.351, track: 0.815, radius: 0.336, height: 1.39,
  },
  "evo-ix": {
    steer: 0.57, traction: 12.2, acceleration: 9.4, lateral: 9.4, wheelbase: 2.628,
    halfWidth: 0.89, halfLength: 2.26, front: 1.327, rear: -1.301, track: 0.801, radius: 0.315, height: 1.45,
  },
  raptor: {
    steer: 0.56, traction: 10, acceleration: 7.4, lateral: 7, wheelbase: 3.69,
    halfWidth: 1.09, halfLength: 2.94, front: 2.031, rear: -1.661, track: 0.89, radius: 0.47, height: 1.99,
  },
  challenger: {
    steer: 0.54, traction: 11.4, acceleration: 9.6, lateral: 8.7, wheelbase: 2.95,
    halfWidth: 0.98, halfLength: 2.5, front: 1.5, rear: -1.45, track: 0.82, radius: 0.358, height: 1.42,
  },
  mustang: {
    steer: 0.54, traction: 12, acceleration: 9.6, lateral: 9.6, wheelbase: 2.768,
    halfWidth: 0.97, halfLength: 2.38, front: 1.449, rear: -1.319, track: 0.788, radius: 0.33, height: 1.2,
  },
  defender: {
    steer: 0.56, traction: 10.2, acceleration: 7, lateral: 7.2, wheelbase: 3.021,
    halfWidth: 1.0, halfLength: 2.5, front: 1.662, rear: -1.359, track: 0.84, radius: 0.41, height: 1.96,
  },
} as const;
/** Kerb weight in kilograms, for collisions. */
export const carMass: Record<Car, number> = { porsche: 1640, "bmw-e30": 1180, amg: 1730, "bmw-x5m": 2310, defender: 2240, huracan: 1420, "audi-r8": 1560, "bmw-m2": 1550, "mercedes-e": 1735,
  "huracan-lp": 1553, "bmw-m4": 1790, "evo-ix": 1410, raptor: 2560, challenger: 2020, mustang: 1450 };
/** Half the width of the country road, edge line to centre. */
export const countryHalf = 6.3;
export type RoadMap = "kaido" | "city" | "highway" | "country" | "valley" | "alpine" | "dunes" | "snow";
export const duneX=(z:number)=>115*(1-Math.cos(z/340))+19*(1-Math.cos(z/95));
const duneGrade=(z:number)=>34*(Math.cos(z/245)-1)+6*(1-Math.cos(z/98))+6*Math.sin(-z/450);
export const duneY=(z:number)=>crossingGrade("dunes",z,duneGrade);
export const snowLength=30000;
export const snowX=(z:number)=>90*(1-Math.cos(z/190))+38*(1-Math.cos(z/71))+120*(1-Math.cos(z/490));
const snowGrade=(z:number)=>.014*-z+32*(1-Math.cos(z/270))+9*(1-Math.cos(z/110))+4*Math.sin(-z/95);
export const snowY=(z:number)=>crossingGrade("snow",z,snowGrade);
export const snowWidth=(z:number)=>Math.hypot(1,(snowX(z+1)-snowX(z-1))*.5);
const snowOffset=(x:number,z:number)=>x-snowX(z);
export const duneWidth=(z:number)=>Math.hypot(1,(duneX(z+1)-duneX(z-1))*.5);
const duneOffset=(x:number,z:number)=>x-duneX(z);
export const desertStation={name:"Apex Oasis Fuel & Rest",z:-6000,start:-6080,end:-5920,parkingStart:-5988,parkingEnd:-5948};
export function desertStationExtent(z:number){
  const t=Math.max(0,Math.min(1,(z-desertStation.start)/27,(desertStation.end-z)/27));
  return 5.94+44*t*t*(3-2*t);
}
export const desertStationOffset=(x:number,z:number)=>(x-duneX(z))/duneWidth(z);
export function desertStationPoint(offset:number,z:number){
  return {x:duneX(z)+offset*duneWidth(z),z,y:duneY(z)};
}
export function desertStationNearby(x:number,z:number){
  return z>=desertStation.start-42&&z<=desertStation.end+42&&desertStationOffset(x,z)>-13;
}
export function desertStationPaved(x:number,z:number){
  const offset=desertStationOffset(x,z);
  return offset>=0&&offset<=desertStationExtent(z);
}
export function desertStationPump(x:number,z:number){
  const offset=desertStationOffset(x,z);
  return z>=-6038&&z<=-5990&&offset>=10&&offset<=30;
}
export function desertStationClear(x:number,z:number,radius=0){
  if(z+radius<desertStation.start||z-radius>desertStation.end)return true;
  return desertStationOffset(x,z)>desertStationExtent(z)+radius+2||desertStationOffset(x,z)<-radius;
}
export const desertStationSolids=[
  {offset:41,z:-6004,width:13,depth:31},
  ...[-6027,-6016,-6005].map(z=>({offset:21,z,width:1.15,depth:1.3})),
  ...[-6031,-6001].flatMap(z=>[14,28].map(offset=>({offset,z,width:.55,depth:.55}))),
  {offset:39,z:-5960,width:1.2,depth:1.2},
  {offset:9.5,z:-6068,width:.4,depth:.45},{offset:9.5,z:-5932,width:.4,depth:.45},
  {offset:19,z:-5950,width:.2,depth:.2},
  {offset:41,z:-6037,width:2.1,depth:.7},{offset:41,z:-5987,width:2.1,depth:.7}
];
export function crossesDunesFinish(previousZ:number,x:number,z:number,line:number){
 return previousZ>line&&z<=line&&Math.abs(x-duneX(z))<5.9*duneWidth(z);
}
export const passLength = 32000;
export function passX(z:number){
 return 74*(1-Math.cos(z/145))+16*(1-Math.cos(z/44))+5*(1-Math.cos(z/23))+115*(1-Math.cos(z/378));
}
// Integrate the grade once per metre. Long ridges alternate with shorter
// climbs and dips. Smooth saturation keeps every crest below a 19% grade.
const ridge=new Float64Array(passLength+1025);
for(let i=1;i<ridge.length;i++){
  const d=i-.5;
  const grade=.184*Math.tanh(.42+1.55*Math.cos(d/274)+1.25*Math.sin(d/114)+.94*Math.sin(d/49));
  ridge[i]=ridge[i-1]+grade;
}
export function passY(z:number){
  if(z>=0)return -z*ridge[1];
  const d=Math.min(-z,ridge.length-2),i=Math.floor(d);
  return ridge[i]+(ridge[i+1]-ridge[i])*(d-i);
}
export function scenicLength(map:RoadMap):number {
  return map==="snow"?snowLength:map==="dunes"?12000:map==="alpine"?passLength:0;
}
export function scenicCenter(map:RoadMap,z:number):number {
  return map==="snow"?snowX(z):map==="dunes"?duneX(z):passX(z);
}
export function scenicPath(map:RoadMap,start:{x:number;z:number},end:{x:number;z:number},range=Infinity){
  const length=scenicLength(map);
  if(!length)return [start,end];
  const targetZ=Math.max(-length,Math.min(0,end.z));
  const z0=Math.max(-length,Math.min(0,start.z));
  const direction=Math.sign(targetZ-z0);
  const z1=z0+direction*Math.min(Math.abs(targetZ-z0),range);
  const steps=Math.max(1,Math.min(320,Math.ceil(Math.abs(z1-z0)/5)));
  const points=[start,{x:scenicCenter(map,z0),z:z0}];
  for(let i=1;i<=steps;i++){
    const z=z0+(z1-z0)*i/steps;
    points.push({x:scenicCenter(map,z),z});
  }
  if(z1===targetZ)points.push({x:scenicCenter(map,targetZ),z:targetZ});
  return points;
}
export function passWidth(z:number){
 return Math.hypot(1,(passX(z+1)-passX(z-1))*.5);
}
// Conservatively test a scenic object's full footprint against both verges.
// The extra metre covers interpolation between one-metre samples.
export const scenicBankOffsets=[6,7,9,12,17,24,34,48,70,95,130,190,260,360,520];
export function scenicBankHeight(map:RoadMap,z:number,d:number){
  const {abs,sin,cos,max}=Math;
  if(map==="dunes"){
    const r=max(0,abs(d)-7);
    const apron=d>0&&z>=desertStation.start&&z<=desertStation.end?max(0,Math.min(1,(d-desertStationExtent(z)-14)/10)):1;
    const bank=duneY(z)-.08+apron*(r*(.105+.076*sin(d/19+z/55)+.055*cos(d/27-z/38))+
      max(0,r-115)*(.25+.11*sin(d/25+z/43)+.08*cos(z/12)));
    const blend=railwayLandBlend(map,z,d);return blend?bank*(1-blend)+(duneY(railwaySpec(map)!.z)-.08)*blend:bank;
  }
  if(map==="snow"){const bank=snowY(z)-.08+max(0,abs(d)-7)*(.37+.19*sin(z/58+d/47)+.17*cos(z/31-d/99))+
    max(0,abs(d)-56)*(.43+.14*cos(z/90+d/49));
    const blend=railwayLandBlend(map,z,d);return blend?bank*(1-blend)+(snowY(railwaySpec(map)!.z)-.08)*blend:bank;}
  return passY(z)-.08+max(0,abs(d)-7)*(.42+.24*sin(z/53+d/66)+.18*cos(z/16+d/92))+
    max(0,abs(d)-43)*(.32+.26*sin(z/122+d/18));
}
export function scenicGroundSurface(map:RoadMap,x:number,z:number){
  const center=map==="snow"?snowX:map==="dunes"?duneX:passX;
  const width=map==="snow"?snowWidth:map==="dunes"?duneWidth:passWidth;
  const road=map==="snow"?snowY:map==="dunes"?duneY:passY;
  const a=Math.floor(z/2)*2,b=a+2,v=(z-a)/2;
  const d=(x-(center(a)*(1-v)+center(b)*v))/(width(a)*(1-v)+width(b)*v);
  if(Math.abs(d)<=6)return road(a)*(1-v)+road(b)*v;
  const offsets=d<0?scenicBankOffsets.map(o=>-o).reverse():scenicBankOffsets;
  const found=offsets.findIndex(o=>o>=d);
  const k=found<0?offsets.length-2:Math.max(0,found-1);
  const lo=offsets[k],hi=offsets[k+1],u=Math.max(0,Math.min(1,(d-lo)/(hi-lo)));
  const y00=scenicBankHeight(map,a,lo),y01=scenicBankHeight(map,a,hi);
  const y10=scenicBankHeight(map,b,lo),y11=scenicBankHeight(map,b,hi);
  return v<=u?y00*(1-u)+y01*(u-v)+y11*v:y00*(1-v)+y10*(v-u)+y11*u;
}
export function passClear(x:number,z:number,r:number){
  for(let i=Math.floor(z-r);i<=Math.ceil(z+r);i++)
    if(Math.abs(x-passX(i))<6*passWidth(i)+r+1)return false;
  return true;
}
export function passOffset(x:number,z:number){return x-passX(z)}


// Distances run north from the south bend, then around both river crossings.
const radius = 220, run = 1600, arc = Math.PI * radius;
export const circuit = 2 * (run + arc);
function sweep(z: number) {
  const u = Math.max(0, Math.min(1, (Math.abs(z) - 210) / 590));
  return 44 * Math.sin(Math.PI * u) ** 2 * Math.sin(2 * Math.PI * u);
}
export function valleyHeight(z: number) {
  const u = Math.min(1, Math.max(0, (Math.abs(z) - 145) / 710));
  return (z < 0 ? 38 : 24) * (1 - Math.cos(Math.PI * u)) / 2;
}
export function valleyPoint(distance: number, offset = 0) {
  let d = ((distance % circuit) + circuit) % circuit;
  const southbound = d >= run + arc;
  if (southbound) d -= run + arc;
  const sign = southbound ? -1 : 1;
  if (d < run) {
    const z = sign * (800 - d);
    return {x: -radius + sign * (radius + sweep(z) + offset), z};
  }
  const a = (d - run) / radius;
  return {x: -radius + sign * (radius + offset) * Math.cos(a),
    z: -sign * (800 + (radius + offset) * Math.sin(a))};
}
export function valleyOffset(x:number,z:number) {
  const dz = Math.abs(z) - 800;
  return (dz > 0 ? Math.hypot(x + radius, dz) : Math.abs(x + radius) - sweep(z)) - radius;
}
const loopOffset=valleyOffset;
export type RoadTunnel={map:RoadMap;name:string;start:number;end:number;halfWidth:number};
export const roadTunnels:ReadonlyArray<RoadTunnel>=[
  {map:"city",name:"V City Underpass",start:106,end:133,halfWidth:9.1},
  {map:"country",name:"Pine Cut",start:-112,end:-54,halfWidth:7.1},
  {map:"highway",name:"East Link Tunnel",start:-105,end:-18,halfWidth:9.7},
  {map:"valley",name:"Ember Gorge",start:-475,end:-285,halfWidth:6.7},
  {map:"alpine",name:"Granite Pass",start:-425,end:-155,halfWidth:6.7},
  {map:"alpine",name:"High Ridge Tunnel",start:-10550,end:-10180,halfWidth:6.7},
  {map:"dunes",name:"Red Rock Tunnel",start:-385,end:-150,halfWidth:6.7},
  {map:"dunes",name:"Desert Cut",start:-7200,end:-6960,halfWidth:6.7},
  {map:"snow",name:"Glacier Gallery",start:-470,end:-220,halfWidth:6.7},
  {map:"snow",name:"Frost Summit Tunnel",start:-15450,end:-15150,halfWidth:6.7}
];
export const tunnelCeiling=7.5;
export function tunnelSection(tunnel:RoadTunnel,z:number){
  const map=tunnel.map;
  const x=scenicLength(map)?scenicCenter(map,z):map==="valley"?valleyPoint(800-z).x:0;
  const width=tunnel.halfWidth*(map==="alpine"?passWidth(z):map==="dunes"?duneWidth(z):map==="snow"?snowWidth(z):1);
  return {x,y:groundHeight(map,x,z),width};
}
export function tunnelAt(map:RoadMap,x:number,z:number){
  return roadTunnels.find(tunnel=>{
    if(tunnel.map!==map||z<tunnel.start||z>tunnel.end)return false;
    const section=tunnelSection(tunnel,z);
    return Math.abs(x-section.x)<section.width;
  });
}
export function tunnelClearance(map:RoadMap,x:number,z:number,radius:number){
  return !roadTunnels.some(tunnel=>{
    if(tunnel.map!==map||z+radius<tunnel.start||z-radius>tunnel.end)return false;
    const section=tunnelSection(tunnel,Math.max(tunnel.start,Math.min(tunnel.end,z)));
    return Math.abs(x-section.x)<section.width+radius;
  });
}
export function tunnelBlend(map:RoadMap,x:number,z:number){
  if(map==="kaido")return openTunnelBlend(x,z);
  const tunnel=tunnelAt(map,x,z);
  if(!tunnel)return 0;
  const fade=Math.min(1,(z-tunnel.start)/12,(tunnel.end-z)/12);
  return fade*fade*(3-2*fade);
}
export const valleyLoop = Array.from({length: 384}, (_,i)=>valleyPoint(i*circuit/384));
export const valleyStops = [
  {name:"Ember Bridge",x:0,z:0}, {name:"Summit Bend",x:-220,z:-1020},
  {name:"West Viaduct",x:-440,z:0}, {name:"Pine Ridge",x:-220,z:1020}
];
export function valleyRoute(start:{x:number;z:number},end:{x:number;z:number}) {
  const nearest=(p:typeof start)=>{
    let best=Infinity, index=0;
    valleyLoop.forEach((v,i)=>{
      const dist=(v.x-p.x)**2+(v.z-p.z)**2;
      if(dist<best){best=dist;index=i}
    });
    return index;
  };
  const n=valleyLoop.length, a=nearest(start), b=nearest(end);
  const dir=(b-a+n)%n <= n/2 ? 1 : -1;
  const path=[start];
  for(let i=a;i!==b;i=(i+dir+n)%n) path.push(valleyLoop[i]);
  path.push(end);
  return path;
}
export type Input = {
  /** Steering help, and whether an indicator says the driver means to leave the lane. */
  help?:HelpLevel;signal?:boolean;
  powered?: boolean;
  gas: number;
  turn: number;
  steeringSensitivity?:number;
  /** Set by a real wheel or stick, which needs no smoothing of its own. */
  direct?:boolean;
  drift: boolean;
  boost: boolean;
  /** Tyres fitted in the garage. */
  tyre?: TyreId;
  /** The driver changes gear with shiftGear(). */
  manual?: boolean;
};
export const cityGrid = {
  west: -6,
  east: 6,
  north: -4,
  south: 8,
  block: 48,
} as const;
export const cityBounds = {
  west: cityGrid.west * cityGrid.block,
  east: cityGrid.east * cityGrid.block,
  north: cityGrid.north * cityGrid.block,
  south: cityGrid.south * cityGrid.block,
};
export const cityJunctions = Array.from(
  { length: cityGrid.south - cityGrid.north + 1 },
  (_, row) =>
    Array.from({ length: cityGrid.east - cityGrid.west + 1 }, (_, col) => ({
      x: (cityGrid.west + col) * cityGrid.block,
      z: (cityGrid.north + row) * cityGrid.block,
    })),
).flat();
export const buildings = Array.from({ length: 64 }, (_, i) => ({
  x: ((i % 8) - 3.5) * 48,
  z: (Math.floor(i / 8) - 3.5) * 48,
  h: i % 3 === 0 ? 5 + (i % 2) * 2.5 : 8 + ((i * 7) % 19),
  w: 15 + (i % 3) * 2,
}));
// Keep the original 64 block IDs stable, then add the west, east and south districts.
for (let row = cityGrid.north; row < cityGrid.south; row++)
  for (let col = cityGrid.west; col < cityGrid.east; col++) {
    if (row < 4 && col >= -4 && col < 4) continue;
    const i = buildings.length;
    buildings.push({
      x: col * 48 + 24,
      z: row * 48 + 24,
      h:
        row >= 6
          ? 9 + ((col * col * 7 + row * 11 + i) % 30)
          : i % 3 === 0
            ? 6
            : 10 + ((i * 7) % 19),
      w: 15 + (i % 3) * 2,
    });
  }
const buildingsByCenter = new Map(
  buildings.map((block) => [block.x * 1024 + block.z, block]),
);
export const corridorBridgeCenter = -77;
const levels = [1, 5, 8, 4, 0, 0, 4, 8, 5, 1, 4, 7, 3];
export function elevation(z: number) {
  const cell = Math.max(
    0,
    Math.min(levels.length - 2, Math.floor(z / 48) - cityGrid.north),
  );
  const t = Math.min(
    1,
    Math.max(0, (z - (cell + cityGrid.north) * 48 - 9) / 30),
  );
  return levels[cell] + (levels[cell + 1] - levels[cell]) * t * t * (3 - 2 * t);
}
export function slope(z: number) {
  return (elevation(z + 1) - elevation(z - 1)) * 0.5;
}
export type WorldGate={
  id:string;map:RoadMap;pair:string;x:number;z:number;
  axis:"x"|"z";side:1|-1;width:number;outX:number;outZ:number;
};
export type GatewayEntry={map:RoadMap;x:number;z:number;yaw:number;speed:number};
function gate(id:string,map:RoadMap,pair:string,x:number,z:number,axis:"x"|"z",side:1|-1,width=12):WorldGate{
  const along=scenicLength(map)&&axis==="z"?(scenicCenter(map,z+1)-scenicCenter(map,z-1))*.5:0;
  const norm=Math.hypot(along,1);
  return {id,map,pair,x,z,axis,side,width,outX:axis==="x"?side:side*along/norm,outZ:axis==="z"?side/norm:0};
}
export const worldGates:WorldGate[]=[
  gate("city-n","city","alpine-s",0,cityBounds.north+4,"z",-1),
  gate("city-s","city","dunes-s",0,cityBounds.south-4,"z",1),
  gate("city-e","city","highway-n",cityBounds.east-4,0,"x",1),
  gate("city-w","city","country-n",cityBounds.west+4,0,"x",-1),
  gate("alpine-s","alpine","city-n",scenicCenter("alpine",28),28,"z",1),
  gate("alpine-n","alpine","snow-n",scenicCenter("alpine",-passLength),-passLength,"z",-1),
  gate("dunes-s","dunes","city-s",scenicCenter("dunes",28),28,"z",1),
  gate("dunes-n","dunes","snow-s",scenicCenter("dunes",-12000),-12000,"z",-1),
  gate("snow-s","snow","dunes-n",scenicCenter("snow",28),28,"z",1),
  gate("snow-n","snow","alpine-n",scenicCenter("snow",-snowLength),-snowLength,"z",-1),
  gate("highway-n","highway","city-e",0,-183,"z",-1,18),
  gate("highway-s","highway","valley-e",0,183,"z",1,18),
  gate("country-n","country","city-w",0,-183,"z",-1,12.6),
  gate("country-s","country","valley-w",0,183,"z",1,12.6),
  gate("valley-e","valley","highway-s",40,220,"x",1),
  gate("valley-w","valley","country-s",-480,-220,"x",-1),
];
export const gatePair=(g:WorldGate)=>worldGates.find(p=>p.id===g.pair)!;
export function gatewayAt(map:RoadMap,x:number,z:number):WorldGate|undefined{
  return worldGates.find(g=>{
    if(g.map!==map)return false;
    const along=g.axis==="x"?x-g.x:z-g.z;
    const across=g.axis==="x"?z-g.z:x-(scenicLength(map)?scenicCenter(map,z):g.x);
    return along*g.side>=0&&along*g.side<12&&Math.abs(across)<g.width/2;
  });
}
export function exitAt(map:RoadMap,x:number,z:number):RoadMap|undefined{
  const g=gatewayAt(map,x,z);return g?gatePair(g).map:undefined;
}
export function gatewayEntry(g:WorldGate,speed:number):GatewayEntry{
  const into=gatePair(g),yaw=Math.atan2(into.outX,into.outZ);
  const z=into.z-into.outZ*13-Math.sin(yaw)*2.25;
  const x=(scenicLength(into.map)?scenicCenter(into.map,z):into.x-into.outX*13)+Math.cos(yaw)*2.25;
  return {map:into.map,x,z,yaw,speed:Math.min(MAX_SPEED_KMH,Math.max(0,speed))};
}
export function worldRoute(from:RoadMap,to:RoadMap):WorldGate[]{
  const queue:[RoadMap,WorldGate[]][]=[[from,[]]],seen=new Set<RoadMap>([from]);
  while(queue.length){
    const [region,path]=queue.shift()!;
    if(region===to)return path;
    for(const g of worldGates){
      if(g.map!==region)continue;
      const next=gatePair(g).map;
      if(seen.has(next))continue;
      seen.add(next);queue.push([next,[...path,g]]);
    }
  }
  return [];
}
export function valleySpur(x:number,z:number,margin=0){
  return (x>=3-margin&&x<=46+margin&&Math.abs(z-220)<=5.8+margin)||
    (x<=-443+margin&&x>=-486-margin&&Math.abs(z+220)<=5.8+margin);
}
export const isPark = (b: { x: number; z: number }) =>
  (b.x === -24 && b.z === -24) ||
  (b.x === 72 && b.z === 72) ||
  (b.x === -168 && b.z === 120) ||
  (b.x === 72 && b.z === 360);
export const parking = buildings[35];
export const blockHalfWidth = 17;
export const sidewalkHeight = 0.16;
export const sidewalkStrips = 10;
export const sidewalkStripLength = (2 * blockHalfWidth) / sidewalkStrips;
export const porscheBodyOffset = { height: -0.56, length: -2.29 };
export const porscheAxles = [
  { x: -1.0382, y: 0.1889, width: 0.7784, radius: 0.3362, steering: true },
  { x: -3.4894, y: 0.1936, width: 0.7848, radius: 0.3535, steering: false },
];

export function sidewalkStrip(z: number, strip: number) {
  const start = z - blockHalfWidth + strip * sidewalkStripLength;
  return [elevation(start), elevation(start + sidewalkStripLength)] as const;
}

function cityBlock(x: number, z: number) {
  const col = Math.floor(x / 48);
  const row = Math.floor(z / 48);
  if (
    col < cityGrid.west ||
    col >= cityGrid.east ||
    row < cityGrid.north ||
    row >= cityGrid.south
  )
    return;
  const centerX = col * 48 + 24;
  const centerZ = row * 48 + 24;
  if (
    Math.abs(x - centerX) > blockHalfWidth ||
    Math.abs(z - centerZ) > blockHalfWidth
  )
    return;
  return { x: centerX, z: centerZ };
}

export const parkLinks = [
  { name: "Garden Bend", z: 72, swing: 8.5 },
  { name: "Skyline Drive", z: 360, swing: -10.5 },
] as const;
export function linkCenter(x: number, link: (typeof parkLinks)[number]) {
  return link.z + link.swing * Math.sin(((x - 48) / 48) * Math.PI * 2);
}
export function parkLinkAt(x: number, z: number, clearance = 0) {
  if (x < 48 || x > 96) return undefined;
  return parkLinks.find((link) => Math.abs(z - link.z) < 17 &&
    Math.abs(z - linkCenter(x, link)) < 3.25 + clearance);
}

export function roadSurface(map: RoadMap, x: number, z: number, at?: number) {
  if(map==="kaido")return inWild(x,z)?"grass":openSurface(x,z,at);
  if(map==="snow")return Math.abs(snowOffset(x,z))<5.5*snowWidth(z)?"asphalt":"grass";
  if(map==="dunes")return Math.abs(duneOffset(x,z))<5.5*duneWidth(z)||desertStationPaved(x,z)?"asphalt":"grass";
  if(map==="alpine")return Math.abs(passOffset(x,z))<5.5*passWidth(z)?"asphalt":"grass";
  if (map === "valley") return valleySpur(x,z)||Math.abs(valleyOffset(x,z)) < 5.5 ? "asphalt" : "grass";
  if (map !== "city")
    return Math.abs(x) <= (map === "highway" ? 9 : countryHalf) ? "asphalt" : "grass";
  const block = cityBlock(x, z);
  if (parkLinkAt(x, z)) return "asphalt";
  if (!block || (block.x === parking.x && block.z === parking.z))
    return "asphalt";
  return isPark(block) && Math.abs(x - block.x) > 1.5 ? "grass" : "concrete";
}

/** `at` is the height of whoever asks, so that a bridge overhead is not their ground. */
export function groundHeight(map: RoadMap, x: number, z: number, includeParkRoad = true, at?: number) {
  if(map==="kaido")return inWild(x,z)?wildGround(x,z):openGround(x,z,at);
  if(map==="snow")return snowY(z);
  if(map==="dunes")return duneY(z);
  if(map==="alpine")return passY(z);
  if (map === "valley") return valleyHeight(z);
  if (map !== "city")
    return roadSurface(map, x, z) === "asphalt" ? 0.021 : 0.015;
  const block = cityBlock(x, z);
  const overlay = includeParkRoad && parkLinkAt(x, z) ? 0.045 : 0;
  if (!block) return elevation(z) + overlay;
  if (block.x === parking.x && block.z === parking.z) {
    // The line and arrow paint are flat. The yellow rails and outer curbs
    // sit above the asphalt and carry the wheel if driven over.
    const dx = Math.abs(x - parking.x);
    const rail = Math.abs(z - 7.1) <= 0.15 && Math.abs(dx - 9.5) <= 7.5;
    return (
      elevation(z) + (rail || dx >= blockHalfWidth - 0.15 ? sidewalkHeight : 0)
    );
  }
  const fraction = (z - block.z + blockHalfWidth) / sidewalkStripLength;
  const strip = Math.min(sidewalkStrips - 1, Math.floor(fraction));
  const [low, high] = sidewalkStrip(block.z, strip);
  const extra = isPark(block) && Math.abs(x - block.x) <= 1.5 ? 0.0125 : 0;
  return low + (high - low) * (fraction - strip) + sidewalkHeight + extra + overlay;
}

export function benchParts(x: number, z: number, width = 1.7) {
  const footWidth = 0.1;
  const footDepth = 0.4;
  const supports = [-1, 1].map((side) => {
    const footX = x + side * (width / 2 - 0.2);
    const low = groundHeight("city", footX, z - footDepth / 2);
    const high = groundHeight("city", footX, z + footDepth / 2);
    return {
      x: footX,
      bottom: Math.min(low, high) - 0.015,
      top: Math.max(low, high),
    };
  });
  const seatBottom = Math.max(...supports.map((support) => support.top)) + 0.38;
  const seat = {
    x,
    y: seatBottom + 0.045,
    z,
    width,
    height: 0.09,
    depth: 0.48,
  };
  const back = {
    x,
    y: seatBottom + 0.255,
    z: z + 0.2,
    width,
    height: 0.34,
    depth: 0.08,
  };
  const feet = supports.map((support) => ({
    x: support.x,
    y: (seatBottom + support.bottom) / 2,
    z,
    width: footWidth,
    height: seatBottom - support.bottom,
    depth: footDepth,
  }));
  return { seat, back, feet };
}

export function tireContactHeight(
  map: RoadMap,
  x: number,
  z: number,
  yaw: number,
  at?: number,
) {
  // Sample across the loaded tread so the edge of a curb can support a tire.
  const dx = Math.cos(yaw) * 0.105;
  const dz = -Math.sin(yaw) * 0.105;
  return Math.max(
    groundHeight(map, x, z, true, at),
    groundHeight(map, x + dx, z + dz, true, at),
    groundHeight(map, x - dx, z - dz, true, at),
  );
}

export function chassisContact(
  map: RoadMap,
  x: number,
  z: number,
  yaw: number,
  car: Car,
  result: { height: number; pitch: number; roll: number },
  at?: number,
) {
  const [front, rear] = porscheAxles;
  const spec = vehicleSpecs[car];
  const frontZ =
    car === "porsche" ? porscheBodyOffset.length - front.x : -spec.front;
  const rearZ =
    car === "porsche" ? porscheBodyOffset.length - rear.x : -spec.rear;
  const frontWidth = car === "porsche" ? front.width : spec.track;
  const rearWidth = car === "porsche" ? rear.width : spec.track;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const fl = tireContactHeight(
    map,
    x + frontZ * sin - frontWidth * cos,
    z + frontZ * cos + frontWidth * sin,
    yaw,
    at,
  );
  const fr = tireContactHeight(
    map,
    x + frontZ * sin + frontWidth * cos,
    z + frontZ * cos - frontWidth * sin,
    yaw,
    at,
  );
  const rl = tireContactHeight(
    map,
    x + rearZ * sin - rearWidth * cos,
    z + rearZ * cos + rearWidth * sin,
    yaw,
    at,
  );
  const rr = tireContactHeight(
    map,
    x + rearZ * sin + rearWidth * cos,
    z + rearZ * cos - rearWidth * sin,
    yaw,
    at,
  );
  const frontHeight = (fl + fr) / 2;
  const rearHeight = (rl + rr) / 2;
  const forwardSlope = (frontHeight - rearHeight) / (rearZ - frontZ);
  result.pitch = Math.atan(forwardSlope);
  result.roll = Math.atan((fr + rr - fl - rl) / (2 * (frontWidth + rearWidth)));
  result.height = Math.max(
    groundHeight(map, x, z, true, at) - 0.045,
    frontHeight + frontZ * forwardSlope,
  );
}

export const parked = [
  [-33, 29],
  [-30, 29],
  [-18, 29],
  [-15, 29],
  [-33, 14],
  [-15, 14],
];
const parkedEnd=16+parked.length;
export const vehicles=openVehicles;
export const trafficCount=(map:RoadMap)=>map==="kaido"?openVehicles:map==="city"?parkedEnd+16:(map==="alpine"||map==="snow")?96:map==="dunes"?64:map==="valley"?24:12;
const parkedTraffic=(map:RoadMap,i:number)=>map==="city"&&i>=16&&i<parkedEnd||map==="kaido"&&i>=openTraffic;
const steeringRatio = 5;
const sceneryCell = 12;
export type SceneryCollider = { x: number; z: number; halfX: number; halfZ: number };
const sceneryKey = (x: number, z: number) => x * 4096 + z;

export function indexScenery(colliders: SceneryCollider[]) {
  const cells = new Map<number, SceneryCollider[]>();
  for (const prop of colliders) {
    const cell = sceneryKey(Math.floor(prop.x / sceneryCell), Math.floor(prop.z / sceneryCell));
    const entries = cells.get(cell);
    if (entries) entries.push(prop);
    else cells.set(cell, [prop]);
  }
  return cells;
}

export function frontWheelAngle(steer: number, wheelbase: number, offset: number) {
  const tangent = Math.tan(steer);
  return Math.atan2(wheelbase * tangent, wheelbase + offset * tangent);
}

/** One pushed-in area, in car space. nx,nz points from the car to the obstacle. */
export type Dent={x:number;z:number;nx:number;nz:number;depth:number};
/** A vehicle knocked off its route. It slides, spins and stays where it stops. */
export type Wreck={x:number;z:number;yaw:number;vx:number;vz:number;spin:number;px:number;pz:number;pyaw:number;age:number;force:number;side:number;
  /** Rolling over, for anything on four wheels that was hit hard, and where its body is pushed in. */
  tumble?:Tumble;dentX?:number;dentZ?:number;dent?:number};
const wreckBody=(k:ReturnType<typeof fleetOf>)=>({half:k.halfWidth,tall:k.height,mass:fleetMass(k)});
const roadAhead={pace:1,turn:0,top:1,crossing:-1,line:0,entry:0,through:0};
export class Drive {
  /** Share of the drag saved in the wake of a vehicle ahead, 0 to .42. */
  draft=0;
  private findDraft(spec:(typeof vehicleSpecs)[Car]){
    if(this.speed<55||this.closedCourse)return 0;
    const s=Math.sin(this.yaw),c=Math.cos(this.yaw);let best=0;
    for(let i=0;i<trafficCount(this.map);i++){
      const t=this.traffic[i],dx=t.x-this.x,dz=t.z-this.z;if(Math.abs(dx)>55||Math.abs(dz)>55||this.map==="kaido"&&Math.abs(t.y-this.rideHeight)>3.5)continue;
      const ahead=-(dx*s+dz*c);if(ahead<=0||Math.cos(t.yaw-this.yaw-Math.PI)<.9)continue;
      const other=fleetOf(this.map,i);best=Math.max(best,slipstream(ahead-spec.halfLength-other.halfLength,dx*c-dz*s,other.halfWidth*2*other.height));
    }
    return best;
  }
  /** Traffic the player has hit, by vehicle number. */
  wrecks=new Map<number,Wreck>();
  dents:Dent[]=[];
  dentSerial=0;
  /** Seconds of lost grip and control after a hard knock. */
  stun=0;
  private pitchRate=0;private rollRate=0;private shiftTime=0;private dentCar:Car="porsche";
  private addDent(hitX:number,hitZ:number,severity:number){
    const spec=vehicleSpecs[this.dentCar],limit=(v:number)=>Math.max(-1,Math.min(1,v)),x=spec.halfWidth*limit(hitX*2.4),z=spec.halfLength*limit(hitZ*2.4);
    const depth=.05+severity*.36,near=this.dents.find(d=>Math.hypot(d.x-x,d.z-z)<.55);
    if(near)near.depth=Math.min(.46,near.depth+depth*.6);
    else{this.dents.push({x,z,nx:hitX,nz:hitZ,depth:Math.min(.46,depth)});if(this.dents.length>7)this.dents.shift()}
    this.dentSerial++;
  }
  previousX = 0;
  previousZ = 0;
  previousYaw = 0;
  previousPitch = 0;
  previousRoll = 0;
  trafficTime = 0;
  railwayTime=Date.now()/1000;
  impact = 0;
  scratches=[0,0,0,0];
  collisionSerial=0;
  collisionSound=0;
  collisionScrape=false;
  private lastCollision=-Infinity;
  crashed = false;
  closedCourse=false;
  windX=0;windZ=0;storm=0;
  remoteObstacle?:{x:number;z:number;yaw:number;car:Car};
  friendContact?:{x:number;z:number;yaw:number;car:Car;side:1|-1;speed?:number;gear?:number};
  trafficSync?:{map:RoadMap;phases:number[]};
  private appliedTraffic?:{map:RoadMap;phases:number[]};
  private followTraffic(dt:number){
    const snapshot=this.trafficSync;
    if(!snapshot||snapshot.map!==this.map)return false;
    const first=this.appliedTraffic?.map!==snapshot.map;
    const changed=this.appliedTraffic!==snapshot;
    this.appliedTraffic=snapshot;
    for(let i=0;i<trafficCount(this.map);i++){
      const t=this.traffic[i],phase=snapshot.phases[i*2],rate=snapshot.phases[i*2+1];
      if(this.wrecks.has(i)){this.slideWreck(i,dt);continue}
      if(!Number.isFinite(phase)||!Number.isFinite(rate))continue;
      if(changed){
        const error=phase-t.time;
        t.time=first||Math.abs(error)>.6?phase:t.time+error*.55;
      }
      t.previous=t.time;t.time+=dt*rate;
      trafficPose(this.map,i,t.time,t);t.vx*=rate;t.vz*=rate;t.rate=rate;
    }
    return true;
  }
  private trafficBeat = 0;
  private helpBeat=0;private helpGoal=0;
  /** What the steering help adds at the front wheels just now, in radians. */
  helpAngle=0;
  /** Who is on each crossing, or has been waved through to it. */
  private crossings=new Map<number,Map<number,{entry:number;through:number;seen:number}>>();
  /** Who has waited longest at each crossing, and since when. */
  private queued=new Map<number,{i:number;since:number;seen:number}>();
  /** Crossings are taken in turn. Returns the free road up to the stop line, or no limit for whoever may go. */
  private takeTurn(i:number,speed:number,half:number,clear:number){
    const {crossing,line,entry,through}=roadAhead,now=this.trafficTime,front=line-half;
    let on=this.crossings.get(crossing);if(!on)this.crossings.set(crossing,on=new Map());
    for(const [j,v] of on)if(now-v.seen>1.1)on.delete(j);
    let mine=on.get(i);
    // Whoever was waved through but got held up in front of the line gives the turn back.
    if(mine&&front>.5&&speed<1&&clear<front+1){on.delete(i);mine=undefined}
    // Once over the line there is no going back. The tail has to be clear as well.
    // A red light comes before every other rule. On yellow those go on who could not stop in comfort any more.
    const light=lightFor(crossing,now,entry),toLine=light?front-stopBack(crossing,entry):0;
    if(light&&light!=="green"&&toLine>.1&&!(light==="amber"&&toLine<speed*speed/6.4)){if(mine)on.delete(i);return toLine>speed*speed/5.2+9?Infinity:Math.max(0,toLine-.6)}
    if(line<=0||mine){if(mine)mine.seen=now;else on.set(i,{entry,through,seen:now});return Infinity}
    if(front>speed*speed/5.2+9)return Infinity;
    // Only the first in the row asks. The others follow, and hold nothing up.
    if(clear<front)return Infinity;
    const first=this.queued.get(crossing);if(first&&(now-first.seen>.6||on.has(first.i)))this.queued.delete(crossing);
    const waiting=this.queued.get(crossing);
    // Nobody drives onto a crossing that is blocked on the far side.
    let free=!(waiting&&waiting.i!==i&&now-waiting.since>3.5)&&clear>front+24;
    for(const v of on.values()){
      const same=Math.cos(v.entry-entry)>.9&&Math.abs(v.through-through)<.35,facing=Math.cos(v.entry-entry)<-.9&&Math.abs(v.through)<.35&&Math.abs(through)<.35;if(!same&&!facing)free=false;
    }
    if(free){on.set(i,{entry,through,seen:now});return Infinity}
    if(!waiting&&speed<1.5&&front<9)this.queued.set(crossing,{i,since:now,seen:now});else if(waiting?.i===i)waiting.seen=now;
    return Math.max(0,front-1.6);
  }
  private advanceTraffic(dt: number, spec: (typeof vehicleSpecs)[Car]) {
    if(this.followTraffic(dt))return;
    const count = trafficCount(this.map);
    this.trafficBeat++;
    const rail=railwayState(this.map,this.railwayTime);
    for (let i = 0; i < count; i++) {
      const t = this.traffic[i];
      if (this.wrecks.has(i)) { this.slideWreck(i, dt); continue; }
      // Far from the player a vehicle keeps its pace and looks around it a few
      // times a second. Nobody can tell, and it saves most of the work.
      if (this.map === "kaido" && this.trafficTime > .5) {
        const apart = Math.abs(t.x - this.x) + Math.abs(t.z - this.z), every = apart > 260 ? 12 : apart > 75 ? 4 : 1;
        if (i >= openTraffic && every > 1) continue;
        if ((this.trafficBeat + i) % every) { t.previous = t.time; t.time += dt * t.rate; continue; }
      }
      trafficPose(this.map, i, t.time, t);
      if (parkedTraffic(this.map,i)) { t.rate = 1; continue; }
      if (this.map === "kaido" && this.trafficTime < .02) { openTrafficRoad(i, t.time, roadAhead); t.rate = roadAhead.pace * .95; }
      const forwardX = Math.sin(t.yaw), forwardZ = Math.cos(t.yaw);
      const apart = this.map === "kaido" && Math.abs(t.y - this.rideHeight) > 3.5 ? 1e6 : 0;
      const dx = this.x - t.x + apart, dz = this.z - t.z + apart;
      const ahead = dx * forwardX + dz * forwardZ;
      const across = Math.abs(dx * forwardZ - dz * forwardX);
      const cos = Math.abs(Math.cos(t.yaw - this.yaw));
      const sin = Math.abs(Math.sin(t.yaw - this.yaw));
      const width = spec.halfWidth * cos + spec.halfLength * sin;
      const length = spec.halfLength * cos + spec.halfWidth * sin;
      // Vehicles far away only get a look in now and then, and must not miss it.
      const updateGap=this.map==="kaido"&&Math.abs(t.x-this.x)+Math.abs(t.z-this.z)>75||Math.floor(this.trafficTime*15)!==Math.floor((this.trafficTime-dt)*15)||this.trafficTime<dt*2;
      const own = fleetOf(this.map, i);
      let gap = ahead >= 0 && across < width + own.halfWidth + .25 ? ahead - length - own.halfLength - (this.map==="kaido"?10:1.35) : Infinity;
      // Start with clear space behind the car, where the chase camera sits.
      if(this.map==="kaido"&&this.trafficTime<.02&&gap<2)t.time-=(4-gap)/Math.max(4,Math.hypot(t.vx,t.vz));

      if(rail?.closed&&Math.abs(rail.z-t.z)>=9){const ahead=(rail.z-t.z)*forwardZ;if(ahead>0)gap=Math.min(gap,Math.max(0,ahead-12))}
      const remote=this.remoteObstacle;
      if(remote){
        const otherSpec=vehicleSpecs[remote.car],x=remote.x-t.x,z=remote.z-t.z;
        const a=x*forwardX+z*forwardZ,b=Math.abs(x*forwardZ-z*forwardX);
        const ca=Math.abs(Math.cos(t.yaw-remote.yaw)),sa=Math.abs(Math.sin(t.yaw-remote.yaw));
        const w=otherSpec.halfWidth*ca+otherSpec.halfLength*sa;
        const l=otherSpec.halfLength*ca+otherSpec.halfWidth*sa;
        if(a>=0&&b<w+own.halfWidth+.25)gap=Math.min(gap,a-l-own.halfLength-1.35);
      }
      // A following driver must also yield to a queue behind the player.
      const open=this.map==="kaido";if(open)openTrafficRoad(i,t.time,roadAhead);
      // Where two ways cross, one lets the other go first: whoever turns waits for whoever does not.
      const giveWay=(x:number,z:number,vx:number,vz:number,room:number,mine:boolean)=>{
        const pace=Math.max(4,roadAhead.top*Math.max(t.rate,.25)),ux=vx-forwardX*pace,uz=vz-forwardZ*pace,uu=ux*ux+uz*uz;if(uu<1)return;
        const when=-(x*ux+z*uz)/uu;if(when<0||when>3.4)return;
        if(Math.hypot(x+ux*when,z+uz*when)<room&&!mine)gap=Math.min(gap,Math.max(0,pace*when-own.halfLength-3.2));
      };
      if(open&&apart===0&&this.speed>2&&Math.hypot(dx,dz)<48&&cos<.82)giveWay(dx,dz,this.vx,this.vz,own.halfWidth+spec.halfLength*.6+1,false);
      t.turn=open?roadAhead.turn:0;
      const look=open?Math.max(40,16+t.rate*roadAhead.top*3):40;
      if(updateGap)for (let j = 0; j < count; j++) {
        const other = this.traffic[j];
        if (j === i || Math.abs(other.x-t.x)>look || Math.abs(other.z-t.z)>look || Math.abs(other.y-t.y)>3.5 || !this.wrecks.has(j) && Math.abs(Math.sin((t.yaw-other.yaw)/2))>.3) continue;
        const x = other.x - t.x, z = other.z - t.z;
        const distance = x * forwardX + z * forwardZ;
        if (distance > 0 && Math.abs(x * forwardZ - z * forwardX) < 1.9)
          gap = Math.min(gap, distance - own.halfLength - fleetOf(this.map, j).halfLength - 1.6);
      }
      // Looked at last, as it matters who else is in front.
      if(open&&roadAhead.crossing>=0)gap=Math.min(gap,this.takeTurn(i,t.rate*roadAhead.top,own.halfLength,updateGap?gap:t.room));
      if(updateGap)t.queueScale=Math.min(1, Math.max(0, gap / Math.max(8,Math.hypot(t.vx,t.vz)*.9)));
      const scale=Math.min(t.queueScale,Math.min(1,Math.max(0,gap/Math.max(8,Math.hypot(t.vx,t.vz)*.9))));
      t.previous = t.time;
      // At a stop line hold for the next global green after yielding.
      const phase = i % 2 ? 8 : 0;
      const waiting = this.map === "city" && (t.time + phase) % 16 >= 7;
      if (waiting) {
        const signal = (this.trafficTime + phase) % 16;
        if (signal < dt && scale > 0) {
          t.time += 16 - (t.time + phase) % 16;
          t.previous = t.time;
        }
      } else if(open) {
        // Feet on real pedals: speed builds and falls over seconds, and only an emergency brakes hard.
        const apart_=Math.abs(t.x-this.x)+Math.abs(t.z-this.z),step=apart_>260?dt*12:apart_>75?dt*4:dt,heavy=own.height>2.5,top=roadAhead.top,now=t.rate*top,room=updateGap?(t.room=gap):Math.min(gap,t.room-=now*step*.5);
        const want=Math.min(roadAhead.pace*(heavy?.9:.94+.06*((i*7)%11)/10)*(1-.14*this.wetness)*top,room>200?99:Math.min(Math.sqrt(Math.max(0,room)*5),Math.max(0,room)/.85));
        const hard=room<now*now/9;t.rate=(want>now?Math.min(want,now+(heavy?1:1.8)*step):Math.max(want,now-(hard?8.5:3)*step))/top;
        t.held=t.rate*top<.4?t.held+dt:0;t.time+=dt*t.rate;
      } else {
        t.time += dt * scale;
      }
      trafficPose(this.map, i, t.time, t);
      if(open){t.vx*=t.rate;t.vz*=t.rate;continue}
      t.rate=Math.max(0,Math.min(1,(t.time-t.previous)/dt));
      t.vx *= scale;
      t.vz *= scale;
    }
  }
  /** A blow bends the body where it lands, and a hard one may turn the vehicle over. */
  private jolt(w: Wreck, kind: ReturnType<typeof fleetOf>, dx: number, dz: number, atX: number, atZ: number) {
    const s = Math.sin(w.yaw), c = Math.cos(w.yaw), side = dx * c - dz * s, ahead = dx * s + dz * c, hard = Math.hypot(dx, dz);
    if (hard > 1.5) { const depth = Math.min(.55, hard * .035); if (depth > (w.dent ?? 0)) { w.dent = depth; w.dentX = atX * c - atZ * s; w.dentZ = atX * s + atZ * c; } }
    if (!isBike(kind) && hard > 4) (w.tumble ??= new Tumble()).hit(wreckBody(kind), side, ahead);
  }
  private boxOf(i: number): Box & { i: number } {
    const t = this.traffic[i], w = this.wrecks.get(i), k = fleetOf(this.map, i);
    return { i, x: w?.x ?? t.x, z: w?.z ?? t.z, yaw: w?.yaw ?? t.yaw, vx: w?.vx ?? t.vx, vz: w?.vz ?? t.vz, spin: w?.spin ?? 0, halfWidth: k.halfWidth, halfLength: k.halfLength, mass: fleetMass(k) };
  }
  /** A moving wreck runs into whatever stands in its way: houses, posts and other vehicles, which become wrecks too. */
  private runInto(i: number, w: Wreck, kind: ReturnType<typeof fleetOf>) {
    const y = this.traffic[i].y, me = this.boxOf(i);
    const take = (b: Box & { i: number }, was: { x: number; z: number }, x: number, z: number) => {
      const t = this.traffic[b.i], k = fleetOf(this.map, b.i), old = this.wrecks.get(b.i), into = Math.hypot(b.vx - was.x, b.vz - was.z);
      const o = old ?? { x: b.x, z: b.z, yaw: b.yaw, vx: 0, vz: 0, spin: 0, px: b.x, pz: b.z, pyaw: b.yaw, age: 0, force: 0, side: 0 };
      o.vx = b.vx; o.vz = b.vz; o.spin = Math.max(-5, Math.min(5, b.spin)); o.force = Math.max(o.force, Math.min(1, into / 18)); if (into > 2) o.age = 0;
      if (isBike(k) && !o.side) o.side = into > 1 ? Math.sign(b.spin) || 1 : 0; this.jolt(o, k, b.vx - was.x, b.vz - was.z, x - b.x, z - b.z); this.wrecks.set(b.i, o); t.vx = o.vx; t.vz = o.vz;
    };
    if (this.map === "kaido") for (const q of solidsNear(w.x, w.z)) {
      if (Math.abs(q.x - w.x) > q.halfX + 8 || Math.abs(q.z - w.z) > q.halfZ + 8 || y > 30 && Math.abs(y - openGround(w.x, w.z)) > 3) continue;
      const wall: Box = { x: q.x, z: q.z, yaw: 0, vx: 0, vz: 0, spin: 0, halfWidth: q.halfX, halfLength: q.halfZ, mass: 1e9 }, hit = overlap(me, wall); if (!hit) continue;
      w.x += hit.nx * hit.deep; w.z += hit.nz * hit.deep; me.x = w.x; me.z = w.z; const was = { x: me.vx, z: me.vz };
      if (collide(me, wall, hit.nx, hit.nz) > .4) { w.vx = me.vx; w.vz = me.vz; w.spin = Math.max(-5, Math.min(5, me.spin)); this.jolt(w, kind, me.vx - was.x, me.vz - was.z, -hit.nx * kind.halfLength, -hit.nz * kind.halfLength); }
    }
    for (let j = 0; j < trafficCount(this.map); j++) {
      const t = this.traffic[j]; if (j === i || Math.abs(t.x - w.x) > 14 || Math.abs(t.z - w.z) > 14 || Math.abs(t.y - y) > 3) continue;
      const other = this.boxOf(j), hit = overlap(me, other); if (!hit) continue;
      const share = other.mass / (me.mass + other.mass); w.x += hit.nx * hit.deep * share; w.z += hit.nz * hit.deep * share; me.x = w.x; me.z = w.z;
      const wasA = { x: me.vx, z: me.vz }, wasB = { x: other.vx, z: other.vz }; if (collide(me, other, hit.nx, hit.nz) < .6) continue;
      other.x -= hit.nx * hit.deep * (1 - share); other.z -= hit.nz * hit.deep * (1 - share); const x = (me.x + other.x) / 2, z = (me.z + other.z) / 2;
      take(me, wasA, x, z); take(other, wasB, x, z);
    }
  }
  /** Tyres drag a wreck to rest. It is cleared once the player is well away. */
  private slideWreck(i: number, dt: number) {
    const w = this.wrecks.get(i)!, t = this.traffic[i], kind = fleetOf(this.map, i);
    w.px = w.x; w.pz = w.z; w.pyaw = w.yaw; w.age += dt;
    const speed = Math.hypot(w.vx, w.vz), s = Math.sin(w.yaw), c = Math.cos(w.yaw), tumble = w.tumble;
    if (tumble?.busy) tumble.step(wreckBody(kind), dt);
    if (speed > .02 || Math.abs(w.spin) > .02) {
      // Locked wheels scrub hard sideways and roll a little more freely ahead.
      const across = Math.abs(w.vx * c - w.vz * s) / Math.max(speed, .01);
      // On its side or roof there is only bare steel on the road, and in the air nothing at all.
      const hold = tumble && tumble.lift > .03 ? .2 : tumble?.over ? 4.3 : 5.6 + 2 * across;
      const keep = Math.max(0, 1 - hold * (1 - .3 * this.wetness) * dt / Math.max(speed, .01));
      w.vx *= keep; w.vz *= keep;
      w.spin -= Math.sign(w.spin) * Math.min(Math.abs(w.spin), (1.5 + Math.abs(w.spin) * 1.1) * dt);
      w.x += w.vx * dt; w.z += w.vz * dt; w.yaw += w.spin * dt;
      this.keepWreckOnRoad(w, kind.halfWidth, i);
      if (speed > .6) this.runInto(i, w, kind);
    } else { w.vx = w.vz = w.spin = 0; }
    t.previous = t.time; t.rate = 0; t.queueScale = 0;
    t.x = w.x; t.z = w.z; t.yaw = w.yaw; t.vx = w.vx; t.vz = w.vz;
    const away = Math.hypot(this.x - w.x, this.z - w.z);
    if (w.age > 6 && away > 170 || w.age > 45 && away > 70) this.wrecks.delete(i);
  }
  private keepWreckOnRoad(w: Wreck, halfWidth: number, i: number) {
    const bounce = (nx: number, nz: number) => { const into = w.vx * nx + w.vz * nz; if (into > 0) { w.vx -= nx * into * 1.25; w.vz -= nz * into * 1.25; w.spin *= .6; } };
    if (this.map === "kaido") {
      const hit = nearestRoad(w.x, w.z, this.traffic[i].y);
      if (!hit || !hit.road.rail[hit.index] || hit.distance < .01) return;
      const over = hit.distance + halfWidth - (hit.road.half + railOffset);
      if (over > 0 && over < 2.5) { const nx = (w.x - hit.x) / hit.distance, nz = (w.z - hit.z) / hit.distance; w.x -= nx * over; w.z -= nz * over; bounce(nx, nz); }
    } else if (scenicLength(this.map)) {
      const wide = (this.map === "snow" ? snowWidth : this.map === "dunes" ? duneWidth : passWidth)(w.z), off = w.x - scenicCenter(this.map, w.z), limit = 5.9 * wide - halfWidth;
      if (Math.abs(off) > limit) { w.x -= off - Math.sign(off) * limit; bounce(Math.sign(off), 0); }
    } else if (this.map === "valley") {
      const off = valleyOffset(w.x, w.z), limit = 5.9 - halfWidth;
      if (Math.abs(off) > limit) { const nx = (valleyOffset(w.x + .1, w.z) - off) * 10, nz = (valleyOffset(w.x, w.z + .1) - off) * 10, over = off - Math.sign(off) * limit; w.x -= nx * over; w.z -= nz * over; bounce(nx * Math.sign(off), nz * Math.sign(off)); }
    }
  }
  /** Shares momentum between the player and one traffic vehicle by weight. */
  private crashInto(i: number, car: Car, nx: number, nz: number) {
    const t = this.traffic[i], kind = fleetOf(this.map, i), own = vehicleSpecs[car], m1 = carMass[car], m2 = fleetMass(kind);
    // The point of contact: as far along both bodies as they overlap.
    const reach = (yaw: number, w: number, l: number, dx: number, dz: number) => {
      const s = Math.sin(yaw), c = Math.cos(yaw), a = Math.max(-w, Math.min(w, dx * c - dz * s)), b = Math.max(-l, Math.min(l, dx * s + dz * c));
      return [a * c + b * s, -a * s + b * c];
    };
    const [r1x, r1z] = reach(this.yaw, own.halfWidth, own.halfLength, t.x - this.x, t.z - this.z), [r2x, r2z] = reach(t.yaw, kind.halfWidth, kind.halfLength, this.x + r1x - t.x, this.z + r1z - t.z);
    const known = this.wrecks.get(i), spin = known?.spin ?? 0;
    const vx = this.vx - (t.vx + spin * r2z), vz = this.vz - (t.vz - spin * r2x), into = -(vx * nx + vz * nz), along = vx * nz - vz * nx;
    const i1=m1*(4*own.halfLength**2+4*own.halfWidth**2)/12, arm1=r1z*nx-r1x*nz;
    const i2 = m2 * (4 * kind.halfLength ** 2 + 4 * kind.halfWidth ** 2) / 12, arm = r2z * nx - r2x * nz, slide = r2z * nz + r2x * nx;
    this.markContact(nx, nz, into * m2/(m1+m2)*1.14, along, 22);
    if (into <= 0) return;
    if (into < 1.6 && !known) { this.strike(nx, nz, 0); return; }
    const push = 1.14 * into / (1 / m1 + 1 / m2 + arm * arm / i2 + arm1*arm1/i1);
    const grab = Math.max(-.38 * push, Math.min(.38 * push, along / (1 / m1 + 1 / m2 + slide * slide / i2)));
    this.vx += (push * nx - grab * nz) / m1; this.vz += (push * nz + grab * nx) / m1; this.feelBlow((push * nx - grab * nz) / m1, (push * nz + grab * nx) / m1);
    const wreck = known ?? { x: t.x, z: t.z, yaw: t.yaw, vx: t.vx, vz: t.vz, spin: 0, px: t.x, pz: t.z, pyaw: t.yaw, age: 0, force: 0, side: 0 };
    const changeX = -(push * nx - grab * nz) / m2, changeZ = -(push * nz + grab * nx) / m2;
    wreck.vx += changeX; wreck.vz += changeZ; this.jolt(wreck, kind, changeX, changeZ, r2x, r2z);
    wreck.spin = Math.max(-5, Math.min(5, wreck.spin - (push * arm - grab * slide) / i2 * (isBike(kind) ? .5 : 1)));
    wreck.force = Math.max(wreck.force, Math.min(1, into / 20)); wreck.age = 0;
    if (isBike(kind) && !wreck.side) wreck.side = Math.sign(arm) || 1;
    this.wrecks.set(i, wreck);
    const hard = Math.min(1, into / 18);
    if (into > 4) {
      this.yawRate += Math.max(-1.9, Math.min(1.9, arm1 * push / i1 * .60)) * hard;
      this.rollRate += this.hitX * 1.5 * hard; this.pitchRate += this.hitZ * 1.7 * hard;
    }
  }
  renderTraffic(i: number, pose: Parameters<typeof trafficPose>[3]) {
    const t = this.traffic[i], w = this.wrecks.get(i);
    if (w) {
      const a = this.alpha;
      pose.y = t.y; pose.x = w.px + (w.x - w.px) * a; pose.z = w.pz + (w.z - w.pz) * a; pose.yaw = w.pyaw + (w.yaw - w.pyaw) * a; pose.vx = w.vx; pose.vz = w.vz;
      return;
    }
    trafficPose(this.map, i, t.previous + (t.time - t.previous) * this.alpha, pose);
  }
  traffic = Array.from({ length: vehicles }, () => ({
    time: 0, previous: 0, queueScale:1,rate:0,
    /** Free road ahead in metres, the bend coming up, and how long it has stood still. */
    room:1e3,turn:0,held:0,
    x: 0,
    z: 0,
    y: 0,
    yaw: 0,
    vx: 0,
    vz: 0,
  }));
  x = 0;
  z = 0;
  yaw = 0;
  yawRate = 0;
  private handbrake = 0;
  /** 0 with full grip, 1 in a held slide. */
  drift = 0;
  private wheel = 0;
  private heldTurn = 0;
  /** How far the pedals are down, from 0 to 1. Feet are not switches. */
  throttle = 0;
  brake = 0;
  /** Height of the body, and the load on each axle as the springs carry it. */
  rideHeight = 0;
  previousRideHeight = 0;
  private rideSpeed = 0;
  private settled = false;
  private springs = [0, 0, 0, 0];
  private loadFront = gravity / 2;
  private loadRear = gravity / 2;
  /** Accelerations the driver feels: forward and to the left, in m/s². */
  surge = 0;
  sway = 0;
  /** Speed of the driven wheels beyond the road, in m/s. */
  wheelspin = 0;
  private rearDistance = 0;
  private previousRearDistance = 0;
  vx = 0;
  vz = 0;
  steer = 0;
  private previousSteer = 0;
  previousWheelDistance = 0;
  wheelDistance = 0;
  braking = false;
  rpm = 0;
  fuel = 1;
  nitro=1;
  nitroActive=false;
  private nitroDelay=0;
  private nitroDepleted=false;
  private tanks=Object.fromEntries(cars.map(c=>[c,1])) as Record<Car,number>;
  refuel(car:Car){ this.fuel=this.tanks[car]=1; }
  stationFuel(car:Car){
    if(!(this.map==="dunes"&&desertStationPump(this.x,this.z)||this.map==="kaido"&&fuelPumpAt(this.x,this.z)))return this.map==="dunes"?"Find the Apex Oasis pumps at 6 km.":"Find an Apex Fuel pump on the map.";
    if(this.crashed||this.speed>4||this.closedCourse)return "Park beside a fuel pump to refuel.";
    this.refuel(car);return "Refueled · Tank full";
  }
  private instruments(input:Input,car:Car,dt:number){
    const on=input.powered!==false && !this.crashed && this.tanks[car]>0;
    const load=Number(!this.braking && input.gas*(this.gear<0?-1:1)>0);
    const top=redline[car],ratio=top/(this.gear<0?48:shiftSpeeds[Math.max(1,this.gear)]);
    // Pulling away the clutch slips, and spinning tyres let the engine run free.
    const clutch=load&&Math.abs(this.gear)===1?2900:0,spin=load*this.drift*700;
    const target=on?Math.min(top+350,Math.max(850,clutch,this.speed*ratio+load*120+spin)):0;
    this.rpm=on?this.rpm+(target-this.rpm)*(1-Math.exp(-dt*12)):0;
    // Approximate a 55 L tank from idle flow, engine speed and load.
    const flow=on?.85+this.rpm*.0005+load*this.rpm*.005*(this.nitroActive?1.6:1):0;
    this.fuel=this.tanks[car]=Math.max(0,this.tanks[car]-flow*dt/(3600*55));
  }
  wetness = 0;
  /** Mud on the bodywork, 0 clean to 1 caked. */
  dirt = 0;
  scenery = indexScenery([]);
  tireSlip = 0;
  pitch = 0;
  roll = 0;
  speed = 0;
  score = 0;
  acc = 0;
  gear = 1;
  map: RoadMap = "city";
  constructor(map: RoadMap = "city") {
    this.map = map;
    if(map==="kaido")this.place(openSpawn);
    if(map==="alpine"||map==="dunes"||map==="snow"){this.previousX=this.x=2.4;this.previousZ=this.z=0;}
    if (map === "valley") {
      this.previousX = this.x = 2.4;
      this.previousZ = this.z = 173;
    }
    if (map === "city") {
      this.previousX = this.x = parking.x;
      this.previousZ = this.z = parking.z + 5;
    }
  }
  private place(p:{x:number;z:number;yaw:number;y?:number}){
    this.previousX=this.x=p.x;this.previousZ=this.z=p.z;this.previousYaw=this.yaw=p.yaw;this.land(p.y);
  }
  /** Puts the car down at a height, or on the ground where none is given. */
  land(y?:number){
    this.settled=false;this.rideHeight=this.previousRideHeight=y??(this.map==="kaido"?groundHeight("kaido",this.x,this.z):0);
  }
  /** Height of the road the car is on. Tells a bridge from the street below it. */
  get y(){return this.rideHeight}
  reset(map = this.map) {
    // Free roam puts the car back on the closest road instead of the start.
    const fresh=new Drive(map);
    if(map==="kaido"&&this.map===map&&(this.x||this.z)&&!inWild(this.x,this.z)){
      const p=snapToRoad(this.x,this.z,this.rideHeight);
      const back=Math.cos(this.yaw-p.yaw)<0,yaw=back?p.yaw+Math.PI:p.yaw,lane=laneOffset(p.road,true);
      fresh.place({x:p.x-Math.cos(yaw)*lane,z:p.z+Math.sin(yaw)*lane,y:p.y,yaw});
    }
    if(map==="kaido"&&this.map===map&&inWild(this.x,this.z)){
      const p=nearestTrail(this.x,this.z);fresh.place({x:p.x,z:p.z,yaw:Math.cos(this.yaw-p.yaw)<0?p.yaw+Math.PI:p.yaw});
    }
    fresh.dentSerial=this.dentSerial+1;
    Object.assign(this, fresh, { scenery: this.scenery, wetness: this.wetness, dirt: this.dirt, tanks:this.tanks,fuel:this.fuel });
  }
  /** A garage takes out the dents and scratches. Where the car stands does not change. */
  mend(){this.dents=[];this.dentSerial++;this.scratches.fill(0)}
  repairAtCrash(){
    this.crashed=false;this.crashAge=0;this.impact=0;this.scratches.fill(0);this.nitroActive=false;this.tumble=new Tumble();
    this.dents=[];this.dentSerial++;this.stun=this.pitchRate=this.rollRate=this.leanPitch=this.leanRoll=0;
    this.vx=this.vz=this.speed=this.yawRate=this.steer=this.previousSteer=0;
    this.pitch=this.previousPitch=this.roll=this.previousRoll=this.tireSlip=0;
    this.handbrake=this.drift=this.wheel=this.heldTurn=0;this.braking=false;this.gear=1;this.rpm=0;
    this.previousX=this.x;this.previousZ=this.z;this.previousYaw=this.yaw;
    this.acc=0;
  }
  crossRegion(entry:GatewayEntry){
    const rpm=this.rpm,gear=this.gear,distance=this.wheelDistance,scratches=[...this.scratches],nitro=this.nitro,dents=this.dents;
    this.reset(entry.map);
    this.setVisualMotion(entry.x,entry.z,entry.yaw,entry.speed,0,distance,false);
    this.vx=-Math.sin(entry.yaw)*entry.speed/3.6;
    this.vz=-Math.cos(entry.yaw)*entry.speed/3.6;
    this.rpm=rpm;this.gear=gear;this.scratches=scratches;this.nitro=nitro;this.dents=dents;this.dentSerial++;
  }
  step(input: Input, car: Car, delta: number) {
    this.dentCar=car;
    // Real time down to ten pictures a second. A tighter limit would play the
    // world in slow motion on a busy computer while the speedometer reads high.
    this.acc += Math.min(delta, 0.1);
    while (this.acc >= 1 / 120) {
      this.previousX = this.x;
      this.previousZ = this.z;
      this.previousYaw = this.yaw;
      this.previousPitch = this.pitch;
      this.previousRoll = this.roll;
      this.previousWheelDistance = this.wheelDistance;
      this.previousRearDistance = this.rearDistance;
      this.previousRideHeight = this.rideHeight;
      this.previousSteer = this.steer;
      this.trafficTime += 1 / 120;
      if(!this.closedCourse)this.advanceTraffic(1 / 120, vehicleSpecs[car]);
      const boost=input.boost&&input.gas>0&&!input.drift&&input.powered!==false&&!this.crashed&&this.tanks[car]>0&&this.gear>=0;
      if(!boost&&this.nitro>.12)this.nitroDepleted=false;
      this.nitroActive=boost&&!this.nitroDepleted&&this.nitro>0;
      if(this.nitroActive){
        this.nitro=Math.max(0,this.nitro-.14/120);this.nitroDelay=1.6;
        if(this.nitro===0)this.nitroDepleted=true;
      }else{
        this.nitroDelay=Math.max(0,this.nitroDelay-1/120);
        if(this.nitroDelay===0)this.nitro=Math.min(1,this.nitro+.075/120);
      }
      if(this.crashed)this.slide(car,1/120);
      else this.tick(input.powered===false||this.tanks[car]<=0?{...input,gas:0}:input, car, 1 / 120);
      this.instruments(input,car,1/120);
      this.acc -= 1 / 120;
    }
  }
  get alpha() {
    return Math.max(0, Math.min(1, this.acc * 120));
  }
  setVisualMotion(x:number,z:number,yaw:number,speed:number,steer:number,distance:number,braking:boolean){
    this.x=this.previousX=x;this.z=this.previousZ=z;this.yaw=this.previousYaw=yaw;
    this.speed=speed;this.steer=this.previousSteer=steer;
    this.wheelDistance=this.previousWheelDistance=distance;this.braking=braking;
  }
  get renderSteeringWheel() {
    return this.renderSteer * steeringRatio;
  }
  get renderSteer() {
    return this.previousSteer + (this.steer - this.previousSteer) * this.alpha;
  }
  wheelTravel(offset: number, rear = false) {
    const from = rear ? this.previousRearDistance : this.previousWheelDistance, to = rear ? this.rearDistance : this.wheelDistance;
    const distance = from + (to - from) * this.alpha;
    const yaw = this.previousYaw + (this.yaw - this.previousYaw) * this.alpha;
    return distance + yaw * offset;
  }
  get renderTime() {
    return Math.max(0, this.trafficTime - (1 - this.alpha) / 120);
  }
  private limitSpeed() {
    const squared = this.vx * this.vx + this.vz * this.vz;
    if (squared <= maxMetersPerSecond ** 2) return;
    const scale = maxMetersPerSecond / Math.sqrt(squared);
    this.vx *= scale;
    this.vz *= scale;
  }

  crashAge=0;
  hitX=0;
  hitZ=-1;

  private markContact(nx:number,nz:number,incoming:number,tangent:number,threshold=22){
    const severity=impactSeverity(incoming,threshold);
    const scrape=incoming<2.6&&Math.abs(tangent)>2;
    if(incoming<.45&&!scrape)return;
    const hitX=-nx*Math.cos(this.yaw)+nz*Math.sin(this.yaw);
    const hitZ=-nx*Math.sin(this.yaw)-nz*Math.cos(this.yaw);
    if(!this.crashed&&severity>this.impact){this.hitX=hitX;this.hitZ=hitZ}
    this.impact=Math.max(this.impact,severity);
    const elapsed=this.trafficTime-this.lastCollision;
    if(elapsed<.28&&severity<this.collisionSound+.22)return;
    this.lastCollision=this.trafficTime;
    this.collisionSerial++;
    this.collisionScrape=scrape;
    this.collisionSound=Math.max(.12,severity,scrape?Math.min(.6,Math.abs(tangent)*.025):0);
    const side=Math.abs(hitX)>Math.abs(hitZ)?(hitX<0?0:1):(hitZ<0?2:3);
    this.scratches[side]=Math.min(1,this.scratches[side]+.13+.54*severity+(scrape?.12:0));
    if(severity>.14)this.addDent(hitX,hitZ,severity);
    if(severity>.2)this.stun=Math.max(this.stun,Math.min(1,severity*1.3));
  }
  private strike(nx:number,nz:number,restitution=.16){
    const incoming=-(this.vx*nx+this.vz*nz);
    const tangent=this.vx*nz-this.vz*nx;
    this.markContact(nx,nz,incoming,tangent);
    if(incoming<=0)return;
    const bounce=incoming>1?Math.min(5,incoming*restitution):0;
    const slide=Math.sign(tangent)*Math.max(0,Math.abs(tangent)-.24*Math.max(0,incoming-4));
    const wasX=this.vx,wasZ=this.vz;
    this.vx=nx*bounce+nz*slide;
    this.vz=nz*bounce-nx*slide;
    this.feelBlow(this.vx-wasX,this.vz-wasZ);
    const severity=impactSeverity(incoming);
    if(incoming>5){
      this.yawRate+=Math.max(-.75,Math.min(.75,tangent*.035))*severity;
      this.rollRate+=this.hitX*1.5*severity;
      this.pitchRate+=this.hitZ*1.7*severity;
    }
  }
  /** The player's car going over, once it is past driving. */
  tumble=new Tumble();
  /** The hardest blow of the last moments, as a change of speed across and along the world. */
  private blow={x:0,z:0,age:1};
  private feelBlow(dx:number,dz:number){if(this.blow.age>.25||Math.hypot(dx,dz)>Math.hypot(this.blow.x,this.blow.z))this.blow={x:dx,z:dz,age:0}}
  // Wrecks retain tangential momentum but never accept throttle or steering.
  private slide(car:Car,dt:number){
    this.crashAge+=dt;
    const speed=Math.hypot(this.vx,this.vz),own=vehicleSpecs[car],tumble=this.tumble;
    if(tumble.busy){const before=tumble.knock;tumble.step({half:own.halfWidth,tall:own.height,mass:carMass[car]},dt);if(tumble.knock<before){this.collisionSound=.55;this.collisionScrape=false;this.collisionSerial++}}
    const drag=Math.max(0,1-((tumble.lift>.03?.3:tumble.over?4.6:8.4-2*this.wetness)+speed*(tumble.over?.12:.65))*dt/Math.max(speed,.001));
    this.vx*=drag;this.vz*=drag;
    this.yaw+=this.yawRate*dt;
    this.yawRate*=Math.exp(-3.3*dt);
    this.steer*=Math.exp(-4*dt);
    const heading=-(this.vx*Math.sin(this.yaw)+this.vz*Math.cos(this.yaw));
    this.throttle=this.brake=this.wheelspin=this.surge=this.sway=0;
    this.ride(car,-Math.sign(heading)*Math.min(8.4,speed*4),0,dt);
    this.resolveContacts(car,dt);
    this.speed=3.6*Math.hypot(this.vx,this.vz);
    this.wheelDistance+=heading*dt*.48;this.rearDistance+=heading*dt*.48;
    this.tireSlip=Math.min(.85,this.speed/48);
  }

  /** Height of the road as each tyre feels it, and of the four together. */
  private treads = [0, 0, 0, 0];
  private level = 0;
  /** The road line under the body, and how far the body leans away from it. */
  private slopeNow = 0; private slopeRate = 0; private tiltNow = 0; private tiltRate = 0;
  private leanPitch = 0; private leanRoll = 0;
  /** Four sprung wheels follow the real road under each tyre. The body on top
   * squats, dives and leans from the forces at the ground, and the load each
   * axle carries decides how hard its tyres can work. */
  private ride(car: Car, push: number, lean: number, dt: number) {
    const spec = vehicleSpecs[car], h = handling[car], s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    const ahead = car === "porsche" ? porscheAxles[0].x - porscheBodyOffset.length : spec.front;
    const behind = car === "porsche" ? porscheBodyOffset.length - porscheAxles[1].x : -spec.rear;
    const side = spec.track, base = ahead + behind, surface = roadSurface(this.map, this.x, this.z, this.rideHeight), at = this.rideHeight;
    const ground = (along: number, across: number) => {
      const x = this.x - along * s + across * c, z = this.z - along * c - across * s;
      return groundHeight(this.map, x, z, true, at) + (surface === "grass" ? roadTexture(x, z, surface) : 0);
    };
    const under = [ground(ahead, -side), ground(ahead, side), ground(-behind, -side), ground(-behind, side)];
    // A round tyre rolls up a kerb, it is not lifted in an instant. Slopes a road
    // can have pass unchanged; only steps are spread over a few centimetres.
    const steep = Math.abs(under[0] + under[1] - under[2] - under[3]) / 2 / base + Math.abs(under[1] + under[3] - under[0] - under[2]) / 4 / side;
    const climb = (.7 + this.speed / 3.6 * (.12 + 1.4 * steep)) * dt;
    const placed = this.settled && Math.abs(under[0] - this.treads[0]) < .7 && Math.abs(under[3] - this.treads[3]) < .7;
    for (let i = 0; i < 4; i++) {
      if (placed) {
        // Turf gives way under a tyre, so bumps in open ground arrive softened.
        const step = (under[i] - this.treads[i]) * (surface === "grass" ? 1 - Math.exp(-(9 + this.speed * .22) * dt) : 1);
        under[i] = this.treads[i] + Math.max(-climb, Math.min(climb, step));
      }
      this.treads[i] = under[i];
    }
    const nose = Math.atan((under[0] + under[1] - under[2] - under[3]) / 2 / base);
    const tilt = Math.atan((under[1] + under[3] - under[0] - under[2]) / 4 / side);
    const level = (under[0] + under[1]) / 2 - nose * ahead;
    if (!placed) {
      this.pitch = nose; this.roll = tilt; this.rideHeight = level;
      this.settled = true;
      this.rideSpeed = this.pitchRate = this.rollRate = 0;
      this.springs = [0, 0, 0, 0];
      // Already climbing or falling with the slope it is put down on.
      this.level = level;
      this.slopeNow = nose; this.tiltNow = tilt; this.slopeRate = this.tiltRate = this.leanPitch = this.leanRoll = 0;
      this.rideSpeed = (this.vx * c - this.vz * s) * Math.tan(tilt) - (this.vx * s + this.vz * c) * Math.tan(nose);
      this.previousRideHeight = this.rideHeight; this.previousPitch = this.pitch; this.previousRoll = this.roll;
    }
    // The body glides on a line drawn smoothly through the road. The line has no
    // lag on a slope, so hills are followed exactly, while joints, ripples and
    // kerbs are taken up by the wheels and never bob the car.
    const follow = (now: number, speed: number, goal: number, pace: number) => {
      const error = goal - now, next = speed + pace * pace * error * dt;
      return [now + (next + 2 * pace * error) * dt, next] as const;
    };
    const wasSpeed = this.rideSpeed;
    [this.rideHeight, this.rideSpeed] = follow(this.rideHeight, this.rideSpeed, level, 11);
    [this.slopeNow, this.slopeRate] = follow(this.slopeNow, this.slopeRate, nose, 8);
    [this.tiltNow, this.tiltRate] = follow(this.tiltNow, this.tiltRate, tilt, 8);
    // Only so much travel: past it the body is eased along with the road.
    const off = this.rideHeight - level, over = off > .055 ? off - .055 : off < -.055 ? off + .055 : 0;
    if (over) this.rideHeight -= over * (1 - Math.exp(-(6 + Math.abs(over) * 160) * dt));
    this.level = level;
    // Weight moves with the driver's inputs: the nose lifts under power, dips under
    // braking and the body leans out of a bend, then settles without a rebound.
    const dive = push * h.cg * 1.2 / (h.spring * 1.5), lay = -lean * h.cg * 1.12 / (h.spring * side * side + h.bars);
    this.pitchRate += (38 * (dive - this.leanPitch) - 11.6 * this.pitchRate) * dt;
    this.rollRate += (52 * (lay - this.leanRoll) - 13.6 * this.rollRate) * dt;
    this.leanPitch = Math.max(-.075, Math.min(.075, this.leanPitch + this.pitchRate * dt));
    this.leanRoll = Math.max(-.13, Math.min(.13, this.leanRoll + this.rollRate * dt));
    this.pitch = this.slopeNow + this.leanPitch;
    this.roll = this.tiltNow + this.leanRoll;
    for (let i = 0; i < 4; i++) this.springs[i] = under[i] - (this.rideHeight + this.pitch * (i < 2 ? ahead : -behind) + this.roll * (i % 2 ? side : -side));
    // A tyre cannot use a sudden spike of load, so the grip follows it smoothly.
    const heavy = Math.max(.7, Math.min(1.2, 1 + (this.rideSpeed - wasSpeed) / dt / gravity)), shift = push * h.cg * 1.2 / base;
    const settle = 1 - Math.exp(-14 * dt);
    this.loadFront += (Math.max(gravity * .12, Math.min(gravity * 1.05, (gravity * h.frontWeight - shift) * heavy)) - this.loadFront) * settle;
    this.loadRear += (Math.max(gravity * .12, Math.min(gravity * 1.05, (gravity * (1 - h.frontWeight) + shift) * heavy)) - this.loadRear) * settle;
  }
  private resolveContacts(car:Car,dt:number){
    this.impact *= Math.exp(-5 * dt);
    const spec=vehicleSpecs[car],s=Math.sin(this.yaw),c=Math.cos(this.yaw);
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    if (this.map === "city") {
      // Blocks do not overlap, so only the current block can contact the car.
      const block = cityBlock(this.x, this.z);
      const building = block && buildingsByCenter.get(block.x * 1024 + block.z);
      if (building && building !== parking && !isPark(building)) {
        const radius = building.w / 2 + spec.halfWidth + 0.26;
        this.contactSolid(building.x, building.z, radius, radius);
      }
      for (const x of [-9.6, 9.6]) {
        this.contactSolid(
          x,
          corridorBridgeCenter,
          0.46 + spec.halfWidth,
          0.925 + spec.halfWidth,
        );
      }
    }
    if(this.map==="city"){
      const tunnel=roadTunnels.find(t=>t.map==="city"&&this.z>=t.start&&this.z<=t.end);
      if(tunnel){
        const section=tunnelSection(tunnel,this.z);
        const extent=Math.abs(c)*spec.halfWidth+Math.abs(s)*spec.halfLength;
        const offset=this.x-section.x,previous=this.previousX-section.x;
        // Keep the car on its original side of the underpass wall.
        for(const side of [-1,1]){
          const edge=side*section.width;
          const inside=previous*side<edge*side;
          const overlap=inside?offset*side+extent-edge*side:edge*side+.55-(offset*side-extent);
          if(overlap>0&&Math.abs(offset-edge)<extent+.65){
            this.x+=(inside?-side:side)*overlap;
            this.strike(inside?-side:side,0);
          }
        }
      }
    }
    if(this.map==="kaido"){if(inWild(this.x,this.z))this.wildContacts(spec,s,c,dt);else this.openContacts(spec,s,c,dt)}
    const cx = Math.floor(this.x / sceneryCell);
    const cz = Math.floor(this.z / sceneryCell);
    const extentX = Math.abs(c) * spec.halfWidth + Math.abs(s) * spec.halfLength;
    const extentZ = Math.abs(s) * spec.halfWidth + Math.abs(c) * spec.halfLength;
    const rail=railwayState(this.map,this.railwayTime);
    if(rail){
      const side=Math.sign(this.previousZ-rail.z);
      if(rail.closed&&Math.abs(this.previousZ-rail.z)>=9&&side*this.vz<0&&(this.z-rail.z)*side<9+extentZ){
        this.z=rail.z+side*(9+extentZ+.02);
        this.strike(0,side,0);
      }
      if(rail.trainActive&&Math.abs(this.z-rail.z)<2.15+extentZ){
        const center=(this.map==="dunes"?duneX(rail.z):snowX(rail.z))+rail.trainOffset;
        if(Math.abs(this.x-center)<29+extentX){
          this.markContact(0,Math.sign(this.z-rail.z)||1,18,0);
          this.contactSolid(center,rail.z,29+extentX,2.15+extentZ);
        }
      }
    }
    for (let row = cz - 1; row <= cz + 1; row++) {
      for (let col = cx - 1; col <= cx + 1; col++) {
        const props = this.scenery.get(sceneryKey(col, row));
        if (!props) continue;
        for (const prop of props)
          this.contactSolid(prop.x, prop.z, prop.halfX + extentX, prop.halfZ + extentZ);
      }
    }
    if(this.map==="dunes"&&desertStationNearby(this.x,this.z)){
      for(const solid of desertStationSolids){
        const p=desertStationPoint(solid.offset,solid.z);
        this.contactSolid(p.x,p.z,solid.width/2+extentX,solid.depth/2+extentZ);
      }
    }
    if(this.map==="valley"&&valleySpur(this.x,this.z,2)){
      const center=this.x>0?220:-220;
      if(Math.abs(this.z-center)>4.8){
        this.z=center+Math.sign(this.z-center)*4.8;
        this.strike(0,-Math.sign(this.z-center));
      }
    }else if (this.map === "valley" || this.map==="alpine" || this.map==="dunes" || this.map==="snow") {
      const valleyOffset=this.map==="snow"?snowOffset:this.map==="dunes"?duneOffset:this.map==="alpine"?passOffset:loopOffset;
      const width=this.map==="snow"?snowWidth(this.z):this.map==="dunes"?duneWidth(this.z):this.map==="alpine"?passWidth(this.z):1;
      const lateral = valleyOffset(this.x,this.z);
      if (Math.abs(lateral)>3.3) {
        const boundary=this.map==="dunes"&&lateral>0?(x:number,z:number)=>duneOffset(x,z)-(desertStationExtent(z)-5.94)*duneWidth(z):valleyOffset;
        const dx = boundary(this.x+.1,this.z)-boundary(this.x-.1,this.z);
        const dz = boundary(this.x,this.z+.1)-boundary(this.x,this.z-.1);
        const mag = Math.max(.001,Math.hypot(dx,dz));
        const nx=dx/mag*Math.sign(lateral), nz=dz/mag*Math.sign(lateral);
        const extent = spec.halfWidth*Math.abs(c*nx-s*nz) + spec.halfLength*Math.abs(s*nx+c*nz);
        const overlap = (boundary(this.x,this.z)*Math.sign(lateral)-5.94*width)*.2/mag + extent;
        if (overlap > 0) {
          this.x -= nx*overlap; this.z -= nz*overlap;
          this.strike(-nx,-nz);
        }
      }
    } else if(this.map!=="kaido") {
      const edge =
        this.map === "city"
          ? cityBounds.east + 5
          : this.map === "highway"
            ? 8
            : 4;
      if (Math.abs(this.x) > edge) {
        this.x = Math.sign(this.x) * edge;
        this.strike(-Math.sign(this.x),0);
      }
      const end =
        this.map === "city"
          ? this.z > 0
            ? cityBounds.south + 5
            : -cityBounds.north + 5
          : 191;
      if (Math.abs(this.z) > end) {
        this.z = Math.sign(this.z) * end;
        this.strike(0,-Math.sign(this.z));
      }
    }
    if(this.friendContact)this.resolveFriendContact(car);
    for (let i = 0; !this.closedCourse && i < trafficCount(this.map); i++) {
      const t = this.traffic[i], other = fleetOf(this.map, i), near = other.halfLength + 3;

      const dx = this.x - t.x,
        dz = this.z - t.z;
      if (Math.abs(dx) > near || Math.abs(dz) > near) continue;
      // On another level of a crossing.
      if (this.map === "kaido" && Math.abs(t.y - this.rideHeight) > 3.5) continue;
      const a = Math.cos(this.yaw),
        b = Math.sin(this.yaw),
        c = Math.cos(t.yaw),
        d = Math.sin(t.yaw);
      let depth = Infinity,
        nx = 0,
        nz = 0;
      for (let j = 0; j < 4; j++) {
        const x = j === 0 ? a : j === 1 ? b : j === 2 ? c : d,
          z = j === 0 ? -b : j === 1 ? a : j === 2 ? -d : c;
        const dist = dx * x + dz * z;
        const overlap =
          spec.halfWidth * Math.abs(x * a - z * b) +
          spec.halfLength * Math.abs(x * b + z * a) +
          other.halfWidth * Math.abs(x * c - z * d) +
          other.halfLength * Math.abs(x * d + z * c) -
          Math.abs(dist);
        if (overlap <= 0) {
          depth = 0;
          break;
        }
        if (overlap < depth) {
          depth = overlap;
          nx = x * (dist < 0 ? -1 : 1);
          nz = z * (dist < 0 ? -1 : 1);
        }
      }
      if (depth > 0) {
        this.x += nx * (depth + 0.015);
        this.z += nz * (depth + 0.015);
        this.crashInto(i,car,nx,nz);
      }
    }
  }

  /** Trunks, boulders and huts off-road, and water that is too deep to cross. */
  private wildContacts(spec:(typeof vehicleSpecs)[Car],s:number,c:number,dt:number){
    const {abs,sign,hypot,max,min}=Math;
    const ex=abs(c)*spec.halfWidth+abs(s)*spec.halfLength,ez=abs(s)*spec.halfWidth+abs(c)*spec.halfLength;
    for(const o of wildSolids)if(abs(o.x-this.x)<20&&abs(o.z-this.z)<20)this.contactBox(o,spec,s,c);
    const seen=new Set<unknown>();
    for(const [ox,oz] of [[-4,-4],[4,-4],[-4,4],[4,4]])for(const o of wildNear(this.x+ox,this.z+oz)){
      if(seen.has(o))continue;seen.add(o);const r=wildRadius(o);if(!r)continue;
      const dx=this.x-o.x,dz=this.z-o.z;if(abs(dx)>6||abs(dz)>6)continue;
      const across=dx*c-dz*s,along=dx*s+dz*c,qx=max(-spec.halfWidth,min(spec.halfWidth,-across)),qz=max(-spec.halfLength,min(spec.halfLength,-along)),px=-across-qx,pz=-along-qz,d=hypot(px,pz);
      if(d>=r)continue;let lx=-px/(d||1),lz=-pz/(d||1),depth=r-d;if(d<.001){lx=sign(across)||1;lz=0;depth=r+spec.halfWidth-abs(across)}
      const nx=lx*c+lz*s,nz=-lx*s+lz*c;this.x+=nx*depth;this.z+=nz*depth;this.strike(nx,nz);
    }
    // Taller cars wade deeper. Past that the water holds the car and floats it back.
    const deep=wildDepth(this.x,this.z),wade=spec.radius*1.5;
    if(deep>wade){
      let nx=wildGround(this.x+2,this.z)-wildGround(this.x-2,this.z),nz=wildGround(this.x,this.z+2)-wildGround(this.x,this.z-2);const l=hypot(nx,nz)||1;nx/=l;nz/=l;
      const into=this.vx*nx+this.vz*nz,hold=min(1,(deep-wade)*3.2);if(into<0){this.vx-=into*nx*hold;this.vz-=into*nz*hold}
      const drag=Math.exp(-(1.2+2*min(1,deep-wade))*dt);this.vx*=drag;this.vz*=drag;
    }
    if(this.x<-westLimit){this.x=-westLimit;this.vx=0}
  }
  private openContacts(spec:(typeof vehicleSpecs)[Car],s:number,c:number,dt:number){
    const {abs,floor,sign,hypot}=Math;
    const hit=nearestRoad(this.x,this.z,this.rideHeight),raised=!!hit&&hit.road.deck[hit.index]===1&&hit.edge<2;
    if(hit&&hit.road.rail[hit.index]&&hit.distance>.01){
      const nx=(this.x-hit.x)/hit.distance,nz=(this.z-hit.z)/hit.distance;
      const extent=spec.halfWidth*abs(c*nx-s*nz)+spec.halfLength*abs(s*nx+c*nz);
      const line=hit.road.half+railOffset;
      const before=(this.previousX-hit.x)*nx+(this.previousZ-hit.z)*nz;
      const inside=before<line;
      const overlap=inside?hit.distance+extent-line:line+.25-(hit.distance-extent);
      if(overlap>0&&(inside||hit.distance<line+extent+.3)){
        const push=inside?-1:1;
        this.x+=nx*push*overlap;this.z+=nz*push*overlap;
        this.strike(nx*push,nz*push);
      }
    }
    const ex=abs(c)*spec.halfWidth+abs(s)*spec.halfLength,ez=abs(s)*spec.halfWidth+abs(c)*spec.halfLength;
    if(!raised&&(!hit||hit.edge>-2.5))for(const solid of solidsNear(this.x,this.z))this.contactBox(solid,spec,s,c);
    // Trunks are round: test the car's rectangle against each one.
    if(!hit||hit.edge>0&&!raised&&!hit.road.tunnel[hit.index]){
      const a0=floor((this.x-3)/treeTile),a1=floor((this.x+3)/treeTile),b0=floor((this.z-3)/treeTile),b1=floor((this.z+3)/treeTile);
      for(let a=a0;a<=a1;a++)for(let b=b0;b<=b1;b++)for(const tree of treesIn(a,b)){
        const r=trunkRadius(tree);if(!r)continue;
        const dx=this.x-tree.x,dz=this.z-tree.z;if(abs(dx)>4||abs(dz)>4)continue;
        const across=dx*c-dz*s,along=dx*s+dz*c;
        const qx=Math.max(-spec.halfWidth,Math.min(spec.halfWidth,-across)),qz=Math.max(-spec.halfLength,Math.min(spec.halfLength,-along));
        const px=-across-qx,pz=-along-qz,d=hypot(px,pz);
        if(d>=r)continue;
        let lx=-px/(d||1),lz=-pz/(d||1),depth=r-d;
        if(d<.001){lx=sign(across)||1;lz=0;depth=r+spec.halfWidth-abs(across)}
        const nx=lx*c+lz*s,nz=-lx*s+lz*c;
        this.x+=nx*depth;this.z+=nz*depth;this.strike(nx,nz);
      }
    }
    // The bay and the edge of the region turn the car around gently.
    const water=hit?0:waterLevel(this.x,this.z);
    if(!hit&&terrainAt(this.x,this.z)<water+.15){
      let nx=terrainAt(this.x+2,this.z)-terrainAt(this.x-2,this.z),nz=terrainAt(this.x,this.z+2)-terrainAt(this.x,this.z-2);
      const length=hypot(nx,nz)||1;nx/=length;nz/=length;
      // Water slows the car more the deeper it goes, and never shakes it.
      const deep=Math.min(1,(water+.15-terrainAt(this.x,this.z))/.9),into=this.vx*nx+this.vz*nz,hold=deep>=1?1:1-Math.exp(-(1.5+22*deep)*dt),drag=Math.exp(-(.5+2.2*deep)*dt);
      if(into<0){this.vx-=into*nx*hold;this.vz-=into*nz*hold}
      this.vx*=drag;this.vz*=drag;
    }
    if(this.x>driveLimit){this.x=driveLimit;this.vx=0}else if(this.x<-westLimit){this.x=-westLimit;this.vx=0}
    if(abs(this.z)>driveLimit){this.z=sign(this.z)*driveLimit;this.vz=0}
  }

  private resolveFriendContact(car:Car){
    const friend=this.friendContact!;
    const dx=this.x-friend.x,dz=this.z-friend.z;
    if(Math.abs(dx)>6||Math.abs(dz)>6)return;
    const own=vehicleSpecs[car],other=vehicleSpecs[friend.car];
    const a=Math.cos(this.yaw),b=Math.sin(this.yaw);
    const c=Math.cos(friend.yaw),d=Math.sin(friend.yaw);
    let depth=Infinity,nx=0,nz=0;
    for(let j=0;j<4;j++){
      const x=j===0?a:j===1?b:j===2?c:d;
      const z=j===0?-b:j===1?a:j===2?-d:c;
      const distance=dx*x+dz*z;
      const overlap=own.halfWidth*Math.abs(x*a-z*b)+own.halfLength*Math.abs(x*b+z*a)
        +other.halfWidth*Math.abs(x*c-z*d)+other.halfLength*Math.abs(x*d+z*c)-Math.abs(distance);
      if(overlap<=0)return;
      if(overlap<depth){
        depth=overlap;
        // At identical positions pick opposite directions on the two peers.
        const side=Math.abs(distance)<.001?friend.side*(x<-.001||(Math.abs(x)<.001&&z<0)?-1:1):Math.sign(distance);
        nx=x*side;nz=z*side;
      }
    }
    this.x+=nx*(depth+.025);
    this.z+=nz*(depth+.025);
    // Use closing speed for damage without pushing or spinning the other player.
    const inward=this.vx*nx+this.vz*nz;
    const friendSpeed=(friend.speed??0)/3.6*(friend.gear!==undefined&&friend.gear<0?-1:1);
    const friendVx=-Math.sin(friend.yaw)*friendSpeed,friendVz=-Math.cos(friend.yaw)*friendSpeed;
    this.markContact(nx,nz,-inward+friendVx*nx+friendVz*nz,this.vx*nz-this.vz*nx,20);
    if(inward<0){this.vx-=inward*nx;this.vz-=inward*nz}
  }

  /** The turned outline of the car against an upright box. Pushes out along the side with
   * the least overlap, so a post beside a car at an angle is never felt before it is touched. */
  private contactBox(o:{x:number;z:number;halfX:number;halfZ:number},spec:(typeof vehicleSpecs)[Car],s:number,c:number){
    const dx=this.x-o.x,dz=this.z-o.z,w=spec.halfWidth,l=spec.halfLength,S=Math.abs(s),C=Math.abs(c);
    if(Math.abs(dx)>o.halfX+w+l||Math.abs(dz)>o.halfZ+w+l)return;
    let least=Infinity,nx=0,nz=0;
    // The box's two sides, then the car's: right is (c,-s) and ahead is (s,c).
    for(const [ax,az,reach] of [[1,0,o.halfX+C*w+S*l],[0,1,o.halfZ+S*w+C*l],[c,-s,w+o.halfX*C+o.halfZ*S],[s,c,l+o.halfX*S+o.halfZ*C]]){
      const away=dx*ax+dz*az,overlap=reach-Math.abs(away);if(overlap<=0)return;
      if(overlap<least-1e-6){const way=away<0?-1:1;least=overlap;nx=ax*way;nz=az*way}
    }
    this.x+=nx*least;this.z+=nz*least;this.strike(nx,nz);
  }
  private contactSolid(x: number, z: number, halfX: number, halfZ: number) {
    const dx = this.x - x;
    const dz = this.z - z;
    const overlapX = halfX - Math.abs(dx);
    const overlapZ = halfZ - Math.abs(dz);
    if (overlapX <= 0 || overlapZ <= 0) return;
    if (overlapX < overlapZ) {
      const side = Math.sign(dx || 1);
      this.x = x + side * halfX;
      this.strike(side,0);
    } else {
      const side = Math.sign(dz || 1);
      this.z = z + side * halfZ;
      this.strike(0,side);
    }
  }

  /** One gear up or down. A shift that would over-rev the engine is refused. */
  shiftGear(way:number,_car?:Car){
    if(this.crashed)return false;const next=Math.max(1,this.gear)+Math.sign(way);
    if(next<1||next>6||way<0&&this.speed>shiftSpeeds[next]*1.06)return false;
    this.gear=next;this.shiftTime=way>0?.16:.09;return true;
  }
  /** The clutch opens for a moment on every upshift. */
  private shiftCut(dt:number){if(this.shiftTime<=0)return 1;this.shiftTime-=dt;return .4}
  tick(k: Input, car: Car, dt: number) {
    const spec = vehicleSpecs[car],
      sin = Math.sin(this.yaw),
      cos = Math.cos(this.yaw);
    let f = -sin * this.vx - cos * this.vz,
      l = cos * this.vx - sin * this.vz;
    const surface = roadSurface(this.map, this.x, this.z, this.rideHeight);
    const wildHere = this.map === "kaido" && inWild(this.x, this.z), feel = wildHere ? wildFeel(this.x, this.z) : null;
    const cold = this.map === "kaido" && !wildHere ? snowMask(this.x, this.z) : 0;
    if (feel) {
      // Mud sticks to a moving car. Deep water and rain wash it off again.
      const pace = Math.min(1, Math.hypot(f, l) / 12);
      this.dirt = Math.max(0, Math.min(1, this.dirt + dt * (feel.mud * pace * .17 + (feel.trail - feel.sand) * pace * .0022 - (feel.water > .12 ? .20 * pace : 0) - this.wetness * .012)));
    } else if (this.dirt) this.dirt = Math.max(0, this.dirt - dt * (.002 + this.wetness * .02));
    const baseGrip = feel ? feel.grip : surface === "concrete" ? 0.86 : (surface === "grass" ? 0.62 : 1) * (1 - .20 * cold);
    const fitted = tyreGrip[k.tyre ?? "road"], ground = feel ? (feel.mud > .4 || feel.sand > .5 ? "mud" : "loose") : surface === "grass" || cold > .5 || this.map === "snow" || this.map === "dunes" && surface !== "asphalt" ? "loose" : "tarmac";
    // A slick has no grooves to clear water, a knobbly tyre cuts through it.
    const soaked = this.wetness * (surface === "concrete" ? .32 : .24) * (k.tyre === "slick" ? 1.9 : k.tyre === "terrain" || k.tyre === "mud" ? .8 : 1);
    const grip = baseGrip * fitted[ground] * (this.map==="snow"?.73:1) * (1-.22*this.storm) * (1 - soaked);
    const rollingResistance =
      feel ? feel.drag / Math.sqrt(fitted[ground]) : surface === "concrete" ? 0.18 : surface === "grass" ? 0.48 : 0.12;
    // Blend parking lock into the angle needed for a grip-limited turn.
    // Keep a small margin for full-lock cornering and intentional sliding.
    // Crosswind acts on the chassis in world space, then projects onto the
    // car's forward and lateral axes. Stationary cars stay parked.
    const h = handling[car], moving = Math.abs(f) > .5;
    const windAcross = moving ? this.windX * cos - this.windZ * sin : 0, windAlong = moving ? -(this.windX * sin + this.windZ * cos) - .035 * this.storm * f : 0;
    const speed = Math.abs(f);
    const sensitivity=Math.max(.2,Math.min(1,k.steeringSensitivity??.5));
    const lock=steeringLock(speed,spec.wheelbase,spec.steer,h.mu*grip);
    const input=Math.max(-1,Math.min(1,k.turn));
    const asked=Math.sign(input)*Math.pow(Math.abs(input),1.18-.31*sensitivity)*lock;
    // The steering help looks at the road a few times a second and moves the wheel gently.
    if(k.help&&k.help!=="off"&&this.map==="kaido"){
      if((this.helpBeat=(this.helpBeat+1)%4)===0)this.helpGoal=laneHelp(this,{turn:k.turn,drift:k.drift,signal:!!k.signal,wheelbase:spec.wheelbase,lock},k.help);
      this.helpAngle+=(this.helpGoal-this.helpAngle)*(1-Math.exp(-(this.helpGoal*this.helpAngle<0||k.turn*this.helpAngle<0?14:6.5)*dt));
    }else this.helpAngle=this.helpGoal=0;
    const target=Math.max(-lock,Math.min(lock,asked+this.helpAngle));
    const reversing=this.heldTurn*input<0;
    this.heldTurn=Math.abs(input)<.99?0:Math.sign(input)*(reversing?.18:Math.min(.2,Math.abs(this.heldTurn)+dt));
    this.wheel=steeringRack(this.wheel,target,speed,dt,k.direct,sensitivity,Math.abs(this.heldTurn));
    // Slip angle: how far the car points away from where it is going. In a
    // slide the driver holds opposite lock, so the front wheels follow the road.
    const beta = f > 1 ? Math.atan2(l, Math.max(1.5, f)) : 0;
    const opposite = Math.max(-spec.steer, Math.min(spec.steer, -beta * .9 + k.turn * .1));
    this.steer = this.drift < .001 ? this.wheel : this.wheel + (opposite - this.wheel) * Math.min(1, this.drift * 1.2);
    const ask = Math.max(-1, Math.min(1, k.gas));
    const braking = ask * f < -0.5;
    // Pedals travel. A key press squeezes them and a trigger sets them exactly.
    const ease = (now: number, goal: number, down: number, up: number) => goal > now ? Math.min(goal, now + down * dt) : Math.max(goal, now - up * dt);
    this.throttle = ease(this.throttle, braking ? 0 : Math.abs(ask), k.direct ? 8 : 3.4, 7);
    // The pedal goes in over half a second, and the stop is released gently at the
    // end, so a heavy car sinks onto its nose instead of being slapped.
    this.brake = ease(this.brake, braking ? Math.abs(ask) : 0, k.direct ? 7 : 2.5, 7);
    this.handbrake +=
      (Number(k.drift) - this.handbrake) *
      (1 - Math.exp(-(k.drift ? 12 : 5) * dt));
    this.braking = braking || this.handbrake > 0.15;
    // Project grade onto the heading, including reversing and cross-slope turns.
    const height=this.map==="snow"?snowY:this.map==="alpine"?passY:this.map==="dunes"?duneY:undefined;
    const grade=height?(height(this.z-1)-height(this.z+1))*.5*cos:
      this.map==="kaido"?Math.max(-.6,Math.min(.6,(groundHeight("kaido",this.x-sin*1.5,this.z-cos*1.5,true,this.rideHeight)-groundHeight("kaido",this.x+sin*1.5,this.z+cos*1.5,true,this.rideHeight))/3)):0;
    const normal=1/Math.hypot(1,grade);
    const air=airLoads(car,carMass[car],f,l);
    const mu = h.mu * grip * normal * (1 - .6 * Math.min(1, this.stun * 2));
    const capFront = mu * (this.loadFront+air.front) * loadSensitivity(this.loadFront, gravity * h.frontWeight), capRear = mu * (this.loadRear+air.rear) * loadSensitivity(this.loadRear, gravity * (1 - h.frontWeight));
    if (this.trafficBeat % 10 === 0) this.draft = this.findDraft(spec);

    // ---- Along the car: engine, brakes, air and slope ----
    const way = ask < 0 || f < -.3 ? -1 : 1;
    // Full lock and full power together would only push the nose wide.
    const eased = 1 - .38 * Math.abs(input) * smooth(speed, 8, 20) * (1 - this.drift);
    // In a tall gear the engine has less leverage. At the limiter it stops pulling.
    const reach = k.manual && this.gear > 1 ? Math.max(.2, Math.min(1, 1.75 * shiftSpeeds[1] / shiftSpeeds[this.gear])) : 1;
    const free = k.manual && this.gear > 0 && this.speed > shiftSpeeds[this.gear] * 1.03 ? 0 : 1;
    const drive = this.throttle * this.shiftCut(dt) * (this.nitroActive ? 1.45 : 1) *
      (way < 0 ? 4.8 * Math.max(0, 1 + f / 12) : Math.min(h.pull * reach, h.power * .88 * powerCurve(this.rpm / redline[car]) / Math.max(4, speed)) * free) * eased;
    // Traction control holds the tyres at their limit until a slide is wanted.
    const allowed = this.drift > .15 ? 1.7 : speed < 7 ? 1.04 : .94;
    const toFront = Math.min(drive * h.frontDrive, capFront * .9);
    const toRear = Math.min(drive - Math.min(drive * h.frontDrive, toFront), capRear * allowed);
    const spin = Math.max(0, toRear / Math.max(capRear, .1) - 1);
    // Antilock brakes: each axle takes what its load can hold and no more.
    const squeeze = Math.pow(this.brake, 1.35) * (.72 + .28 * smooth(speed, 0, 5)) * h.mu * gravity * 1.02;
    const stopFront = Math.min(squeeze * (this.loadFront / gravity), capFront * .95), stopRear = Math.min(squeeze * (this.loadRear / gravity), capRear * .9);
    const locked = this.handbrake * (1 - Math.min(1, this.throttle * .55));
    const facing = Math.abs(f) < .02 ? 0 : Math.sign(f);
    const alongFront = way * toFront - facing * stopFront;
    const alongRear = way * Math.min(toRear, capRear * .93) * (1 - locked) - facing * (stopRear * (1 - locked) + capRear * .62 * locked);
    // Lifting off lets the engine hold the car back, harder in a low gear.
    const engineBrake = (1 - Math.min(1, this.throttle * 4)) * (.25 + .75 * Math.min(1, this.rpm / redline[car])) * smooth(speed, 1, 6);
    const drag = air.drag * (1 - this.draft) + facing * (.13 + engineBrake) + (surface === "asphalt" ? 0 : rollingResistance * f / (1 + speed / 27));

    // ---- Across the car: each axle slides at its own angle ----
    const ahead = (1 - h.frontWeight) * spec.wheelbase, behind = h.frontWeight * spec.wheelbase;
    const steer = this.steer, sd = Math.sin(steer), cd = Math.cos(steer);
    const noseAcross = l - this.yawRate * ahead, tailAcross = l + this.yawRate * behind;
    const slipFront = Math.atan2(noseAcross * cd + f * sd, Math.max(2.5, Math.abs(f * cd - noseAcross * sd)));
    const slipRear = Math.atan2(tailAcross, Math.max(2.5, speed));
    const sideFront = -capFront * cornering(alongFront, capFront) * tyre(slipFront, 12.5);
    const sideRear = -capRear * cornering(alongRear, capRear) * (1 - .3 * Math.min(1, spin)) * (1 - .5 * locked) * tyre(slipRear, 15.5);
    const acrossFront = sideFront * cd - alongFront * sd;
    let forward = alongFront * cd + sideFront * sd + alongRear, right = acrossFront + sideRear - air.cross;
    let twist = (-acrossFront * ahead + sideRear * behind) / 1.42;

    // The handbrake, or too much power in a rear-driven car, breaks the tail
    // loose. Throttle holds the slide and lifting off lets the tyres bite.
    const rolls = smooth(f, 3, 8);
    const begins = this.handbrake > .4 && (Math.abs(k.turn) > .12 || Math.abs(beta) > .08)
      || h.frontDrive === 0 && this.throttle > .9 && Math.abs(k.turn) > .6 && Math.abs(slipRear) > .13 && this.gear < 4 && f > 7;
    const holds = this.drift > .2 && ask > 0 && Math.abs(beta) > .1;
    const loose = rolls * Number(begins || holds);
    this.drift += (loose - this.drift) * (1 - Math.exp(-(loose > this.drift ? 9 : 4.5) * dt));
    if (this.drift < .002 && !loose) this.drift = 0;
    const drift = this.drift, travel = Math.max(6, Math.hypot(f, l));
    const tail = Math.abs(beta) > .06 ? Math.sign(beta) : Math.sign(k.turn);
    // Steering in a slide sets its angle. This stands in for the hundred small
    // corrections a driver makes, while the tyres still decide the path.
    const angle = Math.max(-.86, Math.min(.86, tail * (.14 + .32 * this.throttle + .10 * this.handbrake) + k.turn * .25));
    const held = Math.max(-2.3, Math.min(2.3, -right / travel + (angle - beta) * 3.2));
    twist += drift * ((held - this.yawRate) * 11 - twist * .85);
    // The car is aimed, not balanced: a light hand keeps the nose on the arc the
    // steering asks for, within what the tyres can hold.
    const arc = mu * gravity / Math.max(1, speed);
    const wanted = Math.max(-arc, Math.min(arc, f * Math.tan(steer) / spec.wheelbase / (1 + speed * speed / 2900)));
    twist += (wanted - this.yawRate) * 9 * (1 - drift) * smooth(speed, 3, 9) * (1 - .8 * Math.min(1, this.stun * 2));
    // At speed the nose must not swing past the arc the tyres can hold and then
    // snap back. That overshoot is what makes a fast car feel nervous.
    const beyond = Math.abs(this.yawRate) - arc * .95;
    if (beyond > 0) twist -= Math.sign(this.yawRate) * beyond * beyond / (beyond + .07) * 60 * smooth(speed, 25, 42) * (1 - drift) * (1 - Math.min(1, this.stun * 2));
    // Stability control catches a tail that steps out by itself.
    const over = Math.abs(beta) - .13;
    if (over > 0 && speed > 6) twist -= Math.sign(beta) * over * 34 * (1 - drift);

    // ---- Move the car ----
    this.surge = forward - drag; this.sway = -right;
    const before = f;
    f += (forward - drag + windAlong) * dt;
    if (this.throttle < .02 && before * f < 0 || braking && before * f < 0) f = 0;
    if (this.map === "city" && Math.abs(f) > 0.2) f += 9.81 * slope(this.z) * cos * dt;
    if (grade && (Math.abs(f) > .2 || ask !== 0)) {
      const was = f;
      f -= gravity * grade * normal * dt;
      if (!ask && was * f < 0) f = 0;
    }
    if (this.map === "valley" && Math.abs(f) > 0.2)
      f += 4.905 * (valleyHeight(this.z+1)-valleyHeight(this.z-1)) * cos * dt;
    if (this.handbrake > 0.9 && Math.abs(f) < 1.4) f = 0;
    f = Math.max(-12, Math.min(maxMetersPerSecond, f));
    l += (right + windAcross) * dt;
    this.stun = Math.max(0, this.stun - dt);this.blow.age += dt;
    this.yawRate = Math.max(-3.2, Math.min(3.2, this.yawRate + twist * dt));
    // At parking speed tyres simply roll where they point.
    const motion = Math.hypot(f, l), rolling = 1 - smooth(motion, 1.6, 6);
    if (rolling > 0 && !this.stun) {
      const turning = f * Math.tan(steer) / spec.wheelbase;
      this.yawRate += (turning - this.yawRate) * rolling;
      l += (-turning * behind - l) * rolling;
    }
    if (Math.abs(f) < .12 && Math.abs(l) < .6 && !this.stun) { this.yawRate = 0; l = 0; }
    this.yaw += this.yawRate * dt;
    // Turning the car does not turn the way it is moving. Only the tyres do.
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    this.vx = -sin * f + cos * l;
    this.vz = -cos * f - sin * l;
    this.ride(car, forward + (f === 0 ? -forward : 0), -right, dt);

    const sliding = Math.max(Math.abs(slipRear), Math.abs(slipFront) * .85) - .155;
    this.wheelspin = way * Math.min(13, spin * 16 + (speed < 7 && drive > capRear * 1.02 ? 2.5 : 0));
    this.tireSlip = speed < 1.5 && !spin ? 0 : Math.max(
      drift * Math.min(1, .22 + Math.abs(beta) * 1.5 + this.handbrake * .2),
      Math.min(.8, Math.max(0, sliding) * 3.4) * smooth(speed, 3, 10),
      this.brake > .8 && speed > 15 ? Math.min(.34, speed / 130) : 0,
      Math.min(.6, spin * .8),
    );
    if (Math.abs(f) > 8) this.score += drift * Math.abs(l) * dt * 10;
    this.limitSpeed();
    this.resolveContacts(car,dt);
    this.limitSpeed();
    if (this.impact >= 0.72) {
      this.crashed = true;
      {const s=Math.sin(this.yaw),c=Math.cos(this.yaw),b=this.blow,body={half:spec.halfWidth,tall:spec.height,mass:carMass[car]};this.tumble=new Tumble();
      // Speed carries over the side as well: a car that slides broadside into something trips over it.
      const side=b.x*c-b.z*s;this.tumble.hit(body,side*1.15,b.x*s+b.z*c)}
      this.speed=Math.hypot(this.vx,this.vz)*3.6;
      this.tireSlip=0;
      this.crashAge=0;
      this.braking = true;
      return;
    }
    const covered = -(s * this.vx + c * this.vz) * dt;
    this.wheelDistance += covered;
    this.rearDistance += covered * (1 - Math.min(1, locked * 1.3)) + this.wheelspin * dt;
    this.speed = Math.min(MAX_SPEED_KMH, Math.hypot(this.vx, this.vz) * 3.6);
    // Shift up at the top of a gear and down only after a clear drop, so the
    // box never hunts between two gears.
    if(k.manual){
      // The box only looks after itself at a standstill and when rolling backwards.
      if(f<-.3)this.gear=-1;else if(this.gear<0&&(f>.6||ask>0))this.gear=1;
    }else if(f<-.3)this.gear=-1;
    else{
      let gear=Math.max(1,this.gear);
      while(gear<6&&this.speed>=shiftSpeeds[gear]){gear++;this.shiftTime=.16}
      // Under power the box holds a lower gear for longer than when coasting.
      while(gear>1&&this.speed<shiftSpeeds[gear-1]*(ask>0?.86:.74))gear--;
      this.gear=gear;
    }
  }
}

export function trafficPose(
  map: RoadMap,
  i: number,
  time: number,
  out: { x: number; z: number; y?: number; yaw: number; vx: number; vz: number },
) {
  if(map==="kaido"){openTrafficPose(i,time,out);return}
  if(map==="alpine"||map==="dunes"||map==="snow"){
    const [roadX,width,length]=map==="snow"?[snowX,snowWidth,snowLength] as const:map==="dunes"?[duneX,duneWidth,12000] as const:[passX,passWidth,passLength] as const;
    const dir=i%2?1:-1;
    const speed=16+i%10;
    const z=-((i*length/trafficCount(map)+85-dir*time*speed+length*1000)%length);
    out.x=roadX(z)-dir*2.4*width(z); out.z=z;
    out.vz=dir*speed;out.vx=out.vz*(roadX(z+1)-roadX(z-1))*.5;
    out.yaw=Math.atan2(out.vx,out.vz);return;
  }
  if (map === "valley") {
    const direction=i%2===0 ? 1 : -1;
    const speed=direction*(15+i%7);
    const d= 192 + i*circuit/trafficCount(map) + time*speed;
    const p=valleyPoint(d,direction*2.4), ahead=valleyPoint(d+direction*.2,direction*2.4);
    out.x=p.x; out.z=p.z;
    out.vx=(ahead.x-p.x)*Math.abs(speed)*5;
    out.vz=(ahead.z-p.z)*Math.abs(speed)*5;
    out.yaw=Math.atan2(out.vx,out.vz);
    return;
  }
  if (parkedTraffic(map,i)) {
    const [x, z] = parked[i - 16];
    out.x = x;
    out.z = z;
    out.yaw = z === 29 ? Math.PI : 0;
    out.vx = out.vz = 0;
    return;
  }
  if(map==="city"&&i>=parkedEnd)i=i-parkedEnd+16;
  const horizontal = map === "city" && i % 2 === 0;
  const sign = i % 4 < 2 ? 1 : -1;
  let speed = 7 + (i % 3),
    v = ((time * speed + i * 57) % 376) - 188;
  let lane = sign * (map === "country" ? 3 : 2.65);
  if (map === "city") {
    // One block per cycle. Each car stops 12 m before the next intersection.
    const local = time + (horizontal ? 0 : 8),
      t = local % 16;
    const u = Math.min(1, t / 7);
    speed = (48 * 6 * u * (1 - u)) / 7;
    v =
      ((Math.floor(local / 16) + i * 3 + u * u * (3 - 2 * u) + 0.75) %
        (horizontal
          ? cityGrid.east - cityGrid.west
          : cityGrid.south - cityGrid.north)) *
        48 -
      (horizontal ? -cityBounds.west : -cityBounds.north);
    lane += ((Math.floor(i / 2) % 11) + (horizontal?cityGrid.north+1:cityGrid.west+1)) * 48;
  }
  v *= sign;
  if (map === "city" && !horizontal && sign < 0)
    v += cityBounds.south + cityBounds.north;
  speed *= sign;
  out.x = horizontal ? v : lane;
  out.z = horizontal ? lane : v;
  out.yaw = (horizontal ? Math.PI / 2 : 0) + (sign < 0 ? Math.PI : 0);
  out.vx = horizontal ? speed : 0;
  out.vz = horizontal ? 0 : speed;
}
export function signalPhase(time: number, horizontal: boolean): 0 | 1 | 2 {
  const cycle = (time + (horizontal ? 0 : 8)) % 16;
  return cycle < 6 ? 2 : cycle < 7 ? 1 : 0;
}

export function green(time: number, horizontal: boolean) {
  return (time + (horizontal ? 0 : 8)) % 16 < 7;
}
