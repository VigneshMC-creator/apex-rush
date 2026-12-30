import {useMemo,useEffect,useRef} from "react";
import {useFrame} from "@react-three/fiber";
import type {Mesh} from "three";
import type {Controls} from "./DriveScene";
import type {Car} from "./physics";
import {frontGlassGeometry,frontGlassMaterial} from "./FrontGlass";

export function FrontWindshield({car,controls}:{car:Car;controls:{current:Controls}}){
  const mesh=useRef<Mesh>(null);
  const geometry=useMemo(()=>frontGlassGeometry(car),[car]);
  const material=useMemo(frontGlassMaterial,[]);
  useEffect(()=>()=>geometry.dispose(),[geometry]);
  useEffect(()=>()=>material.dispose(),[material]);
  useFrame(()=>{
    const c=controls.current;
    if(mesh.current)mesh.current.visible=c.mode==="cockpit"||c.mode==="wide";
    material.uniforms.brightness.value=c.time==="night"?.095:c.time==="evening"?.47:1;
  });
  return <mesh name="Laminated front windshield" visible={false} ref={mesh}
    geometry={geometry} material={material} dispose={null} renderOrder={1000}
    raycast={()=>{}} />;
}
