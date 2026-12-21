import {useMemo,useEffect} from "react";
import * as T from "three";
import {
  roadTunnels,tunnelSection,tunnelCeiling,type RoadMap,type RoadTunnel
} from "./physics";

const wallHeight=3.5,archHeight=tunnelCeiling-wallHeight;
const ringAngles=Array.from({length:13},(_,i)=>Math.PI-i*Math.PI/12);
function profile(width:number){
  return [[-width,-.3],[-width,wallHeight],
    ...ringAngles.slice(1,-1).map(a=>[Math.cos(a)*width,wallHeight+Math.sin(a)*archHeight]),
    [width,wallHeight],[width,-.3]];
}

function buildTunnel(tunnel:RoadTunnel){
  const {start,end}=tunnel;
  const positions:number[]=[],uvs:number[]=[],colors:number[]=[];
  const steps=Math.ceil((end-start)/3);
  const ring=(z:number,outer=false)=>{
    const {x,y,width}=tunnelSection(tunnel,z);
    return profile(width+(outer?.55:0)).map(([dx,h],i)=>new T.Vector3(x+dx,y+h+(outer&&i>0&&i<14?.4:0),z));
  };
  const quad=(a:T.Vector3,b:T.Vector3,c:T.Vector3,d:T.Vector3,color:T.Color,u0:number,u1:number)=>{
    for(const [v,u,w] of [[a,u0,0],[b,u1,0],[c,u0,1],[c,u0,1],[b,u1,0],[d,u1,1]] as const){
      positions.push(v.x,v.y,v.z);uvs.push(u,w);colors.push(color.r,color.g,color.b);
    }
  };
  const base=new T.Color("#78818a"),outer=new T.Color("#505a60"),edge=new T.Color("#b7b4a8");
  for(let n=0;n<steps;n++){
    const z=start+(end-start)*n/steps,z2=start+(end-start)*(n+1)/steps;
    const a=ring(z),b=ring(z2),oa=ring(z,true),ob=ring(z2,true);
    for(let i=0;i<a.length-1;i++){
      const tint=i===0||i===a.length-2?base.clone().multiplyScalar(.73):base.clone().multiplyScalar(.83+.11*Math.sin(i*1.1));
      if(n%7===0)tint.multiplyScalar(.82);
      quad(a[i],a[i+1],b[i],b[i+1],tint,0,1);
      quad(oa[i+1],oa[i],ob[i+1],ob[i],outer,0,1);
    }
    if(n===0||n===steps-1){
      const inner=n===0?a:b,ex=n===0?oa:ob;
      for(let i=0;i<inner.length-1;i++)quad(inner[i],inner[i+1],ex[i],ex[i+1],edge,0,1);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute("position",new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute("color",new T.Float32BufferAttribute(colors,3));
  geometry.setAttribute("uv",new T.Float32BufferAttribute(uvs,2));
  geometry.computeVertexNormals();

  const group=new T.Group();
  const stone=document.createElement("canvas");stone.width=stone.height=128;
  const ctx=stone.getContext("2d")!;
  const image=ctx.createImageData(128,128);
  let seed=6247;
  for(let y=0;y<128;y++)for(let x=0;x<128;x++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const texture=160+(seed%45)+11*Math.sin(x/9+y/16)+8*Math.sin(y/4);
    const i=(y*128+x)*4;
    image.data.set([texture,texture,texture,255],i);
  }
  ctx.putImageData(image,0,0);
  ctx.fillStyle="#777";ctx.fillRect(0,0,128,2);ctx.fillRect(0,0,2,128);
  const concreteMap=new T.CanvasTexture(stone);concreteMap.colorSpace=T.SRGBColorSpace;
  const concrete=new T.MeshStandardMaterial({map:concreteMap,bumpMap:concreteMap,bumpScale:.055,vertexColors:true,side:T.DoubleSide,roughness:.88,metalness:.04});
  group.add(new T.Mesh(geometry,concrete));
  const sign=document.createElement("canvas");sign.width=512;sign.height=90;
  const signage=sign.getContext("2d")!;
  signage.fillStyle="#192d42";signage.fillRect(0,0,512,90);
  signage.strokeStyle="#d0dbdf";signage.lineWidth=6;signage.strokeRect(4,4,504,82);
  signage.fillStyle="#f6f8ed";signage.font="bold 35px Arial";signage.textAlign="center";signage.textBaseline="middle";
  signage.fillText(tunnel.name.toUpperCase(),256,45,470);
  const signMap=new T.CanvasTexture(sign);signMap.colorSpace=T.SRGBColorSpace;
  const signMaterial=new T.MeshBasicMaterial({map:signMap,toneMapped:false});
  const signGeometry=new T.PlaneGeometry(6.4,1.08);
  for(const z of [start,end]){
    const p=tunnelSection(tunnel,z),mesh=new T.Mesh(signGeometry,signMaterial);
    const side=z===end?1:-1;
    mesh.position.set(p.x,p.y+7.95,z+side*.32);
    mesh.rotation.y=side===1?0:Math.PI;
    group.add(mesh);
  }
  const lamps=new T.MeshBasicMaterial({color:"#fff1bf",toneMapped:false});
  const housing=new T.MeshStandardMaterial({color:"#252b32",roughness:.7});
  const strip=new T.MeshBasicMaterial({color:"#e5b448",toneMapped:false});
  const markings=new T.MeshStandardMaterial({color:"#e7e5da",roughness:.92});
  const box=new T.BoxGeometry(1,1,1),objects:{z:number;offset:number;height:number;w:number;h:number;length:number;material:T.Material}[]=[];
  for(let z=start+5;z<end-2;z+=12){
    objects.push({z,offset:0,height:7.24,w:1.9,h:.14,length:3.2,material:housing},
      {z,offset:0,height:7.13,w:1.5,h:.09,length:2.8,material:lamps});
  }
  for(let z=start+3;z<end-1;z+=6)for(const side of [-1,1]){
    objects.push({z,offset:side*.966,height:.87,w:.09,h:.16,length:.8,material:strip});
  }
  if(tunnel.map==="highway"||tunnel.map==="country")for(let z=start+3;z<end-1;z+=8){
    for(const offset of tunnel.map==="highway"?[-.46,0,.46]:[0])objects.push({z,offset,height:.045,w:.13,h:.016,length:3.4,material:markings});
  }
  for(const material of [lamps,housing,strip,markings]){
    const items=objects.filter(o=>o.material===material),batch=new T.InstancedMesh(box,material,items.length);
    const o=new T.Object3D();
    items.forEach((item,index)=>{
      const section=tunnelSection(tunnel,item.z);
      const before=tunnelSection(tunnel,item.z-1),after=tunnelSection(tunnel,item.z+1);
      o.position.set(section.x+section.width*item.offset,section.y+item.height,item.z);
      o.rotation.set(-Math.atan2(after.y-before.y,2),Math.atan2(after.x-before.x,2),0,"YXZ");
      o.scale.set(item.w,item.h,item.length);o.updateMatrix();batch.setMatrixAt(index,o.matrix);
    });
    group.add(batch);
  }
  return {group,dispose(){geometry.dispose();box.dispose();concreteMap.dispose();concrete.dispose();signMap.dispose();signMaterial.dispose();signGeometry.dispose();lamps.dispose();housing.dispose();strip.dispose();markings.dispose()}};
}

export function Tunnels({map}:{map:RoadMap}){
  const tunnels=useMemo(()=>roadTunnels.filter(t=>t.map===map).map(buildTunnel),[map]);
  useEffect(()=>()=>tunnels.forEach(t=>t.dispose()),[tunnels]);
  return <>{tunnels.map((t,i)=><primitive key={i} object={t.group}/>)}</>;
}
