import {useEffect,useMemo} from "react";
import {useFrame} from "@react-three/fiber";
import * as T from "three";
import {usePorscheFile} from "./PorscheFiles";
import {contactShade} from "./ModernCar";
import {drawCluster,type ClusterStyle} from "./Cluster";
import {redline,type Car,type Drive} from "./physics";
import type {Controls} from "./DriveScene";

type Point=readonly [number,number,number];
/** Where the driver sits, in metres from the middle of the car at road level.
 * Every height follows the real car: a Huracán driver looks out at one metre, a
 * Raptor driver at one and three quarters. */
export type Seat={eye:Point;pitch:number;wide:Point;widePitch:number;
  /** A live instrument panel set into the car's own dashboard. */
  dials?:{at:Point;size:readonly [number,number];tilt:number;style:ClusterStyle};
  /** Real needles: angle at zero, and turn over the whole scale, in radians. */
  needles?:{rpm:readonly [number,number,number];speed:readonly [number,number,number]}};
export const ownCabins={
  "huracan-lp":{eye:[-.36,.965,.17],pitch:.08,wide:[0,.98,.42],widePitch:.14,dials:{at:[-.36,.745,-.56],size:[.31,.115],tilt:-.32,style:"sport"}},
  "bmw-m4":{eye:[-.372,1.17,.24],pitch:.10,wide:[0,1.18,.62],widePitch:.16,dials:{at:[-.372,.885,-.565],size:[.30,.105],tilt:-.22,style:"sport"}},
  "evo-ix":{eye:[.40,1.13,.12],pitch:.10,wide:[0,1.16,.55],widePitch:.16,needles:{rpm:[0,-4.2,9000],speed:[0,-4.2,260]}},
  raptor:{eye:[-.45,1.72,-.30],pitch:.10,wide:[0,1.72,.10],widePitch:.16,dials:{at:[-.45,1.37,-1.19],size:[.33,.13],tilt:-.3,style:"twin"}},
  challenger:{eye:[-.38,1.17,.28],pitch:.10,wide:[0,1.18,.6],widePitch:.16,dials:{at:[-.38,.838,-.585],size:[.32,.118],tilt:-.3,style:"twin"}},
  mustang:{eye:[-.356,.98,.56],pitch:.08,wide:[0,.99,.85],widePitch:.13},
} as const satisfies Partial<Record<Car,Seat>>;
export type CabinCar=keyof typeof ownCabins;
export const hasOwnCabin=(id:string):id is CabinCar=>id in ownCabins;
/** Trim that is made to match the body colour. */
const matched:Partial<Record<CabinCar,RegExp>>={"huracan-lp":/^(Threads1|Steering2)Mtl$/};

export function OwnCabin({id,controls,sim}:{id:CabinCar;controls:{current:Controls};sim:{current:Drive}}){
  const {scene}=usePorscheFile(`./garage/${id}-cabin.glb`),seat:Seat=ownCabins[id];
  const cabin=useMemo(()=>{
    const root=scene.clone(true),owned:{dispose():void}[]=[],trim:T.MeshStandardMaterial[]=[],made=new Map<T.Material,T.Material>();
    const part=(name:string)=>{const o=root.getObjectByName(name);return o?{o,axis:new T.Vector3().fromArray(o.userData.axis??[0,0,1]).normalize()}:null};
    const wheel=part("steer"),rpm=part("rpm"),speed=part("speed");
    root.traverse(o=>{
      if(!(o instanceof T.Mesh)||!(o.material instanceof T.MeshStandardMaterial))return;
      let m=made.get(o.material) as T.MeshStandardMaterial|undefined;
      if(!m){
        const from=String(o.material.userData.from??"");m=o.material.clone();m.side=T.DoubleSide;m.envMapIntensity=.85;m.roughness=Math.max(.24,m.roughness);m.metalness=Math.min(m.metalness,.75);
        for(const map of [m.map,m.normalMap])if(map)map.anisotropy=8;
        if(m.transparent&&!/glass/i.test(from)){m.alphaTest=.3;m.transparent=false}
        if(matched[id]?.test(from))trim.push(m);
        contactShade(m,.8);made.set(o.material,m);owned.push(m);
      }
      o.material=m;o.receiveShadow=true;o.castShadow=false;
    });
    let screen:{ctx:CanvasRenderingContext2D;map:T.CanvasTexture}|null=null;
    if(seat.dials){
      const canvas=document.createElement("canvas");canvas.width=1024;canvas.height=Math.round(1024*seat.dials.size[1]/seat.dials.size[0]);
      const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.generateMipmaps=false;map.minFilter=T.LinearFilter;
      const plane=new T.PlaneGeometry(...seat.dials.size),material=new T.MeshBasicMaterial({map,toneMapped:false});
      const mesh=new T.Mesh(plane,material);mesh.name="Live instruments";mesh.position.fromArray(seat.dials.at);mesh.rotation.x=seat.dials.tilt;root.add(mesh);
      screen={ctx:canvas.getContext("2d")!,map};owned.push(map,plane,material);
    }
    return {root,wheel,rpm,speed,trim,screen,owned,next:0};
  },[scene,id,seat]);
  useEffect(()=>()=>cabin.owned.forEach(o=>o.dispose()),[cabin]);
  useFrame(({clock})=>{
    const c=controls.current,s=sim.current;if(c.mode!=="cockpit"&&c.mode!=="wide")return;
    cabin.wheel?.o.quaternion.setFromAxisAngle(cabin.wheel.axis,s.renderSteeringWheel);
    if(seat.needles){
      const {rpm,speed}=seat.needles;
      cabin.rpm?.o.quaternion.setFromAxisAngle(cabin.rpm.axis,rpm[0]+rpm[1]*Math.min(1,(c.engine?s.rpm:0)/rpm[2]));
      cabin.speed?.o.quaternion.setFromAxisAngle(cabin.speed.axis,speed[0]+speed[1]*Math.min(1,s.speed/speed[2]));
    }
    for(const m of cabin.trim)m.color.set(c.paint[id]);
    if(!cabin.screen||clock.elapsedTime<cabin.next)return;
    cabin.next=clock.elapsedTime+1/20;
    drawCluster(cabin.screen.ctx,seat.dials!.style,{speed:s.speed,rpm:c.engine?s.rpm:0,top:redline[id],gear:c.engine?(s.gear<0?"R":String(Math.max(1,s.gear))):"P",lights:c.lights,left:!!c.signalOn&&!!c.left,right:!!c.signalOn&&!!c.right,fuel:s.fuel});
    cabin.screen.map.needsUpdate=true;
  });
  return <primitive object={cabin.root} position={[0,-.72,0]} dispose={null}/>;
}
