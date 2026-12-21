import {useEffect,useMemo} from "react";
import {useFrame} from "@react-three/fiber";
import * as T from "three";
import {railwaySpec,railwayState,type RailwayMap} from "./Railway";
import {duneX,duneY,duneWidth,snowX,snowY,snowWidth,scenicGroundSurface,type Drive} from "./physics";


function texture(kind:"ballast"|"steel"|"wood"){
  const canvas=document.createElement("canvas");canvas.width=canvas.height=256;
  const ctx=canvas.getContext("2d")!,image=ctx.createImageData(256,256);
  let seed=907;
  for(let y=0;y<256;y++)for(let x=0;x<256;x++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const noise=(seed>>>8)%52;
    const v=kind==="ballast"?77+noise+24*Math.sin(x*1.7+y*2.2):kind==="wood"?92+noise*.48+20*Math.sin(x*.2+Math.sin(y*.08)):148+noise*.35+27*Math.sin(x*.52);
    const i=(y*256+x)*4;
    image.data.set(kind==="wood"?[v*1.08,v*.79,v*.54,255]:kind==="steel"?[v,v*1.02,v*1.07,255]:[v*1.08,v*1.03,v*.91,255],i);
  }
  ctx.putImageData(image,0,0);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;map.wrapS=map.wrapT=T.RepeatWrapping;
  return map;
}

