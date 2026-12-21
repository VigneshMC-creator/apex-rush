import {railwaySpec,railwayState,crossingGrade,railwayLandBlend} from "./Railway.ts";
export const cars = [
  "porsche",
  "bmw-e30",
  "amg",
] as const;
export const MAX_SPEED_KMH = 250;
const maxMetersPerSecond = MAX_SPEED_KMH / 3.6;
export type Car = (typeof cars)[number];
export type ExteriorCar = "bmw-e30";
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
} as const;
export type RoadMap = "city" | "highway" | "country" | "valley" | "alpine" | "dunes" | "snow";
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
  {map:"country",name:"Pine Cut",start:-112,end:-54,halfWidth:5.3},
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
  powered?: boolean;
  gas: number;
  turn: number;
  steeringSensitivity?:number;
  keyboardSteering?:boolean;
  drift: boolean;
  boost: boolean;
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
  gate("country-n","country","city-w",0,-183,"z",-1,9),
  gate("country-s","country","valley-w",0,183,"z",1,9),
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

export function roadSurface(map: RoadMap, x: number, z: number) {
  if(map==="snow")return Math.abs(snowOffset(x,z))<5.5*snowWidth(z)?"asphalt":"grass";
  if(map==="dunes")return Math.abs(duneOffset(x,z))<5.5*duneWidth(z)||desertStationPaved(x,z)?"asphalt":"grass";
  if(map==="alpine")return Math.abs(passOffset(x,z))<5.5*passWidth(z)?"asphalt":"grass";
  if (map === "valley") return valleySpur(x,z)||Math.abs(valleyOffset(x,z)) < 5.5 ? "asphalt" : "grass";
  if (map !== "city")
    return Math.abs(x) <= (map === "highway" ? 9 : 4.5) ? "asphalt" : "grass";
  const block = cityBlock(x, z);
  if (parkLinkAt(x, z)) return "asphalt";
  if (!block || (block.x === parking.x && block.z === parking.z))
    return "asphalt";
  return isPark(block) && Math.abs(x - block.x) > 1.5 ? "grass" : "concrete";
}

export function groundHeight(map: RoadMap, x: number, z: number, includeParkRoad = true) {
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
) {
  // Sample across the loaded tread so the edge of a curb can support a tire.
  const dx = Math.cos(yaw) * 0.105;
  const dz = -Math.sin(yaw) * 0.105;
  return Math.max(
    groundHeight(map, x, z),
    groundHeight(map, x + dx, z + dz),
    groundHeight(map, x - dx, z - dz),
  );
}

