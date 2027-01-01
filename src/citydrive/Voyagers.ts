import * as T from "three";
import {Merge} from "./OpenWorldBuild";

const {atan2,cos,hypot,max,min,PI,sin}=Math;
type Ring=number[][];
type Box=(x:number,y:number,z:number,w:number,h:number,d:number,color:string,yaw?:number,tilt?:number)=>void;
const boxes=(m:Merge):Box=>(x,y,z,w,h,d,c,yaw=0,tilt=0)=>m.box(x,y,z,w,h,d,c,yaw,tilt);
/** A skin drawn over a row of outlines, closed at both ends. */
function loft(m:Merge,rings:Ring[],color:(ring:number,side:number)=>string){
  for(let i=0;i<rings.length-1;i++){const a=rings[i],b=rings[i+1];for(let k=0;k<a.length;k++){const j=(k+1)%a.length;m.quad(a[k],a[j],b[j],b[k],color(i,k))}}
  const first=rings[0],end=rings[rings.length-1];
  for(let k=1;k<first.length-1;k++){m.quad(first[0],first[k+1],first[k],first[k],color(0,0));m.quad(end[0],end[k],end[k+1],end[k+1],color(0,0))}
}
/** A ship's hull with its bow towards +z: widest amidships, flared and raised at the bow. */
function hull(m:Merge,long:number,wide:number,high:number,draft:number,top:string,bottom:string,deck:string){
  const n=16,rings:Ring[]=[];
  for(let i=0;i<=n;i++){
    const t=i/n,z=(t-.5)*long,full=min(1,.80+t*1.3)*(t>.62?max(.02,1-((t-.62)/.38)**2.1):1),keel=min(1,.55+t*2)*(t>.55?max(.01,1-min(1,(t-.55)/.42)**1.4):1);
    const sheer=high*(1+max(0,t-.62)**1.3),rake=t>.9?(t-.9)*long*.10:0,w=wide/2*full,k=wide/2*keel*.72,mid=(w+k)/2*.97;
    rings.push([[-w,sheer,z+rake],[-mid,.45,z],[-k*.98,-draft,z-rake*1.6],[k*.98,-draft,z-rake*1.6],[mid,.45,z],[w,sheer,z+rake]]);
  }
  loft(m,rings,(_,k)=>k===0||k===4?top:k===5?deck:bottom);
}

