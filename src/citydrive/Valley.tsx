import { galvanizedSteel, railSection } from "./Rail";
import {useEffect, useMemo, useRef} from "react";
import {useFrame} from "@react-three/fiber";
import * as T from "three";
import {tunnelClearance,valleySpur,circuit, valleyHeight, valleyOffset, valleyPoint, vehicleSpecs, type Drive} from "./physics";
import {useSurfaceMaps} from "./SurfaceMaps";
import {roadVehicle,createRoadReflection,roadFinish} from "./WetRoad";
import {barkTexture,broadleafAtlas,pineBranches,pineTexture} from "./FoliageAtlas";
import {rockTexture} from "./Scenery";
import type {Controls} from "./DriveScene";

const {sin,cos,abs,exp,max,min}=Math;
const smooth=T.MathUtils.smoothstep;
function terrain(x:number,z:number) {
  if(valleySpur(x,z,13))return valleyHeight(z)-.07;
  const d=abs(valleyOffset(x,z)), r=abs(z)+7*sin(x*.026)+3*sin(x*.091);
  const rock=abs(.54*sin(x*.016+z*.008)+.32*cos(z*.023-x*.009)+
    .16*sin(x*.06+z*.05)+.065*cos(x*.15-z*.121));
  const rise=smooth(d,9,200)*(11+105*rock) + smooth(d,150,430)*95;
  const bank=smooth(r,68,133);
  return valleyHeight(z)-.42 + rise*bank + (1-bank)*(-26+rock*7)
    + smooth(d,10,38)*(2*sin(z*.14+x*.1)+1.6*cos(x*.32-z*.1));
}
type Item = {matrix:T.Matrix4, color:number};
// Match the exact 8 m triangles used by the terrain tiles, including steep banks.
function landHeight(x:number,z:number){
  const a=Math.floor(x/8)*8,b=Math.floor(z/8)*8,u=(x-a)/8,v=(z-b)/8;
  return u+v<1 ? terrain(a,b)*(1-u-v)+terrain(a+8,b)*u+terrain(a,b+8)*v
    : terrain(a+8,b+8)*(u+v-1)+terrain(a+8,b)*(1-v)+terrain(a,b+8)*(1-u);
}
function populate() {
  const world=new T.Group();
  let seed=3271;
  const rnd=()=> (seed=seed*16807%2147483647)/2147483647;
  const geometries=new Set<T.BufferGeometry>();
  const materials=new Set<T.Material>();
  const batches=new Map<string,{shape:T.BufferGeometry,mat:T.Material,items:Item[],shade:boolean}>();
  const cube=new T.BoxGeometry(), pine=pineBranches(), shrubCards=pineBranches(), trunk=new T.CylinderGeometry(.65,1,1,8),
    boulder=new T.DodecahedronGeometry(1,1);
  const bark=barkTexture(),needles=pineTexture(),shrubMap=broadleafAtlas(),stoneMap=rockTexture();
  const foliage=new T.MeshLambertMaterial({map:needles,alphaTest:.42,side:T.DoubleSide});
  const shrubFoliage=new T.MeshLambertMaterial({map:shrubMap,alphaTest:.42,side:T.DoubleSide});
  const timber=new T.MeshStandardMaterial({map:bark,bumpMap:bark,bumpScale:.035,roughness:.97});
  const stone=new T.MeshStandardMaterial({map:stoneMap,bumpMap:stoneMap,bumpScale:.06,roughness:.95,flatShading:true});
  const rail=railSection(), steel=galvanizedSteel();
  const galvanized=new T.MeshStandardMaterial({map:steel,metalness:.48,roughness:.39,side:T.DoubleSide});
  const matte=new T.MeshLambertMaterial({flatShading:true});
  const bulb=new T.MeshBasicMaterial({toneMapped:false});
  const obj=new T.Object3D(), up=new T.Vector3(0,1,0);
  function instance(shape:T.BufferGeometry,color:number,lit=false) {
    obj.updateMatrix();
    const tile=Math.floor(obj.position.x/240)+":"+Math.floor(obj.position.z/240);
    const key=(lit?"lit":shape.uuid)+tile;
    if(!batches.has(key))batches.set(key,{shape,mat:shape===rail?galvanized:shape===pine?foliage:shape===shrubCards?shrubFoliage:shape===trunk?timber:shape===boulder?stone:lit?bulb:matte,items:[],shade:!lit});
    batches.get(key)!.items.push({matrix:obj.matrix.clone(),color});
  }
  function block(x:number,y:number,z:number,w:number,h:number,d:number,color:number,lit=false,angle=0) {
    obj.position.set(x,y,z);obj.scale.set(w,h,d);obj.rotation.set(0,angle,0);
    instance(cube,color,lit);
  }
  const dir=new T.Vector3();
  function beam(ax:number,ay:number,az:number,bx:number,by:number,bz:number,width:number,color:number,depth=width,lit=false) {
    dir.set(bx-ax,by-ay,bz-az);
    obj.position.set((ax+bx)/2,(ay+by)/2,(az+bz)/2);
    obj.scale.set(width,dir.length()+.012,depth);
    obj.quaternion.setFromUnitVectors(up,dir.normalize());
    instance(cube,color,lit);
  }
  const ground=new T.MeshStandardMaterial({vertexColors:true,roughness:.96,envMapIntensity:.25});
  ground.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace("#include <map_fragment>",`#ifdef USE_MAP
      vec3 terrainTexture=texture2D(map,vMapUv).rgb;
      float turfLuma=dot(terrainTexture,vec3(.27,.63,.10));
      diffuseColor.rgb*=clamp(.12+turfLuma*3.4,.38,1.33);
    #endif`);
  };
  materials.add(ground);
  // Shared boundary samples keep neighbouring terrain tiles watertight.
  for(let i=-5;i<3;i++)for(let j=-6;j<6;j++){
    const g=new T.PlaneGeometry(240,240,30,30).rotateX(-Math.PI/2);
    const p=g.attributes.position, colors=[], uv=g.attributes.uv, tint=new T.Color();
    for(let k=0;k<p.count;k++){
      const x=p.getX(k)+i*240+120,z=p.getZ(k)+j*240+120;
      const h=terrain(x,z), relief=h-valleyHeight(z);
      p.setY(k,h);
      uv.setXY(k,x/3.2,z/3.2);
      tint.set(relief>116+10*sin(x*.12)?0xdedede:relief>37?0x77746c:
        relief>13?0x4b5740:h<-5?0x665342:0x485c32);
      tint.multiplyScalar(.83+.24*rnd()+.08*sin(x*.04+z*.07));
      colors.push(tint.r,tint.g,tint.b);
    }
    g.setAttribute("color",new T.Float32BufferAttribute(colors,3));
    g.computeVertexNormals();
    const land=new T.Mesh(g,ground);
    land.position.set(i*240+120,0,j*240+120);
    land.receiveShadow=true;world.add(land);geometries.add(g);
    if(i < -4 || i>1 || j < -5 || j>4)continue;
    for(let n=0;n<118;n++){
      const x=(i+rnd())*240,z=(j+rnd())*240,y=landHeight(x,z);
      const dist=abs(valleyOffset(x,z));
      if(!tunnelClearance("valley",x,z,5)||valleySpur(x,z,14)||dist<9 || dist>235 || y< -6 || abs(z)<114 || y-valleyHeight(z)>57)continue;
      if(n%6===0){
        const r=1+rnd()*4;
        obj.position.set(x,y,z);obj.scale.set(r,r*(.4+rnd()),r*.8);
        obj.rotation.set(rnd(),rnd(),rnd());instance(boulder,0x766c68);continue;
      }
      const h=6+rnd()*14;
      obj.position.set(x,y+h*.41,z);obj.scale.set(h*.016,h*.85,h*.016);obj.rotation.set(0,rnd()*6,0);instance(trunk,0xa28a74);
      const leaf=[0x7b966d,0x8c9b73,0x718966,0x9ca47c,0x718c75,0x80966e][n%6];
      obj.position.set(x,y+h*.58,z);obj.rotation.set(0,rnd()*6,0);obj.scale.set(h*.53,h*.94,h*.53);instance(pine,leaf);
    }
  }
  // One continuous, metric road ribbon with a matching collision boundary.
  const steps=1200, step=circuit/steps;
  const paint=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  materials.add(paint);
  const asphalt:T.BufferGeometry[]=[];
  for(let start=0;start<steps;start+=60){
    const pos:number[]=[],uv:number[]=[],trim:number[]=[],rgb:number[]=[];
    const tint=new T.Color();
    for(let i=start;i<start+60;i++){
      const a=i*step,b=(i+1)*step;
      const strip=(l:number,r:number,height:number,color?:number)=>{
        if(color)tint.set(color);
        for(const n of [0,1,2,2,1,3]){
          const d=n<2?a:b,off=n%2?r:l,p=valleyPoint(d,off);
          (color?trim:pos).push(p.x,valleyHeight(p.z)+height,p.z);
          if(color)rgb.push(tint.r,tint.g,tint.b);
          else uv.push(off/3.8,d/3.8);
        }
      };
      strip(-5.6,5.6,0);
      if(i%3===0)strip(-.085,.085,.014,0xffcf69);
      const p=valleyPoint(a);
      const bridge=abs(p.z)<132;
      for(const side of [-1,1]){
        strip(side*5.6,side*6.5,-.006,0x746c63);
        strip(side*5.16,side*5.31,.014,0xfff5d7);
        const u=valleyPoint(a,side*6.1),v=valleyPoint(b,side*6.1);
        if(side===1&&(valleySpur(u.x,u.z,7)||valleySpur(v.x,v.z,7)))continue;
        const y=valleyHeight(u.z),yy=valleyHeight(v.z);
        block(u.x,y+.32,u.z,.13,.94,.13,0x555862);
        dir.set(v.x-u.x,yy-y,v.z-u.z);
        const angle=Math.atan2(dir.x,dir.z);
        const inward=side===1?-1:1;
        obj.position.set((u.x+v.x)/2+inward*.077*cos(angle),(y+yy)/2+.51,
          (u.z+v.z)/2-inward*.077*sin(angle));
        obj.scale.set(1,1,dir.length()+.04);
        obj.rotation.set(-inward*Math.asin(dir.y/dir.length()),angle+(inward<0?Math.PI:0),0,"YXZ");
        instance(rail,bridge?0xe4e9ec:0xd8dce1);
        if(bridge){
          beam(u.x,y+.84,u.z,v.x,yy+.84,v.z,.085,0xaead9d);
          beam(u.x,y-.52,u.z,v.x,yy-.52,v.z,1.1,0x5e5756,1.1);
        }
        if(i%3===0)block(u.x,y+.81,u.z,.15,.16,.15,side>0?0xff5c32:0xffdf9a,true);
        if(!bridge && abs(u.z)>137 && i%2===0){
          for(let j=0;j<3;j++){
            const shrub=valleyPoint(a+j,side*(7.8+rnd()*5)),h=.3+rnd()*.78;
            obj.position.set(shrub.x,landHeight(shrub.x,shrub.z)+h*.2,shrub.z);
            obj.scale.set(h*1.35,h*.82,h);
            obj.rotation.set(.1,j+.34,.2);
            instance(shrubCards,[0xa1b183,0xb8b994,0xc1bb8d,0x9eaa79][(i/2+j)%4]);
          }
        }
        if(i%9===0 && !bridge && abs(u.z)>145){
          const t=valleyPoint(a,side*(11+rnd()*4)),h=7+rnd()*9;
          const base=landHeight(t.x,t.z);
          obj.position.set(t.x,base+h*.41,t.z);obj.scale.set(h*.017,h*.85,h*.017);obj.rotation.set(0,rnd()*6,0);instance(trunk,0x9b806c);
          obj.position.set(t.x,base+h*.58,t.z);obj.rotation.set(0,rnd()*6,0);obj.scale.set(h*.54,h*.94,h*.54);instance(pine,0x91a281);
        }
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute(pos,3));
    g.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
    g.computeVertexNormals();asphalt.push(g);geometries.add(g);
    const markings=new T.BufferGeometry();
    markings.setAttribute("position",new T.Float32BufferAttribute(trim,3));
    markings.setAttribute("color",new T.Float32BufferAttribute(rgb,3));
    markings.computeVertexNormals();geometries.add(markings);
    const mesh=new T.Mesh(markings,paint);mesh.receiveShadow=true;world.add(mesh);
  }
  // Two paved junctions connect the valley loop to the other regions.
  for(const [x0,x1,z0] of [[-1,46,220],[-486,-439,-220]]){
    const pos:number[]=[],uv:number[]=[];
    for(let z=z0-5.8;z<z0+5.8-.001;z+=1.2){
      const next=Math.min(z+1.2,z0+5.8);
      for(const [x,v] of [[x0,z],[x1,z],[x0,next],[x0,next],[x1,z],[x1,next]]){
        pos.push(x,valleyHeight(v)+.018,v);uv.push(x/3.8,v/3.8);
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute(pos,3));
    g.setAttribute("uv",new T.Float32BufferAttribute(uv,2));g.computeVertexNormals();
    asphalt.push(g);geometries.add(g);
    const direction=x1>0?1:-1,edge=x1>0?8:-448;
    for(let x=edge;x*direction<(x1>0?x1:-x0);x+=direction*6)
      block(x,valleyHeight(z0)+.05,z0,2.6,.025,.13,0xffd26a);
  }
  // Cable-stayed crossing. Two inclined pylons per pier, with fan stays on both edges.
  for(const z of [-59,59]){
    block(0,-11,z,15,20,4,0x5c5957);
    for(const side of [-1,1]){
      const x=side*7.7;
      beam(x,-2,z,side*1.25,33,z,1.46,0xcb542c,2.15);
      beam(x-side*.81,0,z,side*.45,33,z,.09,0xffba55,.11,true);
      for(let n=1;n<=11;n++){
        const h=15+n*1.55;
        for(const end of [-1,1])
          beam(side*(7.7-6.45*(h+2)/35),h,z,side*6.38,.25,z+end*(5*n),.091,0xffedc8);
      }
      block(side*1.25,33.4,z,.28,.41,.28,0xff4726,true);
    }
    block(0,29,z,4.6,1.2,2,0xb84a2c);
  }
  for(const x of [0,-440]){
    block(x,-.7,0,12.8,1.25,266,0x59535a);
    for(let z=-120;z<=120;z+=24){
      if(x!==0 || abs(z)>=96)block(x,-11,z,10,21,2.2,0x696462);
      for(const side of [-1,1]){
        const a=x+side*6.24;
        block(a,2.35,z,.098,4.8,.098,0x33343d);
        beam(a,4.7,z,a-side*1.25,5.12,z,.09,0x33343d);
        block(a-side*1.25,5.08,z,.58,.095,.24,0xffda87,true);
      }
    }
  }
  const color=new T.Color();
  for(const {shape,mat,items,shade} of batches.values()){
    const mesh=new T.InstancedMesh(shape,mat,items.length);
    items.forEach(({matrix,color:hex},i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color.set(hex))});
    mesh.castShadow=shade;mesh.receiveShadow=shade;
    mesh.computeBoundingSphere();geometries.add(shape);materials.add(mat);world.add(mesh);
  }
  for(const mesh of world.children){mesh.updateMatrix();mesh.matrixAutoUpdate=false;}
  return {world,asphalt,ground,dispose(){
    steel.dispose();bark.dispose();needles.dispose();shrubMap.dispose();stoneMap.dispose();
    world.traverse(o=>{if(o instanceof T.InstancedMesh)o.dispose()});
    geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());
  }};
}

