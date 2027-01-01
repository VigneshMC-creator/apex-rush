import * as T from "three";
import {Cells} from "./OpenWorldBuild";
import {seededRandom} from "./LookoutCorridor";
import {beside,blossomAt,cityArea,cityBlocks,cityPark,openPoles,openTowers,padRise,pads,pavement} from "./OpenWorldMap";

const {abs,cos,floor,hypot,PI,sin}=Math;
const petals=["#e46a9a","#f4f0ea","#e9b93a","#c34a7d","#8a6fd0"];

/** The Japanese garden in mid town, and everything that fills the streets around it. */
export function gardenGeometry(){
  const cells=new Cells(),random=seededRandom(9041),y=pavement,{x:px,z:pz,pond}=cityPark,m=cells.at(px,pz);
  // ---- Paths of pale gravel with stone edges ----
  for(let k=-60;k<60;k+=3){m.box(px,y-.005,pz+k+1.5,5,.025,3,"#cdbf9f");m.box(px+k+1.5,y-.006,pz+2,3,.025,5,"#cdbf9f");if(abs(k)>4)for(const s of [-2.6,2.6]){m.box(px+s,y,pz+k+1.5,.3,.14,2.8,"#8f8b80");m.box(px+k+1.5,y,pz+2+s,2.8,.14,.3,"#8f8b80")}}
  // ---- Pond: a rim of boulders, lilies and a red arched bridge ----
  const edge=(a:number,k=1)=>{const r=1+.10*sin(a*3+.7)+.06*sin(a*5+2);return [pond.x+cos(a)*pond.halfX*r*k,pond.z+sin(a)*pond.halfZ*r*k]};
  for(let i=0;i<96;i++){const a=i/96*2*PI,[x,z]=edge(a,1+random()*.05),r=.55+random()*.85;m.box(x,y-.25,z,r*1.5,.35+r*.55,r*1.2,["#77756e","#8a877e","#66645e"][i%3],random()*3,(random()-.5)*.3)}
  for(let i=0;i<46;i++){const a=random()*6.28,[x,z]=edge(a,.55+random()*.35);if(abs(x-px)<5)continue;m.box(x,y+.085,z,.8+random()*.5,.02,.8+random()*.4,"#3f7a3a",random()*3);if(i%4===0)m.box(x,y+.1,z,.28,.16,.28,i%8?"#f2b8cc":"#f7f2ea",random())}
  for(let k=-11;k<11;k++){
    // Planks over the arch, posts with caps, and a rail that follows the curve.
    const t=(k+.5)/11,z=pond.z+t*pond.halfZ*1.18,rise=1.9*(1-t*t),next=1.9*(1-((k+1.5)/11)**2),d=pond.halfZ*1.18/11;
    m.box(px,y+.1+rise,z,3.6,.16,d*1.06,k%2?"#a93224":"#b83a2a");
    for(const s of [-1,1]){if(k%2===0){m.box(px+s*1.75,y+.1+rise,z,.2,1.25,.2,"#b5301f");m.box(px+s*1.75,y+1.35+rise,z,.28,.16,.28,"#23272a")}m.box(px+s*1.75,y+.95+(rise+next)/2,z+d/2,.12,.12,d*1.15,"#b5301f");m.box(px+s*1.75,y+.55+(rise+next)/2,z+d/2,.08,.08,d*1.15,"#b5301f")}
  }
  // ---- Tea house, stone lanterns, benches, clipped hedges and beds ----
  {const x=px-40,z=pz+36;m.box(x,y,z,11,.6,8,"#8b8678");m.box(x,y+.6,z,9,2.6,6,"#d8ccb2");for(const s of [-1,1]){for(const e of [-1,1])m.box(x+s*4.6,y+.6,z+e*3.1,.3,2.8,.3,"#4a3324");m.box(x,y+1,z+s*3.03,6.6,1.9,.08,"#f0eadb");for(let k=-3;k<=3;k++)m.box(x+k*1.05,y+1,z+s*3.08,.07,1.9,.06,"#4a3324")}
    for(let k=0;k<5;k++)m.box(x,y+3.3+k*.42,z,13.2-k*2.1,.44,10.2-k*1.9,k%2?"#3a4046":"#454c53");m.box(x,y+5.4,z,5,.4,.7,"#23272a")}
  for(const [u,v] of [[-8,-20],[8,-20],[-8,24],[8,24],[-30,6],[30,-2],[-46,-30],[46,30],[44,-34],[-20,48]]){const x=px+u,z=pz+v;m.box(x,y,z,.9,.3,.9,"#9a978c");m.box(x,y+.3,z,.34,1.05,.34,"#a5a297");m.box(x,y+1.35,z,.8,.2,.8,"#9a978c");m.box(x,y+1.55,z,.5,.5,.5,"#f0d9a8");m.box(x,y+2.05,z,1.15,.22,1.15,"#8b887e");m.box(x,y+2.27,z,.4,.3,.4,"#8b887e")}
  for(let i=0;i<150;i++){
    const u=(random()-.5)*116,v=(random()-.5)*116,x=px+u,z=pz+v,q=hypot((x-pond.x)/(pond.halfX+4),(z-pond.z)/(pond.halfZ+4));if(q<1.05||abs(u)<4||abs(v-2)<4||hypot(u+40,v-36)<9)continue;
    const r=.7+random()*1.1;if(i%3)m.bush(x,y-.05,z,r*2,r*(.9+random()*.5),r*1.9,["#47703a","#548040","#3c6231"][i%3],random()*3,i%2?"":petals[i%5],i);
    else for(let k=0;k<9;k++){const a=k*2.4,d=.28*Math.sqrt(k)*r;m.box(x+cos(a)*d,y,z+sin(a)*d,.05,.35+random()*.2,.05,"#4b7a35");m.box(x+cos(a)*d,y+.38,z+sin(a)*d,.2,.12,.2,petals[(i+(k%2))%5],random())}
  }
  for(const [u,v,t] of [[-5,-34,1],[5,-34,1],[-5,40,1],[5,40,1],[-24,7,0],[24,7,0],[-44,7,0],[44,7,0]]){const x=px+u,z=pz+v,yaw=t?PI/2:0;m.box(x,y+.4,z,1.9,.08,.5,"#7a5434",yaw);m.box(x,y,z,1.5,.4,.1,"#3b4043",yaw);m.box(x-(t?Math.sign(u)*-.24:0),y+.5,z+(t?0:.24),1.9,.42,.06,"#7a5434",yaw)}

  // ---- Streets: cafe tables, planters, bicycles, bus shelters and flower baskets ----
  for(const b of cityBlocks){
    if(b.park)continue;
    for(const [x0,z0,x1,z1,nx,nz] of [[b.west,b.north,b.east,b.north,0,1],[b.west,b.south,b.east,b.south,0,-1],[b.west,b.north,b.west,b.south,1,0],[b.east,b.north,b.east,b.south,-1,0]]){
      const run=hypot(x1-x0,z1-z0),ax=(x1-x0)/run,az=(z1-z0)/run,yaw=nx?PI/2:0;
      const put=(s:number,out:number,h:number,w:number,tall:number,deep:number,color:string,turn=0)=>{const x=x0+ax*s+nx*out,z=z0+az*s+nz*out;cells.at(x,z).box(x,y+h,z,w,tall,deep,color,yaw+turn)};
      for(let s=16,k=0;s<run-14;s+=9.5,k++){
        const pick=random();
        if(pick<.20){
          // A parasol over a table and two chairs.
          const tone=["#c8402e","#e8dfc8","#2f6f93","#3f7a56"][floor(random()*4)],o=5.6;put(s,o,0,.07,2.5,.07,"#dfe1df");for(let q=0;q<2;q++)put(s,o,2.25+q*.2,2.5-q*1.1,.2,2.5-q*1.1,tone,PI/4*q);put(s,o,.7,.9,.05,.9,"#eceae2");put(s,o,0,.12,.7,.12,"#4b5052");
          for(const e of [-.9,.9]){put(s+e,o,.42,.42,.05,.42,"#8a6844");put(s+e*1.22,o,.45,.05,.5,.42,"#8a6844");put(s+e,o,0,.34,.42,.34,"#3b3f41")}
        }else if(pick<.34)for(let q=0;q<4;q++){
          // Bicycles in a rack.
          const e=s+q*.62,tone=["#c8302a","#2f6fa8","#e9e7df","#2b2f31"][(q+k)%4];for(const w of [-.5,.5])for(let r=0;r<4;r++)put(e,4.1+w,.02,.05,.62,.1,"#25282a",0),put(e,4.1+w,.28,.045,.08,.62,"#25282a");put(e,4.1,.55,.05,.06,.95,tone);put(e,4.35,.55,.05,.38,.05,tone);put(e,3.72,.55,.05,.45,.05,tone);put(e,3.68,1,.5,.04,.05,"#3b3f41");put(e,4.38,.92,.14,.06,.28,"#1d2022");
        }else if(pick<.52){const tone=petals[floor(random()*5)];put(s,4.4,0,1.3,.7,1.3,"#6f6b62");const x=x0+ax*s+nx*4.4,z=z0+az*s+nz*4.4;cells.at(x,z).bush(x,y+.62,z,1.35,.85,1.35,"#4d7839",s,tone,s)}
        else if(pick<.56&&run>120){
          // Bus shelter with a lit panel.
          for(const e of [-1.9,1.9])put(s+e,1.5,0,.1,2.5,.1,"#4b5358");put(s,1.4,2.5,4.4,.1,1.7,"#39424a");put(s,2.1,.35,3.8,1.9,.05,"#8fb0bd");put(s,1.8,.42,2.8,.07,.4,"#9a7148");put(s+2.15,1.5,.3,.12,1.9,1.2,["#e94f37","#2f7bd0","#f2b632"][k%3]);
        }
      }
    }
  }
  for(const p of openPoles){
    if(p.kind!=="lamp"||p.x<cityArea.west-60)continue;
    // Baskets hang from every lamp, in colours that change along the street.
    const c=cells.at(p.x,p.z),tone=petals[abs(floor(p.x/31)+floor(p.z/31))%5];
    for(const s of [-1,1]){const x=p.x+Math.sin(p.yaw)*s*.55,z=p.z+Math.cos(p.yaw)*s*.55;c.box(x,p.y+3.5,z,.5,.28,.5,"#4a3a2a",p.yaw);c.bush(x,p.y+3.68,z,.95,.52,.95,"#4f7c3b",p.yaw,tone,p.x+s)}
    c.box(p.x,p.y+3.95,p.z,.06,.06,1.3,"#5b6469",p.yaw);
  }
  return cells.geometries();
}

