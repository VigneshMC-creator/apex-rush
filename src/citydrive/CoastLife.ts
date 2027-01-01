import * as T from "three";
import {Merge} from "./OpenWorldBuild";
import {terrainAt} from "./OpenWorldMap";
export function coastLife(world:T.Group,keep:<V extends {dispose():void}>(v:V)=>V,props:T.Material,time:{value:number}){
  const marina=new Merge();
  for(let z=1638;z<1690;z+=2)marina.box(-350,1.05,z,5,.23,1.93,"#75654e");
  for(let z=1640;z<1690;z+=8)for(const x of [-352,-348])marina.box(x,-1,z,.32,2.5,.32,"#544b3e");
  for(const z of [1663,1681])for(let x=-348;x<-320;x+=2)marina.box(x,1.05,z,1.91,.23,2.8,"#85755c");
  for(let x=-362;x<-340;x+=5)marina.box(x,terrainAt(x,1633),1633,3,.7,2,"#a7a5a0");
  marina.box(-360,terrainAt(-360,1634),1634,.7,8,.7,"#906950");marina.box(-354,terrainAt(-360,1634)+7.7,1634,12,.45,.45,"#bd914f");
  const dock=new T.Mesh(keep(marina.geometry()),props);dock.castShadow=dock.receiveShadow=true;world.add(dock);
  const boats:T.Group[]=[];
  const hull=keep(new T.CapsuleGeometry(.65,3,4,12)),deck=keep(new T.BoxGeometry(1.02,.17,2.7)),cabin=keep(new T.BoxGeometry(.72,.50,1.0));
  const boatMats=[keep(new T.MeshPhysicalMaterial({color:"#e0e5df",clearcoat:.85,roughness:.25})),keep(new T.MeshPhysicalMaterial({color:"#315d70",clearcoat:.85,roughness:.25}))],wood=keep(new T.MeshStandardMaterial({color:"#b79c76",roughness:.7})),white=keep(new T.MeshStandardMaterial({color:"#e1ddd0",roughness:.35}));
  for(let i=0;i<6;i++){
    const boat=new T.Group(),body=new T.Mesh(hull,boatMats[i%2]);body.rotation.x=Math.PI/2;body.scale.set(1,.9,.45);boat.add(body);
    const top=new T.Mesh(deck,wood);top.position.y=.22;boat.add(top);
    const cabinMesh=new T.Mesh(cabin,white);cabinMesh.position.set(0,.53,.45);boat.add(cabinMesh);
    boat.position.set(-343+i%3*7,.25,1668+Math.floor(i/3)*27);boat.rotation.y=i%2?.4:-.15;boats.push(boat);world.add(boat);
  }
  const birdG=keep(new T.BufferGeometry());birdG.setAttribute("position",new T.Float32BufferAttribute([0,0,0,-.95,0,.22,-.38,0,-.32,0,0,0,.38,0,-.32,.95,0,.22],3));birdG.computeVertexNormals();
  const birdMat=keep(new T.MeshStandardMaterial({color:"#d9dcd7",side:T.DoubleSide,roughness:.9}));
  birdMat.onBeforeCompile=shader=>{shader.uniforms.birdTime=time;shader.vertexShader=shader.vertexShader.replace("#include <common>","#include <common>\nuniform float birdTime;").replace("#include <begin_vertex>","#include <begin_vertex>\ntransformed.y+=abs(position.x)*sin(birdTime*5.+float(gl_InstanceID)*1.7)*.50;");};
  const birds=keep(new T.InstancedMesh(birdG,birdMat,22)),birdPose=new T.Object3D();birds.frustumCulled=false;world.add(birds);
  return (x:number,z:number,now:number)=>{
    const near=Math.hypot(x+340,z-1640)<950;birds.visible=dock.visible=near;
    for(const [i,b] of boats.entries()){b.visible=near;if(near){b.position.y=.28+.19*Math.sin(now*1.35+i);b.rotation.x=.035*Math.sin(now*1.7+i);b.rotation.z=.06*Math.cos(now*1.25+i);}}
    if(near){for(let i=0;i<birds.count;i++){const t=now*.12+i*.32;birdPose.position.set(-340+Math.cos(t)*105+i%4*9,18+i%5*3+Math.sin(t*2+i)*3,1640+Math.sin(t)*70+i%3*10);birdPose.rotation.set(0,-t+Math.PI*.5,Math.sin(t)*.12);birdPose.updateMatrix();birds.setMatrixAt(i,birdPose.matrix)}birds.instanceMatrix.needsUpdate=true;}
  };
}