type Props={sim:{current:Drive};controls:{current:Controls}};
export function Valley({sim,controls}:Props){
  const scene=useMemo(populate,[]);
  const maps=useSurfaceMaps("road",1,1);
  const grass=useSurfaceMaps("grass",1,1);
  const uniforms=useMemo(()=>({t:{value:0},dusk:{value:1},night:{value:0}}),[]);
  const road=useMemo(()=>{
    const wet={value:0}, rear=roadVehicle(), mirror=createRoadReflection();
    const material=new T.MeshStandardMaterial({color:0x49505a,roughness:.77,side:T.DoubleSide});
    material.onBeforeCompile=roadFinish(uniforms.t,wet,mirror,rear);
    return {material,wet,rear,mirror};
  },[uniforms]);
  useEffect(()=>{
    if(!maps)return;
    road.material.map=maps.color;road.material.normalMap=maps.normal;
    road.material.normalScale.set(.72,.72);
    road.material.color.setRGB(2.95,3.24,3.43);road.material.needsUpdate=true;
  },[road,maps]);
  useEffect(()=>{
    if(!grass)return;
    scene.ground.map=grass.color;scene.ground.normalMap=grass.normal;
    scene.ground.normalScale.setScalar(.38);scene.ground.needsUpdate=true;
  },[scene,grass]);
  useEffect(()=>()=>{scene.dispose();road.material.dispose();road.mirror.dispose()},[scene,road]);
  const previous=useRef(0);
  useFrame(({clock,camera,gl,scene:root})=>{
    const c=controls.current,s=sim.current, time=clock.elapsedTime;
    road.rear.update(s,c);
    uniforms.t.value=time;
    uniforms.dusk.value=Number(c.time==="evening");
    uniforms.night.value=Number(c.time==="night");
    road.wet.value=s.wetness;
    if(c.quality==="high" && (c.renderFps??60)>44 && abs(s.z)<137)
      road.mirror.update(gl,root,camera,s,time);
    else road.mirror.enabled.value=0;
    if(time>=previous.current){
      previous.current=time+.18;
      const far=c.quality==="low"?380:655;
      for(const o of scene.world.children){
        if(!(o instanceof T.InstancedMesh))continue;
        const b=o.boundingSphere!;
        o.visible=(s.x-b.center.x)**2+(s.z-b.center.z)**2 < (far+b.radius)**2;
      }
    }
  });
  return <>
    <primitive object={scene.world} dispose={null}/>
    {scene.asphalt.map((g,i)=><mesh key={i} geometry={g} material={road.material} receiveShadow dispose={null}/>)}
    <mesh position={[-220,-12,0]} rotation-x={-Math.PI/2}>
      <planeGeometry args={[2500,276]}/>
      <shaderMaterial uniforms={uniforms} vertexShader={`
        varying vec3 point;
        void main(){point=(modelMatrix*vec4(position,1.)).xyz;
          gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);}
      `} fragmentShader={`
        varying vec3 point;
        uniform float t,dusk,night;
        void main(){
          vec3 eye=normalize(cameraPosition-point);
          float flow=sin(point.z*2.6+sin(point.x*.9+t)+t*1.3)
            +.5*sin(point.x*1.8+point.z*5.1-t*1.7)+.23*sin(point.z*12.+point.x*3.+t);
          float wave=flow*.045;
          vec3 n=normalize(vec3(wave,1.,wave*.4));
          float fresnel=pow(1.-max(0.,dot(n,eye)),3.);
          vec3 c=mix(vec3(.009,.092,.15),mix(vec3(.18,.46,.68),vec3(.19,.28,.39),dusk),fresnel);
          c+=vec3(1.,.66,.3)*pow(max(dot(reflect(-eye,n),normalize(vec3(-.182,.179,-1.))),0.),110.)*2.;
          c+=vec3(.02,.036,.045)*flow;
          c+=vec3(.73,.29,.12)*dusk*pow(max(dot(normalize(-eye.xz),normalize(vec2(-.182,-1.))),0.),11.)*fresnel;
          float shade=1.-.63*(1.-smoothstep(5.,11.,min(abs(point.x-3.),abs(point.x+437.))));
          c=shade*mix(c,vec3(.001,.003,.007)+vec3(.004,.008,.012)*fresnel,night);
          gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`}/>
    </mesh>
  </>;
}
