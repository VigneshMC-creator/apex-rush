import * as T from "three";
import {Merge,handOver} from "./OpenWorldBuild";
import {parkingLots,pavement,regionProps,usefulPlaces,type UsefulPlace} from "./OpenWorldMap";
import {groundHeight,vehicleSpecs,type Car,type Drive} from "./physics";
import {kick,looseSize,looseThings,ServiceStop} from "./Useful";

const {abs,cos,floor,hypot,max,min,PI,sin}=Math;
type Shader={uniforms:Record<string,{value:unknown}>;vertexShader:string;fragmentShader:string};
const drum=(m:Merge,x:number,y:number,z:number,r:number,h:number,color:string,r1=r,n=12)=>{for(let k=0;k<n;k++){const a=k/n*2*PI,b=(k+1)/n*2*PI,p=(t:number,q:number,u:number)=>[x+cos(t)*q,y+u,z+sin(t)*q];m.quad(p(b,r,0),p(a,r,0),p(a,r1,h),p(b,r1,h),color);if(r1>.01)m.quad([x,y+h,z],p(b,r1,h),p(a,r1,h),p(a,r1,h),color)}};
/** Things that stand still, built at the origin and facing +z. */
function model(p:UsefulPlace,m:Merge,lit:Merge){
  const k=cos(p.yaw),s=sin(p.yaw),box=(t:Merge)=>(x:number,y:number,z:number,w:number,h:number,d:number,c:string,yaw=0)=>t.box(p.x+x*k+z*s,p.y+y,p.z-x*s+z*k,w,h,d,c,p.yaw+yaw),b=box(m),g=box(lit);
  const floor_=(w:number,d:number,c:string)=>b(0,-.25,0,w,.31,d,c);
  if(p.kind==="wash"){
    floor_(6.4,9.4,"#8b9094");for(const x of [-2.55,2.55])for(const z of [-3.4,3.4])b(x,0,z,.28,3.1,.28,"#e9edf0");b(0,3.1,0,5.9,.34,8.2,"#1e6fb0");b(0,3.44,0,5.5,.10,7.8,"#dfe6ea");
    for(const x of [-2.55,2.55]){b(x,.0,0,.10,1.1,6.6,"#cfe0ea");b(x,2.5,0,.14,.5,6.6,"#1e6fb0")}for(const z of [-4.15,4.15]){g(0,3.15,z,3.6,.26,.05,"#dff2ff");b(0,.06,z*.95,.16,.01,1.1,"#f3e27a")}for(const z of [-2,0,2])g(0,3.02,z,3.8,.06,.14,"#eaf6ff");
  }else if(p.kind==="garage"){
    floor_(6.4,9.4,"#77746e");for(const x of [-2.55,2.55])for(const z of [-3.4,3.4])b(x,0,z,.30,3.3,.30,"#3b4146");b(0,3.3,0,6.1,.26,8.4,"#b3382c");b(0,3.56,0,5.7,.1,8,"#8d2b22");
    b(2.55,0,0,.14,2.5,6.4,"#6b6f72");for(let i=0;i<7;i++)b(2.44,1+((i*37)%5)*.22,-2.6+i*.85,.05,.34,.12,["#c8cdd0","#d5a12a","#c8cdd0","#b23a2c"][i%4]);b(2.15,0,-2.3,.6,.9,1.2,"#c23a2a");b(2.15,.9,-2.3,.64,.05,1.24,"#22262a");b(2.15,0,1.9,.66,.86,1.7,"#6d5740");
    for(const x of [-1.9,1.9])b(x,.06,0,.34,.16,4.2,"#d8b21f");for(const z of [-4.25,4.25])g(0,3.36,z,3.2,.24,.05,"#ffdf9a");for(const z of [-2,2])g(0,3.22,z,3.2,.06,.16,"#fff3d8");
  }else if(p.kind==="pump"){
    floor_(7,7,"#87898a");b(2.3,0,0,1.3,.2,2.8,"#c9cbc8");b(2.3,.2,0,.62,1.7,.9,"#1f7a55");b(2.3,1.9,0,.66,.3,.94,"#f0f1ee");g(1.96,1.15,0,.03,.42,.6,"#bfe9ff");b(1.94,.7,.3,.08,.3,.1,"#1b1d1f");b(1.94,.7,-.3,.08,.3,.1,"#1b1d1f");
    b(2.3,2.2,0,.16,1.5,.16,"#d5d8d6");b(1.1,3.6,0,3.9,.2,3.6,"#1f7a55");g(1.1,3.56,0,2.6,.04,.5,"#f4fbff");for(const e of [-1.1,1.1])b(2.3,.2,e,.2,.9,.2,"#d8b21f");
  }else if(p.kind==="radar"){b(0,0,0,.14,2.2,.14,"#8f979b");b(0,2.2,0,1.06,1.25,.12,"#15181b");b(0,3.47,0,1.06,.05,.30,"#2b3a63");b(0,2.14,0,1.06,.05,.12,"#e8ebec")}
  else if(p.kind==="game"){for(const x of [-8.2,8.2])for(const z of [-8,8]){b(x,0,z,.12,3.2,.12,"#d9dcdd");b(x+.45,2.5,z,.9,.55,.03,x*z>0?"#e0482e":"#2c7fc4")}b(0,0,9.2,5,.10,.10,"#e9e6da");b(-2.5,0,9.2,.1,1.7,.1,"#c9ccce");b(2.5,0,9.2,.1,1.7,.1,"#c9ccce");b(0,1.5,9.2,5.1,.6,.08,"#f2c230");b(0,1.65,9.15,3.9,.3,.06,"#23272a")}
  else if(p.kind==="view"){floor_(7.4,7.4,"#a39d90");for(let i=-3;i<=3;i++)b(i*1.15,0,-3.5,.07,1,.07,"#6d5740");b(0,.95,-3.5,7.1,.09,.12,"#7d654a");b(0,.55,-3.5,7.1,.06,.06,"#7d654a");b(2.4,0,-1.2,.12,1.05,.12,"#3f474b");b(2.4,1.05,-1.35,.20,.22,.78,"#2e6a8e");b(2.4,1.07,-1.78,.24,.26,.12,"#cfd6d9");b(-2.3,.42,-1.1,1.8,.08,.5,"#8a6a48");for(const x of [-3,-1.6])b(x,0,-1.1,.1,.42,.42,"#6b7174");b(2.9,0,2.7,.10,2.2,.10,"#6d5740");b(2.9,1.7,2.7,1.1,.5,.06,"#3b6e4e")}
  else if(p.kind==="lighthouse"){
    const ring=(y:number,r:number,h:number,r1:number,c:string)=>drum(m,p.x,p.y+y,p.z,r,h,c,r1,18);ring(-.6,3.6,1.4,3.5,"#8d8a82");for(let i=0;i<6;i++)ring(.8+i*3.4,2.75-i*.19,3.4,2.56-i*.19,i%2?"#c8342a":"#f0efe9");ring(21.2,2.35,.35,2.35,"#3b4145");ring(21.55,1.15,.5,1.15,"#3b4145");ring(24.3,1.55,1.5,.12,"#c8342a");for(let i=0;i<8;i++){const a=i/8*2*PI;m.box(p.x+cos(a)*2.2,p.y+21.55,p.z+sin(a)*2.2,.06,.95,.06,"#e4e6e5");m.box(p.x+cos(a)*1.25,p.y+22,p.z+sin(a)*1.25,.08,2.3,.08,"#3b4145")}drum(lit,p.x,p.y+22.1,p.z,.55,1.9,"#fff1c4",.55,10);
    for(const y of [5,10.5,16])m.box(p.x+k*2.5,p.y+y,p.z-s*2.5,.5,1.1,.7,"#2b3236",p.yaw);
  }else if(p.kind==="ferris"){floor_(13,6,"#9a968c");for(const e of [-1,1])for(const z of [-1.9,1.9]){const from=[p.x+(e*4.6)*k+z*s,p.y,p.z-(e*4.6)*s+z*k],to=[p.x+z*s*.55,p.y+13,p.z+z*k*.55],w=.2;m.quad([from[0]-w,from[1],from[2]],[from[0]+w,from[1],from[2]],[to[0]+w,to[1],to[2]],[to[0]-w,to[1],to[2]],"#e7eaec");m.quad([from[0]+w,from[1],from[2]],[from[0]-w,from[1],from[2]],[to[0]-w,to[1],to[2]],[to[0]+w,to[1],to[2]],"#cfd4d7");m.quad([from[0],from[1],from[2]-w],[from[0],from[1],from[2]+w],[to[0],to[1],to[2]+w],[to[0],to[1],to[2]-w],"#dfe3e5");m.quad([from[0],from[1],from[2]+w],[from[0],from[1],from[2]-w],[to[0],to[1],to[2]-w],[to[0],to[1],to[2]+w],"#d7dbde")}b(4.9,0,2.2,1.5,2.3,1.5,"#d9533a");g(4.9,1.2,2.98,.9,.6,.03,"#ffe2a0")}
}

