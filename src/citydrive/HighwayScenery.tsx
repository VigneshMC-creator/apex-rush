import { useEffect, useMemo } from "react";
import * as T from "three";
import { seededRandom } from "./LookoutCorridor";
import { galvanizedSteel, railSection } from "./Rail";
import { concreteTexture, SignLabel } from "./Scenery";
import { tunnelClearance } from "./physics";

type Sign = {x:number; y:number; z:number; side:number; name:string; color:string};

// Shared, instanced meshes keep the original highway playable on mobile while
// giving the straight road a built-up expressway skyline and roadside furniture.
function buildHighway(wall:T.Texture, lights:T.Texture) {
  const root = new T.Group(), box = new T.BoxGeometry(), rail = railSection();
  const steel = galvanizedSteel(), concrete = concreteTexture();
  const facade = new T.MeshStandardMaterial({map:wall,emissiveMap:lights,emissive:0xffefda,roughness:.86});
  const masonry = new T.MeshStandardMaterial({roughness:.96});
  const paving = new T.MeshStandardMaterial({color:0xa7a6a0,map:concrete,roughness:.91});
  const metal = new T.MeshStandardMaterial({map:steel,metalness:.58,roughness:.38,side:T.DoubleSide});
  const amber = new T.MeshStandardMaterial({color:0xffac36,emissive:0xff870a,emissiveIntensity:.28});
  const marking = new T.MeshStandardMaterial({color:0xf1ede1,roughness:.94,envMapIntensity:.18});
  const signPanel = new T.MeshStandardMaterial({roughness:.68});
  const windows = new T.MeshStandardMaterial({color:0x69808c,roughness:.23,metalness:.12,emissive:0xffcc86,emissiveIntensity:0});
  const materials=[facade,masonry,paving,metal,amber,marking,signPanel,windows];
  const instances = new Map<T.Material,{matrix:T.Matrix4;color:T.Color}[]>();
  const object = new T.Object3D();
  const add=(material:T.Material,x:number,y:number,z:number,w:number,h:number,d:number,color:number,yaw=0)=>{
    object.position.set(x,y,z);object.scale.set(w,h,d);object.rotation.set(0,yaw,0);object.updateMatrix();
    if(!instances.has(material))instances.set(material,[]);
    instances.get(material)!.push({matrix:object.matrix.clone(),color:new T.Color(color)});
  };
  const random=seededRandom(82541), signs:Sign[]=[];
  const names=["APEX MARKET","SKYLINE HOTEL","SERVICE 24H","MOTOR WORKS","NORTH COFFEE","CITY CLINIC","EAST DISTRICT","SUNSET GARAGE"];
  const palette=[0xc3b9a6,0xd3ccc1,0x889ca0,0xc4a486,0xa9aba9,0xb49a82];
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
      const tint=palette[(i+(side>0?3:0))%palette.length];
      add(facade,x,h/2,z,width,h,depth,tint);
      const front=x-side*width/2;
      add(masonry,x,h+.24,z,width+.55,.48,depth+.55,0xc8c3b9);
      add(masonry,x,3.5,z,width+.35,.34,depth+.35,0x8d8d82);
      add(windows,front-side*.03,1.8,z,.09,2.62,depth*.86,0xf3e7d8);
      for(let pane=-3;pane<=3;pane++)
        add(masonry,front-side*.09,1.8,z+pane*depth/8,.18,2.76,.10,0x525b5b);
      add(masonry,front-side*.46,3.18,z,1.1,.20,depth*.9,0x6e7375);
      for(let floor=6;floor<h-1;floor+=3.3)
        add(masonry,front-side*.10,floor,z,.22,.17,depth+.10,0xb9b4aa);
      if(i%2===0){
        const name=names[(i+(side>0?4:0))%names.length];
        const signColor=[0x195f78,0x8f3428,0x233c67,0x425c40][i%4];
        add(signPanel,front-side*.15,4.45,z,.23,1.8,Math.min(depth*.7,12),signColor);
        signs.push({x:front-side*.28,y:4.45,z,side,name,color:"#fff4d8"});
      }
      const farHeight=22+random()*48;
      add(facade,side*(62+random()*14),farHeight/2,z+random()*10,25+random()*12,farHeight,28,palette[(i+2)%palette.length]);
    }
    for(let i=0;i<7;i++){
      const z=-174+i*57, h=20+random()*70;
      add(facade,side*(98+random()*19),h/2,z,30+random()*18,h,38,palette[(i+3)%palette.length]);
    }
  }
  for(let z=-188;z<188;z+=8)if(tunnelClearance("highway",0,z,2))
    add(marking,0,.032,z,.16,.012,3.5,0xffffff);
  for(const [material,items] of instances){
    const mesh=new T.InstancedMesh(material===metal?rail:box,material,items.length);
    items.forEach(({matrix,color},i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color)});
    mesh.computeBoundingSphere();root.add(mesh);
  }
  return {root,facade,amber,windows,signs,dispose(){
    root.children.forEach(child=>{if(child instanceof T.InstancedMesh)child.dispose()});
    box.dispose();rail.dispose();steel.dispose();concrete.dispose();materials.forEach(material=>material.dispose());
  }};
}

export function HighwayScenery({wall,lights,night}:{wall:T.Texture;lights:T.Texture;night:boolean}){
  const scenery=useMemo(()=>buildHighway(wall,lights),[wall,lights]);
  useEffect(()=>()=>scenery.dispose(),[scenery]);
  useEffect(()=>{
    scenery.facade.emissiveIntensity=night?1.4:0;
    scenery.windows.emissiveIntensity=night?.73:0;
    scenery.amber.emissiveIntensity=night?2.5:.28;
  },[scenery,night]);
  return <>
    <primitive object={scenery.root} dispose={null}/>
    {scenery.signs.map(sign=><SignLabel key={`${sign.side}/${sign.z}`} position={[sign.x,sign.y,sign.z]}
      rotation={[0,-sign.side*Math.PI/2,0]} height={1.15} color={sign.color} glow={night}>{sign.name}</SignLabel>)}
  </>;
}
