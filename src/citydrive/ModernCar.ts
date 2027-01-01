import * as T from "three";
import {smoothPaintSeams,automotivePaint,paintDetail,rubberDetail,scratchFinish} from "./VehicleFinish";
import {bodyFiller} from "./BodyFiller";
import {lampOptics} from "./LampOptics";
import type {GarageCar} from "./physics";
import {emptyBox,filled,grow,outerEdge,signalSpots} from "./SignalSpots";

/** Cars whose files were prepared with one named surface per material. */
export const modernCars=["bmw-x5m","defender","huracan","audi-r8","bmw-m2","mercedes-e",
  "huracan-lp","bmw-m4","evo-ix","raptor","challenger","mustang"] as const satisfies readonly GarageCar[];
export type ModernCar=(typeof modernCars)[number];
export const isModern=(id:string):id is ModernCar=>(modernCars as readonly string[]).includes(id);
/** Model units per metre, kept as whole numbers in the file. */
const units=8192;
type Look=T.MeshPhysicalMaterialParameters;
const solid:Record<string,Look>={
  chrome:{color:"#d9dde0",metalness:1,roughness:.09,envMapIntensity:1.25},
  silver:{color:"#8d9297",metalness:.85,roughness:.30},
  gloss:{color:"#07080a",metalness:.1,roughness:.10,clearcoat:1,clearcoatRoughness:.04,envMapIntensity:1.2},
  black:{color:"#0d0e10",metalness:0,roughness:.72},
  satin:{color:"#1b1d20",metalness:.2,roughness:.45},
  rim:{color:"#c3c7cc",metalness:.95,roughness:.17,envMapIntensity:1.25},
  rimdark:{color:"#0c0d0f",metalness:.6,roughness:.30},
  disc:{color:"#6f7276",metalness:.95,roughness:.38},
  caliper:{color:"#e8590c",metalness:.1,roughness:.32,clearcoat:.8},
  interior:{color:"#1a1816",metalness:0,roughness:.82},
  leather:{color:"#5b3a26",metalness:0,roughness:.52,envMapIntensity:.7},
  // The Defender's own trim.
  carbon:{color:"#15171a",metalness:.25,roughness:.42,clearcoat:1,clearcoatRoughness:.03,envMapIntensity:1.35},
  skid:{color:"#a19f97",metalness:.15,roughness:.48},
  bumper:{color:"#4d4f52",metalness:.15,roughness:.5},
  rimblack:{color:"#08090a",metalness:.45,roughness:.2,clearcoat:.7,clearcoatRoughness:.06,envMapIntensity:1.2},
  hook:{color:"#b80f16",metalness:.1,roughness:.35,clearcoat:.5},
  reflector:{color:"#6d070b",metalness:.05,roughness:.12,clearcoat:1,clearcoatRoughness:.04},
  white:{color:"#e4e6e6",metalness:.1,roughness:.35},
  blue:{color:"#1b57b5",metalness:.2,roughness:.3},
  mirror:{color:"#dfe6ea",metalness:1,roughness:.02,envMapIntensity:1.1},
  stripe:{color:"#8f0a12",metalness:.35,roughness:.26,envMapIntensity:1.2},
  roof:{color:"#e6e7e3",metalness:.08,roughness:.26,clearcoat:1,clearcoatRoughness:.03,envMapIntensity:1.3},
};
/** Uses the contact shade stored in the model: creases, grilles and arches see
 * less sky, so they receive and mirror less of it. */
export function contactShade<M extends T.MeshStandardMaterial>(material:M,strength=1):M{
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>key+"/contact"+strength;
  material.onBeforeCompile=(s,gl)=>{
    compile.call(material,s,gl);
    s.vertexShader=s.vertexShader.replace("#include <common>","#include <common>\nattribute float _ao;varying float vOpen;").replace("#include <begin_vertex>","#include <begin_vertex>\nvOpen=_ao;");
    s.fragmentShader=s.fragmentShader.replace("#include <common>","#include <common>\nvarying float vOpen;").replace("#include <aomap_fragment>",`#include <aomap_fragment>
      {float open_=mix(1.,clamp(vOpen,0.,1.),${strength.toFixed(2)}),gloss_=smoothstep(.12,.72,open_);reflectedLight.indirectDiffuse*=open_*open_*.55+open_*.45;reflectedLight.indirectSpecular*=gloss_;reflectedLight.directDiffuse*=.55+.45*open_;
      #ifdef USE_CLEARCOAT
        clearcoatSpecularIndirect*=gloss_;
      #endif
      }`);
  };
  return material;
}
/** Metallic lacquer changes with the angle: bright where it faces you, deep and
 * richer where it turns away. That is what reads as real car paint. */