function containerShip(){
  const m=new Merge(),b=boxes(m),tones=["#b5402c","#2f5f8f","#d9dcd9","#3f7a56","#c98a26","#5c4a7a","#8f2f3a","#3c8a93"];
  hull(m,176,27,11,6,"#1f3f57","#8a2b22","#5d6669");
  for(let bay=0;bay<12;bay++)for(let row=-4;row<=4;row++){
    const high=2+(bay*7+row*5+40)*13%4;for(let k=0;k<high;k++)b(row*2.62,11.2+k*2.6,-52+bay*10.6+(bay>2?5:-18),2.44,2.5,9.9,tones[(bay*5+row*3+k*7+60)%tones.length]);
  }
  b(0,11,-38,24,22,10,"#eceeeb");b(0,33,-38,28,3.2,7,"#eceeeb");b(0,34,-34.4,26,1.6,.3,"#20343f");for(let k=0;k<6;k++)b(0,14+k*3.2,-32.9,22,1.2,.2,"#3b525e");
  b(0,33,-46,7,11,6,"#1f5d8c");b(0,42,-46,7.3,2,6.3,"#e9ebea");b(0,36,-38,.6,12,.6,"#d9dcdb");b(0,15,82,.6,12,.6,"#d9dcdb");return m.geometry();
}
function cruiseShip(){
  const m=new Merge(),b=boxes(m);hull(m,150,23,9,5,"#f4f6f6","#16456b","#a98a5f");
  for(let d=0;d<7;d++){
    const l=118-d*7,w=21.6-d*.5;b(0,9+d*3,-6-d*1.6,w,2.9,l,"#f6f7f6");
    for(const s of [-1,1]){b(s*(w/2+.06),9.9+d*3,-6-d*1.6,.12,1.35,l-4,d%2?"#2b4c60":"#35586c");b(s*(w/2+.5),9+d*3,-6-d*1.6,1,.16,l-6,"#dfe5e6")}
  }
  b(0,30,26,23.4,2.6,8,"#f6f7f6");b(0,30.7,30.1,22,1.5,.2,"#1d323d");b(0,30,-24,8,9,11,"#16456b");b(0,38,-24,8.3,1.4,11.3,"#e8b53b");
  b(0,30,2,14,.3,23,"#d9c9a5");b(0,30.2,2,12,.3,20,"#3fb2cf");for(const s of [-1,1])for(let k=0;k<7;k++)b(s*11.9,13.4,-44+k*13,1.9,1.6,6.4,"#ee7d23");
  b(0,32,16,.5,13,.5,"#eceeed");return m.geometry();
}
function ferry(){
  const m=new Merge(),b=boxes(m);hull(m,64,14,5.2,3,"#f2f4f3","#1e6b57","#8b9294");b(0,5,-4,13,3.4,48,"#f5f6f5");b(0,8.4,-5,12,3,38,"#f5f6f5");b(0,11.4,10,11.4,2.8,8,"#f5f6f5");
  for(const s of [-1,1]){b(s*6.56,6.2,-4,.1,1.3,44,"#2f4a57");b(s*6.06,9.3,-5,.1,1.3,35,"#2f4a57");b(s*3.4,11.4,-16,2,4.6,3.4,"#1e6b57");b(s*6.9,2.6,0,.1,.9,46,"#1e6b57")}
  b(0,12.2,14.1,10.6,1.3,.15,"#1b2f39");b(0,14,8,.3,6,.3,"#e4e7e6");return m.geometry();
}
function trawler(){
  const m=new Merge(),b=boxes(m);hull(m,15,4.6,2.1,1.1,"#2f6f93","#8c2f27","#a9a08c");b(0,2,-2.4,2.9,2.7,3.6,"#f1f2ee");b(0,3.3,-.55,2.6,.9,.1,"#20343e");b(0,4.7,-2.4,3.3,.2,4.1,"#d7552f");
  b(0,2,2.6,.16,6.4,.16,"#d9c9a0");b(0,4.7,-2.4,.12,4.6,.12,"#e6e8e6");
  for(const s of [-1,1]){b(s*1.9,5,1.6,.09,.09,7,"#d9c9a0",s*.16);b(s*2.25,2.1,-.5,.05,.7,10,"#e6e8e6");for(let k=0;k<3;k++)b(s*2.32,1.1,-3+k*3,.3,.7,.7,"#d98a2a")}
  b(0,2.1,4.4,1.7,.8,1.5,"#c9762c");return m.geometry();
}
function yacht(stripe:string){
  const m=new Merge(),b=boxes(m);hull(m,12.5,3.5,1.25,.7,"#f4f6f5","#1e3f66","#b58f5e");b(0,1.25,-.6,2,.62,4.4,"#eef1f0");b(0,1.45,-.6,2.04,.24,3.4,"#25404f");b(0,1.2,.7,.16,15.4,.16,"#dfe3e3");b(0,2.2,-2.2,.13,.13,5.8,"#dfe3e3");
  // Two curved sails, seen from both sides.
  const sail=(foot:number[],peak:number[],back:number[],belly:number)=>{
    const n=7,point=(u:number,v:number)=>[0,1,2].map(i=>{const f=foot[i]+(peak[i]-foot[i])*v,k=back[i]+(peak[i]-back[i])*v;return f+(k-f)*u+(i===0?belly*sin(PI*u)*(1-v)*(.4+v):0)});
    for(let i=0;i<3;i++)for(let j=0;j<n;j++){const q=[point(i/3,j/n),point((i+1)/3,j/n),point((i+1)/3,(j+1)/n),point(i/3,(j+1)/n)],c=j===n-2?stripe:"#f7f7f2";m.quad(q[0],q[1],q[2],q[3],c)}
  };
  sail([0,2.5,.6],[0,15.9,.68],[.5,2.5,-4.9],.75);sail([0,1.7,5.7],[0,14,.9],[.55,2.1,.2],.9);return m.geometry();
}
function speedboat(tone:string){
  const m=new Merge(),b=boxes(m);hull(m,8.2,2.6,1.05,.45,"#f6f7f6",tone,tone);b(0,1,1.1,1.9,.45,2.4,"#f2f3f2");b(0,1.4,.55,1.8,.62,.1,"#2a4450");b(0,.92,-1.1,1.9,.34,2.6,"#c9a87c");
  for(const s of [-.5,.5])b(s,1,-.5,.6,.8,.6,"#e9e2d2");b(0,.5,-4.2,.7,1.3,.7,"#1a1d20");return m.geometry();
}
function airliner(tail:string,belly:string){
  const m=new Merge(),b=boxes(m),n=16,rings:Ring[]=[],long=52,r=2.75;
  for(const [t,k,lift] of [[0,.06,-.7],[.035,.58,-.35],[.08,.86,-.12],[.16,1,0],[.5,1,0],[.76,.97,0],[.87,.72,.3],[.95,.36,.9],[1,.06,1.5]])
    rings.push(Array.from({length:n},(_,i)=>{const a=i/n*2*PI;return [cos(a)*r*k,sin(a)*r*k+lift,(.5-t)*long]}));
  loft(m,rings.reverse(),(_,k)=>k>n*.55&&k<n*.95?belly:"#f5f7f8");
  const plate=(a:number[],c:number[],d:number[],e:number[],thick:number,color:string)=>{
    const up=(p:number[])=>[p[0],p[1]+thick,p[2]];m.quad(up(a),up(c),up(d),up(e),color);m.quad(e,d,c,a,color);
    for(const [p,q] of [[a,c],[c,d],[d,e],[e,a]])m.quad(p,q,up(q),up(p),color);
  };
  for(const s of [-1,1]){
    plate([s*2.2,-1.2,5.6],[s*25,1.5,-7.6],[s*25,1.5,-10],[s*2.2,-1.2,-5.4],.42,"#dfe3e6");plate([s*25,1.5,-7.8],[s*25.7,4,-9.6],[s*25.7,4,-10.6],[s*25,1.5,-10],.3,tail);
    plate([s,1.4,-20.5],[s*9.4,2.3,-24.4],[s*9.4,2.3,-25.8],[s,1.4,-24.6],.28,"#dfe3e6");
    loft(m,[[-.8,.72],[1.2,1.1],[3.4,1.12],[4.2,.92]].map(([z,k])=>Array.from({length:12},(_,i)=>{const a=i/12*2*PI;return [s*8.4+cos(a)*1.25*k,-2.15+sin(a)*1.25*k,z]})),i=>i===2?"#c3c8cb":belly);
    b(s*8.4,-3.2,4.22,1.7,2.1,.06,"#23282c");b(s*8.4,-1.4,1,.4,1.4,3.6,"#dfe3e6");
    for(let k=0;k<34;k++)b(s*2.68,.55,-15+k*.98,.1,.42,.36,"#27414f");
  }
  for(const o of [-.16,.16])m.quad([o,2.2,-18],[o,9.6,-24.6],[o,9.6,-27.2],[o,2.2,-25.2],tail);
  b(0,1.35,22.6,2.6,.6,.9,"#17242c");return m.geometry();
}

