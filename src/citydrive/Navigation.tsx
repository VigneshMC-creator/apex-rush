import {inWild,nearestTrail,wildRoute,wildTrails} from "./WildMap";
import {railwaySpec} from "./Railway";
import { useEffect, useMemo, useState } from "react";
import {openPlaces,openRegion,openRoads,openRoute,snapToRoad} from "./OpenWorldMap";
import {KaidoNavigation} from "./KaidoNavigation";
import * as T from "three";
import type { Controls } from "./DriveScene";
import { desertStation,desertStationPoint,roadTunnels,tunnelSection,worldGates,gatePair,worldRoute as regionRoute,scenicLength,scenicCenter,scenicPath,type RoadMap,snowX,duneX,passX,valleyLoop, valleyRoute, valleyStops, cityBounds, cityGrid, elevation, linkCenter, parkLinkAt, parkLinks } from "./physics";
export type Point = {/** Height, where roads cross over each other. */y?:number; x: number; z: number; name?: string };
const streets = [
  "Westgate",
  "Orchard",
  "Lake",
  "Grove",
  "Palm",
  "Market",
  "Central",
  "Garden",
  "Studio",
  "Cedar",
  "Museum",
  "Harbour",
  "Eastgate",
];
const avenues = [
  "Summit",
  "Ridge",
  "Vista",
  "Cinema",
  "Sunset",
  "Station",
  "Marina",
  "Rose",
  "Hill",
  "Maple",
  "Southbank",
  "Foundry",
  "Skyline",
];
const snap = (n: number) => Math.round(n / 48) * 48;
const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v));
export const tollywoodLookout = { name: "Tollywood lookout", x: 0, z: -192 };
export const places: Point[] = [
  { name: "Central parking", x: -24, z: 29 },
  tollywoodLookout,
  { name: "Garden Park", x: 48, z: 48 },
  { name: "Lake Park", x: -192, z: 96 },
  { name: "Sunset Park", x: -48, z: 0 },
  { name: "Ridge Road", x: -48, z: -144 },
  { name: "Southbank", x: 96, z: 288 },
  { name: "Foundry District", x: -48, z: 336 },
  { name: "Skyline Park", x: 48, z: 384 },
  {name:"Sand Dunes exit",x:0,z:cityBounds.south-4},
  ...parkLinks.map(link => ({ name: link.name, x: 72, z: link.z })),
  { name: "Highway exit", x: 288, z: 0 },
  { name: "Country exit", x: -288, z: 0 },
];
const returns = [{ x: 0, z: -183, name: "Return to V City" }];
export const mapTitle:Record<RoadMap,string>={
  kaido:"Kaido Open World",
  city:"V City",highway:"Highway",country:"Country road",valley:"Ember Valley",alpine:"Alpine Pass",dunes:"Sand Dunes",snow:"Frost Summit"
};
export function scenicPin(map:RoadMap,z:number):Point{
  const length=scenicLength(map);
  const roadZ=Math.max(-length,Math.min(0,Math.round(z/10)*10));
  return {x:scenicCenter(map,roadZ),z:roadZ,name:mapTitle[map]+" · "+(-roadZ/1000).toFixed(2)+" km"};
}
function tunnelStops(map:RoadMap):Point[]{
  return roadTunnels.filter(t=>t.map===map).map(t=>{
    const z=(t.start+t.end)*.5;return {name:t.name,x:tunnelSection(t,z).x,z};
  });
}
function scenicStops(map:RoadMap):Point[]{
  const length=scenicLength(map);
  const destinations=map==="dunes"?["V City entrance","Frost Summit exit"]:
    map==="snow"?["Sand Dunes entrance","Alpine Pass exit"]:["V City entrance","Frost Summit exit"];
  const points=[{...scenicPin(map,0),name:destinations[0]}];
  const interval=map==="dunes"?3000:5000;
  for(let km=interval;km<length;km+=interval)points.push({...scenicPin(map,-km),name:mapTitle[map]+" · "+km/1000+" km"});
  points.push({...scenicPin(map,-length),name:destinations[1]});
  if(map==="dunes"){const p=desertStationPoint(17,-6016);points.push({name:desertStation.name,x:p.x,z:p.z})}
  const railway=railwaySpec(map);if(railway)points.push({name:railway.name,x:scenicCenter(map,railway.z),z:railway.z});
  return [...points,...tunnelStops(map)];
}
export function routeForMap(map:RoadMap,start:Point,end:Point,range=Infinity):Point[]{
  if(map==="kaido"){
    // Off-road trails and roads meet at one gate, so a route may use both.
    const gate={x:-2056,z:60},a=inWild(start.x,start.z),b=inWild(end.x,end.z);
    if(a&&b)return wildRoute(start,end,range);
    if(a)return [...wildRoute(start,gate,range),...openRoute(gate,end,range)];
    if(b)return [...openRoute(start,gate,range),...(range===Infinity||Math.hypot(start.x-gate.x,start.z-gate.z)<range?wildRoute(gate,end,range):[])];
    return openRoute(start,end,range);
  }

  if(scenicLength(map))return scenicPath(map,start,end,range);
  if(map==="valley")return valleyRoute(start,end);
  if(map==="city")return route(start,end);
  return [start,{x:0,z:start.z},{x:0,z:end.z},end];
}
/** Puts the car on the road or trail nearest to a place, facing along it. */
export function fastTravel(c:Controls,p:Point){
  const off=inWild(p.x,p.z),at=off?nearestTrail(p.x,p.z):snapToRoad(p.x,p.z,p.y),lane=off?0:2.4;
  c.spawn={x:at.x-Math.cos(at.yaw)*lane,z:at.z+Math.sin(at.yaw)*lane,y:"y" in at?at.y:undefined,yaw:at.yaw,speed:0};c.destination=undefined;c.reset++;
}
export function mapZoom(c:Controls,s:Point){
  if(scenicLength(c.map))return 1.43;
  return c.destination?.name?Math.min(2.25,193/(Math.abs(s.x-c.destination.x)+4),98/(Math.abs(s.z-c.destination.z)+4)):1.43;
}
export function nextGatewayDestination(from:RoadMap,target:RoadMap):Point|undefined{
  const g=regionRoute(from,target)[0];
  return g?{x:g.x,z:g.z,name:"Next · "+mapTitle[gatePair(g).map]}:undefined;
}
const atlas:Partial<Record<RoadMap,[number,number]>>={
  city:[160,142],highway:[63,43],country:[63,239],valley:[48,142],
  alpine:[246,43],snow:[277,142],dunes:[246,239],
};
function WorldNavigation({c,close,local,refresh}:{c:Controls;close:()=>void;local:()=>void;refresh:()=>void}){
  const selected=c.worldTarget??"";
  const path=selected?regionRoute(c.map,selected):[];
  const choose=(map:RoadMap|"")=>{
    if(c.friends?.sceneLocked)return;
    c.worldTarget=map&&map!==c.map?map:undefined;
    c.destination=c.worldTarget?nextGatewayDestination(c.map,c.worldTarget):undefined;
    refresh();
  };
  return <section id="navigation-settings" className="routing world-routing" aria-label="World GPS">
    <strong>World map</strong><small>{mapTitle[c.map]}</small>
    <svg viewBox="0 0 326 282" aria-label="Connected region map">
      {worldGates.filter(g=>g.id<g.pair).map(g=>{
        const a=atlas[g.map]!,b=atlas[gatePair(g).map]!;
        const active=path.some(p=>p.id===g.id||p.pair===g.id);
        return <path key={g.id} d={"M"+a[0]+" "+a[1]+" L"+b[0]+" "+b[1]} fill="none"
          style={{stroke:active?"#ffc45f":"#576e82",strokeWidth:active?5:3}}/>;
      })}
      {(Object.keys(atlas) as RoadMap[]).map(map=>{
        const [x,y]=atlas[map]!,current=map===c.map,target=map===selected;
        return <g key={map} className="scenic-stop" onClick={()=>choose(map)}>
          <circle cx={x} cy={y} r={current||target?9:6} fill={current?"#1fcdf7":target?"#ffb84d":"#a2b6c9"} stroke="#101c2a" strokeWidth="2"/>
          <text x={x} y={y+(map==="country"||map==="dunes"?22:-15)} textAnchor="middle">{mapTitle[map]}</text>
        </g>
      })}
    </svg>
    <select aria-label="World destination" disabled={c.friends?.sceneLocked} value={selected} onChange={e=>choose(e.target.value as RoadMap|"")}>
      <option value="">Choose a region</option>
      {(Object.keys(atlas) as RoadMap[]).filter(m=>m!==c.map).map(m=><option value={m} key={m}>{mapTitle[m]}</option>)}
    </select>
    {path.length>0&&<small className="scenic-distance">{[c.map,...path.map(g=>gatePair(g).map)].map(m=>mapTitle[m]).join(" → ")}</small>}
    <button onClick={close}>Drive route</button><button onClick={local}>Local GPS</button>
    <button onClick={()=>choose("")}>Clear route</button>
  </section>;
}
function distanceOf(points:Point[]){
  let distance=0;
  for(let i=1;i<points.length;i++)distance+=Math.hypot(points[i].x-points[i-1].x,points[i].z-points[i-1].z);
  return distance;
}
function distanceLabel(distance:number){return distance>=1000?(distance/1000).toFixed(1)+" km":Math.round(distance)+" m"}