function deepPaint(material:T.MeshStandardMaterial){
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>key+"/deep";
  material.onBeforeCompile=(s,gl)=>{
    compile.call(material,s,gl);
    s.fragmentShader=s.fragmentShader.replace("#include <lights_physical_fragment>",`float facing_=clamp(dot(normalize(vViewPosition),normal),0.,1.);
      float flaked_=clamp(metalnessFactor*2.,0.,1.);diffuseColor.rgb*=mix(1.,mix(.42,1.08,facing_*facing_),max(.18,flaked_));diffuseColor.rgb=mix(vec3(dot(diffuseColor.rgb,vec3(.3,.59,.11))),diffuseColor.rgb,1.+.18*(1.-facing_));
      #include <lights_physical_fragment>
      #ifdef USE_CLEARCOAT
        material.clearcoatF0=vec3(.072);
      #endif`);
  };
}
const brakeColors:Partial<Record<ModernCar,string>>={"bmw-x5m":"#1a56b8",huracan:"#d9a400","huracan-lp":"#e0a800","bmw-m4":"#b01212",raptor:"#3a3d40"};
/** Twill carbon fibre, woven in the material itself so it is sharp at any distance.
 * Five millimetre tows cross over two and under two, and blend away far off. */
function weave(material:T.MeshStandardMaterial){
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>key+"/twill";
  material.onBeforeCompile=(s,gl)=>{
    compile.call(material,s,gl);
    s.vertexShader=s.vertexShader.replace("#include <common>","#include <common>\nvarying vec3 weaveAt,weaveOut;").replace("#include <begin_vertex>",`#include <begin_vertex>\nweaveAt=position*${(1/units).toFixed(9)};weaveOut=normal;`);
    s.fragmentShader=s.fragmentShader.replace("#include <common>","#include <common>\nvarying vec3 weaveAt,weaveOut;").replace("#include <roughnessmap_fragment>",`#include <roughnessmap_fragment>
      {
        vec3 n_=abs(normalize(weaveOut));vec2 q=(n_.x>n_.y&&n_.x>n_.z?weaveAt.zy:n_.y>n_.z?weaveAt.xz:weaveAt.xy)/.0052;
        float wide=max(length(dFdx(q)),length(dFdy(q))),clear_=1.-smoothstep(.45,1.5,wide);
        vec2 c=floor(q),f=fract(q)-.5;float over=step(2.,mod(c.x+c.y,4.)),across=over>.5?f.x:f.y;
        float tone=mix(.42,1.9,over)*(1.-2.6*across*across);
        diffuseColor.rgb*=mix(1.05,tone,clear_);roughnessFactor=mix(roughnessFactor,mix(.5,.28,over),clear_);
      }`);
  };
}
/** Lamp glass turns amber at its outer end while that side is signalling. */
function indicatorGlass(material:T.MeshStandardMaterial,side:{value:number},edges:{value:T.Vector2}){
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>key+"/signal";
  material.onBeforeCompile=(s,gl)=>{
    compile.call(material,s,gl);s.uniforms.turnSide=side;s.uniforms.turnEdge=edges;
    s.vertexShader=s.vertexShader.replace("#include <common>","#include <common>\nvarying vec3 lensAt;").replace("#include <begin_vertex>",`#include <begin_vertex>\nlensAt=position*${(1/units).toFixed(9)};`);
    s.fragmentShader=s.fragmentShader.replace("#include <common>","#include <common>\nuniform float turnSide;uniform vec2 turnEdge;varying vec3 lensAt;").replace("#include <opaque_fragment>",`{
        float out_=lensAt.x*turnSide,edge_=lensAt.z<0.?turnEdge.x:turnEdge.y,on_=abs(turnSide)*smoothstep(edge_-.012,edge_+.012,out_)*step(lensAt.y,1.45);
        float ribs=.72+.28*step(.35,fract(lensAt.y*90.));
        outgoingLight=mix(outgoingLight,vec3(2.5,.66,.012)*ribs,on_*.88);diffuseColor.a=mix(diffuseColor.a,1.,on_*.85);
      }
      #include <opaque_fragment>`);
  };
}

