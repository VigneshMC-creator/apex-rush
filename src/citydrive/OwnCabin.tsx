import {useEffect,useMemo} from "react";
import {useFrame} from "@react-three/fiber";
import * as T from "three";
import {usePorscheFile} from "./PorscheFiles";
import {contactShade} from "./ModernCar";
import {mirrorCoat} from "./VehicleReflection";
import {grained,seenAtNight,setCabinGlow,type Finish} from "./CabinFinish";
import {drawCentre,drawCluster,type CentreStyle,type ClusterStyle} from "./Cluster";
import {redline,type Car,type Drive} from "./physics";
import type {Controls} from "./DriveScene";

type Point=readonly [number,number,number];
/** Where the driver sits, in metres from the middle of the car at road level.
 * Every height follows the real car: a Huracán driver looks out at one metre, a
 * Raptor driver at one and three quarters. */
export type Seat={eye:Point;pitch:number;wide:Point;widePitch:number;
  /** The same cockpit as a sister model, moved to where this car needs it. */
  from?:string;shift?:Point;
  /** A live instrument panel set into the car's own dashboard. */
  dials?:{at:Point;size:readonly [number,number];tilt:number;style:ClusterStyle};
  /** The screen in the middle of the dashboard, with a live map. turn leans it towards the driver. */
  centre?:{at:Point;size:readonly [number,number];tilt:number;turn?:number;style:CentreStyle};
  /** Glass laid over a mirror the model only hints at: where, how large, and which way it faces. */
  mirror?:{at:Point;size:readonly [number,number];face:Point};
  /** Real needles: angle at zero, and turn over the whole scale, in radians. */
  needles?:{rpm:readonly [number,number,number];speed:readonly [number,number,number]}};
