import {railwayCrossings} from "./Railway";
import {usePorscheFile} from "./PorscheFiles";
import {useLayoutEffect,useMemo,useRef,useEffect} from "react";
import * as T from "three";
import {desertStationClear,scenicGroundSurface,duneX,duneWidth} from "./physics";

function rustTexture(){
  const canvas=document.createElement("canvas");canvas.width=canvas.height=512;
  const ctx=canvas.getContext("2d")!,data=ctx.createImageData(512,512);
  let seed=183;
  for(let y=0;y<512;y++)for(let x=0;x<512;x++){
    seed=Math.imul(seed,1664525)+1013904223|0;
    const r=(seed>>>0)/4294967296;
    const patch=.46*Math.sin(x*.039+y*.022)+.35*Math.sin(y*.061-x*.09)+.19*Math.cos(y*.19+x*.14);
    const rust=T.MathUtils.clamp(.52+patch*.7+r*.2,0,1);
    const i=(y*512+x)*4;
    data.data.set([48+rust*103+r*17,46+rust*35+r*12,42+rust*7+r*9,255],i);
  }
  ctx.putImageData(data,0,0);
  const map=new T.CanvasTexture(canvas);map.wrapS=map.wrapT=T.RepeatWrapping;
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  return map;
}
export function DesertWrecks({center}:{center:number}){
  const {scene}=usePorscheFile("./near.glb");
  const meshes=useMemo(()=>scene.children.filter((o):o is T.Mesh=>o instanceof T.Mesh),[scene]);
  const batches=useRef<T.InstancedMesh[]>([]);
  const rust=useMemo(rustTexture,[]);
  useEffect(()=>()=>rust.dispose(),[rust]);
  useLayoutEffect(()=>{
    const obj=new T.Object3D(),rotation=new T.Matrix4().makeRotationY(Math.PI/2);
    const offset=new T.Matrix4().makeTranslation(2.29,.16,0);
    const matrices:T.Matrix4[]=[];
    const first=center-3;
    for(let i=first;i<=center+3;i++){
      if(i%2!==0||i>0||i*192< -12200)continue;
      const z=i===0?-52:i*192+105,side=i%4===0?1:-1,d=side*(13+Math.abs(i%5)*2.5);
      if(Math.abs(z-railwayCrossings.dunes.z)<12)continue;
      if(!desertStationClear(duneX(z)+d*duneWidth(z),z,4))continue;
      obj.position.set(duneX(z)+d*duneWidth(z),scenicGroundSurface("dunes",duneX(z)+d*duneWidth(z),z)-.16,z);
      obj.rotation.set(.14*(side),.7+i*.78,.17*side,"YXZ");
      obj.scale.set(.92,.67,.92);obj.updateMatrix();
      matrices.push(obj.matrix.clone().multiply(rotation).multiply(offset));
    }
    for(const batch of batches.current){
      matrices.forEach((m,i)=>batch.setMatrixAt(i,m));
      batch.count=matrices.length;batch.instanceMatrix.needsUpdate=true;batch.computeBoundingSphere();
    }
  },[center,meshes]);
  return <>{meshes.map((mesh,i)=><instancedMesh key={mesh.uuid} ref={v=>{if(v)batches.current[i]=v}} args={[mesh.geometry,undefined,4]} frustumCulled={false}>
    <meshStandardMaterial color={mesh.name==="paint"?"#a67d5e":mesh.name==="glass"?"#303034":mesh.name==="tyre"?"#302d28":"#71634f"}
      map={mesh.name==="paint"?rust:null} bumpMap={mesh.name==="paint"?rust:null} bumpScale={.045} roughness={.91} metalness={.15}/>
  </instancedMesh>)}</>;
}