type Way={x:number;z:number;rx:number;rz:number;speed:number;start:number};
/** Everything that travels beyond the roads: ships and boats in the bay, aircraft overhead. */
export function createVoyagers(world:T.Group,keep:<V extends {dispose():void}>(v:V)=>V,time:{value:number},night:{value:number}){
  const paint=keep(new T.MeshStandardMaterial({vertexColors:true,roughness:.42,metalness:.08,side:T.DoubleSide,envMapIntensity:1.1}));
  // Dark blue panes light up after dark.
  paint.onBeforeCompile=s=>{
    s.uniforms.night=night;
    s.fragmentShader=s.fragmentShader.replace("#include <common>","#include <common>\nuniform float night;")
      .replace("#include <emissivemap_fragment>","#include <emissivemap_fragment>\n{float win_=step(vColor.r*1.35,vColor.b)*step(vColor.b,.14)*step(.02,vColor.b);totalEmissiveRadiance+=vec3(1.,.74,.42)*win_*night*1.3;}");
  };
  const fleet=new T.Group();fleet.name="Voyagers";world.add(fleet);
  const ships:{mesh:T.Object3D;way:Way;size:number;roll:number}[]=[];
  // Foam behind each hull: two arms that spread and fade, over churned water.
  const foam=keep(new T.ShaderMaterial({uniforms:{time,bright:{value:1}},transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:"varying vec2 v;varying float far;void main(){v=uv;vec4 p=modelViewMatrix*vec4(position,1.);far=-p.z;gl_Position=projectionMatrix*p;}",
    fragmentShader:`varying vec2 v;varying float far;uniform float time,bright;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+1.),f.x),f.y);}
      void main(){
        float t=v.y,x=abs(v.x-.5)*2.,arm=exp(-pow((x-(.10+.82*t))/(.05+.06*t),2.)),mid=exp(-pow(x/(.10+.16*t),2.));
        float grain=n(vec2(v.x*26.,v.y*70.-time*1.6))*.6+n(vec2(v.x*64.,v.y*160.-time*3.))*.4;
        float a=(arm*.75+mid*.95)*smoothstep(.28,.72,grain+.25*(1.-t))*pow(1.-t,1.35)*smoothstep(0.,.03,t)*(1.-smoothstep(900.,2400.,far));
        gl_FragColor=vec4(vec3(.82,.88,.90)*bright,a*.85);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`}));
  // Lies flat with v=0 at the front edge, towards +z.
  const sheet=keep(new T.PlaneGeometry(1,1).rotateX(-PI/2));{const uv=sheet.attributes.uv,p=sheet.attributes.position;for(let i=0;i<uv.count;i++)uv.setY(i,.5-p.getZ(i))}
  const launch=(g:T.BufferGeometry,way:Way,long:number,wide:number,wake:number,roll:number)=>{
    const o=new T.Group();o.add(new T.Mesh(keep(g),paint));
    const w=new T.Mesh(sheet,foam);w.scale.set(wide,1,wake);w.position.set(0,.34,-wake/2-long*.30);w.renderOrder=852;o.add(w);
    fleet.add(o);ships.push({mesh:o,way,size:long,roll});
  };
  launch(containerShip(),{x:250,z:2720,rx:2900,rz:150,speed:6.4,start:.02},176,92,420,.12);
  launch(containerShip(),{x:-300,z:3350,rx:3300,rz:180,speed:-5.6,start:2.6},176,92,420,.12);
  launch(cruiseShip(),{x:420,z:2290,rx:1900,rz:110,speed:4.6,start:4.9},150,80,340,.14);
  launch(ferry(),{x:-160,z:2040,rx:760,rz:96,speed:6.8,start:4.1},64,40,190,.35);
  for(let k=0;k<7;k++)launch(trawler(),{x:-900+k*330,z:1900+k%3*120,rx:70+k*22,rz:38+k*9,speed:(k%2?1:-1)*(2.1+k*.25),start:k*1.3},15,9,42,1.1);
  for(let k=0;k<11;k++)launch(yacht(["#d8423a","#2b6cb0","#e7a92f","#2f8f6b"][k%4]),{x:-700+k*235,z:1895+k*67%290,rx:120+k*17%90,rz:30+k*31%40,speed:(k%2?-1:1)*(2.6+k%4*.5),start:k*2.1},12.5,6,20,1.5);
  for(let k=0;k<4;k++)launch(speedboat(["#d8423a","#1f6fb5","#1d8a6a","#e39a22"][k]),{x:60+k*320,z:1990+k*36,rx:210+k*36,rz:88+k*20,speed:(k%2?-1:1)*(15+k*2),start:k*1.7},8.2,8,52,.8);

  // ---- Aircraft ----
  const planes:{mesh:T.Group;from:T.Vector3;way:T.Vector3;span:number;speed:number;start:number;strobe:T.Mesh;beacon:T.Mesh;trail:T.Mesh|null}[]=[];
  const lamp=keep(new T.BoxGeometry(1,1,1)),glow=(color:string)=>keep(new T.MeshBasicMaterial({color,toneMapped:false,fog:false})),white=glow("#ffffff"),red=glow("#ff2a1e"),green=glow("#35ff7a");
  const vapour=keep(new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{dim:{value:1}},vertexShader:"varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader:"varying vec2 v;uniform float dim;void main(){float t=v.y,x=abs(v.x-.5)*2.,two=exp(-pow((x-.5*(1.-t*.7))/(.14+.5*t),2.));gl_FragColor=vec4(vec3(.96,.97,1.)*dim,two*.52*smoothstep(0.,.02,t)*pow(1.-t,1.25));}"}));
  const fly=(g:T.BufferGeometry,from:[number,number,number],to:[number,number,number],speed:number,start:number,high:boolean)=>{
    const o=new T.Group(),a=new T.Vector3(...from),way=new T.Vector3(...to).sub(a),span=way.length();way.normalize();o.add(new T.Mesh(keep(g),paint));
    o.scale.setScalar(high?1.25:1);o.rotation.order="YXZ";o.rotation.y=atan2(way.x,way.z);o.rotation.x=-Math.asin(way.y);
    const light=(m:T.Material,x:number,y:number,z:number)=>{const q=new T.Mesh(lamp,m);q.position.set(x,y,z);q.scale.setScalar(.8);o.add(q);return q};
    const strobe=light(white,0,-3,-2),beacon=light(red,0,9.9,-25.8);light(red,25.6,2,-9);light(green,-25.6,2,-9);
    let trail:T.Mesh|null=null;if(high){trail=new T.Mesh(sheet,vapour);trail.scale.set(22,1,1500);trail.position.set(0,0,-780);trail.renderOrder=902;o.add(trail)}
    o.traverse(q=>{q.frustumCulled=false});fleet.add(o);planes.push({mesh:o,from:a,way,span,speed,start,strobe,beacon,trail});
  };
  // High traffic with trails, and two that come in low over the bay and the city.
  fly(airliner("#c8272d","#dfe3e6"),[-5200,1350,-2600],[5600,1420,1900],118,1500,true);
  fly(airliner("#1d4f9c","#1d4f9c"),[5200,1180,2600],[-5200,1250,-900],112,5200,true);
  fly(airliner("#1b8a6b","#e9ebec"),[-3600,360,2700],[3900,235,300],74,1900,false);
  fly(airliner("#e08a1e","#2b3a46"),[3600,250,1900],[-4000,640,1500],82,4700,false);
  return {
    ships,planes,
    /** `sea` is false while hills hide the bay. */
    update(camera:T.Camera,sea:boolean,day:boolean){
      const now=time.value,eye=camera.position;foam.uniforms.bright.value=day?1:.25;vapour.uniforms.dim.value=day?1:.12;
      for(const s of ships){
        const w=s.way,u=w.start+now*w.speed/((w.rx+w.rz)/2),x=w.x+w.rx*cos(u),z=w.z+w.rz*sin(u),away=hypot(x-eye.x,z-eye.z);
        s.mesh.visible=sea&&away<(s.size>50?6500:s.size>11?2100:1300);if(!s.mesh.visible)continue;
        const k=Math.sign(w.speed),heading=atan2(-w.rx*sin(u)*k,w.rz*cos(u)*k);
        s.mesh.position.set(x,(.22*sin(now*.9+x*.05)+.12*sin(now*1.7+z*.07))*min(1,s.roll),z);
        s.mesh.rotation.set(.030*s.roll*sin(now*1.05+x*.03),heading,.045*s.roll*sin(now*.8+z*.04)+(s.size===12.5?.13:0),"YXZ");
      }
      for(const p of planes){
        const d=(now*p.speed+p.start)%(p.span+2600);p.mesh.visible=d<p.span;if(!p.mesh.visible)continue;
        p.mesh.position.copy(p.from).addScaledVector(p.way,d);p.mesh.rotation.z=.018*sin(now*.3+p.start);
        p.strobe.visible=(now*1.1+p.start)%1<.07;p.beacon.visible=(now*.8+p.start)%1<.5;if(p.trail)p.trail.visible=d>400;
      }
    },
  };
}
