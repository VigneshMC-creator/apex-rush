import { useEffect, useMemo } from "react";
import * as T from "three";
import { seededRandom } from "./LookoutCorridor";
import { galvanizedSteel, railSection } from "./Rail";
import { concreteTexture, SignLabel } from "./Scenery";
import { tunnelClearance } from "./physics";
import type { Controls } from "./DriveScene";
import { Town } from "./Town";
import type { TownBuilding } from "./Townscape";

type Sign = {x:number; y:number; z:number; side:number; name:string; color:string};

// Shared, instanced meshes keep the original highway playable on mobile while
// giving the straight road a built-up expressway skyline and roadside furniture.
function buildHighway() {
  const root = new T.Group(), box = new T.BoxGeometry(), rail = railSection();
  const steel = galvanizedSteel(), concrete = concreteTexture();
  const masonry = new T.MeshStandardMaterial({roughness:.96});
  const paving = new T.MeshStandardMaterial({color:0xa7a6a0,map:concrete,roughness:.91});
  const metal = new T.MeshStandardMaterial({map:steel,metalness:.58,roughness:.38,side:T.DoubleSide});
  const amber = new T.MeshStandardMaterial({color:0xffac36,emissive:0xff870a,emissiveIntensity:.28});
  const marking = new T.MeshStandardMaterial({color:0xf1ede1,roughness:.94,envMapIntensity:.18});
  const signPanel = new T.MeshStandardMaterial({roughness:.68});
  const materials=[masonry,paving,metal,amber,marking,signPanel],plots:TownBuilding[]=[];
  const plot=(x:number,z:number,w:number,d:number,height:number)=>plots.push({x,z,y:.1,street:.1,halfX:w/2,halfZ:d/2,height,style:height>34?plots.length%3?2:0:[1,0,3,2][plots.length%4],tint:(plots.length*.618)%1});
  const instances = new Map<T.Material,{matrix:T.Matrix4;color:T.Color}[]>();
  const object = new T.Object3D();
  const add=(material:T.Material,x:number,y:number,z:number,w:number,h:number,d:number,color:number,yaw=0)=>{
    object.position.set(x,y,z);object.scale.set(w,h,d);object.rotation.set(0,yaw,0);object.updateMatrix();
    if(!instances.has(material))instances.set(material,[]);
    instances.get(material)!.push({matrix:object.matrix.clone(),color:new T.Color(color)});
  };
  const random=seededRandom(82541), signs:Sign[]=[];
  const names=["APEX MARKET","SKYLINE HOTEL","SERVICE 24H","MOTOR WORKS","NORTH COFFEE","CITY CLINIC","EAST DISTRICT","SUNSET GARAGE"];
  for(const side of [-1,1]){
    // Concrete edge, steel W-beam, amber reflectors and two lane divisions.
    for(let z=-190;z<190;z+=4){
      if(tunnelClearance("highway",side*9.2,z,2.2)){
        add(paving,side*10.6,.075,z,3.1,.15,4.02,0xe1ded6);
        add(masonry,side*9.06,.42,z,.13,.84,.16,0x6a7379);
        add(metal,side*8.98,.67,z,1,1,4.03,0xe1e4e7,side>0?Math.PI:0);
        if((z+190)%8===0)add(amber,side*9.06,.94,z,.19,.15,.23,0xffffff);
      }
      if((z+190)%8===0 && tunnelClearance("highway",0,z,2))
        add(marking,side*4.35,.032,z,.13,.012,2.9,0xffffff);
    }
    // The architecture stands behind the existing verge and trees. Ground
    // floors have separate glass, trim and signs, while taller blocks vary the skyline.
    for(let i=0;i<10;i++){
      const z=-165+i*36+(random()-.5)*5, h=11+random()*19,
        width=15+random()*7, depth=25+random()*6, x=side*(30+random()*5);
      plot(x,z,width,depth,h);
      const front=x-side*width/2;
      add(paving,x,.05,z,width+7,.1,depth+5,0xc9c6be);
      if(i%2===0){
        const name=names[(i+(side>0?4:0))%names.length];
        const signColor=[0x195f78,0x8f3428,0x233c67,0x425c40][i%4];
        add(signPanel,front-side*.35,5.55,z,.23,1.8,Math.min(depth*.7,12),signColor);
        signs.push({x:front-side*.48,y:5.55,z,side,name,color:"#fff4d8"});
      }
      const farHeight=22+random()*48;
      plot(side*(62+random()*14),z+random()*10,25+random()*12,28,farHeight);
    }
    for(let i=0;i<7;i++){
      const z=-174+i*57, h=20+random()*70;
      plot(side*(98+random()*19),z,30+random()*18,38,h);
    }
  }
  for(let z=-188;z<188;z+=8)if(tunnelClearance("highway",0,z,2))
    add(marking,0,.032,z,.16,.012,3.5,0xffffff);
  for(const [material,items] of instances){
    const mesh=new T.InstancedMesh(material===metal?rail:box,material,items.length);
    items.forEach(({matrix,color},i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color)});
    mesh.receiveShadow=true;mesh.computeBoundingSphere();root.add(mesh);
  }
  return {root,amber,plots,signs,dispose(){
    root.children.forEach(child=>{if(child instanceof T.InstancedMesh)child.dispose()});
    box.dispose();rail.dispose();steel.dispose();concrete.dispose();materials.forEach(material=>material.dispose());
  }};
}

export function HighwayScenery({night,controls}:{night:boolean;controls:{current:Controls}}){
  const scenery=useMemo(buildHighway,[]);
  useEffect(()=>()=>scenery.dispose(),[scenery]);
  useEffect(()=>{
    scenery.amber.emissiveIntensity=night?2.5:.28;
  },[scenery,night]);
  return <>
    <primitive object={scenery.root} dispose={null}/>
    <Town list={scenery.plots} controls={controls}/>
    {scenery.signs.map(sign=><SignLabel key={`${sign.side}/${sign.z}`} position={[sign.x,sign.y,sign.z]}
      rotation={[0,-sign.side*Math.PI/2,0]} height={1.15} color={sign.color} glow={night}>{sign.name}</SignLabel>)}
  </>;
}
