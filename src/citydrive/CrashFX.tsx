import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as T from "three";
import type { Drive } from "./physics";
import type { Controls } from "./DriveScene";

// Work in vehicle coordinates, leaving cached GLBs and moving wheels untouched.
function buckle(body:T.Object3D,rig:T.Object3D,drive:Drive){
  const original=new Map<T.Mesh,T.BufferGeometry>();
  const hit=new T.Vector3(drive.hitX,0,drive.hitZ).normalize();
  const reach=Math.abs(hit.x)*.92+Math.abs(hit.z)*2.2;
  const jobs:T.Mesh[]=[];
  body.traverse(mesh=>{
    if(mesh instanceof T.Mesh && !(mesh instanceof T.InstancedMesh) && mesh.geometry.attributes.position)
      jobs.push(mesh);
  });
  // Process visible panels first and yield between small vertex batches.
  function* deform(){
    const p=new T.Vector3();
    for(const mesh of jobs){
      mesh.updateWorldMatrix(true,false);
      const toRig=rig.matrixWorld.clone().invert().multiply(mesh.matrixWorld);
      const geo=mesh.geometry as T.BufferGeometry;
      if(geo.boundingBox){
        const box=geo.boundingBox.clone().applyMatrix4(toRig);
        if((hit.x>0?box.max.x:box.min.x)*hit.x+(hit.z>0?box.max.z:box.min.z)*hit.z<reach*.55)continue;
      }
      const source=geo.attributes.position;
      const local=toRig.clone().invert();
      const array=new Float32Array(source.count*3);
      let changed=false;
      for(let i=0;i<source.count;i++){
        p.fromBufferAttribute(source,i).applyMatrix4(toRig);
        const crush=T.MathUtils.smoothstep(p.dot(hit),reach*.55,reach);
        if(crush>0){
          changed=true;
          const along=p.x*hit.z-p.z*hit.x;
          p.y+=crush*(.09+.072*Math.sin(11*along+5*p.z));
          p.addScaledVector(hit,-crush*(.32+.08*Math.cos(along*7)));
        }
        p.applyMatrix4(local).toArray(array,i*3);
        if((i&1023)===1023)yield;
      }
      if(!changed)continue;
      // Replace only the position attribute. Keep the cached GLB immutable.
      const copy=new T.BufferGeometry();
      copy.index=geo.index;copy.groups=geo.groups;
      copy.attributes={...geo.attributes,position:new T.BufferAttribute(array,3)};
      copy.boundingSphere=geo.boundingSphere?.clone()??null;
      if(copy.boundingSphere)copy.boundingSphere.radius*=1.3;
      original.set(mesh,geo);mesh.geometry=copy;
      yield;
    }
  }
  const work=deform();
  let done=false;
  return {
    advance(){
      if(done)return;
      const end=performance.now()+1.25;
      do{done=!!work.next().done}while(!done&&performance.now()<end);
    },
    restore(){
      for(const [mesh,geo] of original){
        const copy=mesh.geometry;mesh.geometry=geo;
        copy.index=null;copy.attributes={position:copy.attributes.position};
        copy.dispose();
      }
    }
  };
}

function plume(){
  const sheet=document.createElement("canvas");
  sheet.width=sheet.height=128;
  const ctx=sheet.getContext("2d")!;
  const g=ctx.createRadialGradient(64,64,0,64,64,64);
  g.addColorStop(0,"white");g.addColorStop(.35,"#ffffffaa");g.addColorStop(1,"#ffffff00");
  ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
  const map=new T.CanvasTexture(sheet);
  const group=new T.Group();
  const light=new T.PointLight(0xff500c,0,6);
  light.position.set(.34,.51,-2.12);
  // Keep the light count stable through impact and repair.
  const particles=Array.from({length:58},(_,i)=>{
    const smoke=i<24, spark=i>=46;
    const mat=new T.SpriteMaterial({map,transparent:true,depthWrite:false,
      blending:smoke?T.NormalBlending:T.AdditiveBlending,
      color:smoke?0x221f20:spark?0xffc045:0xff4b08,toneMapped:false});
    const sprite=new T.Sprite(mat);
    sprite.renderOrder=smoke?5:6;
    group.add(sprite);
    return {sprite,mat,smoke,spark,seed:i*2.399};
  });
  return {group,particles,light,map};
}
export function CrashFX({sim,controls}:{sim:{current:Drive};controls:{current:Controls}}){
  const fx=useMemo(plume,[]);
  const damaged=useRef<T.Object3D|null>(null);
  const damage=useRef<ReturnType<typeof buckle>|undefined>(undefined);
  useEffect(()=>()=>{damage.current?.restore();fx.map.dispose();fx.particles.forEach(p=>p.mat.dispose())},[fx]);
  useFrame(({clock})=>{
    const rig=fx.group.parent;
    if(!rig)return;
    const active=sim.current.crashed;
    fx.group.visible=active;
    const body=active?rig.getObjectByName(controls.current.car==="porsche"?"Porsche exterior":controls.current.car):null;
    if(damaged.current!==(body??null)){
      damage.current?.restore();
      damage.current=body?buckle(body,rig,sim.current):undefined;
      damaged.current=body??null;
    }
    if(!active){fx.light.intensity=0;return}
    damage.current?.advance();
    const t=clock.elapsedTime;
    fx.light.intensity=15+3*Math.sin(t*37)+4*Math.sin(t*21);
    for(const {sprite,mat,smoke,spark,seed} of fx.particles){
      const life=(seed+t*(smoke?.45:spark?1.25:1.8))%1;
      const spread=smoke?.34+life*.51:.48;
      sprite.position.set(.22+Math.cos(seed)*spread+.16*Math.sin(t*4+seed)*life,
        .02+life*(smoke?3.5:spark?2.1:1.15+.32*Math.cos(seed)),
        -1.72+Math.sin(seed)*spread+life*(smoke?.59:.08));
      const size=smoke?.75+life*1.75:spark?.046:.63*(1-life)+.19;
      sprite.scale.set(size,size*(smoke?1:spark?3:1.75),1);
      mat.opacity=smoke?.56*Math.sin(life*Math.PI):1-life;
      if(!smoke&&!spark)mat.color.setRGB(1,.025+.39*(1-life)**4,.004);
    }
  });
  return <><primitive object={fx.group}/><primitive object={fx.light}/></>;
}
