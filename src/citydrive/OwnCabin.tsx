import {useEffect,useMemo} from "react";
import {useFrame} from "@react-three/fiber";
import * as T from "three";
import {usePorscheFile} from "./PorscheFiles";
import {contactShade} from "./ModernCar";
import {mirrorCoat} from "./VehicleReflection";
import {grained,seenAtNight,setCabinGlow,type Finish} from "./CabinFinish";
import {drawCentre,drawCluster} from "./Cluster";
import {redline,type Car,type Drive} from "./physics";
import type {Controls} from "./DriveScene";

import {ownCabins,cabinFile,cabinDirection,type Point,type Seat,type CabinCar} from "./CabinLayout";
export {ownCabins,cabinFile,type Seat,type CabinCar} from "./CabinLayout";
/** Leather and stitching follow the paint only in the cars the cockpit was made for. */
const trimColor:Partial<Record<CabinCar,string>>={"audi-r8":"#a3161c",defender:"#8a6a44"};
export const hasOwnCabin=(id:string):id is CabinCar=>id in ownCabins;
/** What each surface is made of, where the model only gives it a plain grey. */
const finishes:Record<string,[RegExp,Finish][]>={
  "bmw-x5m":[[/^Interior1$/,{color:"#232427",roughness:.58,soft:.35,env:1.1}],[/^Color_M08$/,{color:"#28292c",roughness:.52,hide:.8,env:1.1}],[/^jean_blue$/,{color:"#aeb4ba",roughness:.26,metalness:.92,env:1.1}],[/^Interior$/,{color:"#34353a",roughness:.95,soft:.25,env:.8}]],
  "huracan-lp":[[/^Meshpart18Mtl$/,{color:"#23262b",roughness:.30,metalness:.55,env:1}],[/^Mirrorreflections1Mtl$/,{color:"#222326",roughness:.52,hide:.55,env:1.15}],[/^Meshpart5Mtl$/,{color:"#2d2e32",roughness:.70,hide:.9,env:1}],[/^Meshpart27Mtl$/,{color:"#83888f",roughness:.32,metalness:.85,env:1}],[/^(Threads1|Steering2)Mtl$/,{roughness:.62,env:.6}]],
};
/** Trim that is made to match the body colour. */
const matched:Partial<Record<string,RegExp>>={"huracan-lp":/^(Threads1|Steering2)Mtl$/};