export function createUseful(world:T.Group,keep:<V extends {dispose():void}>(v:V)=>V,props:T.Material,night:{value:number},time:{value:number}){
  const still=new Map<string,{m:Merge;lit:Merge}>();
  for(const p of usefulPlaces){const key=floor(p.x/700)+","+floor(p.z/700);let c=still.get(key);if(!c)still.set(key,c={m:new Merge(),lit:new Merge()});model(p,c.m,c.lit)}
  const lamps=keep(new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}));lamps.name="Service lights";
  lamps.onBeforeCompile=(s:Shader)=>{s.uniforms.lampNight=night;s.fragmentShader=s.fragmentShader.replace("#include <common>","#include <common>\nuniform float lampNight;").replace("#include <color_fragment>","#include <color_fragment>\ndiffuseColor.rgb*=mix(.62,1.9,lampNight);")};
  const cells:[T.Mesh,number,number][]=[];
  for(const {m,lit} of still.values())for(const [g,mat] of [[m.geometry(),props],[lit.geometry(),lamps]] as const){if(!g.index!.count){g.dispose();continue}const mesh=new T.Mesh(keep(g),mat);mesh.name="Useful places";if(mat===props)mesh.castShadow=mesh.receiveShadow=true;world.add(mesh);const b=g.boundingSphere!;cells.push([mesh,b.radius,mat===props?620:900]);handOver(g)}

  // Radar boards show the speed of the car that comes towards them.
  const canvas=document.createElement("canvas");canvas.width=256;canvas.height=256;const pen=canvas.getContext("2d")!,screen=keep(new T.CanvasTexture(canvas));screen.colorSpace=T.SRGBColorSpace;
  const face=keep(new T.MeshBasicMaterial({map:screen,toneMapped:false})),board=keep(new T.PlaneGeometry(.94,1.1)),boards=usefulPlaces.filter(p=>p.kind==="radar").map(p=>{const o=new T.Group();for(const d of [0,PI]){const q=new T.Mesh(board,face);q.position.set(0,2.83,d?-.068:.068);q.rotation.y=d;o.add(q)}o.position.set(p.x,p.y,p.z);o.rotation.y=p.yaw;o.name="Radar board";world.add(o);return o});
  let shown="";const write=(kmh:number)=>{const text=kmh<3?"--":String(Math.round(kmh)),fast=kmh>90;if(text===shown)return;shown=text;pen.fillStyle="#0b0d0f";pen.fillRect(0,0,256,256);pen.textAlign="center";pen.fillStyle="#e8ecee";pen.font="700 34px Arial";pen.fillText("YOUR SPEED",128,48);pen.fillStyle=kmh<3?"#5a6166":fast?"#ff4a2c":"#57e37c";pen.font="700 128px Arial";pen.fillText(text,128,178);pen.font="700 44px Arial";pen.fillText(kmh<3?"":fast?"SLOW DOWN":"THANK YOU",128,234);screen.needsUpdate=true};write(0);

  // The wheel, with cabins that always hang upright and lights along its rim.
  const wheels=usefulPlaces.filter(p=>p.kind==="ferris").map(p=>{
    const rim=new Merge(),bulbs=new Merge(),n=24,R=11.2;for(const z of [-1.1,1.1]){for(let i=0;i<n;i++){const a=i/n*2*PI,b=(i+1)/n*2*PI,q=(t:number,r:number)=>[cos(t)*r,sin(t)*r,z];rim.quad(q(a,R),q(b,R),q(b,R-.3),q(a,R-.3),"#f2f4f5");rim.quad(q(a,R-.3),q(b,R-.3),q(b,R),q(a,R),"#f2f4f5");if(i%2===0){const w=.07,o=[-sin(a)*w,cos(a)*w];rim.quad([o[0],o[1],z],[-o[0],-o[1],z],[cos(a)*R-o[0],sin(a)*R-o[1],z],[cos(a)*R+o[0],sin(a)*R+o[1],z],"#c9d0d4");rim.quad([cos(a)*R+o[0],sin(a)*R+o[1],z],[cos(a)*R-o[0],sin(a)*R-o[1],z],[-o[0],-o[1],z],[o[0],o[1],z],"#c9d0d4")}bulbs.box(cos(a)*(R+.12),sin(a)*(R+.12)-.1,z,.2,.2,.2,["#ffd27a","#ff7a66","#7fe6e0","#fff0cf"][i%4])}}rim.box(0,-.5,0,1,1,3,"#c8342a");
    const o=new T.Group(),spin=new T.Group();spin.add(new T.Mesh(keep(rim.geometry()),props),new T.Mesh(keep(bulbs.geometry()),lamps));o.add(spin);const cabin=new Merge();cabin.box(0,-2.1,0,1.5,.12,1.5,"#ffffff");cabin.box(0,-2.0,0,1.5,.75,1.5,"#ffffff",0,0);cabin.box(0,-.45,0,1.6,.14,1.6,"#ffffff");for(const x of [-.68,.68])for(const z of [-.68,.68])cabin.box(x,-1.3,z,.07,.9,.07,"#ffffff");cabin.box(0,-.35,0,.08,.4,.08,"#9aa2a6");
    const cabins=keep(new T.InstancedMesh(keep(cabin.geometry()),props,12)),c=new T.Color();for(let i=0;i<12;i++)cabins.setColorAt(i,c.set(["#d9533a","#e7b53a","#2c7fc4","#3f8f5a"][i%4]));cabins.frustumCulled=false;o.add(cabins);o.position.set(p.x,p.y+13,p.z);o.rotation.y=p.yaw;o.name="Ferris wheel";world.add(o);return {o,spin,cabins,R};
  });
  // The lighthouse: two beams that sweep the coast at night.
  const ray=keep(new T.ConeGeometry(5.5,150,16,1,true).translate(0,-75,0).rotateZ(PI/2)),glow=keep(new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,uniforms:{night},vertexShader:"varying float far;void main(){far=length(position)/150.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",fragmentShader:"uniform float night;varying float far;void main(){gl_FragColor=vec4(vec3(1.,.92,.72)*.075*night*pow(max(0.,1.-far),1.6),1.);}"}));
  const towers=usefulPlaces.filter(p=>p.kind==="lighthouse").map(p=>{const o=new T.Group();for(const a of [0,PI]){const q=new T.Mesh(ray,glow);q.rotation.y=a;q.renderOrder=906;q.frustumCulled=false;o.add(q)}o.position.set(p.x,p.y+23,p.z);o.name="Lighthouse beams";world.add(o);return o});

  // Oil pumps nod, and barriers at parking lots lift for whoever drives up.
  const jacks=regionProps.filter(p=>p.kind==="pumpjack"),beam=new Merge();{const q=(y:number,z:number,w:number)=>[[-w,y,z],[w,y,z]];const a=q(4.1,-3.1,.21),b=q(4.9,3,.21);beam.quad(a[1],a[0],b[0],b[1],"#a8441f");for(const e of [-1,1]){const lo=[[e*.21,3.75,-3.1],[e*.21,4.1,-3.1],[e*.21,4.9,3],[e*.21,4.55,3]];if(e>0)beam.quad(lo[0],lo[1],lo[2],lo[3],"#a8441f");else beam.quad(lo[3],lo[2],lo[1],lo[0],"#a8441f")}beam.box(0,3.6,3.2,.5,1.9,.7,"#a8441f");beam.box(0,1.4,3.3,.07,2.4,.07,"#3c3c3a")}
  const nods=keep(new T.InstancedMesh(keep(beam.geometry()),props,max(1,jacks.length)));nods.count=jacks.length;nods.frustumCulled=false;nods.castShadow=true;nods.instanceMatrix.setUsage(T.DynamicDrawUsage);{const c=new T.Color("#ffffff");for(let i=0;i<jacks.length;i++)nods.setColorAt(i,c)}nods.name="Oil pumps";world.add(nods);
  const arm=new Merge();for(let i=0;i<6;i++)arm.box(0,-.045,.25+i*.5,.09,.09,.5,i%2?"#f4f4f0":"#d9382c");const arms=keep(new T.InstancedMesh(keep(arm.geometry()),props,max(1,parkingLots.length))),lift=parkingLots.map(()=>0);arms.frustumCulled=false;arms.instanceMatrix.setUsage(T.DynamicDrawUsage);{const c=new T.Color("#ffffff");for(let i=0;i<parkingLots.length;i++)arms.setColorAt(i,c)}arms.name="Barriers";world.add(arms);

  // Cones, barrels, crates and tyres to run into.
  const things=looseThings(),shapes=looseSize.map(([r,h],kind)=>{const m=new Merge();if(kind===0){m.box(0,0,0,.42,.05,.42,"#23262a");drum(m,0,.05,0,.15,.30,"#e8551c",.105,10);drum(m,0,.35,0,.105,.14,"#f4f4f0",.08,10);drum(m,0,.49,0,.08,h-.49,"#e8551c",.03,10)}else if(kind===1){drum(m,0,0,0,r,.28,"#e2711d",r,12);drum(m,0,.28,0,r+.012,.30,"#f3f3ee",r+.012,12);drum(m,0,.58,0,r,.30,"#e2711d",r,12)}else if(kind===2){m.box(0,0,0,.66,.66,.66,"#a67c4b");for(const e of [-.34,.34]){m.box(e,.02,0,.03,.62,.09,"#7f5b33");m.box(0,.02,e,.09,.62,.03,"#7f5b33");m.box(e,.0,0,.03,.09,.66,"#7f5b33");m.box(e,.57,0,.03,.09,.66,"#7f5b33")}}else{drum(m,0,0,0,r,.24,"#1c1d1f",r,14);drum(m,0,.235,0,.16,.012,"#4a4c4f",.16,10)}return keep(m.geometry())});
  const sets=shapes.map((g,kind)=>{const list=things.filter(t=>t.kind===kind),mesh=keep(new T.InstancedMesh(g,props,max(1,list.length)));mesh.count=list.length;mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);const c=new T.Color("#ffffff");for(let i=0;i<list.length;i++)mesh.setColorAt(i,c);mesh.name="Loose things";world.add(mesh);return {mesh,list}});
  const o=new T.Object3D(),stop=new ServiceStop();let last=NaN,first=true;
  const spray=new Float32Array(90*3),drops=keep(new T.BufferGeometry());drops.setAttribute("position",new T.BufferAttribute(spray,3));const mist=keep(new T.PointsMaterial({color:"#dcecf5",size:.10,transparent:true,opacity:.62,depthWrite:false})),shower=new T.Points(drops,mist);shower.frustumCulled=false;shower.visible=false;shower.name="Wash spray";world.add(shower);
  return {
    things,stop,
    update(camera:T.Camera,s:Drive,car:Car,say?:(text:string)=>void){
      const now=time.value,dt=Number.isNaN(last)?0:max(0,min(.1,now-last));last=now;const {x,z}=camera.position,near=(px:number,pz:number,r:number)=>abs(px-x)<r&&abs(pz-z)<r;
      for(const [mesh,radius,reach] of cells){const b=mesh.geometry.boundingSphere!;mesh.visible=hypot(b.center.x-x,b.center.z-z)-radius<reach}
      let seen=false;for(const b of boards){b.visible=near(b.position.x,b.position.z,260);seen||=b.visible&&hypot(b.position.x-s.x,b.position.z-s.z)<90}if(seen&&floor(now*5)!==floor((now-dt)*5))write(s.speed);
      for(const w of wheels){w.o.visible=near(w.o.position.x,w.o.position.z,1600);if(!w.o.visible)continue;const a=now*.085;w.spin.rotation.z=a;for(let i=0;i<12;i++){const t=a+i/12*2*PI;o.position.set(cos(t)*w.R,sin(t)*w.R,0);o.rotation.set(0,0,.05*sin(now*.9+i));o.scale.setScalar(1);o.updateMatrix();w.cabins.setMatrixAt(i,o.matrix)}w.cabins.instanceMatrix.needsUpdate=true}
      for(const t of towers){t.visible=night.value>.05&&near(t.position.x,t.position.z,2600);t.rotation.y=now*.42}
      nods.visible=x>1900;if(nods.visible){jacks.forEach((p,i)=>{o.position.set(p.x,p.y,p.z);o.rotation.set(0,p.yaw,0);o.scale.setScalar(p.size);o.updateMatrix();const a=.17*sin(now*(.75+.2*p.tone)+p.tone*9);o.matrix.multiply(turnAbout(a,4.4*1));nods.setMatrixAt(i,o.matrix)});nods.instanceMatrix.needsUpdate=true}
      parkingLots.forEach((l,i)=>{const px=l.x-l.halfX+.3,pz=l.z-1.4,open=hypot(px-s.x,pz-s.z)<11?1:0;lift[i]+=(open-lift[i])*(1-Math.exp(-dt*2.6));o.position.set(px,pavement+.97,pz);o.rotation.set(-lift[i]*1.38,0,0);o.scale.setScalar(1);o.updateMatrix();arms.setMatrixAt(i,o.matrix)});arms.instanceMatrix.needsUpdate=true;
      const spec=vehicleSpecs[car],hit=kick(things,dt,{x:s.x,z:s.z,y:s.rideHeight,yaw:s.yaw,vx:s.vx,vz:s.vz,half:spec.halfWidth,long:spec.halfLength},(a,b)=>groundHeight(s.map,a,b,true,s.rideHeight));
      if(hit>0){s.collisionSound=max(.18,hit*.5);s.collisionScrape=false;s.collisionSerial++;s.vx*=.985;s.vz*=.985}
      for(const {mesh,list} of sets){let moving=first;for(let i=0;i<list.length;i++){const t=list[i];if(!first&&!t.awake&&t.away>dt*1.5)continue;moving=true;const h=looseSize[t.kind][1]/2;o.position.set(t.x,t.y+h*abs(cos(t.tip))+looseSize[t.kind][0]*abs(sin(t.tip)),t.z);o.rotation.set(t.tip,t.turn,0,"YXZ");o.scale.setScalar(1);o.updateMatrix();o.matrix.multiply(down.makeTranslation(0,-h,0));mesh.setMatrixAt(i,o.matrix)}if(moving)mesh.instanceMatrix.needsUpdate=true}
      first=false;const word=stop.step(dt,s,car);if(word)say?.(word);
      // Water rushes down while the car is being washed.
      const here=stop.place;shower.visible=here?.kind==="wash"&&stop.progress>0&&stop.progress<1;if(shower.visible&&here){for(let i=0;i<90;i++){const a=(i*.618)%1,b=(i*.381)%1,q=((now*1.9+i*.137)%1),lx=(a-.5)*4.4,lz=(b-.5)*6.4,k=cos(here.yaw),n=sin(here.yaw);spray[i*3]=here.x+lx*k+lz*n;spray[i*3+1]=here.y+3-q*2.9;spray[i*3+2]=here.z-lx*n+lz*k}drops.attributes.position.needsUpdate=true}
    },
  };
}
const down=new T.Matrix4(),tilt=new T.Matrix4(),back=new T.Matrix4(),there=new T.Matrix4();
/** A turn about a level line at the given height. */
const turnAbout=(a:number,y:number)=>there.makeTranslation(0,y,0).multiply(tilt.makeRotationX(a)).multiply(back.makeTranslation(0,-y,0));