/** A lamp that is an indicator of its own: only the signalling side turns amber. */
function indicatorLamp(material:T.MeshStandardMaterial,side:{value:number}){
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>key+"/own-signal";
  material.onBeforeCompile=(s,gl)=>{
    compile.call(material,s,gl);s.uniforms.turnSide=side;
    s.vertexShader=s.vertexShader.replace("#include <common>","#include <common>\nvarying float lampSide;").replace("#include <begin_vertex>","#include <begin_vertex>\nlampSide=position.x;");
    s.fragmentShader=s.fragmentShader.replace("#include <common>","#include <common>\nuniform float turnSide;varying float lampSide;").replace("#include <opaque_fragment>",`{float on_=step(.5,turnSide*sign(lampSide));outgoingLight=mix(outgoingLight,vec3(2.9,.80,.012),on_);diffuseColor.a=mix(diffuseColor.a,1.,on_);}
      #include <opaque_fragment>`);
  };
}
/** Recolours a race livery: the yellow paint takes the chosen colour, while the
 * numbers, stripes, stickers and road dirt stay exactly as they were painted. */
function liveryPaint(material:T.MeshStandardMaterial,color:{value:T.Color}){
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>key+"/livery";
  material.onBeforeCompile=(s,gl)=>{
    compile.call(material,s,gl);s.uniforms.liveryPaint=color;
    s.fragmentShader=s.fragmentShader.replace("#include <common>","#include <common>\nuniform vec3 liveryPaint;").replace("#include <map_fragment>",`#include <map_fragment>
      {vec3 d_=diffuseColor.rgb;float yellow_=smoothstep(.03,.16,min(d_.r,d_.g)-d_.b*1.4)*smoothstep(.28,.46,d_.g/max(d_.r,.001));
      diffuseColor.rgb=mix(d_,liveryPaint*clamp(d_.r/.80,0.,1.15),yellow_);}`);
  };
}

/** Bodies whose file holds a plain black block where the cabin is, in one piece with parts that
 * must stay. half, top, front and back enclose the block, in metres. */
const blocks:Partial<Record<ModernCar,{parts:RegExp;half:number;top:number;front:number;back:number}>>={
  "bmw-m2":{parts:/^tex_trim$/,half:.78,top:1.12,front:-1.02,back:2},
  huracan:{parts:/^(gloss|black|satin)$/,half:.80,top:1.0,front:-.78,back:1.1},
};
/** Cuts that block out of its mesh, so that it can make way for the detailed cockpit. */
function insideOnly(root:T.Group,id:ModernCar,wheels:Set<T.Object3D>){
  const block=blocks[id],cut:T.Object3D[]=[];if(!block)return cut;
  root.updateMatrixWorld(true);const home=root.matrixWorld.clone().invert(),to=new T.Matrix4(),p=new T.Vector3(),middle=new T.Vector3(),meshes:T.Mesh[]=[];
  root.traverse(o=>{if(o instanceof T.Mesh&&!wheels.has(o)&&block.parts.test((o.material as T.Material).name)&&o.geometry.index)meshes.push(o)});
  for(const mesh of meshes){
    const g=mesh.geometry as T.BufferGeometry,index=g.index!,at=g.attributes.position,inner:number[]=[],outer:number[]=[];to.multiplyMatrices(home,mesh.matrixWorld);
    for(let i=0;i<index.count;i+=3){
      middle.set(0,0,0);for(let k=0;k<3;k++)middle.add(p.fromBufferAttribute(at,index.getX(i+k)));middle.divideScalar(3).applyMatrix4(to);
      const list=Math.abs(middle.x)<block.half&&middle.y<block.top&&middle.z>block.front&&middle.z<block.back?inner:outer;for(let k=0;k<3;k++)list.push(index.getX(i+k));
    }
    if(!inner.length)continue;
    const part=(list:number[])=>{const q=new T.BufferGeometry();for(const [name,a] of Object.entries(g.attributes))q.setAttribute(name,a);q.setIndex(list);q.boundingSphere=g.boundingSphere?.clone()??null;return q};
    const inside=new T.Mesh(part(inner),mesh.material);inside.name=mesh.name+" inside";inside.position.copy(mesh.position);inside.quaternion.copy(mesh.quaternion);inside.scale.copy(mesh.scale);inside.castShadow=mesh.castShadow;inside.receiveShadow=mesh.receiveShadow;
    mesh.geometry=part(outer);mesh.parent!.add(inside);cut.push(inside);
  }
  return cut;
}

