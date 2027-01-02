import { useFrame } from "@react-three/fiber";
import { Suspense, useMemo, useRef, useState } from "react";
import * as T from "three";
import { Exterior } from "./Vehicles";
import { homeHill, homePorsche } from "./OpenWorldMap";
import { Drive } from "./physics";
import type { Controls } from "./DriveScene";

/** The fourth car at the house on the hill: the full Porsche, fetched only when someone drives up. */
export function ParkedPorsche({controls,sim}:{controls:{current:Controls};sim:{current:Drive}}){
  const group=useRef<T.Group>(null),[near,setNear]=useState(false);
  const own=useMemo(()=>({current:{...controls.current,paint:{...controls.current.paint,porsche:"#c9ccd0"},wheels:undefined,mode:"chase" as const,engine:false,lights:false,left:false,right:false,signalOn:false}}),[controls]) as {current:Controls};
  const still=useMemo(()=>{const d=new Drive();d.setVisualMotion(homePorsche.x,homePorsche.z,homePorsche.yaw,0,0,0,false);d.rideHeight=homeHill.top+.05;return {current:d}},[]);
  useFrame(()=>{
    const s=sim.current,away=Math.hypot(s.x-homePorsche.x,s.z-homePorsche.z),on=controls.current.map==="kaido"&&away<(near?420:330);
    if(on!==near)setNear(on);if(group.current)group.current.visible=away<260;
    own.current.time=controls.current.time;own.current.weather=controls.current.weather;own.current.map="kaido";own.current.quality=controls.current.quality;
  });
  return <group ref={group} position={[homePorsche.x,homeHill.top+.04,homePorsche.z]} rotation={[0,homePorsche.yaw+Math.PI,0]}>
    {near&&<Suspense fallback={null}><group position={[0,.72,0]}><Exterior controls={own} sim={still} remote/></group></Suspense>}
  </group>;
}