export function chassisContact(
  map: RoadMap,
  x: number,
  z: number,
  yaw: number,
  car: Car,
  result: { height: number; pitch: number; roll: number },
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
  );
  const fr = tireContactHeight(
    map,
    x + frontZ * sin + frontWidth * cos,
    z + frontZ * cos - frontWidth * sin,
    yaw,
  );
  const rl = tireContactHeight(
    map,
    x + rearZ * sin - rearWidth * cos,
    z + rearZ * cos + rearWidth * sin,
    yaw,
  );
  const rr = tireContactHeight(
    map,
    x + rearZ * sin + rearWidth * cos,
    z + rearZ * cos - rearWidth * sin,
    yaw,
  );
  const frontHeight = (fl + fr) / 2;
  const rearHeight = (rl + rr) / 2;
  const forwardSlope = (frontHeight - rearHeight) / (rearZ - frontZ);
  result.pitch = Math.atan(forwardSlope);
  result.roll = Math.atan((fr + rr - fl - rl) / (2 * (frontWidth + rearWidth)));
  result.height = Math.max(
    groundHeight(map, x, z) - 0.045,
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
export const vehicles=96;
export const trafficCount=(map:RoadMap)=>map==="city"?parkedEnd+16:(map==="alpine"||map==="snow")?96:map==="dunes"?64:map==="valley"?24:12;
const parkedTraffic=(map:RoadMap,i:number)=>map==="city"&&i>=16&&i<parkedEnd;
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

export class Drive {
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
  private advanceTraffic(dt: number, spec: (typeof vehicleSpecs)[Car]) {
    if(this.followTraffic(dt))return;
    const count = trafficCount(this.map);
    const rail=railwayState(this.map,this.railwayTime);
    for (let i = 0; i < count; i++) {
      const t = this.traffic[i];
      trafficPose(this.map, i, t.time, t);
      if (parkedTraffic(this.map,i)) continue;
      const forwardX = Math.sin(t.yaw), forwardZ = Math.cos(t.yaw);
      const dx = this.x - t.x, dz = this.z - t.z;
      const ahead = dx * forwardX + dz * forwardZ;
      const across = Math.abs(dx * forwardZ - dz * forwardX);
      const cos = Math.abs(Math.cos(t.yaw - this.yaw));
      const sin = Math.abs(Math.sin(t.yaw - this.yaw));
      const width = spec.halfWidth * cos + spec.halfLength * sin;
      const length = spec.halfLength * cos + spec.halfWidth * sin;
      const updateGap=Math.floor(this.trafficTime*15)!==Math.floor((this.trafficTime-dt)*15)||this.trafficTime<dt*2;
      let gap = ahead >= 0 && across < width + 1.15 ? ahead - length - 3.4 : Infinity;

      if(rail?.closed&&Math.abs(rail.z-t.z)>=9){const ahead=(rail.z-t.z)*forwardZ;if(ahead>0)gap=Math.min(gap,Math.max(0,ahead-12))}
      const remote=this.remoteObstacle;
      if(remote){
        const otherSpec=vehicleSpecs[remote.car],x=remote.x-t.x,z=remote.z-t.z;
        const a=x*forwardX+z*forwardZ,b=Math.abs(x*forwardZ-z*forwardX);
        const ca=Math.abs(Math.cos(t.yaw-remote.yaw)),sa=Math.abs(Math.sin(t.yaw-remote.yaw));
        const w=otherSpec.halfWidth*ca+otherSpec.halfLength*sa;
        const l=otherSpec.halfLength*ca+otherSpec.halfWidth*sa;
        if(a>=0&&b<w+1.15)gap=Math.min(gap,a-l-3.4);
      }
      // A following driver must also yield to a queue behind the player.
      if(updateGap)for (let j = 0; j < count; j++) {
        const other = this.traffic[j];
        if (j === i || Math.abs(other.x-t.x)>40 || Math.abs(other.z-t.z)>40 || Math.abs(Math.sin((t.yaw-other.yaw)/2))>.3) continue;
        const x = other.x - t.x, z = other.z - t.z;
        const distance = x * forwardX + z * forwardZ;
        if (distance > 0 && Math.abs(x * forwardZ - z * forwardX) < 1.9)
          gap = Math.min(gap, distance - 5.4);
      }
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
      } else {
        t.time += dt * scale;
      }
      trafficPose(this.map, i, t.time, t);
      t.rate=Math.max(0,Math.min(1,(t.time-t.previous)/dt));
      t.vx *= scale;
      t.vz *= scale;
    }
  }
  renderTraffic(i: number, pose: Parameters<typeof trafficPose>[3]) {
    const t = this.traffic[i];
    trafficPose(this.map, i, t.previous + (t.time - t.previous) * this.alpha, pose);
  }
  traffic = Array.from({ length: vehicles }, () => ({
    time: 0, previous: 0, queueScale:1,rate:0,
    x: 0,
    z: 0,
    yaw: 0,
    vx: 0,
    vz: 0,
  }));
  x = 0;
  z = 0;
  yaw = 0;
  yawRate = 0;
  private handbrake = 0;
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
  private tanks:Record<Car,number>={"bmw-e30":1,porsche:1,amg:1};
  refuel(car:Car){ this.fuel=this.tanks[car]=1; }
  stationFuel(car:Car){
    if(this.map!=="dunes"||!desertStationPump(this.x,this.z))return "Find the Apex Oasis pumps at 6 km.";
    if(this.crashed||this.speed>4||this.closedCourse)return "Park beside a fuel pump to refuel.";
    this.refuel(car);return "Refueled · Tank full";
  }
  private instruments(input:Input,car:Car,dt:number){
    const on=input.powered!==false && !this.crashed && this.tanks[car]>0;
    const load=Number(!this.braking && input.gas*(this.gear<0?-1:1)>0);
    const ratio=[0,175,94,66,50,40,32][Math.abs(this.gear)]??175;
    const target=on?Math.min(7400,Math.max(850,this.speed*ratio)+load*390):0;
    this.rpm=on?this.rpm+(target-this.rpm)*(1-Math.exp(-dt*12)):0;
    // Approximate a 55 L tank from idle flow, engine speed and load.
    const flow=on?.85+this.rpm*.0005+load*this.rpm*.005*(this.nitroActive?1.6:1):0;
    this.fuel=this.tanks[car]=Math.max(0,this.tanks[car]-flow*dt/(3600*55));
  }
  wetness = 0;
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
  reset(map = this.map) {
    Object.assign(this, new Drive(map), { scenery: this.scenery, wetness: this.wetness, tanks:this.tanks,fuel:this.fuel });
  }
  repairAtCrash(){
    this.crashed=false;this.crashAge=0;this.impact=0;this.scratches.fill(0);this.nitroActive=false;
    this.vx=this.vz=this.speed=this.yawRate=this.steer=this.previousSteer=0;
    this.pitch=this.previousPitch=this.roll=this.previousRoll=this.tireSlip=0;
    this.handbrake=0;this.braking=false;this.gear=1;this.rpm=0;
    this.previousX=this.x;this.previousZ=this.z;this.previousYaw=this.yaw;
    this.acc=0;
  }
  crossRegion(entry:GatewayEntry){
    const rpm=this.rpm,gear=this.gear,distance=this.wheelDistance,scratches=[...this.scratches],nitro=this.nitro;
    this.reset(entry.map);
    this.setVisualMotion(entry.x,entry.z,entry.yaw,entry.speed,0,distance,false);
    this.vx=-Math.sin(entry.yaw)*entry.speed/3.6;
    this.vz=-Math.cos(entry.yaw)*entry.speed/3.6;
    this.rpm=rpm;this.gear=gear;this.scratches=scratches;this.nitro=nitro;
  }
  step(input: Input, car: Car, delta: number) {
    this.acc += Math.min(delta, 0.05);
    while (this.acc >= 1 / 120) {
      this.previousX = this.x;
      this.previousZ = this.z;
      this.previousYaw = this.yaw;
      this.previousPitch = this.pitch;
      this.previousRoll = this.roll;
      this.previousWheelDistance = this.wheelDistance;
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
  wheelTravel(offset: number) {
    const distance =
      this.previousWheelDistance + (this.wheelDistance - this.previousWheelDistance) * this.alpha;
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

  private markContact(nx:number,nz:number,incoming:number,tangent:number,threshold=15){
    const severity=Math.min(1,Math.max(0,incoming)/threshold);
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
  }
  private strike(nx:number,nz:number,restitution=.16){
    const incoming=-(this.vx*nx+this.vz*nz);
    const tangent=this.vx*nz-this.vz*nx;
    this.markContact(nx,nz,incoming,tangent);
    if(incoming<=0)return;
    const bounce=incoming>1?Math.min(5,incoming*restitution):0;
    const slide=tangent*Math.max(.48,1-Math.max(0,incoming-5)*.022);
    this.vx=nx*bounce+nz*slide;
    this.vz=nz*bounce-nx*slide;
    const severity=Math.min(1,incoming/15);
    if(incoming>5){
      this.yawRate+=Math.max(-1.6,Math.min(1.6,tangent*.085))*severity;
      this.roll+=this.hitX*.10*severity;
      this.pitch+=this.hitZ*.105*severity;
    }
  }
  // Wrecks retain tangential momentum but never accept throttle or steering.
  private slide(car:Car,dt:number){
    this.crashAge+=dt;
    const speed=Math.hypot(this.vx,this.vz);
    const drag=Math.max(0,1-(8.4-2*this.wetness+speed*.65)*dt/Math.max(speed,.001));
    this.vx*=drag;this.vz*=drag;
    this.yaw+=this.yawRate*dt;
    this.yawRate*=Math.exp(-3.3*dt);
    this.steer*=Math.exp(-4*dt);
    this.pitch*=Math.exp(-6*dt);this.roll*=Math.exp(-6*dt);
    this.resolveContacts(car,dt);
    this.speed=3.6*Math.hypot(this.vx,this.vz);
    this.wheelDistance-=(this.vx*Math.sin(this.yaw)+this.vz*Math.cos(this.yaw))*dt*.48;
    this.tireSlip=Math.min(.85,this.speed/48);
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
    } else {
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
      const t = this.traffic[i];

      const dx = this.x - t.x,
        dz = this.z - t.z;
      if (Math.abs(dx) > 5 || Math.abs(dz) > 5) continue;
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
          0.92 * Math.abs(x * c - z * d) +
          2.05 * Math.abs(x * d + z * c) -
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
        // Closing speed affects damage, while the NPC never transfers its velocity.
        const relative=-(this.vx-t.vx)*nx-(this.vz-t.vz)*nz;
        this.markContact(nx,nz,relative,this.vx*nz-this.vz*nx,20);
        this.strike(nx,nz,0);
      }
    }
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

  tick(k: Input, car: Car, dt: number) {
    const spec = vehicleSpecs[car],
      sin = Math.sin(this.yaw),
      cos = Math.cos(this.yaw);
    let f = -sin * this.vx - cos * this.vz,
      l = cos * this.vx - sin * this.vz;
    const old = f;
    const surface = roadSurface(this.map, this.x, this.z);
    const baseGrip = surface === "concrete" ? 0.86 : surface === "grass" ? 0.42 : 1;
    const grip = baseGrip * (this.map==="snow"?.73:1) * (1-.22*this.storm) * (1 - this.wetness * (surface === "concrete" ? 0.32 : 0.24));
    const rollingResistance =
      surface === "concrete" ? 0.18 : surface === "grass" ? 0.62 : 0.12;
    // Blend parking lock into the angle needed for a grip-limited turn.
    // Keep a small margin for full-lock cornering and intentional sliding.
    // Crosswind acts on the chassis in world space, then projects onto the
    // car's forward and lateral axes. Stationary cars stay parked.
    if(Math.abs(f)>.5){
      l+=(this.windX*cos-this.windZ*sin)*dt;
      f-= (this.windX*sin+this.windZ*cos)*dt;
      f*=Math.exp(-.035*this.storm*dt);
    }
    const speed = Math.abs(f);
    const lockTangent = Math.tan(spec.steer);
    const sensitivity=Math.max(.2,Math.min(1,k.steeringSensitivity??.5));
    const keyboard=!!k.keyboardSteering;
    // Digital steering needs a stronger, progressive turn-in at road speed.
    const cornerAssist=keyboard?1.38+sensitivity*.52:1;
    const reserve = (1.24 + (sensitivity-.5)*.85)*cornerAssist + this.handbrake * .9;
    const demand = speed * speed * lockTangent / (spec.wheelbase * spec.traction * reserve);
    const lock = Math.atan(lockTangent / Math.hypot(1, demand));
    const correction = k.drift ? Math.max(-.22, Math.min(.22, l * .035)) : 0;
    const input = Math.max(-1, Math.min(1, k.turn - correction));
    const target = input * lock;
    const pace = Math.min(1, speed / 24);
    const reversing = target * this.steer < 0;
    const centering = Math.abs(target) < Math.abs(this.steer);
    const response = (reversing ? 15 + pace * 3 : centering ? 11 + pace * 5 : 10 - pace * 2)*(0.65+sensitivity*.7)*(keyboard?1.42:1);
    // Limit the first few ticks of a key press for small lane corrections.
    const step = (target - this.steer) * (1 - Math.exp(-response * dt));
    const maxStep = lock * (reversing ? 10 : 5.6 - pace * 1.9) * (0.65+sensitivity*.7)*(keyboard?1.5:1)*dt;
    this.steer += centering && !reversing ? step : Math.max(-maxStep, Math.min(maxStep, step));
    const braking = k.gas * f < -0.5;
    this.handbrake +=
      (Number(k.drift) - this.handbrake) *
      (1 - Math.exp(-(k.drift ? 12 : 5) * dt));
    this.braking = braking || this.handbrake > 0.15;
    // Project grade onto the heading, including reversing and cross-slope turns.
    const height=this.map==="snow"?snowY:this.map==="alpine"?passY:this.map==="dunes"?duneY:undefined;
    const grade=height?(height(this.z-1)-height(this.z+1))*.5*cos:0;
    const normal=1/Math.hypot(1,grade);
    const traction = spec.traction * grip * normal;
    const engine =
      spec.acceleration *
      (this.nitroActive?1.85:1) *
      Math.max(0.12, 1 - Math.abs(f) / 125) *
      grip;
    const driveForce = Math.min(traction, braking ? 13 * grip : engine) * k.gas;
    const rolling = (rollingResistance * f) / (1 + Math.abs(f) / 27);
    f += (driveForce - 0.00064 * f * Math.abs(f) - rolling) * dt;
    if (this.map === "city" && Math.abs(f) > 0.2)
      f += 9.81 * slope(this.z) * cos * dt;
    if(grade && (Math.abs(f)>.2 || k.gas!==0)){
      const before=f;
      f-=9.81*grade*normal*dt;
      if(!k.gas && before*f<0)f=0;
    }
    if (this.map === "valley" && Math.abs(f) > 0.2)
      f += 4.905 * (valleyHeight(this.z+1)-valleyHeight(this.z-1)) * cos * dt;
    const brakeTravel = 4.7 * grip * this.handbrake * dt;
    f -= Math.sign(f) * Math.min(Math.abs(f), brakeTravel);
    if (this.handbrake > 0.9 && Math.abs(f) < 1.4) f = 0;
    f = Math.max(-12, Math.min(maxMetersPerSecond, f));

    // Braking and cornering draw on the same available tire force. The
    // geometric steering angle still governs parking and other low speeds.
    const requestedYaw = (f * Math.tan(this.steer)) / spec.wheelbase;
    // Retain lateral authority under acceleration so a held throttle does not cancel the keyboard turn.
    const forceShare = driveForce / traction * (keyboard?.68:1);
    const lateralLimit =
      traction * cornerAssist * Math.sqrt(Math.max(0.16, 1 - forceShare ** 2));
    const yawLimit = lateralLimit / Math.max(Math.abs(f), 1);
    const desiredYaw = Math.max(-yawLimit, Math.min(yawLimit, requestedYaw));
    const drift =
      this.handbrake * Math.min(1, Math.max(0, (Math.abs(f) - 3) / 5));
    const targetYaw = desiredYaw * (1 + 0.22 * drift);
    const settling = targetYaw * this.yawRate < 0 || Math.abs(targetYaw) < Math.abs(this.yawRate);
    const yawResponse = (settling ? 15 + pace * 3 : 11)*(keyboard?1.28:1);
    this.yawRate += (targetYaw - this.yawRate) * (1 - Math.exp(-yawResponse * dt));
    const rate = Math.abs(f) < 0.12 ? 0 : this.yawRate;
    this.yaw += rate * dt;
    l += rate * f * dt;
    l *= Math.exp(-spec.lateral * (1 - 0.8 * drift) * grip * (keyboard?1.16:1) * dt);
    const overload = Math.max(0, Math.abs(requestedYaw * f) - lateralLimit);
    this.tireSlip = Math.max(
      drift * Math.min(1, Math.abs(f) / 30 + Math.abs(l) / 4),
      Math.min(0.65, overload / (traction * 1.7)),
      braking && Math.abs(f) > 17 ? Math.min(0.38, Math.abs(f) / 120) : 0,
    );
    f *= Math.exp(-0.56 * drift * dt);
    if (Math.abs(f) > 8) this.score += drift * Math.abs(l) * dt * 10;
    const s = Math.sin(this.yaw),
      c = Math.cos(this.yaw);
    this.vx = -s * f + c * l;
    this.vz = -c * f - s * l;
    this.limitSpeed();
    this.resolveContacts(car,dt);
    this.limitSpeed();
    if (this.impact >= 0.72) {
      this.crashed = true;
      this.speed=Math.hypot(this.vx,this.vz)*3.6;
      this.tireSlip=0;
      this.crashAge=0;
      this.braking = true;
      return;
    }
    this.wheelDistance -= (s * this.vx + c * this.vz) * dt;
    this.speed = Math.min(MAX_SPEED_KMH, Math.hypot(this.vx, this.vz) * 3.6);
    this.gear = f < -0.3 ? -1 : Math.min(6, 1 + Math.floor(this.speed / 35));
    this.pitch +=
      (-Math.max(-0.06, Math.min(0.06, ((f - old) / dt) * 0.006)) -
        this.pitch) *
      dt *
      7;
    this.roll +=
      (Math.max(-0.09, Math.min(0.09, rate * f * 0.009)) - this.roll) * dt * 7;
    this.pitch -= this.impact * 0.0004;
  }
}

export function trafficPose(
  map: RoadMap,
  i: number,
  time: number,
  out: { x: number; z: number; yaw: number; vx: number; vz: number },
) {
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
  let lane = sign * (map === "country" ? 2.2 : 2.65);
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
