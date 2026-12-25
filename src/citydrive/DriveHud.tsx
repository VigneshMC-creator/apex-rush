import {wildRegion} from "./WildMap";
import {useEffect,useState,type RefObject} from "react";
import type {Controls} from "./DriveScene";
import {MAX_SPEED_KMH,redline,type Car} from "./physics";
import {mapTitle} from "./Navigation";
import {openRegion} from "./OpenWorldMap";

/** Thousands of rpm on the dial. An engine that revs past eight gets a ten. */
export const dialSpan=(car:Car)=>redline[car]>8000?10:8;
export function DriveHud({car,hud,hudSpeed,hudState}:{car:Car;hud:RefObject<HTMLDivElement|null>;hudSpeed:RefObject<HTMLElement|null>;hudState:RefObject<HTMLSpanElement|null>}){
  // The dial sweeps 240 degrees from 0 at the lower left.
  const span=dialSpan(car),red=redline[car]/1000-.15,angle=(rpm:number)=>(150+rpm*240/span)*Math.PI/180;
  const at=(rpm:number,r:number)=>[(120+Math.cos(angle(rpm))*r).toFixed(1),(118+Math.sin(angle(rpm))*r).toFixed(1)];
  const arc=(a:number,b:number,r:number)=>`M${at(a,r).join(" ")}A${r} ${r} 0 ${(b-a)*240/span>180?1:0} 1 ${at(b,r).join(" ")}`;
  return <div className="speed-display rev-hud" ref={hud} role="meter" aria-label="Speed in kilometers per hour" aria-valuemin={0} aria-valuemax={MAX_SPEED_KMH} aria-valuenow={0}>
    <div className="rev-speed"><strong ref={hudSpeed}>0</strong><small>km/h</small></div>
    <svg viewBox="0 0 240 200" aria-hidden="true">
      <path className="rev-track" d={arc(0,span,100)}/><path className="rev-red" d={arc(red,span,100)}/>
      {Array.from({length:span*5+1},(_,i)=>{const r=i/5,major=i%5===0,p=at(r,96),q=at(r,major?84:91);return <path key={i} className={r>=red-.05?"red":""} strokeWidth={major?2.4:1.1} d={`M${p.join(" ")}L${q.join(" ")}`}/>})}
      {Array.from({length:span+1},(_,i)=>{const p=at(i,71);return <text key={i} className={i>=red?"red":""} x={p[0]} y={+p[1]+5} textAnchor="middle">{i}</text>})}
      <g className="rev-needle"><path d="M120 118L214 116.800V119.200Z"/></g>
      <circle className="rev-hub" cx="120" cy="118" r="27"/>
      <path className="rev-nitro-track" d="M91 141A37 37 0 0 0 149 141"/><path className="rev-nitro" pathLength="100" d="M91 141A37 37 0 0 0 149 141"/>
      <text className="rev-flag abs" x="77" y="190">ABS</text><text className="rev-flag tcs" x="110" y="190">TCS</text><text className="rev-flag n2o" x="143" y="190">N2O</text>
    </svg>
    <span className="rev-gear" ref={hudState}>P</span>
  </div>;
}
export function RegionBanner({controls}:{controls:{current:Controls}}){
  const [name,setName]=useState(""),[shown,setShown]=useState(false);
  useEffect(()=>{
    let current="",pending="",since=0,hide=0;
    const timer=setInterval(()=>{
      const c=controls.current;if(!c.here)return;
      const next=c.map==="kaido"?openRegion(c.here.x,c.here.z):c.map==="wilds"?wildRegion(c.here.x,c.here.z):mapTitle[c.map];
      if(next!==pending){pending=next;since=performance.now()}
      // Ignore brief crossings along a border.
      if(pending!==current&&performance.now()-since>900){current=pending;setName(current);setShown(true);clearTimeout(hide);hide=window.setTimeout(()=>setShown(false),4600)}
    },300);
    return ()=>{clearInterval(timer);clearTimeout(hide)};
  },[controls]);
  return <div className="region-banner" data-shown={shown||undefined} role="status">
    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M15.500 8.500l-2 5-5 2 2-5z"/></svg><span>{name}</span></div>;
}