/** Still, dark water for the garden pond, in the same outline as its stones. */
export function pondGeometry(){
  const {pond}=cityPark,position=[pond.x,pavement+.06,pond.z],index:number[]=[],n=64;
  for(let i=0;i<=n;i++){const a=i/n*2*PI,r=1+.10*sin(a*3+.7)+.06*sin(a*5+2);position.push(pond.x+cos(a)*pond.halfX*r,pavement+.06,pond.z+sin(a)*pond.halfZ*r);if(i<n)index.push(0,i+2,i+1)}
  const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(position,3));g.setIndex(index);g.computeVertexNormals();return g;
}

/** People who stand and talk at the car meet, in the park and outside the towers. */
export function createPeople(world:T.Group,keep:<V extends {dispose():void}>(v:V)=>V,time:{value:number}){
  const random=seededRandom(177),spots:{x:number;y:number;z:number;yaw:number}[]=[];
  const group=(x:number,y:number,z:number,n:number)=>{const turn=random()*6.28;for(let k=0;k<n;k++){const a=turn+k/n*6.28,r=.55+.16*n;spots.push({x:x+cos(a)*r,y,z:z+sin(a)*r,yaw:Math.atan2(-cos(a),-sin(a))+(random()-.5)*.6})}};
  for(const pad of pads)if(pad.kind==="meet")for(let k=-3;k<=3;k++){const p=beside(pad.road,pad.mid,pad.side,14.4+random()*4.6,k*7.6+random()*2);group(p.x,p.y+padRise,p.z,2+floor(random()*3))}
  for(const [u,v] of [[-12,-30],[14,-26],[-34,26],[30,12],[-14,44],[18,46],[-48,-8],[46,-12]])group(cityPark.x+u,pavement,cityPark.z+v,2+floor(random()*2));
  for(const t of openTowers)if(t.z>cityArea.north-80&&spots.length<150)group(t.x+(random()-.5)*t.halfX,t.y+1.02,t.z+(t.halfZ+2.4)*(t.z<cityArea.north?1:-1),2);
  for(const b of cityBlocks)if(!b.park&&spots.length<190)for(const [x,z] of [[b.west+5.2,b.north+30+random()*60],[b.west+30+random()*60,b.south-5.2]])group(x,pavement,z,1+floor(random()*3));
  // Rounded limbs and a turned head. Parts marked 1 take the colour of the shirt, 2 of the trousers.
  const position:number[]=[],normal:number[]=[],color:number[]=[],part:number[]=[],c=new T.Color();
  const add=(g:T.BufferGeometry,tone:string,which:number)=>{const q=g.index?g.toNonIndexed():g;position.push(...q.attributes.position.array);normal.push(...q.attributes.normal.array);c.set(tone);for(let i=0;i<q.attributes.position.count;i++){color.push(c.r,c.g,c.b);part.push(which)}g.dispose()};
  for(const s of [-1,1]){add(new T.CapsuleGeometry(.075,.66,1,6).translate(s*.1,.45,0),"#ffffff",2);add(new T.BoxGeometry(.1,.08,.27).translate(s*.1,.04,.05),"#e8e6e0",0);add(new T.CapsuleGeometry(.05,.5,1,5).rotateZ(s*.16).translate(s*.27,1.14,.02),"#ffffff",1);add(new T.SphereGeometry(.048,5,3).translate(s*.32,.84,.03),"#c98f6b",0)}
  add(new T.CapsuleGeometry(.165,.36,2,8).scale(1.12,1,.72).translate(0,1.18,0),"#ffffff",1);add(new T.CylinderGeometry(.05,.055,.12,5,1,true).translate(0,1.5,0),"#c98f6b",0);add(new T.SphereGeometry(.112,8,6).scale(.9,1.14,1).translate(0,1.64,.01),"#c98f6b",0);add(new T.SphereGeometry(.122,8,4,0,6.3,0,1.75).scale(.94,1.1,1.04).translate(0,1.665,-.018),"#2a1d16",0);
  const g=keep(new T.BufferGeometry());for(const [name,data,size] of [["position",position,3],["normal",normal,3],["color",color,3],["part",part,1]] as const)g.setAttribute(name,new T.Float32BufferAttribute(data,size));
  const legs=new T.InstancedBufferAttribute(new Float32Array(spots.length*3),3);g.setAttribute("legs",legs);
  const material=keep(new T.MeshLambertMaterial({vertexColors:true}));
  material.onBeforeCompile=s=>{
    s.uniforms.time=time;
    s.vertexShader=s.vertexShader.replace("#include <common>","#include <common>\nattribute float part;attribute vec3 legs;uniform float time;")
      .replace("#include <begin_vertex>","#include <begin_vertex>\n{float own=instanceMatrix[3].x*3.1+instanceMatrix[3].z*1.7;transformed.x+=.018*position.y*sin(time*.9+own);transformed.z+=.014*position.y*sin(time*.7+own*1.3);if(position.y>.8&&position.y<1.4&&abs(position.x)>.2)transformed.z+=.05*(1.+sin(time*1.6+own))*(1.4-position.y);}")
      .replace("#include <color_vertex>","vColor=color;if(part>1.5)vColor*=legs;else if(part>.5)vColor*=instanceColor;");
  };
  const mesh=keep(new T.InstancedMesh(g,material,spots.length)),o=new T.Object3D(),shirts=["#c8402e","#2f5f8f","#e9e6dc","#23282c","#3f7a56","#d9a62f","#6a4f8a","#8fa6b2"],trousers=["#2b3440","#4a4238","#23262a","#5d6670","#8a7a60"];
  spots.forEach((p,i)=>{o.position.set(p.x,p.y,p.z);o.rotation.y=p.yaw;o.scale.setScalar(.93+random()*.13);o.updateMatrix();mesh.setMatrixAt(i,o.matrix);mesh.setColorAt(i,c.set(shirts[floor(random()*shirts.length)]));c.set(trousers[floor(random()*trousers.length)]);legs.setXYZ(i,c.r,c.g,c.b)});
  mesh.castShadow=false;mesh.receiveShadow=true;mesh.frustumCulled=false;mesh.name="People";world.add(mesh);
  // Keep every place, and fill the mesh with those close enough to be seen as people.
  const places=mesh.instanceMatrix.array.slice(),coats=mesh.instanceColor!.array.slice(),cloth=legs.array.slice();let lastX=1e9,lastZ=1e9;
  return {update(x:number,z:number){
    if(hypot(x-lastX,z-lastZ)<14)return;lastX=x;lastZ=z;let n=0;
    spots.forEach((p,i)=>{if(hypot(p.x-x,p.z-z)>190)return;mesh.instanceMatrix.array.set(places.subarray(i*16,i*16+16),n*16);mesh.instanceColor!.array.set(coats.subarray(i*3,i*3+3),n*3);legs.array.set(cloth.subarray(i*3,i*3+3),n*3);n++});
    mesh.count=n;mesh.visible=n>0;mesh.instanceMatrix.needsUpdate=mesh.instanceColor!.needsUpdate=legs.needsUpdate=true;
  }};
}

