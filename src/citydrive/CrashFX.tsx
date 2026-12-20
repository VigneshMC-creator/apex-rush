import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as T from "three";
import type { Drive } from "./physics";
import type { Controls } from "./DriveScene";

// Work in vehicle coordinates, leaving cached GLBs and moving wheels untouched.
function buckle(body:T.Object3D, rig:T.Object3D) {
  body.updateWorldMatrix(true,true);
  const inv = rig.matrixWorld.clone().invert();
  const original = new Map<T.Mesh,T.BufferGeometry>();
  const p = new T.Vector3();
  body.traverse(mesh=>{
    if (!(mesh instanceof T.Mesh) || mesh instanceof T.InstancedMesh) return;
    const toRig = inv.clone().multiply(mesh.matrixWorld);
    const geo = mesh.geometry as T.BufferGeometry;
    if (!geo.boundingBox) geo.computeBoundingBox();
    if (!geo.boundingBox || geo.boundingBox.clone().applyMatrix4(toRig).min.z > -1.2) return;
    const local = toRig.clone().invert();
    const copy = geo.clone();
    const pos = copy.attributes.position;
    for(let i=0;i<pos.count;i++){
      p.fromBufferAttribute(pos,i).applyMatrix4(toRig);
      const crush = T.MathUtils.smoothstep(-p.z,1.22,2.25);
      if(!crush) continue;
      p.y += crush*(.14+.085*Math.sin(10*p.x+5*p.z));
      p.z += crush*(.39+.1*Math.cos(p.x*6));
      p.x *= 1+crush*.058;
      p.applyMatrix4(local);
      pos.setXYZ(i,p.x,p.y,p.z);
    }
    copy.computeBoundingSphere();
    original.set(mesh,geo);
    mesh.geometry=copy;
  });
  return ()=>original.forEach((geo,m)=>{m.geometry.dispose();m.geometry=geo});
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
  group.add(light);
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
  const restore=useRef<(()=>void)|undefined>(undefined);
  useEffect(()=>()=>{restore.current?.();fx.map.dispose();fx.particles.forEach(p=>p.mat.dispose())},[fx]);
  useFrame(({clock})=>{
    const rig=fx.group.parent;
    if(!rig)return;
    const active=sim.current.crashed;
    fx.group.visible=active;
    const body=active?rig.getObjectByName(controls.current.car==="porsche"?"Porsche exterior":controls.current.car):null;
    if(damaged.current!==(body??null)){
      restore.current?.();
      restore.current=body?buckle(body,rig):undefined;
      damaged.current=body??null;
    }
    if(!active)return;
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
  return <primitive object={fx.group}/>;
}