export const ownCabins={
  "huracan-lp":{eye:[-.36,.965,.17],pitch:.08,wide:[0,.98,.42],widePitch:.14,dials:{at:[-.36,.745,-.56],size:[.31,.115],tilt:-.32,style:"sport"},mirror:{at:[-.012,.985,-.434],size:[.178,.036],face:[-.258,-.020,.966]}},
  "bmw-m4":{eye:[-.372,1.17,.24],pitch:.10,wide:[0,1.18,.62],widePitch:.16,dials:{at:[-.392,.888,-.553],size:[.285,.112],tilt:-.14,style:"digital"},centre:{at:[-.012,.905,-.484],size:[.262,.098],tilt:-.10,turn:.06,style:"bmw"}},
  "evo-ix":{eye:[.40,1.13,.12],pitch:.10,wide:[0,1.16,.55],widePitch:.16,needles:{rpm:[0,-4.2,9000],speed:[0,-4.2,260]}},
  raptor:{eye:[-.45,1.72,-.30],pitch:.10,wide:[0,1.72,.10],widePitch:.16,dials:{at:[-.45,1.37,-1.19],size:[.33,.13],tilt:-.3,style:"twin"}},
  challenger:{eye:[-.38,1.17,.28],pitch:.10,wide:[0,1.18,.6],widePitch:.16,dials:{at:[-.38,.838,-.585],size:[.32,.118],tilt:-.3,style:"twin"},centre:{at:[-.004,.848,-.474],size:[.160,.112],tilt:-.52,style:"star"}},
  mustang:{eye:[-.356,.98,.56],pitch:.08,wide:[0,.99,.85],widePitch:.13},
  "bmw-x5m":{eye:[-.40,1.42,.10],pitch:.12,wide:[0,1.44,.55],widePitch:.18,dials:{at:[-.418,1.082,-.690],size:[.235,.118],tilt:-.20,style:"digital"},centre:{at:[-.045,1.135,-.612],size:[.262,.098],tilt:-.17,turn:.02,style:"bmw"},mirror:{at:[-.028,1.463,-.488],size:[.205,.056],face:[-.278,-.032,.960]}},
  "mercedes-e":{eye:[-.365,1.17,.14],pitch:.10,wide:[0,1.19,.55],widePitch:.16,centre:{at:[0,.988,-.712],size:[.142,.080],tilt:-.20,style:"star"},mirror:{at:[-.019,1.236,-.362],size:[.250,.068],face:[-.327,-.056,.943]}},
  huracan:{from:"huracan-lp",eye:[-.36,.965,.17],pitch:.08,wide:[0,.98,.42],widePitch:.14,dials:{at:[-.36,.745,-.56],size:[.31,.115],tilt:-.32,style:"sport"},mirror:{at:[-.012,.985,-.434],size:[.178,.036],face:[-.258,-.020,.966]}},
  "bmw-m2":{from:"bmw-m4",eye:[.372,1.17,.24],pitch:.10,wide:[0,1.18,.62],widePitch:.16,dials:{at:[-.392,.888,-.553],size:[.285,.112],tilt:-.14,style:"digital"},centre:{at:[-.012,.905,-.484],size:[.262,.098],tilt:-.10,turn:.06,style:"bmw"}},
  // Their source models came without a cockpit, so each borrows one from its closest relative.
  "audi-r8":{from:"huracan-lp",shift:[0,.06,.06],eye:[-.36,1.045,.24],pitch:.08,wide:[0,1.06,.50],widePitch:.14,dials:{at:[-.36,.745,-.56],size:[.31,.115],tilt:-.32,style:"sport"},mirror:{at:[-.012,.985,-.434],size:[.178,.036],face:[-.258,-.020,.966]}},
  defender:{from:"bmw-x5m",shift:[0,.27,-.02],eye:[-.42,1.70,.10],pitch:.12,wide:[0,1.72,.55],widePitch:.18,dials:{at:[-.418,1.082,-.690],size:[.235,.118],tilt:-.20,style:"twin"},centre:{at:[-.045,1.135,-.612],size:[.262,.098],tilt:-.17,turn:.02,style:"star"},mirror:{at:[-.028,1.463,-.488],size:[.205,.056],face:[-.278,-.032,.960]}},
} as const satisfies Partial<Record<Car,Seat>>;
export type CabinCar=keyof typeof ownCabins;
/** The file that holds this car's cockpit. */
export const cabinFile=(id:CabinCar):string=>(ownCabins[id] as Seat).from??id;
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
        else if(m.metalness<.4&&!/glass|screen|gauge|panel|Black|Windows/i.test(from))grained(m,/leather|Interior|seat/i.test(from)?.085:.05,/leather|Interior|seat/i.test(from)?.55:.30);
        contactShade(m,.8);seenAtNight(m);made.set(o.material,m);owned.push(m);
      }
      o.material=m;o.receiveShadow=true;o.castShadow=false;
    });
    /** A display set into the dashboard: a rounded panel under clear glass. */
    const display=(d:{at:Point;size:readonly [number,number];tilt:number;turn?:number},wide:number,name:string)=>{
      const canvas=document.createElement("canvas");canvas.width=wide;canvas.height=Math.round(wide*d.size[1]/d.size[0]);
      const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
      if(id==="bmw-m2"){map.repeat.x=-1;map.offset.x=1;}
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
    return {root,wheel,rpm,speed,trim,screen,centre,owned,next:0,later:0};
  },[scene,id,seat]);
  useEffect(()=>()=>cabin.owned.forEach(o=>o.dispose()),[cabin]);
  useFrame(({clock})=>{
    const c=controls.current,s=sim.current;if(c.mode!=="cockpit"&&c.mode!=="wide")return;
    setCabinGlow(c.time,c.interior);
    cabin.wheel?.o.quaternion.setFromAxisAngle(cabin.wheel.axis,s.renderSteeringWheel*(id==="bmw-m2"?-1:1));
    if(seat.needles){
      const {rpm,speed}=seat.needles;
      cabin.rpm?.o.quaternion.setFromAxisAngle(cabin.rpm.axis,rpm[0]+rpm[1]*Math.min(1,(c.engine?s.rpm:0)/rpm[2]));
      cabin.speed?.o.quaternion.setFromAxisAngle(cabin.speed.axis,speed[0]+speed[1]*Math.min(1,s.speed/speed[2]));
    }
    for(const m of cabin.trim)m.color.set(trimColor[id]??c.paint[id]);
    // Two pictures a second are plenty for the map, and never in the same frame as the dials.
    if(cabin.centre&&clock.elapsedTime>cabin.later){cabin.later=clock.elapsedTime+.5;cabin.next=Math.max(cabin.next,clock.elapsedTime+.012);drawCentre(cabin.centre.ctx,seat.centre!.style,{x:s.x,z:s.z,yaw:s.yaw,speed:s.speed,temp:c.temp??21,night:c.time==="night",place:c.map==="kaido"});cabin.centre.map.needsUpdate=true;return}
    if(!cabin.screen||clock.elapsedTime<cabin.next)return;
    cabin.next=clock.elapsedTime+1/20;
    drawCluster(cabin.screen.ctx,seat.dials!.style,{speed:s.speed,rpm:c.engine?s.rpm:0,top:redline[id],gear:c.engine?(s.gear<0?"R":String(Math.max(1,s.gear))):"P",lights:c.lights,left:!!c.signalOn&&!!c.left,right:!!c.signalOn&&!!c.right,fuel:s.fuel});
    cabin.screen.map.needsUpdate=true;
  });
  return <primitive object={cabin.root} scale={id==="bmw-m2"?[-1,1,1]:[1,1,1]} position={[seat.shift?.[0]??0,(seat.shift?.[1]??0)-.72,seat.shift?.[2]??0]} dispose={null}/>;
}
