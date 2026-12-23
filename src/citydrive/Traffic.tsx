import {useEffect,useMemo} from "react";
import {useFrame} from "@react-three/fiber";
import * as T from "three";
import {openAir} from "./Atmosphere";
import {hornBlast,passBy} from "./audio";
import type {Controls} from "./DriveScene";
import {fleet,fleetIndex,isBike} from "./Fleet";
import {fleetGeometry,fleetMaterial,wheelGeometry} from "./FleetModels";
import {groundHeight,trafficCount,type Drive,type RoadMap} from "./physics";
import {useShadow} from "./Vehicles";

const {abs,atan,atan2,cos,exp,hypot,max,min,sin}=Math;
/** Full models up to this distance, then a lighter one with fixed wheels. */
const fineReach=75;
type Batch={mesh:T.InstancedMesh;slowing:T.InstancedBufferAttribute};

function build(map:RoadMap,shadow:T.Texture){
  const total=trafficCount(map),group=new T.Group(),night={value:0},material=fleetMaterial(night),trash:{dispose():void}[]=[material];group.name="Traffic";
  const kinds=Array.from({length:total},(_,i)=>fleetIndex(map,i)),batches=new Map<number,[Batch,Batch]>();
  const batch=(g:T.BufferGeometry,room:number):Batch=>{
    const slowing=new T.InstancedBufferAttribute(new Float32Array(room),1).setUsage(T.DynamicDrawUsage) as T.InstancedBufferAttribute;g.setAttribute("slowing",slowing);
    const mesh=new T.InstancedMesh(g,material,room);mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.setColorAt(0,new T.Color());mesh.instanceColor!.setUsage(T.DynamicDrawUsage);
    mesh.count=0;mesh.frustumCulled=false;mesh.receiveShadow=true;group.add(mesh);trash.push(g,mesh);return {mesh,slowing};
  };
  for(const k of new Set(kinds)){const room=kinds.filter(q=>q===k).length;batches.set(k,[batch(fleetGeometry(fleet[k],true),room),batch(fleetGeometry(fleet[k],false),room)])}
  const wheels=batch(wheelGeometry(true),min(total,40)*8);
  const shade=new T.InstancedMesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),new T.MeshBasicMaterial({map:shadow,transparent:true,depthWrite:false}),total);
  shade.instanceMatrix.setUsage(T.DynamicDrawUsage);shade.frustumCulled=false;shade.count=0;shade.renderOrder=1;group.add(shade);trash.push(shade,shade.geometry,shade.material as T.Material);
  const paint=kinds.map((k,i)=>new T.Color(fleet[k].paints[(i*5+(i>>3))%fleet[k].paints.length]));
  const state=kinds.map(()=>({x:NaN,z:0,yaw:0,turn:0,lean:0,roll:0,brake:0,front:0,wait:0}));
  const pose={x:0,z:0,yaw:0,vx:0,vz:0},o=new T.Object3D(),wheel=new T.Matrix4(),spin=new T.Matrix4(),m=new T.Matrix4(),ahead=new T.Vector3(),size=new T.Vector3();o.rotation.order="YXZ";
  return {
    group,night,
    update(sim:Drive,camera:T.Camera,dt:number){
      const reach=openAir(map)?520:240,counts=new Map<number,[number,number]>();let wheelCount=0,shades=0;camera.getWorldDirection(ahead);
      for(let i=0;!sim.closedCourse&&i<total;i++){
        const s=state[i],k=kinds[i],kind=fleet[k];sim.renderTraffic(i,pose);
        const dx=pose.x-camera.position.x,dz=pose.z-camera.position.z,d=hypot(dx,dz);
        if(d>reach){s.x=NaN;continue}
        const moved=Number.isNaN(s.x)?0:hypot(pose.x-s.x,pose.z-s.z);let swing=pose.yaw-s.yaw;swing=atan2(sin(swing),cos(swing));
        if(dt>0&&moved<6){
          s.roll+=moved/kind.wheel;s.turn+=((moved>.001?swing/dt:0)-s.turn)*(1-exp(-4*dt));
          const rate=sim.traffic[i].rate;s.brake+=(Number(rate<.93&&rate<=(s.brake>.5?.97:.93))-s.brake)*(1-exp(-10*dt));
        }
        // Beside the car: a rush of air as it goes by, or a horn when kept waiting.
        const rx=pose.x-sim.x,rz=pose.z-sim.z,apart=hypot(rx,rz);
        if(apart<16){
          const along=-(rx*sin(sim.yaw)+rz*cos(sim.yaw)),across=rx*cos(sim.yaw)-rz*sin(sim.yaw),closing=hypot(pose.vx-sim.vx,pose.vz-sim.vz),heavy=kind.height>2.5;
          if(s.front>0&&along<=0&&closing>11&&abs(across)<8)passBy(across/5,min(1,closing/48)*(1-abs(across)/9),heavy);
          s.front=along;
          const blocked=sim.traffic[i].rate<.05&&sim.speed<4&&-(rx*sin(pose.yaw)+rz*cos(pose.yaw))>0&&!isBike(kind);
          s.wait=blocked?s.wait+dt:0;if(s.wait>3.2+(i%5)*.7){s.wait=-4-(i%3);hornBlast(across/6,1-apart/20,heavy)}
        }else{s.front=0;s.wait=0}
        s.x=pose.x;s.z=pose.z;s.yaw=pose.yaw;
        // Nothing behind the lens needs drawing, except what stands close by.
        if(d>30&&(dx*ahead.x+dz*ahead.z)<-kind.halfLength)continue;
        const speed=dt>0?min(45,moved/dt):0,pull=max(-9,min(9,speed*s.turn)),front=kind.axles[0],rear=kind.axles[kind.axles.length-1];
        const hx=sin(pose.yaw),hz=cos(pose.yaw),a=groundHeight(map,pose.x+hx*front,pose.z+hz*front),b=groundHeight(map,pose.x+hx*rear,pose.z+hz*rear);
        // A bike leans into the bend. Everything on four wheels leans out of it.
        s.lean+=((isBike(kind)?-atan(pull/9.8)*.95:pull*(kind.height>2.5?.0075:.0045))-s.lean)*(1-exp(-5*dt));
        const nose=atan((a-b)/(front-rear));
        o.position.set(pose.x,a-(a-b)*front/(front-rear),pose.z);o.rotation.set(-nose,pose.yaw,0);o.scale.set(kind.halfWidth*2.75,1,kind.halfLength*2.45);
        o.position.y+=.022;o.updateMatrix();shade.setMatrixAt(shades++,o.matrix);
        o.position.y-=.022;o.scale.setScalar(1);o.rotation.z=s.lean;o.updateMatrix();
        const fine=d<fineReach,pair=batches.get(k)!,q=pair[fine?0:1];let c=counts.get(k);if(!c)counts.set(k,c=[0,0]);const at=c[fine?0:1]++;
        q.mesh.setMatrixAt(at,o.matrix);q.mesh.setColorAt(at,paint[i]);q.slowing.setX(at,s.brake);
        if(fine)for(let axle=0;axle<kind.axles.length;axle++)for(const side of kind.track?[-1,1]:[0]){
          if(wheelCount>=wheels.mesh.instanceMatrix.count)break;
          const steer=axle===0?max(-.5,min(.5,s.turn*(front-rear)/max(3,speed))):0;
          wheel.makeTranslation(side*kind.track,kind.wheel,kind.axles[axle]);if(steer)wheel.multiply(m.makeRotationY(steer));
          wheel.multiply(spin.makeRotationX(s.roll%(Math.PI*2)));wheel.scale(size.set(kind.tyre,kind.wheel,kind.wheel));
          wheels.mesh.setMatrixAt(wheelCount,m.multiplyMatrices(o.matrix,wheel));wheels.mesh.setColorAt(wheelCount++,white);
        }
      }
      for(const [k,pair] of batches)pair.forEach((q,n)=>commit(q,counts.get(k)?.[n]??0));
      commit(wheels,wheelCount);shade.count=shades;shade.instanceMatrix.needsUpdate=true;
    },
    dispose(){for(const t of trash)t.dispose()},
  };
}
const white=new T.Color(1,1,1);
function commit({mesh,slowing}:Batch,count:number){
  mesh.count=count;mesh.visible=count>0;if(!count)return;
  for(const [a,size] of [[mesh.instanceMatrix,16],[mesh.instanceColor!,3],[slowing,1]] as const){a.clearUpdateRanges();a.addUpdateRange(0,count*size);a.needsUpdate=true}
}

/** Cars of every class, 4x4s, lorries, buses and motorbikes. */
export function Traffic({map,sim,night}:{map:RoadMap;sim:{current:Drive};night:boolean;controls?:{current:Controls}}){
  const shadow=useShadow(),traffic=useMemo(()=>build(map,shadow),[map,shadow]);
  useEffect(()=>()=>traffic.dispose(),[traffic]);
  useFrame(({camera},dt)=>{if(sim.current.map!==map)return;traffic.night.value=night?1:0;traffic.update(sim.current,camera,min(dt,.05))});
  return <primitive object={traffic.group} dispose={null}/>;
}