export function pin(x: number, z: number): Point {
  x = clamp(snap(x), cityBounds.west, cityBounds.east);
  z = clamp(snap(z), cityBounds.north, cityBounds.south);
  return {
    x,
    z,
    name:
      streets[x / 48 - cityGrid.west] +
      " / " +
      avenues[z / 48 - cityGrid.north],
  };
}
const inside = (p: Point) => p.x < -7 && p.x > -41 && p.z > 6 && p.z < 42;
export function route(start: Point, end: Point): Point[] {
  const link = parkLinks.find((candidate) => end.name === candidate.name);
  if (link) {
    const entry = start.x < 72 ? 48 : 96;
    const approach = route(start, { x: entry, z: link.z });
    for (let n = 1; n <= 12; n++) {
      const x = entry + (72 - entry) * n / 12;
      approach.push({ x, z: linkCenter(x, link) });
    }
    return approach;
  }
  const points = [start];
  let x = start.x,
    z = start.z;
  const add = (a: number, b: number) => {
    if (Math.hypot(a - x, b - z) > 0.1) points.push({ x: a, z: b });
    x = a;
    z = b;
  };
  if (inside(start) && inside(end)) {
    add(end.x, z);
    add(end.x, end.z);
    return points;
  }
  if (inside(start) && !inside(end)) {
    add(-24, z);
    add(-24, 0);
  }
  const tx = end.x,
    tz = inside(end) ? 0 : end.z;
  if (Math.abs(x - snap(x)) < Math.abs(z - snap(z))) {
    add(snap(x), z);
    add(x, tz);
  } else {
    add(x, snap(z));
    if (inside(end) && Math.abs(z) > 1) {
      add(snap(x), z);
      add(x, 0);
    }
    add(tx, z);
  }
  add(tx, tz);
  add(tx, end.z);
  return points;
}
function street(p: Point) {
  if (inside(p)) return "Central parking";
  const link = parkLinkAt(p.x, p.z);
  if (link) return link.name;
  return Math.abs(p.x - snap(p.x)) < Math.abs(p.z - snap(p.z))
    ? streets[
        clamp(Math.round(p.x / 48) - cityGrid.west, 0, streets.length - 1)
      ] + " St"
    : avenues[
        clamp(Math.round(p.z / 48) - cityGrid.north, 0, avenues.length - 1)
      ] + " Rd";
}
export function drawMap(
  ctx: CanvasRenderingContext2D,
  c: Controls,
  s: Point & { yaw: number },
) {
  const city = c.map === "city",
    target = c.destination;
  const zoom = mapZoom(c,s);
  const X = (v: number) => 240 + (v - s.x) * zoom,
    Z = (v: number) => 147 + (v - s.z) * zoom;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, 490, 336);
  ctx.clip();
  ctx.lineWidth = city ? Math.max(3, zoom * 6) : 20;
  ctx.strokeStyle = "#31455a";
  ctx.beginPath();
  if(c.map==="kaido"){
    if(inWild(s.x-300,s.z))for(const t of wildTrails){ctx.lineWidth=Math.max(4,zoom*6);ctx.beginPath();let on=false;for(let i=0;i<t.x.length;i++){const near=Math.abs(t.x[i]-s.x)<210&&Math.abs(t.z[i]-s.z)<160;if(near){if(on)ctx.lineTo(X(t.x[i]),Z(t.z[i]));else ctx.moveTo(X(t.x[i]),Z(t.z[i]))}on=near}ctx.stroke()}
    for(const road of openRoads){
      ctx.lineWidth=Math.max(4,zoom*road.half*2);ctx.beginPath();let drawing=false;
      for(let i=0;i<road.x.length;i+=2){
        const near=Math.abs(road.x[i]-s.x)<210&&Math.abs(road.z[i]-s.z)<160;
        if(near){if(drawing)ctx.lineTo(X(road.x[i]),Z(road.z[i]));else ctx.moveTo(X(road.x[i]),Z(road.z[i]))}drawing=near;
      }
      ctx.stroke();
    }
    ctx.beginPath();
  } else if(c.map==="alpine"||c.map==="dunes"||c.map==="snow"){for(let i=s.z-280;i<s.z+280;i+=2)ctx.lineTo(X((c.map==="snow"?snowX:c.map==="dunes"?duneX:passX)(i)),Z(i))} else if(c.map==="valley"){
    ctx.lineWidth=Math.max(3,zoom*10);
    for(const p of valleyLoop) ctx.lineTo(X(p.x),Z(p.z));
    ctx.closePath();
  } else for (let i: number = cityGrid.west; i <= cityGrid.east; i++) {
    if (!city && i !== 0) continue;
    ctx.moveTo(X(i * 48), Z(cityBounds.north));
    ctx.lineTo(X(i * 48), Z(city ? cityBounds.south : 192));
  }
  if (city) {
    for (let i = cityGrid.north; i <= cityGrid.south; i++) {
      ctx.moveTo(X(cityBounds.west), Z(i * 48));
      ctx.lineTo(X(cityBounds.east), Z(i * 48));
    }
    for (const link of parkLinks) {
      ctx.moveTo(X(48), Z(link.z));
      for (let x = 50; x <= 96; x += 2) ctx.lineTo(X(x), Z(linkCenter(x, link)));
    }
  }
  ctx.stroke();
  let text = city
    ? street(s)
    : c.map === "highway"
      ? "Highway"
      : c.map==="kaido"?openRegion(s.x,s.z): c.map==="snow"?"Frost Summit · "+Math.max(0,30+s.z/1000).toFixed(1)+" km": c.map==="dunes"?"Sand Dunes · "+(12+s.z/1000).toFixed(1)+" km": c.map==="valley" ? "Ember Valley" : c.map==="alpine"?"Alpine Pass · "+Math.max(0,32+s.z/1000).toFixed(1)+" km" : "Country road";
  if (target) {
    const points = routeForMap(c.map,s,target,330);
    ctx.strokeStyle = "#ffbd57";
    ctx.lineWidth = 9;
    ctx.beginPath();
    const distance=distanceOf(routeForMap(c.map,s,target));
    points.forEach(p=>ctx.lineTo(X(p.x),Z(p.z)));
    ctx.stroke();
    ctx.fillStyle = "#ff6d56";
    ctx.beginPath();
    ctx.arc(X(target.x), Z(target.z), 12, 0, Math.PI * 2);
    ctx.fill();
    const next = points.find((p) => Math.hypot(p.x - s.x, p.z - s.z) > 5);
    const a = next ? Math.atan2(s.x - next.x, s.z - next.z) - s.yaw : 0;
    const turn =
      Math.cos(a) < -0.72
        ? "U-turn"
        : Math.abs(Math.sin(a)) < 0.56
          ? "Ahead"
          : Math.sin(a) > 0
            ? "Left"
            : "Right";
    text = distance < 5 ? "Arrived" : turn + "  " + distanceLabel(distance);
    ctx.fillStyle = "#fff";
    ctx.font = "bold 41px Arial";
    ctx.fillText(target.name || "Pin", 54, 53, 410);
  }
  ctx.fillStyle = "#091420";
  ctx.fillRect(0, 246, 490, 90);
  ctx.font = "bold 46px Arial";
  ctx.fillStyle = "#fff";
  ctx.fillText(text, 78, 305, 392);
  ctx.translate(240, 147);
  ctx.rotate(-s.yaw);
  ctx.fillStyle = "#63eeff";
  ctx.beginPath();
  ctx.moveTo(0, -32);
  ctx.lineTo(22, 24);
  ctx.lineTo(0, 12);
  ctx.lineTo(-22, 24);
  ctx.fill();
  ctx.restore();
}
function ScenicNavigation({c,here,close,set,world}:{c:Controls;here:Point;close:()=>void;set:(p?:Point)=>void;world:()=>void}){
  const [nearby,setNearby]=useState(false);
  const length=scenicLength(c.map);
  const list=useMemo(()=>scenicStops(c.map),[c.map]);
  const from=nearby?Math.max(-length,here.z-650):-length;
  const to=nearby?Math.min(0,here.z+650):0;
  const road=useMemo(()=>{
    const count=Math.max(1,Math.min(550,Math.ceil((to-from)/5)));
    return Array.from({length:count+1},(_,i)=>{
      const z=from+(to-from)*i/count;
      return {x:scenicCenter(c.map,z),z};
    });
  },[c.map,from,to]);
  const xs=road.map(p=>p.x);
  const minX=Math.min(...xs),maxX=Math.max(...xs);
  const xCenter=(minX+maxX)/2;
  const scaleX=nearby?Math.min(.7,120/Math.max(1,maxX-minX)):100/Math.max(1,maxX-minX);
  const friend=c.friends?.connected?c.friends.sampleRemote():undefined;
  const projectX=(x:number)=>158+(x-xCenter)*scaleX;
  const projectY=(z:number)=>20+(z-from)*320/Math.max(1,to-from);
  const svgPoints=(points:Point[])=>points.map(p=>projectX(p.x)+","+projectY(p.z)).join(" ");
  const visible=(p:Point)=>p.z>=from&&p.z<=to;
  const selected=c.destination;
  const routeMin=selected?Math.min(here.z,selected.z):0;
  const routeMax=selected?Math.max(here.z,selected.z):0;
  const path=selected?road.filter(p=>p.z>=routeMin&&p.z<=routeMax):[];
  if(selected){
    const start=Math.max(from,routeMin),end=Math.min(to,routeMax);
    if(start<end){
      path.unshift({x:scenicCenter(c.map,start),z:start});
      path.push({x:scenicCenter(c.map,end),z:end});
    }
  }
  return <section id="navigation-settings" className="routing scenic-routing" aria-label="Scenic GPS">
    <strong>Navigation</strong><small>{mapTitle[c.map]}</small>
    <button onClick={world}>World map</button><small>Regional GPS</small>
    <button onClick={()=>setNearby(v=>!v)}>{nearby?"Full route":"Nearby roads"}</button>
    <small>{(length/1000).toFixed(0)} km route</small>
    <svg viewBox="0 0 316 360" aria-label="Destination map" onClick={e=>{
      const matrix=e.currentTarget.getScreenCTM();if(!matrix)return;
      const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
      const z=from+(p.y-20)/320*(to-from);
      set(scenicPin(c.map,z));
    }}>
      <polyline points={svgPoints(road)} fill="none" stroke="#38536a" strokeWidth="10" strokeLinejoin="round" strokeLinecap="round"/>
      <polyline points={svgPoints(road)} fill="none" stroke="#7893a7" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round"/>
      {selected&&path.length>1&&<polyline points={svgPoints(path)} fill="none" stroke="#ffbc64" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round"/>}
      {list.filter(visible).map((p,i)=><g key={p.name} onClick={e=>{e.stopPropagation();set(p)}} className="scenic-stop">
        <circle cx={projectX(p.x)} cy={projectY(p.z)} r="5" fill="#ffbf64"/>
        <text x={i%2?305:11} y={projectY(p.z)+4} textAnchor={i%2?"end":"start"}>{p.name?.includes(" · ")?p.name.split(" · ")[1]:p.name}</text>
      </g>)}
      {friend?.map===c.map&&visible(friend)&&<g><circle cx={projectX(friend.x)} cy={projectY(friend.z)} r="7" stroke="#fff" strokeWidth="2" fill="#258fff"/><text x={projectX(friend.x)} y={projectY(friend.z)-10} textAnchor="middle">{friend.nickname??"Friend"}</text></g>}
      {visible(here)&&<circle cx={projectX(here.x)} cy={projectY(here.z)} r="6" stroke="#fff" strokeWidth="2" fill="#19cffe"/>}
      {selected&&visible(selected)&&<circle cx={projectX(selected.x)} cy={projectY(selected.z)} r="8" fill="none" stroke="#ff725d" strokeWidth="3"/>}
    </svg>
    <select aria-label="Destination" value={selected?.name??""} onChange={e=>set(list.find(p=>p.name===e.target.value))}>
      <option value="">Choose a destination</option>
      {list.map(p=><option key={p.name}>{p.name}</option>)}
      {selected&&!list.some(p=>p.name===selected.name)&&<option>{selected.name}</option>}
    </select>
    {selected&&<small className="scenic-distance">{distanceLabel(distanceOf(routeForMap(c.map,here,selected)))} remaining</small>}
    <button onClick={close}>Show in cockpit</button><button onClick={()=>set()}>Clear route</button>
  </section>;
}
export function Navigation({
  c,
  close,
  startLookout,
}: {
  c: Controls;
  close: () => void;
  startLookout: () => void;
}) {
  const [, refresh] = useState(0);
  const [world,setWorld]=useState(false);
  useEffect(() => {
    const timer = setInterval(() => refresh((t) => t + 1), 400);
    return () => clearInterval(timer);
  }, []);
  const city = c.map === "city",
    valley = c.map==="valley",
    list = [...(c.map==="kaido" ? openPlaces : valley ? valleyStops : city ? places : returns),...tunnelStops(c.map)],
    here = c.here || places[0];
  const friend=c.friends?.connected?c.friends.sampleRemote():undefined;
  const set = (p?: Point) => {
    c.worldTarget=undefined;
    c.destination = p;
    c.media = false;
    refresh((t) => t + 1);
  };
  if(c.map==="kaido")return <KaidoNavigation c={c} here={here} set={set} route={c.destination?routeForMap(c.map,here,c.destination):[]}
    travel={p=>{fastTravel(c,p);close()}}/>;
  if(world)return <WorldNavigation c={c} close={close} refresh={()=>refresh(t=>t+1)} local={()=>setWorld(false)}/>;
  if(scenicLength(c.map))return <ScenicNavigation key={c.map} c={c} here={here} close={close} set={set} world={()=>setWorld(true)}/>;
  return (
    <section id="navigation-settings" className="routing">
      <strong>Navigation</strong>
      <small>{city ? street(here) : c.map}</small>
      <button onClick={()=>setWorld(true)}>World map</button><small>Regional GPS</small>
      <svg
        viewBox={
          valley ? "-650 -1120 860 2240" : city
            ? `${cityBounds.west - 23} ${cityBounds.north - 19} ${cityBounds.east - cityBounds.west + 46} ${cityBounds.south - cityBounds.north + 42}`
            : "-100 -211 200 422"
        }
        aria-label="Destination map"
        onClick={(e) => {
          const m = e.currentTarget.getScreenCTM();
          if (!m) return;
          const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
            m.inverse(),
          );
          const hit = list.find((v) => Math.hypot(p.x - v.x, p.y - v.z) < 23);
          if(valley){set(list.reduce((a,b)=>Math.hypot(p.x-a.x,p.y-a.z)<Math.hypot(p.x-b.x,p.y-b.z)?a:b));return}
          set(hit || (city ? pin(p.x, p.y) : returns[0]));
        }}
      >
        {valley ? <polygon points={valleyLoop.map(p=>p.x+","+p.z).join(" ")} stroke="#8eaabb" strokeWidth={22} fill="none"/> : streets.map((_, i) =>
          city || i === -cityGrid.west ? (
            <path
              key={i}
              d={`M${(i + cityGrid.west) * 48} ${cityBounds.north}v${(city ? cityBounds.south : 192) - cityBounds.north}`}
            />
          ) : null,
        )}
        {city &&
          avenues.map((_, i) => (
            <path
              key={i}
              d={`M${cityBounds.west} ${(i + cityGrid.north) * 48}h${cityBounds.east - cityBounds.west}`}
            />
          ))}
        {city && parkLinks.map(link => (
          <path key={link.name} fill="none"
            d={Array.from({ length: 25 }, (_, i) => {
              const x = 48 + 2 * i;
              return `${i ? "L" : "M"}${x} ${linkCenter(x, link)}`;
            }).join("")}
          />
        ))}
        {c.destination && (
          <polyline
            fill="none"
            stroke="#ffbc64"
            strokeWidth="8"
            points={routeForMap(c.map,here,c.destination)
              .map((p) => p.x + "," + p.z)
              .join(" ")}
          />
        )}
        {list.map((p, i) => (
          <g key={i}>
            <circle cx={p.x} cy={p.z} fill="#ffbf64" r="10" />
            <text
              x={p.x}
              y={p.z + (i === 1 ? 35 : -14)}
              textAnchor={p.x < -180 ? "start" : p.x > 180 ? "end" : "middle"}
            >
              {p.name}
            </text>
          </g>
        ))}
        {friend?.map===c.map&&<g><circle cx={friend.x} cy={friend.z} r="12" stroke="#fff" strokeWidth="3" fill="#258fff"/><text x={friend.x} y={friend.z-17} textAnchor="middle">{friend.nickname??"Friend"}</text></g>}
        <circle
          cx={here.x}
          cy={here.z}
          r="11"
          stroke="#fff"
          strokeWidth="3"
          fill="#19cffe"
        />
        {c.destination && (
          <circle
            cx={c.destination.x}
            cy={c.destination.z}
            r="16"
            fill="none"
            stroke="#ff725d"
            strokeWidth="5"
          />
        )}
      </svg>
      <select
        aria-label="Destination"
        value={c.destination?.name || ""}
        onChange={(e) => set(list.find((v) => v.name === e.target.value))}
      >
        <option value="">Choose a destination</option>
        {list.map((p) => (
          <option key={p.name}>{p.name}</option>
        ))}
        {c.destination && !list.includes(c.destination) && (
          <option>{c.destination.name}</option>
        )}
      </select>
      <button onClick={close}>Show in cockpit</button>
      <button onClick={() => set()}>Clear route</button>
      {city && (
        <button onClick={startLookout}>Sunset drive to Tollywood</button>
      )}
    </section>
  );
}

