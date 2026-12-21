import {railwaySpec} from "./Railway";
import {DesertStation} from "./DesertStation";
import {galvanizedSteel,railSection} from "./Rail";
import {DesertWrecks} from "./DesertWrecks";
import {skyDirection} from "./SkyDirection";
import {useEffect,useMemo,useRef,useState} from "react";
import {useFrame} from "@react-three/fiber";
import * as T from "three";
import {scenicBankHeight,scenicGroundSurface,scenicBankOffsets,desertStation,desertStationExtent,desertStationClear,tunnelClearance,snowX,snowY,snowWidth,snowLength,duneX,duneY,duneWidth,passClear,passX,passY,passWidth,passLength,cityBounds,elevation,valleyHeight,valleyPoint,circuit,vehicleSpecs,type Drive,type RoadMap} from "./physics";
import {seededRandom} from "./LookoutCorridor";
import {useSurfaceMaps} from "./SurfaceMaps";
import {roadVehicle,createRoadReflection,roadFinish} from "./WetRoad";
import {SignLabel} from "./Scenery";
import {barkTexture} from "./FoliageAtlas";
import type {Controls} from "./DriveScene";

type Props={sim:{current:Drive},controls:{current:Controls}};
const {sin,cos,abs}=Math;
const span=192;
function segment(start:number,m:ReturnType<typeof materials>){
 const {desert,snow}=m,map=snow?"snow":desert?"dunes":"alpine";
 const roadX=snow?snowX:desert?duneX:passX, roadY=snow?snowY:desert?duneY:passY,width=snow?snowWidth:desert?duneWidth:passWidth;
 const crossing=railwaySpec(map);
 const bank=(z:number,d:number)=>scenicBankHeight(map,z,d);
 const surface=(z:number,d:number)=>scenicGroundSurface(map,roadX(z)+d*width(z),z);
 const clear=(x:number,z:number,r:number)=>{
   if(!snow)return passClear(x,z,r);
   for(let p=z-r;p<=z+r;p+=1)if(Math.abs(x-snowX(p))<6*snowWidth(p)+r+1)return false;
   return true;
 };
 const group=new T.Group(), random=seededRandom(start+78125);
 const parts:T.BufferGeometry[]=[];
 const matrices=new Map<T.Material,T.Matrix4[]>(),colors=new Map<T.Material,T.Color[]>();
 const o=new T.Object3D();
 function add(mat:T.Material,x:number,y:number,z:number,w:number,h:number,l:number,color:string,angle=0,tilt=0){
   if(crossing&&Math.abs(z-crossing.z)<5+Math.max(w,l)*.5&&Math.abs(x-roadX(crossing.z))<240&&([m.rock,m.ice,m.bark,m.leaf,m.blade,m.water] as T.Material[]).includes(mat))return;
   if(!desert&&(mat===m.rock||mat===m.ice)&&!clear(x,z,Math.max(w,h,l)))return;
   if(mat===m.water&&!clear(x,z,1))return;
   o.position.set(x,y,z);o.rotation.set(tilt,angle,0,"YXZ");o.scale.set(w,h,l);o.updateMatrix();
   if(!matrices.has(mat)){matrices.set(mat,[]);colors.set(mat,[])}
   matrices.get(mat)!.push(o.matrix.clone());colors.get(mat)!.push(new T.Color(color));
 }
 function strip(offsets:number[],mat:T.Material,base:number,land=false){
   const pos:number[]=[],uv:number[]=[],idx:number[]=[];
   for(let i=0;i<=span;i+=2){
     const z=start+i;
     offsets.forEach((d,k)=>{
       const a=pos.length/3,b=a-offsets.length;
       const x=roadX(z)+d*width(z);
       pos.push(x,land?bank(z,d):roadY(z)+base,z);
       uv.push((land?x:d)/3,z/3);
       if(k&&i)idx.push(b-1,a-1,a,b-1,a,b);
     })
   }
   const g=new T.BufferGeometry();
   g.setAttribute("position",new T.Float32BufferAttribute(pos,3));g.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
   g.setIndex(idx);g.computeVertexNormals();parts.push(g);group.add(new T.Mesh(g,mat));
 }
 strip([-5.99,5.99],m.asphalt,0);
 if(desert&&start<desertStation.end&&start+span>desertStation.start){
   const pos:number[]=[],uv:number[]=[],idx:number[]=[];
   const first=Math.max(start,desertStation.start),last=Math.min(start+span,desertStation.end);
   for(let z=first;z<=last;z+=1){
     const a=pos.length/3;
     for(const offset of [5.95,desertStationExtent(z)]){
       const x=duneX(z)+offset*duneWidth(z);
       pos.push(x,duneY(z)+.009,z);uv.push(x/3.8,z/3.8);
     }
     if(a)idx.push(a-2,a,a-1,a-1,a,a+1);
   }
   const g=new T.BufferGeometry();
   g.setAttribute("position",new T.Float32BufferAttribute(pos,3));g.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
   g.setIndex(idx);g.computeVertexNormals();parts.push(g);group.add(new T.Mesh(g,m.asphalt));
 }
 for(const side of [-1,1]){
   strip([side*5.15-.075,side*5.15+.075],m.paint,.016);
   strip(scenicBankOffsets.map(d=>side*d).sort((a,b)=>a-b),m.grass,0,true);
   if(snow){
     strip([side*5.4,side*5.99].sort((a,b)=>a-b),m.snowShoulder,.027);
     for(let i=0;i<span;i+=12){
       const z=start+i,x=roadX(z)+side*6.3*width(z),y=roadY(z);
       if(crossing&&Math.abs(z-crossing.z)<6)continue;
       add(m.solid,x,y+.54,z,.085,1.1,.085,"#e7edf4");
       add(m.solid,x,y+.94,z,.1,.16,.1,"#d95c32");
     }
   }
   if(desert){
     strip([side*.13-.055,side*.13+.055],m.yellow,.018);
     for(let i=0;i<span;i+=4){
       const z=start+i,q=z+4;
       if(crossing&&z<crossing.z+5&&q>crossing.z-5)continue;
       if(side===1&&z<desertStation.end+2&&q>desertStation.start-2)continue;
       const x=duneX(z)+side*6.05*duneWidth(z),dx=duneX(q)+side*6.05*duneWidth(q)-x;
       const y=duneY(z),dy=duneY(q)-y;
       const angle=Math.atan2(dx,4)+(side===1?Math.PI:0);
       add(m.solid,x,y+.36,z,.13,.88,.16,"#6f777d");
       add(m.rail,x+dx/2,y+dy/2+.67,z+2,1,1,Math.hypot(4,dx,dy)+.06,"#e4e9ec",angle,-Math.atan2(dy,Math.hypot(dx,4))*(side===1?-1:1));
       if(i%12===0)add(m.railMarker,x,y+.89,z,.13,.12,.25,"#ffbe64");
     }
     for(let i=0;i<220;i++){
       const z=start+random()*span,d=side*(7+random()**2*108),x=duneX(z)+d*duneWidth(z),y=surface(z,d);
       if(!desertStationClear(x,z,5))continue;
       const r=Math.min((abs(d)-6)*.23,.09+random()**4*abs(d)*.1);
       add(m.rock,x,y-r*.22,z,r,r*.86,r*.8,i%2?"#aa6541":"#884832",random()*4);
       if(i%3===0&&abs(d)<34)for(let j=0;j<13;j++)
         add(m.blade,x,y+.18,z,.065,.5+random()*.6,.064,j%2?"#868040":"#b29a59",j*2.4,j*.095);
     }
     for(let i=0;i<5;i++){
       const z=start+17+i*36,d=side*(9.5+random()*12),x=roadX(z)+d*width(z),y=surface(z,d);
       if(!desertStationClear(x,z,3))continue;
       add(m.bark,x,y+.7,z,.085,1.55,.085,"#826343",random()*6,.35);
       add(m.bark,x+side*.55,y+.65,z+.2,.055,1.25,.055,"#76563c",random()*4,1.1);
       add(m.bark,x+side*.95,y+.17,z+.7,.07,1.8,.07,"#986e46",random()*5,1.57);
     }
     continue;
   }
   for(let i=0;i<span;i+=4){
     const z=start+i,q=z+4;
     if(crossing&&z<crossing.z+5&&q>crossing.z-5)continue;
     const x=roadX(z)+side*6*width(z),dx=roadX(q)+side*6*width(q)-x;
     const y=roadY(z),dy=roadY(q)-y;
     add(m.solid,x,y+.38,z,.115,.85,.14,"#474f55");
     add(m.solid,x+dx/2,y+dy/2+.65,z+2,.13,.26,Math.hypot(4,dx,dy)+.04,"#939ca0",Math.atan2(dx,4),-Math.atan2(dy,Math.hypot(dx,4)));
     if(side===1&&i%12===0){
       const delta=roadX(q)-roadX(z);
       add(m.solid,roadX(z)+delta/2,y+dy/2+.018,z+2,.145,.012,Math.hypot(4,delta,dy),"#eee8d5",Math.atan2(delta,4),-Math.atan2(dy,Math.hypot(4,delta)));
     }
   }
   for(let i=0;i<(snow?160:210);i++){
     const z=start+random()*span,d=side*(11+random()**1.55*102),x=roadX(z)+d*width(z),y=surface(z,d);
     if(!tunnelClearance(snow?"snow":desert?"dunes":"alpine",x,z,5))continue;
     const high=Math.min(1,Math.max(0,(roadY(z)-160)/490));
     const h=(6+random()*16)*(1-high*.36);
     if(i%4===0 || (high>.58 && i%3===0)){
       const radius=Math.min((abs(d)-7)*.47,h*.28);
       add(m.rock,x,y-1,z,radius,radius*1.36,radius,snow?"#b4c7d4":high>.58?"#918e86":"#777570",random()*4,random()*.6);continue;
     }
     if(!clear(x,z,h*.25))continue;
     add(m.bark,x,y+h*.12,z,.016*h,h*1.08,.016*h,"#a38b76");
     const tint=snow?"#d1e2e4":high>.58?["#365746","#466856","#537865","#406055"][(i>>2)%4]:["#629058","#809a58","#9fa960","#4e825d"][(i>>2)%4];
     add(m.leaf,x,y+h*.56,z,h*.48,h*.94,h*.48,tint,random()*6);
   }
   for(let i=0;i<(snow?110:1050);i++){
     const z=start+random()*span,d=side*(6.52+random()*3),h=.14+random()*.36;
     if(!tunnelClearance(snow?"snow":desert?"dunes":"alpine",roadX(z)+d*width(z),z,.3))continue;
     add(m.blade,roadX(z)+d*width(z),surface(z,d)+h*.24,z,.023,h,.029,snow?"#bac5cd":i%2?"#879343":"#495f26",random()*5,random()-.5);
   }
 }
 if(snow&&start%1536===-192){
   const z=start+108,x=roadX(z)-width(z)*30,y=roadY(z);
   // Frozen cascade sits away from the swept road edges.
   for(let i=0;i<24;i++)add(m.rock,x-8-random()*12,y+11,z+(random()-.5)*30,8,15+random()*14,8,"#a4b7c0",random()*3);
   for(let i=0;i<18;i++)add(m.ice,x+random()*3,y+10,z+(random()-.5)*13,.7+random(),14+random()*9,1.4,"#73b4ca",random()*.2);
   for(let i=0;i<25;i++)add(m.rock,x+random()*5,y+2,z+(random()-.5)*16,2,1.7,2.3,"#ddf2f9",random()*3);
 }
 if(!desert&&!snow&&start%1536===-192){
   const z=start+108,x=roadX(z)-width(z)*19,y=roadY(z);
   for(let i=0;i<22;i++)add(m.rock,x-7-random()*8,y+6,z+(random()-.5)*25,8,13+random()*12,7,"#63665d",random()*3);
   for(let i=0;i<12;i++)add(m.water,x+random()*2,y+12,z+(random()-.5)*9,.8,24,1.55,"#bfdde5",random());
   for(let i=0;i<42;i++)add(m.rock,x+random()*3,y+6+random()*2,z+(random()-.5)*10,1,1.3,1.1,"#d0e8ea",random()*3);
 }
 for(const [mat,transforms] of matrices){
   const shape=mat===m.rail?m.railShape:mat===m.ice?m.stone:mat===m.rock?m.stone:mat===m.leaf?m.cone:mat===m.blade?m.tuft:mat===m.bark?m.trunk:m.box;
   const batch=new T.InstancedMesh(shape,mat,transforms.length);
   transforms.forEach((t,i)=>{batch.setMatrixAt(i,t);batch.setColorAt(i,colors.get(mat)![i])});group.add(batch);
 }
 return {group,dispose(){parts.forEach(g=>g.dispose());group.children.forEach(o=>{if(o instanceof T.InstancedMesh)o.dispose()})}};
}
// Crossed branch cards retain individual needle silhouettes at a distance.
function pineBranches(){
 const p:number[]=[],uv:number[]=[],idx:number[]=[];
 for(let i=0;i<3;i++){
   const x=.5*cos(i*Math.PI/3),z=.5*sin(i*Math.PI/3),a=i*4;
   p.push(-x,-.5,-z,x,-.5,z,x,.5,z,-x,.5,-z);
   uv.push(0,0,1,0,1,1,0,1);idx.push(a,a+1,a+2,a,a+2,a+3);
 }
 const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(p,3));
 g.setAttribute("uv",new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g;
}
function pineTexture(snow=false){
 const canvas=document.createElement("canvas");canvas.width=512;canvas.height=1024;
 const ctx=canvas.getContext("2d")!,rnd=seededRandom(44);
 ctx.lineCap="round";
 function twig(x:number,y:number,dx:number,dy:number,width:number,shade:number){
   ctx.strokeStyle="rgb("+shade+","+Math.floor(shade*1.08)+","+Math.floor(shade*.84)+")";
   ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+dx,y+dy);ctx.stroke();
 }
 twig(256,12,0,979,7,82);
 for(let i=0;i<265;i++){
   const t=rnd(),y=t*848+10,s=i%2?1:-1;
   const w=(.25+.75*rnd())*(16+225*t**.72),h=w*(.22+rnd()*.46);
   twig(256,y,s*w,h,4,77);
   const shade=78+92*rnd()+34*(1-t);
   for(let j=0;j<32;j++){
     const u=j/32,x=256+s*w*u,v=y+h*u+sin(u*3.14)*w*.063;
     const l=(8+33*rnd())*(1-u*.65);
     twig(x,v,s*l*.45,l,4,shade);
     for(let k=0;k<6;k++)twig(x+s*l*.45*k/6,v+k*l/6,(rnd()-.36)*19*s,5+rnd()*14,2+rnd()*3,shade+40*rnd());
   }
 }
 if(snow){
   const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
   for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){
     const i=(x+y*canvas.width)*4;
     if(pixels.data[i+3]===0)continue;
     const light=Math.max(0,Math.sin(y*.055+Math.abs(x-256)*.041))*.76;
     for(let k=0;k<3;k++)pixels.data[i+k]=pixels.data[i+k]*(1-light)+(k===2?245:228)*light;
   }
   ctx.putImageData(pixels,0,0);
 }
 const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;return tex;
}
function materials(desert:boolean,snow:boolean){
 const sandTexture=(()=>{
   const canvas=document.createElement("canvas");canvas.width=canvas.height=512;
   const ctx=canvas.getContext("2d")!,data=ctx.createImageData(512,512),random=seededRandom(954);
   for(let y=0;y<512;y++)for(let x=0;x<512;x++){
     const wave=Math.sin(y*.13+x*.021+1.1*Math.sin(x*.046))*.55+Math.sin(y*.29+x*.052)*.22;
     const v=204+wave*19+(random()-.5)*31+9*Math.sin(x*.041+y*.039);
     const i=(x+y*512)*4;data.data.set([v,v*.97,v*.90,255],i);
   }
   ctx.putImageData(data,0,0);const t=new T.CanvasTexture(canvas);
   t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t;
 })();
 const snowTexture=(()=>{const canvas=document.createElement("canvas");canvas.width=canvas.height=128;
   const ctx=canvas.getContext("2d")!,image=ctx.createImageData(128,128),random=seededRandom(632);
   for(let i=0;i<image.data.length;i+=4){const v=215+40*random();image.data.set([v,v,Math.min(255,v+5),255],i)}
   ctx.putImageData(image,0,0);const map=new T.CanvasTexture(canvas);map.wrapS=map.wrapT=T.RepeatWrapping;map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;return map})();

 const t={value:0},wet={value:0},rear=roadVehicle(),mirror=createRoadReflection();
 const asphalt=new T.MeshStandardMaterial({color:0x474c50,roughness:.78});
 asphalt.onBeforeCompile=roadFinish(t,wet,mirror,rear);
 const water=new T.ShaderMaterial({uniforms:{t,light:{value:1}},vertexShader:`
 varying vec3 p;
 void main(){vec4 v=instanceMatrix*vec4(position,1.);p=v.xyz;gl_Position=projectionMatrix*modelViewMatrix*v;}`,
 fragmentShader:`varying vec3 p;uniform float t,light;
 void main(){float r=sin(p.z*29.+p.x*17.+sin(p.y*.8+t*7.));float f=sin(p.y*2.+t*18.+r*4.);
 gl_FragColor=vec4(light*mix(vec3(.24,.51,.62),vec3(.94,1.,1.),.46+.25*r+.22*f),1.);
 #include <colorspace_fragment>
 }`});
 const barkMap=barkTexture(),leafMap=pineTexture(snow);
 const railMap=galvanizedSteel(),railShape=railSection();
 const rail=new T.MeshStandardMaterial({map:railMap,metalness:.57,roughness:.36,side:T.DoubleSide});
 const railMarker=new T.MeshStandardMaterial({color:"#f5a644",emissive:"#d87724",emissiveIntensity:.6});
 return {desert,snow,railMap,railShape,rail,railMarker,snowTexture,sandTexture,ice:new T.MeshStandardMaterial({color:0xd9f1ff,roughness:.24,metalness:.14}),snowShoulder:new T.MeshStandardMaterial({color:0xbfd5e2,map:snowTexture,roughness:.96}),yellow:new T.MeshStandardMaterial({color:0xffba24}),t,wet,rear,mirror,asphalt,water,barkMap,leafMap,
   paint:new T.MeshStandardMaterial({color:0xf2ede2}),grass:new T.MeshStandardMaterial({color:snow?0xe7eff5:desert?0xe7ad72:0x71814c,map:snow?snowTexture:desert?sandTexture:null,bumpMap:desert?sandTexture:null,bumpScale:.035,roughness:.92}),
   bark:new T.MeshLambertMaterial({map:barkMap}),leaf:new T.MeshLambertMaterial({map:leafMap,alphaTest:.42,side:T.DoubleSide}),
   blade:new T.MeshLambertMaterial(),solid:new T.MeshStandardMaterial(),rock:new T.MeshLambertMaterial({flatShading:true}),
   box:new T.BoxGeometry(),trunk:new T.CylinderGeometry(.7,1,1,6),stone:new T.DodecahedronGeometry(1),cone:pineBranches(),tuft:new T.ConeGeometry(1,1,4)};
}
function Tile({start,m}:{start:number,m:ReturnType<typeof materials>}){
 const tile=useMemo(()=>segment(start,m),[start,m]);
 useEffect(()=>()=>tile.dispose(),[tile]);
 const z=start+100,roadX=m.snow?snowX:m.desert?duneX:passX,roadY=m.snow?snowY:m.desert?duneY:passY;
 return <><primitive object={tile.group} dispose={null}/>
   {start%768===0&&start<0&&<Board x={roadX(z)+13} y={scenicGroundSurface(m.snow?"snow":m.desert?"dunes":"alpine",roadX(z)+13,z)} z={z} text={m.desert?"SAND IS NOT A BRAKE PEDAL":m.snow?"ICE COLD. DRIVE BOLD.":"CURVES AHEAD · STAY AWAKE"}/>}
 </>;
}
function SunShafts({controls}:Pick<Props,"controls">){
 const mesh=useRef<T.Mesh>(null);
 const uniforms=useMemo(()=>({sun:{value:new T.Vector3()},strength:{value:1}}),[]);
 useFrame(({camera})=>{
    const c=controls.current;
    mesh.current!.visible=c.time!=="night"&&c.weather==="clear";
    uniforms.sun.value.set(...skyDirection(c.time)).normalize();
    mesh.current!.position.copy(camera.position);
 });
 return <mesh ref={mesh} frustumCulled={false} renderOrder={2}>
   <sphereGeometry args={[24,40,24]}/>
   <shaderMaterial transparent side={T.BackSide} depthWrite={false} blending={T.AdditiveBlending}
    uniforms={uniforms} vertexShader={`varying vec3 dir;
      void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`}
    fragmentShader={`varying vec3 dir;uniform vec3 sun;
      void main(){
        vec3 d=normalize(dir); vec2 p=d.xy-sun.xy;
        float a=atan(p.y,p.x),r=distance(d,sun);
        float streak=pow(.5+.5*sin(36.*a+sin(13.*a)*2.6),5.)*.6+
          pow(.5+.5*sin(72.*a+sin(7.*a)),7.)*.3;
        float fade=(1.-smoothstep(.03,.58,r))*smoothstep(-.11,.16,d.y);
        float haze=fade*(.08+streak*.085)+.25*exp(-16.*r);
        gl_FragColor=vec4(1.,.84,.54,haze);
      }`}/>
 </mesh>;
}
function Snowfall({sim,controls}:Props){
 const points=useRef<T.Points>(null);
 const data=useMemo(()=>{
   const random=seededRandom(19),n=420,xyz=new Float32Array(n*3);
   for(let i=0;i<n;i++){xyz[i*3]=(random()-.5)*50;xyz[i*3+1]=random()*19;xyz[i*3+2]=(random()-.5)*82}
   return xyz;
 },[]);
 useFrame(({clock})=>{
   const p=points.current!,s=sim.current;
   p.position.set(s.x,snowY(s.z)+.8,s.z);
   const attribute=p.geometry.attributes.position;
   for(let i=0;i<data.length/3;i++)attribute.setY(i,((data[i*3+1]-clock.elapsedTime*(.7+i%5*.11))%19+19)%19);
   attribute.needsUpdate=true;
   (p.material as T.PointsMaterial).opacity=controls.current.time==="night"?.24:.66;
 });
 return <points ref={points} frustumCulled={false}>
   <bufferGeometry><bufferAttribute attach="attributes-position" args={[data.slice(),3]}/></bufferGeometry>
   <pointsMaterial color="#e9f8ff" transparent depthWrite={false} size={.055} opacity={.6} sizeAttenuation/>
 </points>;
}
export function Alpine({sim,controls}:Props){
 const m=useMemo(()=>materials(controls.current.map==="dunes",controls.current.map==="snow"),[]),[center,set]=useState(0);
 const road=useSurfaceMaps("road",1,1),grass=useSurfaceMaps("grass",1,1);
 useEffect(()=>()=>{for(const v of Object.values(m))if(typeof v==="object"&&"dispose" in v)v.dispose()},[m]);
 useEffect(()=>{
   if(road){m.asphalt.map=road.color;m.asphalt.normalMap=road.normal;m.asphalt.normalScale.setScalar(.52);m.asphalt.color.setRGB(2.65,3.04,3.55);m.asphalt.needsUpdate=true}
   if(grass&&!m.desert&&!m.snow){m.grass.map=grass.color;m.grass.normalMap=grass.normal;m.grass.color.setRGB(.24,.56,.205);m.grass.needsUpdate=true}
 },[road,grass,m]);
 useFrame(({clock})=>{
    const s=sim.current, tile=Math.floor(s.z/span);
    if(tile!==center)set(tile);
    if(m.desert)m.grass.color.set(controls.current.time==="night"?0x685136:0xe7ad72);
    m.water.uniforms.light.value=controls.current.time==="night"?.012:controls.current.time==="evening"?.45:1;
    m.t.value=clock.elapsedTime;m.wet.value=s.wetness;
    m.rear.update(s,controls.current);
 });
 return <>{m.desert&&<><DesertWrecks center={center}/><DesertStation sim={sim} controls={controls}/></>} {m.snow&&<Snowfall sim={sim} controls={controls}/>}<SunShafts controls={controls}/>{Array.from({length:7},(_,i)=>center+i-3).filter(i=>i<=1&&i*span>=-(m.snow?snowLength:m.desert?12000:passLength)-2*span).map(i=><Tile key={i} start={i*span} m={m}/>)}</>;
}