function buildCrossing(map:RailwayMap){
  const spec=railwaySpec(map)!;
  const roadX=map==="dunes"?duneX:snowX,roadY=map==="dunes"?duneY:snowY,width=map==="dunes"?duneWidth:snowWidth;
  const centerX=roadX(spec.z),centerY=roadY(spec.z);
  const root=new T.Group(),train=new T.Group(),track=new T.Group(),geometries:T.BufferGeometry[]=[];
  const maps:T.Texture[]=[texture("ballast"),texture("steel"),texture("wood")],materials:T.Material[]=[];
  const material=(opts:T.MeshStandardMaterialParameters)=>{const m=new T.MeshStandardMaterial(opts);materials.push(m);return m};
  const ballast=material({color:map==="snow"?"#a6afb0":"#9e8872",map:maps[0],bumpMap:maps[0],bumpScale:.14,roughness:1});
  const rust=material({color:"#76554b",metalness:.53,roughness:.62});
  const rail=material({color:"#c1c8ce",metalness:.8,roughness:.28,map:maps[1]});
  const wood=material({color:"#977b5d",map:maps[2],roughness:.92});
  const gray=material({color:"#a4a9aa",roughness:.75});
  const dark=material({color:"#222b32",metalness:.4,roughness:.63});
  const white=material({color:"#f2f1e7",roughness:.42});
  const red=material({color:"#bf222b",roughness:.43});
  const yellow=material({color:"#ffbf42",metalness:.15,roughness:.52});
  
  const trainPaint=material({color:map==="snow"?"#548fc0":"#ca3f37",metalness:.29,roughness:.48,map:maps[1],emissive:map==="snow"?"#264462":"#652021",emissiveIntensity:.13});
  const silver=material({color:"#e1e7e9",metalness:.31,roughness:.46,map:maps[1],emissive:"#606a72",emissiveIntensity:.09});
  const glass=material({color:"#243d4d",metalness:.35,roughness:.12});
  const rubber=material({color:"#1d2427",metalness:.25,roughness:.65});
  const light=material({color:"#fff3d3",emissive:"#fff2c7",emissiveIntensity:3});
  const signal=[0,1].map(()=>{const m=new T.MeshBasicMaterial({color:"#541019",toneMapped:false});materials.push(m);return m});
  const amber=material({color:"#f5a83f",emissive:"#ffb12a",emissiveIntensity:1});
  const cube=new T.BoxGeometry(1,1,1),wheelGeo=new T.CylinderGeometry(1,1,1,18);
  geometries.push(cube,wheelGeo);
  const dummy=new T.Object3D(),batches=new Map<T.Group,Map<T.Material,T.Matrix4[]>>();
  function box(parent:T.Group,x:number,y:number,z:number,w:number,h:number,d:number,m:T.Material,rz=0){
    dummy.position.set(x,y,z);dummy.rotation.set(0,0,rz);dummy.scale.set(w,h,d);dummy.updateMatrix();
    if(!batches.has(parent))batches.set(parent,new Map());
    const set=batches.get(parent)!;if(!set.has(m))set.set(m,[]);
    set.get(m)!.push(dummy.matrix.clone());
  }
  function meshBox(parent:T.Group,x:number,y:number,z:number,w:number,h:number,d:number,m:T.Material){
    const mesh=new T.Mesh(cube,m);mesh.position.set(x,y,z);mesh.scale.set(w,h,d);parent.add(mesh);return mesh;
  }
  function sign(parent:T.Group,x:number,y:number,z:number,w:number,h:number,text:string,sub:string,flip=false){
    const canvas=document.createElement("canvas");canvas.width=768;canvas.height=256;
    const ctx=canvas.getContext("2d")!;ctx.fillStyle="#f4efe2";ctx.fillRect(0,0,768,256);
    ctx.strokeStyle="#c32932";ctx.lineWidth=15;ctx.strokeRect(8,8,752,240);ctx.fillStyle="#182331";
    ctx.font="bold 67px Arial";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(text,384,94,720);
    ctx.font="bold 33px Arial";ctx.fillText(sub,384,181,720);
    const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;maps.push(tex);
    const mat=material({map:tex,roughness:.55,emissive:"#777166",emissiveIntensity:.24});
    const geo=new T.PlaneGeometry(w,h);geometries.push(geo);
    const mesh=new T.Mesh(geo,mat);mesh.position.set(x,y,z);mesh.rotation.y=flip?Math.PI:0;parent.add(mesh);
  }
  // The track and flattened grade run across the road and far onto both verges.
  box(track,0,-.14,0,440,.16,4.2,ballast);
  for(let x=-220;x<=220;x+=.66){
    box(track,x,-.045,0,.20,.12,3.15,wood);
    for(const z of [-.76,.76])box(track,x,.023,z,.27,.032,.26,rust);
  }
  for(const z of [-.76,.76]){
    box(track,0,.023,z,440,.073,.12,rust);
    box(track,0,.063,z,440,.033,.18,rail);
  }
  const roadHalf=7.3*width(spec.z);
  for(const z of [-1.95,-1.24,-.28,.28,1.24,1.95]){
    box(track,0,.018,z,roadHalf*2,.035,.53,gray);
    box(track,0,.041,z,roadHalf*2,.009,.025,white);
  }
  const gates:{arm:T.Group;side:number}[]=[];
  for(const approach of [-1,1])for(const side of [-1,1]){
    const z=approach*9,absZ=spec.z+z;
    const px=roadX(absZ)-centerX+side*6.5*width(absZ);
    const base=scenicGroundSurface(map,centerX+px,absZ)-centerY;
    box(track,px,base+.34,z,.62,.67,.68,gray);
    box(track,px,base+1.03,z,.4,1.25,.43,white);
    box(track,px,base+1.22,z,.46,.24,.48,yellow);
    const arm=new T.Group();arm.position.set(px,base+1.36,z);track.add(arm);gates.push({arm,side});
    const length=6.50*width(absZ);
    meshBox(arm,length/2,0,0,length,.16,.14,white);
    for(let q=.37;q<length;q+=.83)meshBox(arm,q,.003,0,.38,.17,.15,red);
    for(const q of [length*.29,length*.67,length*.94])meshBox(arm,q,.105,0,.13,.14,.14,amber);
    const sx=px+side*.68,sz=z+approach*.65;
    box(track,sx,base+1.9,sz,.14,3.8,.14,silver);
    box(track,sx,base+2.65,sz,1.18,.17,.26,dark);
    for(let i=0;i<2;i++){
      const xx=sx+(i-.5)*.58;
      box(track,xx,base+2.87,sz,.48,.46,.31,dark);
      box(track,xx,base+2.87,sz+approach*.18,.30,.30,.095,signal[i]);
      box(track,xx,base+3.12,sz+approach*.12,.49,.085,.37,dark);
    }
    box(track,sx,base+3.47,sz,.98,.16,.11,white,Math.PI/4);
    box(track,sx,base+3.47,sz,.98,.16,.11,white,-Math.PI/4);
    if(side===1)sign(track,sx,base+2.1,sz+approach*.22,2.5,1.0,"RAIL CROSSING","STOP WHEN FLASHING",approach===-1);
  }
  for(const side of [-1,1]){
    const z=side*29,absZ=spec.z+z,x=roadX(absZ)-centerX+6.7*width(absZ),y=scenicGroundSurface(map,centerX+x,absZ)-centerY;
    box(track,x,y+1.4,z,.11,2.8,.13,silver);
    sign(track,x,y+2.67,z+side*.08,3.5,1.03,spec.name.toUpperCase(),"LEVEL CROSSING AHEAD",side===-1);
  }
  // Diesel locomotive, two articulated passenger coaches, undercarriage and bogies.
  for(const [index,x] of [[0,19],[1,1],[2,-17]]){
    const locomotive=index===0,length=locomotive?16.6:17.1;
    box(train,x,.74,0,length,.48,3.12,dark);
    box(train,x,2.05,0,length,2.56,3.02,index===0?trainPaint:silver);
    box(train,x,3.42,0,length-.4,.34,2.86,dark);
    box(train,x,1.48,0,length+.01,.21,3.04,index===0?white:trainPaint);
    box(train,x,2.98,0,length+.01,.13,3.04,index===0?yellow:trainPaint);
    for(const side of [-1,1]){
      if(locomotive){
        box(train,x+5.15,2.65,side*1.53,3.2,.85,.055,glass);
        box(train,x-2.7,2.5,side*1.54,5.2,.8,.07,dark);
        for(let i=0;i<13;i++)box(train,x-5.1+i*.38,2.5,side*1.59,.12,.72,.055,silver);
        box(train,x+1.55,1.04,side*1.6,2.2,.15,.11,silver);
      }else{
        for(let i=0;i<8;i++){
          const wx=x-6.25+i*1.78;
          box(train,wx,2.43,side*1.53,1.52,.97,.08,dark);
          box(train,wx,2.43,side*1.59,1.31,.78,.045,glass);
          box(train,wx,1.90,side*1.60,1.43,.075,.035,white);
        }
        for(const end of [-1,1]){
          box(train,x+end*7.4,1.85,side*1.54,.74,2.12,.07,dark);
          box(train,x+end*7.4,2.54,side*1.59,.52,.74,.04,glass);
        }
      }
    }
    for(const end of [-1,1]){
      box(train,x+end*(length/2+.14),.75,0,.62,.21,.70,dark);
      box(train,x+end*(length/2+.08),1.13,0,.22,.28,2.8,gray);
    }
    for(const axle of [-5.6,-4.25,4.25,5.6]){
      box(train,x+axle,.55,0,.23,.28,2.75,silver);
      for(const side of [-1,1]){
        const wheel=new T.Mesh(wheelGeo,rubber);
        wheel.rotation.x=Math.PI/2;wheel.scale.set(.49,.24,.49);wheel.position.set(x+axle,.57,side*.86);train.add(wheel);
        const hub=new T.Mesh(wheelGeo,rail);hub.rotation.x=Math.PI/2;hub.scale.set(.28,.27,.28);hub.position.copy(wheel.position);train.add(hub);
      }
    }
    if(locomotive){
      box(train,x+8.34,2.64,0,.12,1.02,2.62,glass);
      box(train,x+8.42,1.26,0,.1,.36,2.66,yellow);
      for(const z of [-.83,.83])box(train,x+8.43,2,z,.16,.27,.38,light);
      box(train,x-3,3.69,0,2.35,.4,1.45,dark);
    }else{
      box(train,x,3.66,0,2.8,.19,1.82,gray);
    }
  }
  for(const [parent,sets] of batches)for(const [m,matrices] of sets){
    const batch=new T.InstancedMesh(cube,m,matrices.length);
    matrices.forEach((matrix,i)=>batch.setMatrixAt(i,matrix));batch.computeBoundingSphere();parent.add(batch);
  }
  root.position.set(centerX,centerY,spec.z);
  root.add(track,train);
  return {root,train,gates,signal,dispose(){geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());maps.forEach(t=>t.dispose());root.traverse(o=>{if(o instanceof T.InstancedMesh)o.dispose()})}};
}


export function RailwayCrossing({map,sim}:{map:RailwayMap;sim:{current:Drive}}){
  const art=useMemo(()=>buildCrossing(map),[map]);

  useEffect(()=>()=>art.dispose(),[art]);
  useFrame(()=>{
    const state=railwayState(map,sim.current.railwayTime)!;
    const visible=Math.abs(sim.current.z-state.z)<950;
    art.root.visible=visible;
    if(!visible)return;
    art.train.visible=state.trainActive;
    art.train.position.x=state.trainOffset;
    for(const {arm,side} of art.gates)arm.rotation.z=side===1?Math.PI-(1-state.gate)*Math.PI/2:(1-state.gate)*Math.PI/2;
    const blink=Math.floor(state.phase*2.5)%2;
    for(let i=0;i<2;i++)art.signal[i].color.set(state.closed&&blink===i?"#ff182a":"#541019");
  });
  return <primitive object={art.root}/>;
}
