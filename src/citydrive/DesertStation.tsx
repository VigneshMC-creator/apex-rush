import {useEffect,useMemo,useRef} from "react";
import {useFrame} from "@react-three/fiber";
import * as T from "three";
import {desertStation,desertStationPoint,duneY,type Drive} from "./physics";
import type {Controls} from "./DriveScene";

function panelTexture(){
  const canvas=document.createElement("canvas");canvas.width=canvas.height=256;
  const ctx=canvas.getContext("2d")!,data=ctx.createImageData(256,256);
  let seed=804;
  for(let y=0;y<256;y++)for(let x=0;x<256;x++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const seam=y%64<2||x%128<2?32:0;
    const shade=188+seed%45-seam;
    data.data.set([shade,shade,shade-3,255],(x+y*256)*4);
  }
  ctx.putImageData(data,0,0);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;return map;
}

function makeStation(){
  const group=new T.Group(),geometry=new T.BoxGeometry(1,1,1);
  const panel=panelTexture();
  const cladding=new T.MeshStandardMaterial({color:"#d3d1c6",map:panel,roughness:.8});
  const steel=new T.MeshStandardMaterial({color:"#657281",metalness:.6,roughness:.37});
  const dark=new T.MeshStandardMaterial({color:"#1c252e",roughness:.66});
  const blue=new T.MeshStandardMaterial({color:"#12395a",metalness:.23,roughness:.42});
  const orange=new T.MeshStandardMaterial({color:"#f27737",roughness:.49});
  const white=new T.MeshStandardMaterial({color:"#eef1ec",roughness:.75});
  const paint=new T.MeshStandardMaterial({color:"#f3d896",roughness:.92});
  const glass=new T.MeshPhysicalMaterial({color:"#254452",metalness:.38,roughness:.16,clearcoat:.9,clearcoatRoughness:.15});
  const lamp=new T.MeshStandardMaterial({color:"#f4ecce",emissive:"#fff1cb",emissiveIntensity:3,roughness:.4});
  const screen=new T.MeshBasicMaterial({color:"#80d7f4",toneMapped:false});
  const mats=[cladding,steel,dark,blue,orange,white,paint,glass,lamp,screen];
  const batches=new Map<T.Material,T.Matrix4[]>(),o=new T.Object3D();
  const extraGeometries:T.BufferGeometry[]=[],extraMaterials:T.Material[]=[],textures:T.Texture[]=[panel];
  function box(x:number,y:number,z:number,w:number,h:number,d:number,mat:T.Material,yaw=0,pitch=0){
    o.position.set(x,y,z);o.rotation.set(pitch,yaw,0,"YXZ");o.scale.set(w,h,d);o.updateMatrix();
    if(!batches.has(mat))batches.set(mat,[]);
    batches.get(mat)!.push(o.matrix.clone());
  }
  function placed(offset:number,z:number,y:number,w:number,h:number,d:number,mat:T.Material,yaw=0,pitch=0){
    const p=desertStationPoint(offset,z);box(p.x,p.y+y,z,w,h,d,mat,yaw,pitch);
  }
  function board(x:number,y:number,z:number,w:number,h:number,text:string,sub:string,yaw=0){
    const canvas=document.createElement("canvas");canvas.width=1024;canvas.height=256;
    const ctx=canvas.getContext("2d")!;
    ctx.fillStyle="#112d48";ctx.fillRect(0,0,1024,256);
    ctx.fillStyle="#f27d45";ctx.fillRect(0,0,28,256);ctx.fillRect(0,238,1024,18);
    ctx.font="bold 100px Arial";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle="#f7f8f5";
    ctx.fillText(text,525,95,955);
    ctx.font="bold 42px Arial";ctx.fillStyle="#b4e6ff";ctx.fillText(sub,525,185,950);
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;textures.push(map);
    const mat=new T.MeshStandardMaterial({map,emissiveMap:map,emissive:"#ffffff",emissiveIntensity:.55,roughness:.6});
    const g=new T.PlaneGeometry(w,h);extraMaterials.push(mat);extraGeometries.push(g);
    const mesh=new T.Mesh(g,mat);mesh.position.set(x,y,z);mesh.rotation.y=yaw;group.add(mesh);
  }

  const canopy=desertStationPoint(21,-6016);
  box(canopy.x,canopy.y+5.25,canopy.z,24,.42,36,blue);
  box(canopy.x,canopy.y+5.49,canopy.z,24.3,.12,36.3,orange);
  box(canopy.x,canopy.y+5.0,canopy.z,23.5,.12,35.5,white);
  for(const z of [-6031,-6001])for(const offset of [14,28]){
    placed(offset,z,2.55,.55,5.25,.55,steel);
    placed(offset,z,.35,.84,.72,.84,blue);
    placed(offset,z,.9,.62,.15,.62,orange);
  }
  for(const z of [-6027,-6016,-6005]){
    const p=desertStationPoint(21,z);
    box(p.x,p.y+.14,z,3.3,.23,2.1,cladding);
    box(p.x,p.y+.92,z,1.15,1.65,1.3,white);
    box(p.x,p.y+1.7,z,1.23,.28,1.36,blue);
    box(p.x-.59,p.y+1.3,z,.035,.49,.85,dark);
    box(p.x+.59,p.y+1.3,z,.035,.49,.85,dark);
    box(p.x-.62,p.y+1.37,z,.035,.2,.62,screen);
    box(p.x+.62,p.y+1.37,z,.035,.2,.62,screen);
    for(const side of [-1,1]){
      box(p.x+side*.6,p.y+.72,z-.35,.055,.75,.056,dark);
      box(p.x+side*.65,p.y+1,z-.32,.11,.26,.11,orange);
      box(p.x+side*1.45,p.y+.47,z-.75,.16,.94,.16,orange);
      box(p.x+side*1.45,p.y+.72,z+.75,.16,1.08,.16,steel);
    }
    box(p.x,p.y+4.83,z,3.9,.10,.45,lamp);
  }
  board(canopy.x,canopy.y+5.26,canopy.z+18.25,11,.95,"APEX FUEL","24 HRS");
  board(canopy.x,canopy.y+5.26,canopy.z-18.25,11,.95,"APEX FUEL","24 HRS",Math.PI);
  board(canopy.x-12.1,canopy.y+5.26,canopy.z,14,.95,"APEX FUEL","PETROL  ·  REST  ·  PARK", -Math.PI/2);
  // Roadside store, shaded porch, glazing and mechanically detailed trim.
  const store=desertStationPoint(41,-6004);
  box(store.x,store.y+1.7,store.z,13,3.9,31,cladding);
  box(store.x,store.y+3.77,store.z,13.7,.24,31.5,dark);
  box(store.x,store.y+4,store.z,13.9,.32,31.8,blue);
  box(store.x-7.2,store.y+3.18,store.z,2.1,.25,31.4,blue);
  box(store.x-7.2,store.y+3.32,store.z,2.3,.10,31.5,orange);
  for(let i=-3;i<=3;i++){
    const z=store.z+i*4.05;
    box(store.x-6.53,store.y+1.68,z,.08,2.24,3.69,glass);
    box(store.x-6.61,store.y+.55,z,.14,.11,3.81,steel);
    box(store.x-6.61,store.y+2.81,z,.14,.10,3.81,steel);
    box(store.x-6.59,store.y+1.68,z-1.84,.13,2.35,.12,steel);
    box(store.x-7.52,store.y+2.96,z,.34,.10,1.35,lamp);
  }
  box(store.x-6.64,store.y+1.15,store.z,.1,2.3,2.05,glass);
  box(store.x-6.73,store.y+1.05,store.z-.69,.09,.66,.05,white);
  board(store.x-6.97,store.y+3.91,store.z,14,.95,"APEX OASIS","FRESH COFFEE   ·   RESTROOMS   ·   MARKET",-Math.PI/2);
  for(let i=0;i<4;i++)box(store.x+(i%2?3:-3),store.y+4.25,store.z+(i<2?-8:8),4.6,.2,5.6,glass);
  // Two benches, shaded rest tables and parking bays.
  for(const z of [-6037,-5987]){
    const p=desertStationPoint(41,z);
    box(p.x,p.y+.65,z,2.1,.15,.65,steel);
    box(p.x,p.y+1.03,z+.28,2.1,.45,.11,blue);
    for(const x of [-.74,.74])box(p.x+x,p.y+.32,z,.12,.55,.12,dark);
  }
  for(const row of [14,34]){
    for(let i=0;i<8;i++){
      const z=-5979+i*3.15,p=desertStationPoint(row,z);
      box(p.x,p.y+.036,z,5.3,.026,.10,paint,0,-Math.atan((duneY(z+1)-duneY(z-1))*.5));
      box(p.x+2.55,p.y+.10,z+1.57,.18,.18,2.72,cladding);
    }
  }
  for(const z of [-6045,-5990]){
    for(const dz of [-1.4,0,1.4])placed(11,z+dz,.038,.2,.025,1.5,paint);
  }
  const marker=desertStationPoint(39,-5960);
  box(marker.x,marker.y+3.4,marker.z,.28,6.8,.28,steel);
  for(const side of [-1,1])box(marker.x+side*1.3,marker.y+6.75,marker.z,2.7,.20,.40,steel);
  for(const side of [-1,1])box(marker.x+side*2.5,marker.y+6.62,marker.z,.8,.12,.45,lamp);
  for(const [z,side] of [[-6068,-1],[-5932,1]]){
    const p=desertStationPoint(9.5,z);
    box(p.x,p.y+2.8,z,.36,5.6,.40,steel);
    box(p.x,p.y+4.65,z,4.4,2.5,.28,blue);
    board(p.x,p.y+4.65,z+side*.16,4.2,2.35,"APEX OASIS","FUEL  ·  PARK  ·  REST",side===1?0:Math.PI);
  }
  const restSign=desertStationPoint(19,-5950);
  box(restSign.x,restSign.y+1.65,restSign.z,.13,3.3,.13,steel);
  box(restSign.x,restSign.y+2.7,restSign.z,2.8,1,.14,blue);
  board(restSign.x,restSign.y+2.7,restSign.z+.09,2.7,.93,"PARKING","REST AREA");
  for(const [material,transforms] of batches){
    const batch=new T.InstancedMesh(geometry,material,transforms.length);
    transforms.forEach((matrix,index)=>batch.setMatrixAt(index,matrix));batch.computeBoundingSphere();group.add(batch);
  }
  return {group,canopy,marker,dispose(){
    geometry.dispose();extraGeometries.forEach(g=>g.dispose());mats.forEach(m=>m.dispose());
    extraMaterials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());
  }};
}

export function DesertStation({sim,controls}:{sim:{current:Drive};controls:{current:Controls}}){
  const art=useMemo(makeStation,[]),canopy=useRef<T.PointLight>(null),parking=useRef<T.PointLight>(null);
  useEffect(()=>()=>art.dispose(),[art]);
  useFrame(()=>{
    const s=sim.current,c=controls.current;
    const close=Math.abs(s.z-desertStation.z)<170,night=c.time==="night"?1:c.time==="evening"?.35:0;
    if(canopy.current)canopy.current.intensity=close?1050*night:0;
    if(parking.current)parking.current.intensity=close?1500*night:0;
  });
  return <>
    <primitive object={art.group}/>
    <pointLight ref={canopy} position={[art.canopy.x,art.canopy.y+4.6,art.canopy.z]} distance={35} intensity={0} decay={2} color="#fff1ce"/>
    <pointLight ref={parking} position={[art.marker.x,art.marker.y+6.5,art.marker.z]} distance={46} intensity={0} decay={2} color="#e5efff"/>
  </>;
}