/** Gives every surface of a prepared car its real finish, and rigs its wheels. */
export function prepareModernCar(scene:T.Group,id:ModernCar){
  const root=scene.clone(true);root.name=id;root.updateMatrixWorld(true);
  const owned=new Set<T.Material|T.BufferGeometry>(),finishes=new Map<T.MeshStandardMaterial,T.MeshStandardMaterial>(),scratches=scratchFinish();
  const lamps:{material:T.MeshStandardMaterial;rear:boolean;dim?:number}[]=[],reflective:T.MeshStandardMaterial[]=[],made=new Map<string,T.Material>();
  // Drawing the back and the front of glass in two goes makes three.js set the material up again each time.
  const keep=<M extends T.Material>(m:M)=>{m.forceSinglePass=true;owned.add(m);return m};
  const wheels=Array.from({length:4},(_,index)=>{
    const axle=root.getObjectByName("axle_"+index),spin=root.getObjectByName("spin_"+index),radius=axle?.userData.radius;
    if(!axle||!spin||typeof radius!=="number")throw new Error("Incomplete wheel rig for "+id);
    return {axle,spin,radius,height:axle.position.y,front:index<2};
  });
  const indicator={value:0},edges={value:new T.Vector2(9,9)};
  // Measure both lamp clusters on the right-hand side of the car.
  const ahead=emptyBox(),behind=emptyBox(),ownFront=emptyBox(),ownRear=emptyBox(),at=new T.Vector3();
  root.traverse(o=>{
    if(o instanceof T.Mesh&&/^blinker_/.test((o.material as T.Material).name)){
      const p=o.geometry.attributes.position,into=/front/.test((o.material as T.Material).name)?ownFront:ownRear;
      for(let i=0;i<p.count;i++){at.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);if(at.x>.1)grow(into,at.x,at.y,at.z)}
    }
    if(!(o instanceof T.Mesh)||!/^(headglass|tailglass|lampcover|tex_(head|tail|headlamp|taillamp))$/.test((o.material as T.Material).name))return;
    const p=o.geometry.attributes.position;
    for(let i=0;i<p.count;i++){at.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);if(at.x>.2&&at.y<1.4&&Math.abs(at.z)>1.2)grow(at.z<0?ahead:behind,at.x,at.y,at.z)}
  });
  if(filled(ahead)&&filled(behind)){
    edges.value.set(outerEdge(ahead),outerEdge(behind));
    // The Defender signals with the small square lamps beside the round ones.
    if(id==="defender"){edges.value.y=.735;behind.hi=[.81,1.055,2.10];behind.lo=[.55,.94,2.06]}
    signalSpots[id]={front:[(edges.value.x+ahead.hi[0])/2,(ahead.lo[1]+ahead.hi[1])/2-.72,ahead.lo[2]+(ahead.hi[2]-ahead.lo[2])*.45],rear:[(edges.value.y+behind.hi[0])/2,(behind.lo[1]+behind.hi[1])/2-.72,behind.hi[2]-(behind.hi[2]-behind.lo[2])*.45]};
  }
  const middle=(b:typeof ahead):[number,number,number]=>[(b.lo[0]+b.hi[0])/2,(b.lo[1]+b.hi[1])/2-.72,(b.lo[2]+b.hi[2])/2];
  if(filled(ownFront)||filled(ownRear)){
    const spots=signalSpots[id]??{front:[.7,-.05,-2] as [number,number,number],rear:[.7,-.05,2] as [number,number,number]};
    if(filled(ownFront)){spots.front=middle(ownFront);edges.value.x=9}
    if(filled(ownRear)){spots.rear=middle(ownRear);edges.value.y=9}
    signalSpots[id]=spots;
  }
  const livery={value:new T.Color("#f2b705")};
  const make=(name:string,source:T.MeshStandardMaterial):T.Material=>{
    if(name.startsWith("tex_")){
      const m=keep(source.clone());m.name=name;m.side=T.DoubleSide;m.envMapIntensity=1.15;
      for(const map of [m.map,m.normalMap,m.roughnessMap])if(map)map.anisotropy=16;
      if(name==="tex_livery"){
        const paint=keep(automotivePaint(source));paint.name=name;paint.side=T.DoubleSide;paint.roughness=1;paint.metalness=.35;paint.alphaTest=.4;paint.clearcoatRoughness=.05;
        liveryPaint(paint,livery);scratches.apply(paint);reflective.push(paint);return contactShade(paint,.6);
      }
      if(m.transparent&&!/head|tail/.test(name)){m.alphaTest=.25;m.polygonOffset=true;m.polygonOffsetFactor=-1}
      if(name==="tex_disc"&&id==="huracan-lp"){m.roughness=.34;m.metalness=.35;m.color.set("#b9bcc0");m.transparent=false;m.alphaTest=.4}
      if(name==="tex_badge"){m.roughness=.22;m.metalness=.35;m.envMapIntensity=1.3}
      if(name==="tex_tyre"){m.envMapIntensity=.4;m.metalness=0;return contactShade(m,.8)}
      if(name==="tex_carbon"&&id==="huracan"){m.color.set("#55585c");m.roughness=.3;m.metalness=.3}
      if(/head|tail/.test(name)){
        const rear=/tail/.test(name);m.transparent=true;m.depthWrite=true;m.alphaTest=.03;m.envMapIntensity=1.3;
        // The picture on the Mustang has clear, grey lenses. Its bars are red glass, lit from behind.
        if(rear&&id==="mustang"){m.color.set("#a30d12");m.emissiveMap=null;m.emissive.set("#ff0a05");m.roughness=.14;lamps.push({material:m,rear,dim:.9});lampOptics(m,"guide",true);indicatorGlass(m,indicator,edges);return contactShade(m)}
        if(!m.emissiveMap)m.emissiveMap=m.map;m.emissive.set(rear?"#ffffff":"#dcebff");lamps.push({material:m,rear,dim:rear?.75:name==="tex_headlamp"?.45:.6});lampOptics(m,"print",rear);indicatorGlass(m,indicator,edges);
      }
      return contactShade(m);
    }
    if(name.startsWith("blinker_")){
      const rear=name==="blinker_rear",m=keep(new T.MeshStandardMaterial({name,color:rear?"#7a2a10":"#d5dbdf",roughness:.12,metalness:rear?.05:.3,side:T.DoubleSide}));
      m.emissive.set(rear?"#ff1206":"#e9f3ff");lamps.push({material:m,rear,dim:rear?.10:.55});lampOptics(m,"guide",rear);indicatorLamp(m,indicator);return m;
    }
    if(name==="body"){
      const paint=keep(automotivePaint(source));paint.name="body";paint.side=T.DoubleSide;
      paintDetail(paint,units);deepPaint(paint);scratches.apply(paint);contactShade(paint,.6);finishes.set(source,paint);reflective.push(paint);return paint;
    }
    if(name==="badge"){const m=keep(source.clone());m.roughness=.3;m.metalness=.3;m.polygonOffset=true;m.polygonOffsetFactor=-1;m.side=T.DoubleSide;return m}
    // Side windows are darker than the lamp covers, and both mirror the sky.
    if(name==="glass"){const m=keep(new T.MeshStandardMaterial({name,color:"#0b1013",transparent:true,opacity:.74,depthWrite:false,roughness:.02,metalness:.1,envMapIntensity:1.5,side:T.DoubleSide}));reflective.push(m);return m}
    if(name==="headglass"||name==="tailglass"||name==="signalglass"||name==="lampcover"){
      const rear=name==="tailglass",m=keep(new T.MeshStandardMaterial({name,color:rear?"#4a0407":name==="signalglass"?"#b06a1c":"#0a0e11",transparent:true,opacity:rear?.46:.05,depthWrite:false,roughness:.02,envMapIntensity:1.25,side:T.DoubleSide}));
      lampOptics(m,"lens",rear);reflective.push(m);
      if(name!=="signalglass")indicatorGlass(m,indicator,edges);
      if(name==="lampcover"){m.color.set("#120a0b");m.opacity=.38}
      else if(name!=="signalglass"){m.emissive.set(rear?"#ff1206":"#e9f3ff");lamps.push({material:m,rear,dim:rear?1:.3})}
      return m;
    }
    if(name==="tail"||name==="head"||name==="lamp"){
      const rear=name==="tail",m=keep(new T.MeshStandardMaterial({name,color:rear?"#6a0508":name==="lamp"?"#cfd5d9":"#dfe5e8",roughness:name==="lamp"?.10:.14,metalness:rear?.05:name==="lamp"?.96:.35,envMapIntensity:1.3,side:T.DoubleSide}));
      m.emissive.set(rear?"#ff0703":"#e9f3ff");lamps.push({material:m,rear,dim:name==="lamp"?.55:rear?.95:1.05});return lampOptics(m,name==="lamp"?"bowl":"guide",rear);
    }
    // Lacquer costs a second set of reflections, so only lacquered parts carry it.
    const look=solid[name]??solid.black,coated=["carbon","roof"].includes(name),{clearcoat:_a,clearcoatRoughness:_b,...plain}=look;
    const m:T.MeshStandardMaterial=keep(coated?new T.MeshPhysicalMaterial({name,...look,side:T.DoubleSide}):new T.MeshStandardMaterial({name,...plain,side:T.DoubleSide}));
    if(name==="carbon")weave(m);
    contactShade(m);
    if(name==="caliper")m.color.set(brakeColors[id]??"#b01616");
    if(name==="chrome"||name==="gloss"||name==="roof"||name==="mirror"||name==="carbon")reflective.push(m);
    return m;
  };
  root.traverse(o=>{
    if(!(o instanceof T.Mesh)||!(o.material instanceof T.MeshStandardMaterial))return;
    const source=o.material,name=source.name;o.castShadow=!/glass/.test(name);o.receiveShadow=!/glass/.test(name);
    if(name==="body"||name==="tex_livery")smoothPaintSeams(o.geometry);
    if(name==="tyre"){
      const wheel=wheels.find(w=>{for(let p=o.parent;p;p=p.parent)if(p===w.spin||p===w.axle)return true;return false});
      source.color.set("#0e0f10");
      if(wheel){o.material=keep(rubberDetail(source,o,wheel.spin,wheel.radius));(o.material as T.MeshStandardMaterial).envMapIntensity=.45;return}
    }
    const key=name==="badge"?name+source.map?.uuid:name;let m=made.get(key);if(!m)made.set(key,m=make(name,source));o.material=m;
  });
  const own=new Set<T.Object3D>();for(const w of wheels)w.axle.traverse(o=>{own.add(o)});
  const filler=bodyFiller(root,wheels.map(w=>({position:w.axle.position.clone(),radius:w.radius})),"x",mesh=>own.has(mesh));
  if(filler){root.add(filler.mesh);owned.add(filler.geometry);owned.add(filler.material)}
  if(id==="huracan"){
    // This model's shield is bare. The same badge as on its sister sits on the nose, following the panel.
    const panels:T.Object3D[]=[];root.traverse(o=>{if(o instanceof T.Mesh&&(o.material as T.Material).name==="body")panels.push(o)});
    const front=wheels[0].axle.position.z-.945,ray=new T.Raycaster(),down=new T.Vector3(0,-1,0),at_=(z:number)=>{ray.set(new T.Vector3(0,3,z),down);return ray.intersectObjects(panels,false)[0]?.point};
    const a=at_(front-.03),b=at_(front+.03);
    if(a&&b){
      const map=new T.TextureLoader().load("./garage/huracan-badge.webp");map.colorSpace=T.SRGBColorSpace;map.anisotropy=16;
      const badge=keep(new T.MeshStandardMaterial({name:"badge",map,transparent:true,roughness:.22,metalness:.35,envMapIntensity:1.3,polygonOffset:true,polygonOffsetFactor:-2})),plane=new T.PlaneGeometry(.074,.086);owned.add(plane);reflective.push(badge);
      const mesh=new T.Mesh(plane,badge),slope=b.clone().sub(a).normalize(),out=new T.Vector3(1,0,0).cross(slope).negate().normalize();if(out.y<0)out.negate();
      mesh.position.copy(a).add(b).multiplyScalar(.5).addScaledVector(out,.004);
      // Its top points back to the windscreen, seen the right way round from in front.
      const up=slope.z>0?slope:slope.negate(),side=up.clone().cross(out).normalize();mesh.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(side,up,out));root.add(mesh);
    }
  }
  // Seen from the driver's seat, these make way for the detailed cabin. The X5 M's black
  // parts hold a plain copy of its cockpit, which would flicker through the real one.
  const hideInside:T.Object3D[]=[];root.traverse(o=>{if(o instanceof T.Mesh&&(id==="bmw-x5m"?/^(interior|leather|glass|black|satin)$/:/^(interior|leather|tex_cabin|glass)$/).test((o.material as T.Material).name))hideInside.push(o)});
  if(filler)hideInside.push(filler.mesh);
  hideInside.push(...insideOnly(root,id,own));
  return {root,cabin:null,hideInside,livery,wheels,finishes,scratches,indicator,bmwLight:{value:new T.Vector2()},bmwPaint:{value:new T.Color()},lamps,glazing:[] as {mesh:T.Mesh;cabin:T.MeshStandardMaterial;tinted:T.MeshStandardMaterial}[],owned,reflective};
}
