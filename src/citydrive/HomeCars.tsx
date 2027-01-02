import { useFrame } from "@react-three/fiber";
import { Suspense, useMemo, useRef, useState, useSyncExternalStore } from "react";
import * as T from "three";
import { Exterior } from "./Vehicles";
import { PlayerVehicle } from "./PlayerVehicle";
import { homeHill, homeSlots } from "./HomeHill";
import { homeGarage } from "./HomeGarage";
import { lightness } from "./BootGuard";
import { Drive, type Car } from "./physics";
import type { Controls } from "./DriveScene";

/** One parked car: the very model that is driven, with its own paint, standing still with its engine off. */
function Parked({car,slot,controls,sim}:{car:Car;slot:number;controls:{current:Controls};sim:{current:Drive}}){
  const at=homeSlots[slot],own=useMemo(()=>({current:{...controls.current,car,mode:"chase" as const,engine:false,lights:false,left:false,right:false,signalOn:false,nitroGlow:false}}),[controls,car]) as {current:Controls};
  const still=useMemo(()=>{const d=new Drive("kaido");d.setVisualMotion(at.x,at.z,at.yaw,0,0,0,false);d.rideHeight=homeHill.top+.065;d.dirt=0;return {current:d}},[at]);
  useFrame(()=>{const c=controls.current,o=own.current;o.paint=c.paint;o.wheels=c.wheels;o.time=c.time;o.weather=c.weather;o.map=c.map;o.quality=c.quality;still.current.wetness=sim.current.wetness});
  return <group position={[at.x,homeHill.top+.065,at.z]} rotation={[0,at.yaw,0]}><group position={[0,.72,0]}>
    {car==="porsche"?<Exterior controls={own} sim={still} remote/>:<PlayerVehicle id={car} controls={own} sim={still} remote/>}
  </group></group>;
}
/** The four cars in the yard. They are fetched one after the other when someone comes up the hill. */
export function HomeCars({controls,sim}:{controls:{current:Controls};sim:{current:Drive}}){
  const cars=useSyncExternalStore(f=>homeGarage.subscribe(f),()=>homeGarage.get()),group=useRef<T.Group>(null),[shown,setShown]=useState(0),due=useRef(0);
  useFrame(({clock})=>{
    const s=sim.current,away=Math.hypot(s.x-homeHill.x,s.z-homeHill.z),here=controls.current.map==="kaido";
    if(group.current)group.current.visible=away<330;
    if(!here||away>620){if(shown)setShown(0);return}
    if(away<300&&shown<(lightness()>1?2:homeSlots.length)&&clock.elapsedTime>due.current){due.current=clock.elapsedTime+.9;setShown(shown+1)}
  });
  return <group ref={group}>{homeSlots.map((_,i)=>i<shown&&<Suspense key={i+cars[i]} fallback={null}><Parked car={cars[i]} slot={i} controls={controls} sim={sim}/></Suspense>)}</group>;
}
