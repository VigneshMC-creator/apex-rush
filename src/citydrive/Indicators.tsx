import {useMemo, useEffect, useRef} from "react";
import {useFrame} from "@react-three/fiber";
import * as T from "three";
import type {Controls} from "./DriveScene";
import {outside} from "./Vehicles";
import {vehicleSpecs} from "./physics";

// Soft optical glow at the corners, without adding lights to the scene.
export function Indicators({controls}:{controls:{current:Controls}}) {
  const root = useRef<T.Group>(null);
  const halo = useMemo(()=>{
    const canvas=document.createElement("canvas");
    canvas.width=canvas.height=96;
    const ctx=canvas.getContext("2d")!;
    const g=ctx.createRadialGradient(48,48,0,48,48,48);
    g.addColorStop(0,"#fffdee");
    g.addColorStop(.17,"#ffbd22");
    g.addColorStop(.36,"#ff7100bc");
    g.addColorStop(1,"#ff510000");
    ctx.fillStyle=g;
    ctx.fillRect(0,0,96,96);
    const texture=new T.CanvasTexture(canvas);
    texture.colorSpace=T.SRGBColorSpace;
    return texture;
  },[]);
  useEffect(()=>()=>halo.dispose(),[halo]);
  useFrame(()=>{
    const group=root.current, c=controls.current;
    if(!group)return;
    group.visible=c.car!=="amg" && !!c.signalOn && outside(c.mode);
    if(!group.visible)return;
    const spec=vehicleSpecs[c.car];
    group.position.x=(c.left?-1:1)*spec.halfWidth*.73;
    const [rear,front]=group.children;
    rear.position.set(0,c.car === "porsche" ? .08:-.02,spec.halfLength-(c.car === "porsche" ? .16:.06));
    front.position.set(0,-.29,-spec.halfLength+.06);
  });
  return <group ref={root} visible={false}>
    {[0,1].map(i=><sprite key={i} scale={[.55,.22,1]} renderOrder={3}>
      <spriteMaterial map={halo} transparent toneMapped={false} depthWrite={false} blending={T.AdditiveBlending}/>
    </sprite>)}
  </group>;
}