// One atlas and one draw call for the street signs at each crossing.
export function StreetSigns() {
  const { map, g } = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 2048;
    const rowHeight = 72;
    const ctx = canvas.getContext("2d")!;
    ctx.font = "bold 52px Arial";
    ctx.textAlign = "center";
    const labels = [
      ...streets.map((s) => s + " St"),
      ...avenues.map((s) => s + " Rd"),
      "HIGHWAY EXIT",
      "COUNTRY EXIT",
    ];
    labels.forEach((label, i) => {
      ctx.fillStyle =
        i >= streets.length + avenues.length ? "#bd5623" : "#135658";
      ctx.fillRect(0, i * rowHeight, 512, rowHeight);
      ctx.fillStyle = "#fff";
      ctx.fillText(label, 256, i * rowHeight + 55, 484);
    });
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    const pos: number[] = [],
      uv: number[] = [];
    function sign(
      x: number,
      y: number,
      z: number,
      a: number,
      i: number,
      w = 2.9,
    ) {
      for (const [u, v] of [
        [0, 0],
        [1, 0],
        [1, 1],
        [1, 1],
        [0, 1],
        [0, 0],
      ]) {
        pos.push(
          x + Math.cos(a) * (u - 0.5) * w,
          y + v * w * 0.15,
          z - Math.sin(a) * (u - 0.5) * w,
        );
        uv.push(0.004 + 0.992 * u, 1 - (rowHeight * (i + 1) - 2 - (rowHeight - 4) * v) / canvas.height);
      }
    }
    for (let j = 0; j < avenues.length; j++)
      for (let i = 0; i < streets.length; i++) {
        const x = (i + cityGrid.west) * 48,
          z = (j + cityGrid.north) * 48,
          h = elevation(z) + 2.56;
        for (let k = 0; k < 4; k++) {
          const a = (k * Math.PI) / 2;
          sign(
            x + 6 * Math.cos(a) + 8.12 * Math.sin(a),
            h,
            z - 6 * Math.sin(a) + 8.12 * Math.cos(a),
            a,
            k % 2 ? i : streets.length + j,
          );
        }
      }
    sign(282, 4, 0, -Math.PI / 2, streets.length + avenues.length, 8);
    sign(-282, 4, 0, Math.PI / 2, streets.length + avenues.length + 1, 8);
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    return { map, g };
  }, []);
  useEffect(
    () => () => {
      map.dispose();
      g.dispose();
    },
    [map, g],
  );
  return (
    <mesh geometry={g}>
      <meshBasicMaterial map={map} toneMapped={false} />
    </mesh>
  );
}