/** Cherry petals that drift through the air wherever the trees are in bloom. */
export function createPetals(world:T.Group,keep:<V extends {dispose():void}>(v:V)=>V,time:{value:number}){
  const n=420,g=keep(new T.InstancedBufferGeometry()),seeds=new Float32Array(n*4),random=seededRandom(61);
  g.setAttribute("position",new T.Float32BufferAttribute([-.5,0,0,0,.18,-.75,.5,0,0,0,.18,.75],3));g.setIndex([0,3,1,1,3,2]);for(let i=0;i<n*4;i++)seeds[i]=random();
  g.setAttribute("seed",new T.InstancedBufferAttribute(seeds,4));g.instanceCount=n;
  const u={time,eye:{value:new T.Vector3()},amount:{value:0},light:{value:1}};
  const material=keep(new T.ShaderMaterial({uniforms:u,side:T.DoubleSide,transparent:true,depthWrite:false,
    vertexShader:`attribute vec4 seed;uniform float time,amount;uniform vec3 eye;varying float shade,show;
      void main(){vec3 span=vec3(34.,11.,34.),p=seed.xyz*span;float own=seed.w*6.283;
        p.y-=time*(.55+.5*seed.w);p.x+=time*.9+.9*sin(time*.7+own);p.z+=.7*cos(time*.6+own*2.);
        p=mod(p-eye+span*.5,span)-span*.5+eye;
        float a=time*(1.4+2.*seed.w)+own,b=time*1.1+own*3.,ca=cos(a),sa=sin(a),cb=cos(b),sb=sin(b);
        vec3 q=position*(.05+.03*seed.x);q.yz=mat2(ca,-sa,sa,ca)*q.yz;q.xz=mat2(cb,-sb,sb,cb)*q.xz;
        vec4 v=viewMatrix*vec4(p+q,1.);show=step(seed.w,amount)*smoothstep(.8,2.2,-v.z)*(1.-smoothstep(11.,17.,-v.z));shade=.72+.28*abs(ca);gl_Position=projectionMatrix*v;}`,
    fragmentShader:"varying float shade,show;uniform float light;void main(){if(show<.02)discard;gl_FragColor=vec4(vec3(.95,.62,.73)*shade*light,show);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}"}));
  const mesh=new T.Mesh(g,material);mesh.frustumCulled=false;mesh.renderOrder=906;mesh.name="Petals";world.add(mesh);let beat=0,wanted=0;
  return {update(camera:T.Camera,x:number,z:number,under:boolean,day:number){
    if(beat++%15===0)wanted=under?0:blossomAt(x,z);u.amount.value+=(wanted-u.amount.value)*.03;u.light.value=day;
    mesh.visible=u.amount.value>.02;u.eye.value.copy(camera.position);
  }};
}
