import {useMemo,useRef} from "react";
import type {Controls} from "./DriveScene";
import {nearestTrail,wildCoast,wildLakes,wildPlaces,wildRegion,wildRiver,wildTrails} from "./WildMap";

type Spot={x:number;z:number;name?:string};
const label=(m:number)=>m>=1000?(m/1000).toFixed(1)+" km":Math.round(m)+" m";
const line=(x:ArrayLike<number>,z:ArrayLike<number>,step=2)=>{let d="";for(let i=0;i<x.length;i+=step)d+=(i?"L":"M")+x[i].toFixed(0)+" "+z[i].toFixed(0);return d+"L"+x[x.length-1].toFixed(0)+" "+z[z.length-1].toFixed(0)};
/** Trail map: tap a trail or a place to set a route, or travel there. */
export function WildNavigation({c,here,set,route,travel}:{c:Controls;here:Spot;set:(p?:Spot)=>void;route:Spot[];travel:(p:Spot)=>void}){
  const svg=useRef<SVGSVGElement>(null);
  const {trails,sea}=useMemo(()=>{let sea="M-1024 -1024";for(let x=-1024;x<=1024;x+=32)sea+="L"+x+" "+wildCoast(x).toFixed(0);return {sea:sea+"L1024 -1024Z",trails:wildTrails.map(t=>({name:t.name,d:line(t.x,t.z),mud:Array.from(t.mud,(m,i)=>m>.4&&i%3===0?[t.x[i],t.z[i]]:null).filter(Boolean) as number[][]}))}},[]);
  const length=route.reduce((sum,p,i)=>i?sum+Math.hypot(p.x-route[i-1].x,p.z-route[i-1].z):0,0);
  const friend=c.friends?.connected?c.friends.sampleRemote():undefined;
  const yaw=(here as Spot&{yaw?:number}).yaw??0,selected=c.destination,locked=!!c.friends?.sceneLocked;
  return <section id="navigation-settings" className="kaido-map" aria-label="Off-road trail map">
    <header><div><small>You are in</small><strong>{wildRegion(here.x,here.z)}</strong></div>
      {selected&&<div className="kaido-route"><small>{selected.name??"Pinned trail"}</small><strong>{label(length)}</strong></div>}</header>
    <svg ref={svg} viewBox="-1024 -900 2048 1750" role="img" aria-label="Trail map" onClick={e=>{
      const m=svg.current?.getScreenCTM();if(!m)return;
      const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse()),at=nearestTrail(p.x,p.y);
      set({x:at.x,z:at.z,name:at.trail.name});
    }}>
      <rect x="-1024" y="-1024" width="2048" height="2048" fill="#33502f"/>
      <path d={sea} fill="#2b7490" stroke="#e2cd98" strokeWidth="64" strokeLinejoin="round"/><path d={sea} fill="#2b7490"/>
      <path d={line(wildRiver.x,wildRiver.z)} fill="none" stroke="#3a86a0" strokeWidth="17" strokeLinecap="round"/>
      {wildLakes.map(l=><ellipse key={l.name} cx={l.x} cy={l.z} rx={l.halfX} ry={l.halfZ} fill="#3a86a0"/>)}
      {trails.map(t=><path key={"c"+t.name} d={t.d} fill="none" stroke="#1d160f" strokeWidth="24" strokeLinecap="round" strokeLinejoin="round"/>)}
      {trails.map(t=><path key={t.name} d={t.d} fill="none" stroke="#e9d3ab" strokeWidth="14" strokeLinecap="round" strokeLinejoin="round"/>)}
      {trails.flatMap(t=>t.mud.map(([x,z],i)=><circle key={t.name+i} cx={x} cy={z} r="7.500" fill="#6b4425"/>))}
      {route.length>1&&<polyline points={route.map(p=>p.x.toFixed(0)+","+p.z.toFixed(0)).join(" ")} fill="none" stroke="#ff2f63" strokeWidth="17" strokeLinejoin="round" strokeLinecap="round"/>}
      {wildPlaces.map(p=><g key={p.name} className="kaido-place wild-place" onClick={e=>{e.stopPropagation();set({x:p.x,z:p.z,name:p.name})}}>
        <circle cx={p.x} cy={p.z} r={selected?.name===p.name?28:20} fill={selected?.name===p.name?"#ff2f63":"#12202a"} stroke="#fff" strokeWidth="6.500"/>
        <text x={p.x} y={p.z-36} textAnchor="middle">{p.name}</text></g>)}
      {friend?.map===c.map&&<circle cx={friend.x} cy={friend.z} r="23" fill="#258fff" stroke="#fff" strokeWidth="6.500"/>}
      <g transform={`translate(${here.x} ${here.z}) rotate(${-yaw*180/Math.PI}) scale(.5)`}><path d="M0 -92L62 72L0 36L-62 72Z" fill="#19d3ff" stroke="#fff" strokeWidth="15" strokeLinejoin="round"/></g>
    </svg>
    <div className="kaido-places">{wildPlaces.map(p=><button key={p.name} aria-pressed={selected?.name===p.name} onClick={()=>set({x:p.x,z:p.z,name:p.name})}><strong>{p.name}</strong><small>{p.note}</small></button>)}</div>
    <footer>
      <button className="primary" disabled={!selected||locked} title={locked?"The host controls travel":undefined} onClick={()=>selected&&travel(selected)}>Fast travel</button>
      <button disabled={!selected} onClick={()=>set()}>Clear route</button>
    </footer>
  </section>;
}
