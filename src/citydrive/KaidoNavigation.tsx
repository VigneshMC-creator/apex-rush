import {useMemo,useRef} from "react";
import type {Controls} from "./DriveScene";
import {cityArea,openPlaces,openRoads,snapToRoad,openRegion,type Spot} from "./OpenWorldMap";

const label=(m:number)=>m>=1000?(m/1000).toFixed(1)+" km":Math.round(m)+" m";
/** Full-region map: tap a road or a place to set a route, or travel there. */
export function KaidoNavigation({c,here,set,route,travel}:{c:Controls;here:Spot;set:(p?:Spot)=>void;route:Spot[];travel:(p:Spot)=>void}){
  const svg=useRef<SVGSVGElement>(null);
  const roads=useMemo(()=>openRoads.map(road=>{
    let d="";for(let i=0;i<road.x.length;i+=3)d+=(i?"L":"M")+road.x[i].toFixed(0)+" "+road.z[i].toFixed(0);
    return {d:d+"L"+road.x[road.x.length-1].toFixed(0)+" "+road.z[road.z.length-1].toFixed(0),width:road.kind==="expressway"?44:road.kind==="lane"?20:26,kind:road.kind};
  }),[]);
  const length=route.reduce((sum,p,i)=>i?sum+Math.hypot(p.x-route[i-1].x,p.z-route[i-1].z):0,0);
  const friend=c.friends?.connected?c.friends.sampleRemote():undefined;
  const yaw=(here as Spot&{yaw?:number}).yaw??0,selected=c.destination,locked=!!c.friends?.sceneLocked;
  return <section id="navigation-settings" className="kaido-map" aria-label="Open world GPS">
    <header><div><small>You are in</small><strong>{openRegion(here.x,here.z)}</strong></div>
      {selected&&<div className="kaido-route"><small>{selected.name??"Pinned road"}</small><strong>{label(length)}</strong></div>}</header>
    <svg ref={svg} viewBox="-2048 -1650 4096 3500" role="img" aria-label="Destination map" onClick={e=>{
      const m=svg.current?.getScreenCTM();if(!m)return;
      const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse()),at=snapToRoad(p.x,p.y);
      set({x:at.x,z:at.z,name:at.road.name});
    }}>
      <rect x="-2048" y="-1650" width="4096" height="3500" fill="#2c4632"/>
      <path d="M-2048 -1650H2048V120C1300 330 800 90 100 250S-1300 300 -2048 240Z" fill="#24392c"/>
      <rect x="-800" y="540" width="1190" height="800" rx="160" fill="#5d7a3c"/>
      <rect x={cityArea.west-50} y={cityArea.north-50} width="700" height="700" rx="60" fill="#6d747a"/>
      <path d="M-2048 1725Q-1650 1770 -1230 1745T-300 1720T700 1760T2048 1730V1850H-2048Z" fill="#2b6d8c"/>
      {roads.map((r,i)=><path key={"c"+i} d={r.d} fill="none" stroke="#10191c" strokeWidth={r.width+16} strokeLinecap="round" strokeLinejoin="round"/>)}
      {roads.map((r,i)=><path key={i} d={r.d} fill="none" stroke={r.kind==="expressway"?"#ffd58a":"#f1f4f2"} strokeWidth={r.width} strokeLinecap="round" strokeLinejoin="round"/>)}
      {route.length>1&&<polyline points={route.map(p=>p.x.toFixed(0)+","+p.z.toFixed(0)).join(" ")} fill="none" stroke="#ff2f63" strokeWidth="38" strokeLinejoin="round" strokeLinecap="round"/>}
      {openPlaces.map(p=><g key={p.name} className="kaido-place" onClick={e=>{e.stopPropagation();set({x:p.x,z:p.z,name:p.name})}}>
        <circle cx={p.x} cy={p.z} r={selected?.name===p.name?56:40} fill={selected?.name===p.name?"#ff2f63":"#12202a"} stroke="#fff" strokeWidth="13"/>
        <text x={p.x} y={p.z-74} textAnchor="middle">{p.name}</text></g>)}
      {friend?.map===c.map&&<g><circle cx={friend.x} cy={friend.z} r="46" fill="#258fff" stroke="#fff" strokeWidth="13"/><text x={friend.x} y={friend.z-74} textAnchor="middle">{friend.nickname??"Friend"}</text></g>}
      <g transform={`translate(${here.x} ${here.z}) rotate(${-yaw*180/Math.PI})`}><path d="M0 -92L62 72L0 36L-62 72Z" fill="#19d3ff" stroke="#fff" strokeWidth="15" strokeLinejoin="round"/></g>
    </svg>
    <div className="kaido-places">{openPlaces.map(p=><button key={p.name} aria-pressed={selected?.name===p.name} onClick={()=>set({x:p.x,z:p.z,name:p.name})}><strong>{p.name}</strong><small>{p.note}</small></button>)}</div>
    <footer>
      <button className="primary" disabled={!selected||locked} title={locked?"The host controls travel":undefined} onClick={()=>selected&&travel(selected)}>Fast travel</button>
      <button disabled={!selected} onClick={()=>set()}>Clear route</button>
    </footer>
  </section>;
}