export function OwnCabin({id,controls,sim}:{id:CabinCar;controls:{current:Controls};sim:{current:Drive}}){
  const {scene}=usePorscheFile(`./garage/${cabinFile(id)}-cabin.glb`),seat:Seat=ownCabins[id];
  const cabin=useMemo(()=>{
    const root=scene.clone(true),owned:{dispose():void}[]=[],trim:T.MeshStandardMaterial[]=[],made=new Map<T.Material,T.Material>();
    const part=(name:string)=>{const o=root.getObjectByName(name);return o?{o,axis:new T.Vector3().fromArray(o.userData.axis??[0,0,1]).normalize()}:null};
    const wheel=part("steer"),rpm=part("rpm"),speed=part("speed");
    // Replace the reflected Evo gauges with a readable live tach and speedometer.
    if(cabinDirection(id)<0){
      if(rpm)rpm.o.visible=false;
      if(speed)speed.o.visible=false;
    }
    root.traverse(o=>{
      if(!(o instanceof T.Mesh)||!(o.material instanceof T.MeshStandardMaterial))return;
      let m=made.get(o.material) as T.MeshStandardMaterial|undefined;
      if(!m){
        const from=String(o.material.userData.from??"");m=o.material.clone();m.side=T.DoubleSide;m.forceSinglePass=true;m.envMapIntensity=1.1;m.roughness=Math.max(.24,m.roughness);m.metalness=Math.min(m.metalness,.75);
        for(const map of [m.map,m.normalMap])if(map)map.anisotropy=8;
        if(m.transparent&&!/glass/i.test(from)){m.alphaTest=.3;m.transparent=false}
        if(matched[cabinFile(id)]?.test(from))trim.push(m);
        const look=finishes[cabinFile(id)]?.find(([name])=>name.test(from))?.[1];
        if(look){if(look.color)m.color.set(look.color);if(look.roughness!==undefined)m.roughness=look.roughness;m.metalness=look.metalness??0;m.envMapIntensity=look.env??.8;if(look.hide)grained(m,.105,look.hide);else if(look.soft)grained(m,.055,look.soft)}
        else if(!m.normalMap&&m.metalness<.4&&!/glass|screen|gauge|panel|Black|Windows/i.test(from))grained(m,/leather|Interior|seat/i.test(from)?.085:.05,/leather|Interior|seat/i.test(from)?.55:.30);
        // The BMW atlas contains opaque panels as well as texture-mask data.
        // Keep its native normal map and use the standard HDR lighting path.
        if(cabinFile(id)==="bmw-m4" && /InteriorA_Material1/i.test(from)){
          m.dispose();
          m=new T.MeshStandardMaterial({name:from,map:o.material.map,normalMap:o.material.normalMap,
            side:T.DoubleSide,metalness:.08,roughness:.64,envMapIntensity:.85});
        }else{
          contactShade(m,.8);seenAtNight(m);
        }
        made.set(o.material,m);owned.push(m);
      }
      o.material=m;o.receiveShadow=true;o.castShadow=false;
    });
    /** A display set into the dashboard: a rounded panel under clear glass. */
    const display=(d:{at:Point;size:readonly [number,number];tilt:number;turn?:number},wide:number,name:string)=>{
      const canvas=document.createElement("canvas");canvas.width=wide;canvas.height=Math.round(wide*d.size[1]/d.size[0]);
      const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
      if(cabinDirection(id)<0){map.repeat.x=-1;map.offset.x=1;}
      const [w,h]=d.size,r=Math.min(w,h)*.07,shape=new T.Shape();shape.moveTo(-w/2+r,-h/2);shape.lineTo(w/2-r,-h/2);shape.quadraticCurveTo(w/2,-h/2,w/2,-h/2+r);shape.lineTo(w/2,h/2-r);shape.quadraticCurveTo(w/2,h/2,w/2-r,h/2);shape.lineTo(-w/2+r,h/2);shape.quadraticCurveTo(-w/2,h/2,-w/2,h/2-r);shape.lineTo(-w/2,-h/2+r);shape.quadraticCurveTo(-w/2,-h/2,-w/2+r,-h/2);
      const plane=new T.ShapeGeometry(shape,5),p=plane.attributes.position,uv=plane.attributes.uv;for(let i=0;i<p.count;i++)uv.setXY(i,p.getX(i)/w+.5,p.getY(i)/h+.5);
      const material=new T.MeshStandardMaterial({color:"#050607",roughness:.09,metalness:0,envMapIntensity:.35,emissive:"#ffffff",emissiveMap:map,emissiveIntensity:1.05});
      const mesh=new T.Mesh(plane,material);mesh.name=name;mesh.position.fromArray(d.at);mesh.rotation.set(d.tilt,d.turn??0,0,"YXZ");root.add(mesh);owned.push(map,plane,material);
      return {ctx:canvas.getContext("2d")!,map};
    };
    if(seat.mirror){
      const [w,h]=seat.mirror.size,plane=new T.PlaneGeometry(w,h,1,1),glass=new T.MeshStandardMaterial({color:"#e8eef1",metalness:1,roughness:.02,envMapIntensity:1.05}),mesh=new T.Mesh(plane,glass);mirrorCoat(glass);
      const face=new T.Vector3(...seat.mirror.face).normalize();mesh.name="Rear view";mesh.position.fromArray(seat.mirror.at).addScaledVector(face,.004);mesh.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),face);root.add(mesh);owned.push(plane,glass);
    }
    // The badge in the middle of the steering wheel.
    if(wheel&&(id==="huracan-lp"||id==="huracan")){
      const map=new T.TextureLoader().load("./garage/huracan-badge.webp");map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
      const plane=new T.PlaneGeometry(.0245,.028),badge=new T.MeshStandardMaterial({map,transparent:true,roughness:.25,metalness:.35,polygonOffset:true,polygonOffsetFactor:-2}),mesh=new T.Mesh(plane,badge);
      mesh.position.set(-.0055,.0005,.0565);mesh.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),wheel.axis);wheel.o.add(mesh);owned.push(map,plane,badge);
    }
    const screen=seat.dials?display(seat.dials,1536,"Live instruments"):null,centre=seat.centre?display(seat.centre,1280,"Centre display"):null;
    return {root,wheel,trim,screen,centre,owned,next:0,later:0};
  },[scene,id,seat]);
  useEffect(()=>()=>cabin.owned.forEach(o=>o.dispose()),[cabin]);
  useFrame(({clock})=>{
    const c=controls.current,s=sim.current;if(c.mode!=="cockpit"&&c.mode!=="wide")return;
    setCabinGlow(c.time,c.interior);
    cabin.wheel?.o.quaternion.setFromAxisAngle(cabin.wheel.axis,s.renderSteeringWheel*cabinDirection(id));
    for(const m of cabin.trim)m.color.set(trimColor[id]??c.paint[id]);
    // Do not starve the instruments while loading or on slow frames.
    if(cabin.centre&&clock.elapsedTime>cabin.later){cabin.later=clock.elapsedTime+.5;drawCentre(cabin.centre.ctx,seat.centre!.style,{x:s.x,z:s.z,yaw:s.yaw,speed:s.speed,temp:c.temp??21,night:c.time==="night",place:c.map==="kaido"});cabin.centre.map.needsUpdate=true;}
    if(!cabin.screen||clock.elapsedTime<cabin.next)return;
    cabin.next=clock.elapsedTime+1/20;
    drawCluster(cabin.screen.ctx,seat.dials!.style,{speed:s.speed,rpm:c.engine?s.rpm:0,top:redline[id],gear:c.engine?(s.gear<0?"R":String(Math.max(1,s.gear))):"P",lights:c.lights,left:!!c.signalOn&&!!c.left,right:!!c.signalOn&&!!c.right,fuel:s.fuel});
    cabin.screen.map.needsUpdate=true;
  });
  return <>
    {/* Close the open underside of the trimmed BMW cockpit behind the pedals. */}
    {cabinFile(id)==="bmw-m4" && <group name="Carpet and firewall">
      {[-.805,.805].map(x=><mesh key={x} position={[x,-.135,-.06]}>
        <boxGeometry args={[.028,.705,1.52]}/>
        <meshStandardMaterial color="#191b20" roughness={.86}/>
      </mesh>)}
      <mesh position={[0,.135,-.81]}>
        <boxGeometry args={[1.5,.185,.055]}/>
        <meshStandardMaterial color="#17181c" roughness={.9}/>
      </mesh>
      <mesh position={[0,-.46,-.15]}>
        <boxGeometry args={[1.62,.04,1.66]}/>
        <meshStandardMaterial color="#18191c" roughness={1}/>
      </mesh>
      <mesh position={[0,-.225,-.81]} rotation={[-.25,0,0]}>
        <boxGeometry args={[1.61,.58,.045]}/>
        <meshStandardMaterial color="#15161a" roughness={.95}/>
      </mesh>
    </group>}
    <primitive object={cabin.root} scale={[cabinDirection(id),1,1]} position={[seat.shift?.[0]??0,(seat.shift?.[1]??0)-.72,seat.shift?.[2]??0]} dispose={null}/>
  </>;
}