function Board({x,y,z,text}:{x:number,y:number,z:number,text:string}){
 return <group position={[x,y,z]}>
   <mesh position={[0,3.65,0]}><boxGeometry args={[5,1.02,.14]}/><meshStandardMaterial color="#123c32"/></mesh>
   <SignLabel height={Math.min(.48,4.6/(text.length*.56))} position={[0,3.65,.08]} glow>{text}</SignLabel>
   {[-1,1].map(i=><mesh key={i} position={[i*1.8,1.75,0]}><boxGeometry args={[.1,3.5,.12]}/><meshStandardMaterial color="#79817d"/></mesh>)}
   <mesh position={[0,5.6,-.1]}><boxGeometry args={[11.8,.12,.14]}/><meshStandardMaterial color="#79817d"/></mesh>
 </group>
}
export function RoadDetails({map,controls,sim}:Props&{map:RoadMap}){
 const dots=useRef<T.InstancedMesh>(null), light=useRef<T.MeshBasicMaterial>(null);
 const glows=useRef<T.InstancedMesh>(null);
 const glowArt=useMemo(()=>{
   const canvas=document.createElement("canvas");canvas.width=canvas.height=64;
   const ctx=canvas.getContext("2d")!,g=ctx.createRadialGradient(32,32,0,32,32,32);
   g.addColorStop(0,"#ff3800df");g.addColorStop(.25,"#ff180087");g.addColorStop(1,"#ff000000");
   ctx.fillStyle=g;ctx.fillRect(0,0,64,64);
   const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
   const geometry=new T.PlaneGeometry(1.05,1.05).rotateX(-Math.PI/2);
   return {texture,geometry};
 },[]);
 useEffect(()=>()=>{glowArt.texture.dispose();glowArt.geometry.dispose()},[glowArt]);
 const last=useRef(Infinity);
 const runwayTime=useMemo(()=>({value:0}),[]);
 useFrame(({clock})=>{
   const lamps=dots.current!,s=sim.current;
   lamps.visible=controls.current.time==="night";glows.current!.visible=lamps.visible;
   if(!lamps.visible)return;
   runwayTime.value=clock.elapsedTime;light.current!.color.setRGB(1,.016,.008);
   const cell=Math.floor(s.z/48);
   if(last.current===cell)return;
   last.current=cell;
   let n=0;const m=new T.Matrix4();
   const dot=(x:number,y:number,z:number)=>{
     lamps.setMatrixAt(n,m.makeTranslation(x,y+.048,z));
     glows.current!.setMatrixAt(n++,m.makeTranslation(x,y+.032,z));
   };
   if(map==="city"){
     for(let x=cityBounds.west;x<=cityBounds.east;x+=48)
     for(let z=cityBounds.north;z<=cityBounds.south;z+=8)if(z%48)dot(x,elevation(z),z);
     for(let z=cityBounds.north;z<=cityBounds.south;z+=48)
     for(let x=cityBounds.west;x<=cityBounds.east;x+=8)if(x%48)dot(x,elevation(z),z);
   }else if(map==="valley"){
     for(let d=0;d<circuit;d+=8){const p=valleyPoint(d);dot(p.x,valleyHeight(p.z),p.z)}
   }else for(let z=cell*48-512;z<cell*48+512;z+=8){
     if(map==="snow")dot(snowX(z),snowY(z),z);else if(map==="dunes")dot(duneX(z),duneY(z),z);else if(map==="alpine")dot(passX(z),passY(z),z);else if(abs(z)<192)dot(0,.02,z);
   }
   lamps.count=n;lamps.instanceMatrix.needsUpdate=true;lamps.computeBoundingSphere();
   glows.current!.count=n;glows.current!.instanceMatrix.needsUpdate=true;glows.current!.computeBoundingSphere();
 });
 return <>
   <instancedMesh ref={dots} args={[undefined,undefined,1600]}>
     <boxGeometry args={[.23,.041,.33]}/><meshBasicMaterial ref={light} toneMapped={false} onBeforeCompile={shader=>{
       shader.uniforms.runwayTime=runwayTime;
       shader.vertexShader="varying float runwayPhase;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\nrunwayPhase=instanceMatrix[3].z+instanceMatrix[3].x*.64;");
       shader.fragmentShader="uniform float runwayTime;varying float runwayPhase;\n"+shader.fragmentShader.replace("#include <color_fragment>","#include <color_fragment>\nfloat stepPhase=fract(runwayPhase*.043-runwayTime*1.5);float pulse=1.-smoothstep(.18,.45,stepPhase);diffuseColor.rgb*=.12+5.*pulse;");
     }}/>
   </instancedMesh>
   <instancedMesh ref={glows} args={[glowArt.geometry,undefined,1600]} visible={false}>
     <meshBasicMaterial map={glowArt.texture} transparent depthWrite={false} toneMapped={false} blending={T.AdditiveBlending} onBeforeCompile={shader=>{
       shader.uniforms.runwayTime=runwayTime;
       shader.vertexShader="varying float runwayPhase;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\nrunwayPhase=instanceMatrix[3].z+instanceMatrix[3].x*.64;");
       shader.fragmentShader="uniform float runwayTime;varying float runwayPhase;\n"+shader.fragmentShader.replace("#include <color_fragment>","#include <color_fragment>\nfloat stepPhase=fract(runwayPhase*.043-runwayTime*1.5);float pulse=1.-smoothstep(.18,.45,stepPhase);diffuseColor.a*=pulse;");
     }}/>
   </instancedMesh>



 </>;
}
