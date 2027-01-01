import {useMemo,useRef} from "react";
import type {Controls} from "./DriveScene";
import {towns,lake,openPlaces,openRoads,snapToRoad,openRegion,type Spot} from "./OpenWorldMap";
import {inWild,nearestTrail,wildLakes,wildTrails} from "./WildMap";

const label=(m:number)=>m>=1000?(m/1000).toFixed(1)+" km":Math.round(m)+" m";
/** Full-region map: tap a road or a place to set a route, or travel there. */
export function KaidoNavigation({c,here,set,route,travel}:{c:Controls;here:Spot;set:(p?:Spot)=>void;route:Spot[];travel:(p:Spot)=>void}){
  const svg=useRef<SVGSVGElement>(null);
  const roads=useMemo(()=>openRoads.map(road=>{
    let d="";for(let i=0;i<road.x.length;i+=3)d+=(i?"L":"M")+road.x[i].toFixed(0)+" "+road.z[i].toFixed(0);
    return {d:d+"L"+road.x[road.x.length-1].toFixed(0)+" "+road.z[road.z.length-1].toFixed(0),width:road.kind==="expressway"?44:road.kind==="lane"?20:26,kind:road.kind};
  }),[]);
  const trails=useMemo(()=>wildTrails.map(t=>{let d="";for(let i=0;i<t.x.length;i+=4)d+=(i?"L":"M")+t.x[i].toFixed(0)+" "+t.z[i].toFixed(0);return d}),[]);
  const length=route.reduce((sum,p,i)=>i?sum+Math.hypot(p.x-route[i-1].x,p.z-route[i-1].z):0,0);
  const friend=c.friends?.connected?c.friends.sampleRemote():undefined;
  const yaw=(here as Spot&{yaw?:number}).yaw??0,selected=c.destination,locked=!!c.friends?.sceneLocked;
  return <section id="navigation-settings" className="kaido-map" aria-label="Open world GPS">
    <header><div><small>You are in</small><strong>{openRegion(here.x,here.z)}</strong></div>
      {selected&&<div className="kaido-route"><small>{selected.name??"Pinned road"}</small><strong>{label(length)}</strong></div>}</header>
    <svg ref={svg} viewBox="-4150 -5150 9320 7050" role="img" aria-label="Destination map" onClick={e=>{
      const m=svg.current?.getScreenCTM();if(!m)return;
      const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse()),at=inWild(p.x,p.y)?nearestTrail(p.x,p.y):snapToRoad(p.x,p.y);
      set({x:at.x,z:at.z,name:"road" in at?at.road.name:at.trail.name});
    }}>
      <rect x="-4150" y="-5150" width="9320" height="7050" fill="#2b6d8c"/>
      <path d="M-2380 -5150H5170V1590Q3000 1690 1900 1640T-300 1690T-1700 1720Q-2300 1700 -2420 1300L-2300 1024H-4150V-430Q-3500 -520 -2900 -560T-2048 -640L-2400 -1100Z" fill="#2c4632"/>
      <path d="M-2380 -5150H2500V-2350Q1200 -2150 200 -2250T-2400 -2150Z" fill="#dbe4ec"/>
      <path d="M2500 -5150H5170V360Q3200 420 2350 250Q2150 -900 2300 -2300Z" fill="#b96a3c"/>
      <path d="M1950 330Q3000 420 5170 360V1590Q3000 1690 1950 1560Z" fill="#4b7a37"/>
      <path d="M-4150 -430Q-3500 -520 -2900 -560T-2060 -600V1010H-4150Z" fill="#3d5a30"/>
      <rect x="-800" y="540" width="1190" height="800" rx="160" fill="#5d7a3c"/>
      {towns.map(t=><rect key={t.id} x={t.xs[0]-50} y={t.zs[0]-50} width={t.xs[t.xs.length-1]-t.xs[0]+100} height={t.zs[t.zs.length-1]-t.zs[0]+100} rx="60" fill="#6d747a"/>)}
      <ellipse cx={lake.x} cy={lake.z} rx={lake.halfX} ry={lake.halfZ} fill="#2b6d8c"/>
      {wildLakes.map(l=><ellipse key={l.name} cx={l.x} cy={l.z} rx={l.halfX} ry={l.halfZ} fill="#3a86a0"/>)}
      {trails.map((d,i)=><path key={"t"+i} d={d} fill="none" stroke="#e3c794" strokeWidth="22" strokeLinecap="round" strokeDasharray="46 26"/>)}
      {roads.map((r,i)=><path key={"c"+i} d={r.d} fill="none" stroke="#10191c" strokeWidth={r.width+16} strokeLinecap="round" strokeLinejoin="round"/>)}
      {roads.map((r,i)=><path key={i} d={r.d} fill="none" stroke={r.kind==="expressway"?"#ffd58a":"#f1f4f2"} strokeWidth={r.width} strokeLinecap="round" strokeLinejoin="round"/>)}
      {route.length>1&&<polyline points={route.map(p=>p.x.toFixed(0)+","+p.z.toFixed(0)).join(" ")} fill="none" stroke="#ff2f63" strokeWidth="62" strokeLinejoin="round" strokeLinecap="round"/>}
      {openPlaces.map(p=><g key={p.name} className="kaido-place" onClick={e=>{e.stopPropagation();set({x:p.x,z:p.z,y:p.y,name:p.name})}}>
        <circle cx={p.x} cy={p.z} r={selected?.name===p.name?92:62} fill={selected?.name===p.name?"#ff2f63":"#12202a"} stroke="#fff" strokeWidth="20"/>
        <text x={p.x} y={p.z-104} textAnchor="middle">{p.name}</text></g>)}
      {friend?.map===c.map&&<g><circle cx={friend.x} cy={friend.z} r="80" fill="#258fff" stroke="#fff" strokeWidth="20"/><text x={friend.x} y={friend.z-74} textAnchor="middle">{friend.nickname??"Friend"}</text></g>}
      <g transform={`translate(${here.x} ${here.z}) rotate(${-yaw*180/Math.PI}) scale(1.7)`}><path d="M0 -92L62 72L0 36L-62 72Z" fill="#19d3ff" stroke="#fff" strokeWidth="15" strokeLinejoin="round"/></g>
    </svg>
    <div className="kaido-places">{openPlaces.map(p=><button key={p.name} aria-pressed={selected?.name===p.name} onClick={()=>set({x:p.x,z:p.z,y:p.y,name:p.name})}><strong>{p.name}</strong><small>{p.note}</small></button>)}</div>
    <footer>
      <button className="primary" disabled={!selected||locked} title={locked?"The host controls travel":undefined} onClick={()=>selected&&travel(selected)}>Fast travel</button>
      <button disabled={!selected} onClick={()=>set()}>Clear route</button>
    </footer>
  </section>;
}
