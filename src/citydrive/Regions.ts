import * as T from "three";
import {Cells,handOver,Merge} from "./OpenWorldBuild";
import {berlin,cityBlocks,elevated,parkingLots,pavement,railColumns,regionProps,signHill,signLetters,terrainAt,tvTower,type PropKind} from "./OpenWorldMap";
import {noiseGlsl} from "./Townscape";

type Keep=<X extends {dispose():void}>(x:X)=>X;
type Shader=Parameters<T.Material["onBeforeCompile"]>[0];
const {abs,atan2,cos,floor,hypot,max,min,PI,sin}=Math;
const hash=(a:number,b=0)=>{const v=sin(a*127.1+b*311.7)*43758.5453;return v-floor(v)};
/** A round thing made of crossed boxes, which reads as a drum and costs a handful of triangles. */
const drum=(m:Merge,x:number,y:number,z:number,r:number,h:number,c:string,n=6)=>{const w=2*r*Math.tan(PI/(2*n));for(let k=0;k<n;k++)m.box(x,y,z,r*2*cos(PI/(2*n)),h,w,c,k*PI/n)};
/** A bar between two points. */
const bar=(m:Merge,a:readonly number[],b:readonly number[],w:number,c:string)=>{
  const d=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],l=hypot(d[0],d[1],d[2])||1,f=[d[0]/l,d[1]/l,d[2]/l],s=abs(f[1])>.95?[1,0,0]:[f[2],0,-f[0]],sl=hypot(s[0],s[1],s[2]),u=s.map(v=>v/sl*w/2),v=[f[1]*u[2]-f[2]*u[1],f[2]*u[0]-f[0]*u[2],f[0]*u[1]-f[1]*u[0]];
  const p=(o:readonly number[],i:number,j:number)=>[o[0]+u[0]*i+v[0]*j,o[1]+u[1]*i+v[1]*j,o[2]+u[2]*i+v[2]*j];
  for(const [i,j,k,q] of [[-1,-1,1,-1],[1,-1,1,1],[1,1,-1,1],[-1,1,-1,-1]])m.quad(p(a,i,j),p(a,k,q),p(b,k,q),p(b,i,j),c);
};
/** One model of each kind, standing at the origin and looking along z. */
const kit:Record<PropKind,(m:Merge)=>void>={
  pumpjack(m){m.box(0,0,0,2.2,.35,7,"#8b8578");for(const s of [-1,1]){bar(m,[s*.9,.3,-1.5],[s*.15,4.4,0],.22,"#5d2f22");bar(m,[s*.9,.3,1.5],[s*.15,4.4,0],.22,"#5d2f22")}bar(m,[0,4.1,-3.1],[0,4.9,3.0],.42,"#a8441f");m.box(0,3.6,3.2,.5,1.9,.7,"#a8441f");m.box(0,0,3.3,.16,3.8,.16,"#3c3c3a");drum(m,0,0,3.3,.45,.7,"#55524c",4);m.box(0,.35,-2.6,1.5,1.5,1.4,"#3e4a45");for(const s of [-1,1]){bar(m,[s*.75,1.2,-2.7],[s*.55,4.1,-2.8],.13,"#4b4843");m.box(s*.8,.6,-2.6,.25,1.4,1.5,"#2e302f")}m.box(1.9,0,0,.08,1.1,7.2,"#b9a23a");m.box(-1.9,0,0,.08,1.1,7.2,"#b9a23a")},
  cactus(m){drum(m,0,0,0,.26,3.4,"#4d6b3a",3);drum(m,0,3.3,0,.2,.25,"#6f8f4b",3);for(const s of [-1,1]){m.box(s*.5,1.3+.3*s,0,.8,.3,.3,"#4d6b3a");drum(m,s*.82,1.3+.3*s,0,.17,1.3,"#527340",3)}},
  turbine(m){drum(m,0,-1,0,2.4,1.4,"#a9a69c",5);for(let k=0;k<9;k++)drum(m,0,k*7.4,0,1.55-.095*k,7.5,k%2?"#e4e6e4":"#eaecea",5);m.box(0,66.4,.6,2.4,2.5,6.4,"#e9ebe9");m.box(0,1,1.62,.95,2.1,.1,"#565c60");m.box(0,69,-1.6,.12,1.2,.12,"#b6322a")},
  solar(m){for(const s of [-1,1])m.box(s*1.3,0,0,.1,1.5,.1,"#85898a");const a:[number,number,number][]=[[-1.95,.75,1],[1.95,.75,1],[1.95,1.95,-1],[-1.95,1.95,-1]];m.quad(a[0],a[1],a[2],a[3],"#18253f");m.quad([a[1][0],a[1][1]-.06,a[1][2]],[a[0][0],a[0][1]-.06,a[0][2]],[a[3][0],a[3][1]-.06,a[3][2]],[a[2][0],a[2][1]-.06,a[2][2]],"#8c9092");for(let i=-2;i<=2;i++)bar(m,[i*.97,.78,1],[i*.97,1.98,-1],.035,"#a8b0b6");for(const t of [0,.5,1])bar(m,[-1.95,.78+t*1.2,1-2*t],[1.95,.78+t*1.2,1-2*t],.035,"#a8b0b6")},
  oiltank(m){drum(m,0,0,0,5.2,.3,"#8b857a",8);drum(m,0,.3,0,4.9,6.4,"#d4d2c8",8);for(const y of [2.2,4.4])drum(m,0,y,0,4.96,.1,"#9b978b",8);drum(m,0,6.7,0,4.9,.25,"#b9b5a8",8);drum(m,0,6.95,0,2.6,.3,"#c9c6bb",8);for(let k=0;k<17;k++){const a=k*.13,y=.3+k*.4;m.box(cos(a)*5.3,y,sin(a)*5.3,.9,.06,.4,"#6e4a2c",-a)}drum(m,0,7,0,4.9,.9,"#7c8184",0)},
  barn(m){m.box(0,0,0,13,4.2,9,"#7c2f25");for(const s of [-1,1]){const y0=4.2,y1=6.6,y2=8.1;m.quad([-6.9,y0-.1,s*4.9],[6.9,y0-.1,s*4.9],[6.9,y1,s*3.1],[-6.9,y1,s*3.1],s>0?"#6a6e71":"#60646a");m.quad([-6.9,y1,s*3.1],[6.9,y1,s*3.1],[6.9,y2,0],[-6.9,y2,0],s>0?"#73777a":"#686c70");if(s<0){m.quad([6.9,y0-.1,-4.9],[-6.9,y0-.1,-4.9],[-6.9,y1,-3.1],[6.9,y1,-3.1],"#60646a");m.quad([6.9,y1,-3.1],[-6.9,y1,-3.1],[-6.9,y2,0],[6.9,y2,0],"#686c70")}}
    for(const e of [-1,1]){const x=e*6.5;for(const o of [0,.02])m.quad([x+e*o,4.2,e*4.5],[x+e*o,4.2,-e*4.5],[x+e*o,6.5,-e*3],[x+e*o,6.5,e*3],"#84352a"),m.quad([x+e*o,6.5,e*3],[x+e*o,6.5,-e*3],[x+e*o,8,-e*.05],[x+e*o,8,e*.05],"#84352a")}
    m.box(0,0,4.53,4.2,3.6,.08,"#8e3a2e");for(const s of [-1,0,1])m.box(s*2.1,0,4.58,.2,3.6,.06,"#e6e1d4");bar(m,[-2.1,.1,4.62],[0,3.5,4.62],.16,"#e6e1d4");bar(m,[2.1,.1,4.62],[0,3.5,4.62],.16,"#e6e1d4");m.box(0,3.6,4.58,4.5,.2,.08,"#e6e1d4");for(const x of [-5,5])for(const z of [-1,1]){m.box(x,1.6,z*4.53,1.1,1.1,.06,"#e6e1d4");m.box(x,1.7,z*4.56,.85,.85,.05,"#2d3538")}},
  haybale(m){drum(m,0,0,0,.72,1.3,"#b79a4c",6);drum(m,0,1.3,0,.66,.03,"#cdb267",6)},
  greenhouse(m){m.box(0,0,0,6,.35,16,"#a9a79c");for(let k=-4;k<=4;k++){const z=k*2;for(const s of [-1,1]){m.box(s*2.95,.3,z,.08,2,.08,"#dfe4e3");bar(m,[s*2.95,2.3,z],[0,3.7,z],.08,"#dfe4e3")}}for(const s of [-1,1]){m.quad([s*2.9,.35,-s*8],[s*2.9,.35,s*8],[s*2.9,2.3,s*8],[s*2.9,2.3,-s*8],"#b9cdc8");m.quad([s*2.9,2.3,-s*8],[s*2.9,2.3,s*8],[0,3.68,s*8],[0,3.68,-s*8],"#c6d8d4")}for(let k=0;k<5;k++)m.box(-1.9+k*.95,.35,0,.55,.7,14,"#3f6a33");for(const e of [-1,1]){m.box(0,.35,e*7.98,5.8,1.95,.05,"#b3c8c3");m.box(0,.35,e*8.02,1.2,2,.05,"#dfe4e3")}},
  watertower(m){for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]]){bar(m,[i*2.3,0,j*2.3],[i*1.5,13,j*1.5],.26,"#7f8587");m.box(i*2.3,-.4,j*2.3,.8,.7,.8,"#9d9a90")}for(const y of [4.3,8.6]){const r=2.3-.8*y/13;for(const s of [-1,1]){bar(m,[-r,y,s*r],[r,y,s*r],.12,"#7f8587");bar(m,[s*r,y,-r],[s*r,y,r],.12,"#7f8587")}}for(const s of [-1,1]){bar(m,[-2.3,0,s*2.3],[2.04,4.3,s*2.04],.07,"#8d9395");bar(m,[s*2.04,4.3,-2.04],[s*1.77,8.6,1.77],.07,"#8d9395")}drum(m,0,0,0,.28,13.4,"#9aa0a1",3);drum(m,0,12.9,0,3.35,.16,"#6d7375",8);drum(m,0,13,0,2.9,4.4,"#dfe2df",8);drum(m,0,14.6,0,2.94,1,"#b23b2c",8);for(let k=0;k<4;k++)drum(m,0,17.4+k*.34,0,2.9-.72*k,.36,"#c4c9c7",8);m.box(3.3,13,0,.05,1,.9,"#6d7375")},
  silo(m){drum(m,0,0,0,2.2,.4,"#9a968b",6);drum(m,0,.4,0,2.05,9.2,"#c9cdcc",7);for(let k=1;k<7;k++)drum(m,0,.4+k*1.3,0,2.09,.07,"#9ba1a1",7);for(let k=0;k<4;k++)drum(m,0,9.6+k*.36,0,2.0-.5*k,.38,"#b3b9b9",7);m.box(0,.4,2.1,.5,9.4,.08,"#7d8384")},
  cabin(m){const log=["#5e3f28","#694830"];for(let k=0;k<9;k++){const y=.3+k*.3;m.box(0,y,3.1,8,.29,.28,log[k%2]);m.box(0,y,-3.1,8,.29,.28,log[k%2]);m.box(3.8,y,0,.28,.29,6.6,log[(k+1)%2]);m.box(-3.8,y,0,.28,.29,6.6,log[(k+1)%2])}m.box(0,-.6,0,8.4,1,6.8,"#8a8880");m.box(0,.3,0,7.4,2.7,6,"#3a281b");for(const s of [-1,1]){m.quad([-4.7,2.7,s*4.1],[4.7,2.7,s*4.1],[4.7,5.3,0],[-4.7,5.3,0],"#e6ebf0");m.quad([4.7,2.5,s*4.1],[-4.7,2.5,s*4.1],[-4.7,5.1,0],[4.7,5.1,0],"#4a3323");m.quad([4.7,2.7,s*4.1],[-4.7,2.7,s*4.1],[-4.7,5.3,0],[4.7,5.3,0],"#e6ebf0")}for(const e of [-1,1])m.quad([e*3.9,3,e*3.1],[e*3.9,3,-e*3.1],[e*3.9,5,-e*.1],[e*3.9,5,e*.1],"#5e3f28"),m.quad([e*3.9,3,-e*3.1],[e*3.9,3,e*3.1],[e*3.9,5,e*.1],[e*3.9,5,-e*.1],"#5e3f28");m.box(-2.4,3.4,1,1,2.9,1,"#7f7a72");m.box(-2.4,6.3,1,1.2,.2,1.2,"#e6ebf0");m.box(.3,.3,3.28,1.1,2.1,.08,"#3b2717");for(const x of [-2.1,2.3]){m.box(x,1.2,3.28,1.3,1,.08,"#e8d9a8");m.box(x,1.2,3.32,.07,1,.05,"#3b2717");m.box(x,1.66,3.32,1.3,.07,.05,"#3b2717")}for(let k=0;k<5;k++)for(let q=0;q<5-k;q++)m.box(4.5,.1+k*.25,-1.2+q*.5+k*.25,.9,.24,.44,k%2?"#7a5738":"#8a6645")},
  lift(m){drum(m,0,-1,0,.5,1.4,"#a8a59c",4);drum(m,0,0,0,.26,9.4,"#55656d",4);m.box(0,9.2,0,5.4,.3,.3,"#55656d");for(const s of [-1,1]){m.box(s*2.5,9.0,0,.22,.3,1.7,"#33393c");for(const z of [-.6,0,.6])m.box(s*2.5,9.3,z,.1,.22,.22,"#c8b53c")}m.box(.3,1,0,.06,7,.35,"#8d9395")},
  snowfence(m){for(let k=-3;k<=3;k++)bar(m,[k*1.15,0,0],[k*1.15,1.9,-.35],.1,"#6a4a30");for(let q=0;q<4;q++)bar(m,[-3.6,.45+q*.42,-.08*(q+1)],[3.6,.45+q*.42,-.08*(q+1)],.17,"#7c5a3c");m.box(0,0,-1.1,7.4,.7,1.5,"#e8edf2")},
  container(m){const c="#ffffff";m.box(0,.1,0,2.44,2.55,6.06,c);for(let k=-9;k<=9;k++)for(const s of [-1,1])m.box(s*1.225,.25,k*.31,.05,2.2,.13,"#dddddd");for(const s of [-1,1])for(const e of [-1,1])m.box(s*1.19,0,e*3,.14,2.72,.14,"#cfcfcf");for(const x of [-.75,-.3,.3,.75])m.box(x,.2,3.06,.05,2.35,.05,"#e8e8e8")},
  umbrella(m){drum(m,0,0,0,.035,2.1,"#dedad0",2);for(let k=0;k<8;k++){const a=k*PI/4,b=a+PI/4;m.quad([cos(a)*1.35,1.72,sin(a)*1.35],[0,2.22,0],[0,2.22,0],[cos(b)*1.35,1.72,sin(b)*1.35],k%2?"#ffffff":"#f0ede6");m.quad([cos(b)*1.35,1.72,sin(b)*1.35],[0,2.18,0],[0,2.18,0],[cos(a)*1.35,1.72,sin(a)*1.35],"#d6d2c8")}for(const s of [-1,1]){m.box(s*1.1,.22,.5,.62,.09,1.8,"#e9e6dd");m.box(s*1.1,.28,-.5,.62,.5,.08,"#e9e6dd",0,0);m.box(s*1.1,0,1.1,.5,.24,.06,"#b6b2a6");m.box(s*1.1,0,-.2,.5,.24,.06,"#b6b2a6")}},
  vines(m){for(let k=-3;k<=3;k++)m.box(0,0,k*2.6,.09,1.75,.09,"#7b6248");for(const y of [.9,1.3,1.65])m.box(0,y,0,.02,.02,16,"#8d9193");for(let k=-10;k<=10;k++)m.bush(0,.45,k*.78,.62,1.25+.15*(k&1),.95,k%3?"#4c6f2f":"#5b7f37",0,k%4===0?"#4a2450":"",k+12)},
  tractor(m){const green="#2f6b38";m.box(0,.75,.75,.85,.75,2,green);m.box(0,1.5,.8,.8,.08,1.9,"#3a7b44");m.box(0,.6,-.75,1.1,.55,1.2,green);for(const s of [-1,1]){drum2(m,s*.88,.85,-.85,.85,.42);drum2(m,s*.72,.48,1.25,.48,.26);m.box(s*.88,1.72,-.85,.5,.07,1.5,green)}for(const [x,z] of [[-.6,-.25],[.6,-.25],[-.6,-1.35],[.6,-1.35]])m.box(x,1.1,z,.06,1.55,.06,"#23282a");m.box(0,2.62,-.8,1.5,.1,1.5,"#e9e6da");m.box(0,1.15,-1,.5,.5,.5,"#22262a");m.box(.3,1.55,1.1,.08,.95,.08,"#3b3f41");m.box(0,.85,1.78,.7,.5,.06,"#d9c24a")},
  tent(m){for(const s of [-1,1]){m.quad([s*1.3,0,-s*1.5],[s*1.3,0,s*1.5],[0,1.55,s*1.2],[0,1.55,-s*1.2],"#ffffff");m.quad([-1.3*s,0,s*1.5],[1.3*s,0,s*1.5],[0,1.55,s*1.2],[0,1.55,s*1.2],"#e4e4e4")}m.box(1.9,0,1.9,.5,.4,.5,"#6e5a44");for(let k=0;k<7;k++){const a=k*.9;m.box(2.6+cos(a)*.55,0,2.8+sin(a)*.55,.28,.2,.24,"#8b8880",a)}for(const a of [0,1.05,2.1])m.box(2.6,.04,2.8,.95,.14,.14,"#3c2a1e",a)},
  picnic(m){m.box(0,.74,0,1.9,.07,.8,"#86643f");for(const s of [-1,1]){m.box(0,.44,s*.78,1.9,.06,.3,"#7a5936");bar(m,[s*.7,0,.75],[s*.7,.76,.15],.08,"#6b4c2d");bar(m,[s*.7,0,-.75],[s*.7,.76,-.15],.08,"#6b4c2d");m.box(s*.7,.4,0,.08,.08,1.6,"#6b4c2d")}m.box(1.9,0,.9,.5,.85,.5,"#4b6a4d")},
  rocks(m){for(let k=0;k<5;k++)m.box((hash(k,3)-.5)*1.8,-.3,(hash(k,5)-.5)*1.5,.7+hash(k,7),.6+.9*hash(k,9),.6+hash(k,11)*.8,k%2?"#9a8a78":"#8b7c6c",hash(k,13)*3,(hash(k,15)-.5)*.5)},
  parkmeter(m){drum(m,0,0,0,.04,1.2,"#6e7477",2);m.box(0,1.2,0,.2,.32,.16,"#4a5256")},
};
/** An upright wheel: tyre and hub. */
function drum2(m:Merge,x:number,y:number,z:number,r:number,w:number){for(let k=0;k<5;k++){const a=k*PI/5,c=cos(a)*r*.97,s=sin(a)*r*.97,t=r*.33,u=-sin(a)*t,v=cos(a)*t;for(const e of [-1,1]){const p=(i:number,j:number)=>[x+e*w/2,y+s*i+v*j,z+c*i+u*j];if(e>0)m.quad(p(-1,1),p(1,1),p(1,-1),p(-1,-1),"#191a1a");else m.quad(p(-1,-1),p(1,-1),p(1,1),p(-1,1),"#191a1a")}const q=(i:number,e:number)=>[x+e*w/2,y+s*i+v,z+c*i+u],n=(i:number,e:number)=>[x+e*w/2,y+s*i-v,z+c*i-u];for(const i of [-1,1])if(i>0)m.quad(q(i,-1),q(i,1),n(i,1),n(i,-1),"#222323");else m.quad(n(i,-1),n(i,1),q(i,1),q(i,-1),"#222323")}m.box(x,y-r*.35,z,w+.04,r*.7,r*.7,"#c9a83a")}
const tints:Partial<Record<PropKind,readonly string[]>>={container:["#a8442c","#2f5f8d","#4a7a4c","#b9892f","#8a8f92","#7a2f3c"],umbrella:["#d9493a","#2f86b5","#e3b23c","#3f9a78"],tent:["#c8642a","#3f6f9a","#7a8a3a","#b23a4a"],barn:["#ffffff","#d6cfc4","#b8c4c0"]};

/** The strokes of each letter: from, to, in shares of its width and height. */
const strokes:Record<string,[number,number,number,number][]>={
  T:[[0,1,1,1],[.5,0,.5,1]],O:[[.28,0,.72,0],[.72,0,1,.25],[1,.25,1,.75],[1,.75,.72,1],[.72,1,.28,1],[.28,1,0,.75],[0,.75,0,.25],[0,.25,.28,0]],L:[[0,0,0,1],[0,0,1,0]],
  Y:[[0,1,.5,.48],[1,1,.5,.48],[.5,.48,.5,0]],W:[[0,1,.24,0],[.24,0,.5,.72],[.5,.72,.76,0],[.76,0,1,1]],D:[[0,0,0,1],[0,1,.55,1],[.55,1,1,.72],[1,.72,1,.28],[1,.28,.55,0],[.55,0,0,0]],
};
/** Nine white letters, fifteen metres high, on scaffolds down the steep side of the hill. */
export function bigSign(){
  const face=new Merge(),frame=new Merge(),thick=4.3,deep=1.1;
  for(const l of signLetters){
    const w=l.wide-thick,h=l.high-thick,foot=l.y+2.6,turn=l.lean,at=(u:number,v:number)=>{const x=(u-.5)*w,y=v*h+thick/2;return [l.x+x*cos(turn)-y*sin(turn),foot+x*sin(turn)+y*cos(turn)]};
    for(const [a,b,c,d] of strokes[l.letter]){
      const [x0,y0]=at(a,b),[x1,y1]=at(c,d),len=hypot(x1-x0,y1-y0),ux=(x1-x0)/len,uy=(y1-y0)/len,px=-uy*thick/2,py=ux*thick/2,e=thick*.42,A=[x0-ux*e,y0-uy*e],B=[x1+ux*e,y1+uy*e],z=l.z,zf=z+deep/2,zb=z-deep/2;
      const q=(p:number[],s:number,zz:number)=>[p[0]+px*s,p[1]+py*s,zz];face.quad(q(A,-1,zf),q(B,-1,zf),q(B,1,zf),q(A,1,zf),"#f2f0ea");face.quad(q(B,-1,zb),q(A,-1,zb),q(A,1,zb),q(B,1,zb),"#c9c7c0");
      for(const s of [-1,1]){const r=[q(A,s,zb),q(B,s,zb),q(B,s,zf),q(A,s,zf)];if(s>0)face.quad(r[3],r[2],r[1],r[0],"#dedcd5");else face.quad(r[0],r[1],r[2],r[3],"#dedcd5")}
      face.quad(q(A,1,zb),q(A,-1,zb),q(A,-1,zf),q(A,1,zf),"#dedcd5");face.quad(q(B,-1,zb),q(B,1,zb),q(B,1,zf),q(B,-1,zf),"#dedcd5");
    }
    // Steel behind: posts into the slope, stays and cross beams, and the floodlights in front.
    for(let k=0;k<3;k++){const x=l.x+(k-1)*l.wide*.36;bar(frame,[x,l.y-4,l.z-.9],[x,foot+l.high-.6,l.z-.9],.26,"#5d6265");bar(frame,[x,l.y+4,l.z-7.5],[x,foot+l.high*.72,l.z-1],.2,"#5d6265");frame.box(x,l.y-1,l.z-7.5,.9,6,.9,"#8d8a81")}
    for(const v of [.12,.5,.9])frame.box(l.x,foot+v*l.high,l.z-.85,l.wide*.86,.2,.2,"#6a6f72");
    for(const s of [-.28,.28]){const x=l.x+s*l.wide;frame.box(x,l.y-3.4,l.z+6.4,.14,3.6,.14,"#4c5154");frame.box(x,l.y+.1,l.z+6.3,.95,.55,.4,"#3a3f42")}
  }
  return {face:face.geometry(),frame:frame.geometry()};
}
function signMaterial(night:{value:number},time:{value:number}){
  const base=min(...signLetters.map(l=>l.y))+2;const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.62});m.name="Hill letters";
  m.onBeforeCompile=(s:Shader)=>{
    s.uniforms.signNight=night;s.uniforms.signTime=time;s.vertexShader=s.vertexShader.replace("#include <common>","#include <common>\nvarying vec3 signAt,signOut;").replace("#include <begin_vertex>","#include <begin_vertex>\nsignAt=position;signOut=normal;");
    s.fragmentShader=s.fragmentShader.replace("#include <common>","#include <common>\nvarying vec3 signAt,signOut;uniform float signNight,signTime;"+noiseGlsl)
      .replace("#include <color_fragment>",`#include <color_fragment>
        // Corrugated sheet, streaked by the rain.
        float rib=.94+.06*sin(signAt.x*9.);diffuseColor.rgb*=rib*(.86+.16*landNoise(vec2(signAt.x*.9,signAt.y*.12)));`)
      .replace("#include <emissivemap_fragment>",`{
        // Lit from below by floodlights, with a slow sweep of light from the first letter to the last.
        float up=clamp((signAt.y-${base.toFixed(1)})/34.,0.,1.),front=smoothstep(.5,.9,signOut.z);
        float wash=mix(1.15,.42,up)*(.88+.12*landNoise(signAt.xy*.25)),sweep=exp(-pow((signAt.x-${(signHill.x-150).toFixed(1)}-mod(signTime*38.,520.))/9.,2.));
        vec2 bulb=fract(signAt.xy/1.05)-.5;float dots=exp(-dot(bulb,bulb)*34.)*front;
        totalEmissiveRadiance+=signNight*(front*.82+.14)*(vec3(1.,.88,.70)*wash*.62+vec3(1.,.96,.88)*sweep*1.1)+signNight*dots*vec3(1.,.82,.52)*1.7;}`);
  };
  return m;
}

/** Everything in the regions, the yards, the second town and on the hill. */
export function createRegions(world:T.Object3D,keep:Keep,props:T.Material,night:{value:number},time:{value:number}){
  const kinds=[...new Set(regionProps.map(p=>p.kind))],far=new Map<T.Object3D,number>(),m=new T.Matrix4(),q=new T.Quaternion(),up=new T.Vector3(0,1,0),at=new T.Vector3(),size=new T.Vector3(),c=new T.Color();
  const squares=new Map<string,T.InstancedMesh>();
  for(const kind of kinds){
    const merge=new Merge();kit[kind](merge);const g=keep(merge.geometry()),tint=tints[kind];
    // Small things are sorted into squares, so that only those close by are drawn.
    const cells=new Map<string,typeof regionProps>();for(const p of regionProps)if(p.kind===kind){const k=kind==="turbine"?"all":floor(p.x/640)+","+floor(p.z/640),l=cells.get(k);if(l)l.push(p);else cells.set(k,[p])}
    for(const [k,list] of cells){
      const mesh=keep(new T.InstancedMesh(g,props,list.length));list.forEach((p,i)=>{mesh.setMatrixAt(i,m.compose(at.set(p.x,p.y,p.z),q.setFromAxisAngle(up,p.yaw),size.setScalar(p.size)));mesh.setColorAt(i,c.set(tint?tint[floor(p.tone*tint.length)%tint.length]:"#ffffff"))});
      mesh.computeBoundingSphere();mesh.castShadow=kind!=="solar";mesh.receiveShadow=true;mesh.name="Region "+kind;world.add(mesh);squares.set(kind+k,mesh);far.set(mesh,kind==="turbine"?5200:["barn","watertower","silo","oiltank","cabin","lift","greenhouse"].includes(kind)?950:420);
    }
  }
  // Rotors turn in the wind.
  const mills=regionProps.filter(p=>p.kind==="turbine"),blade=new Merge();drum(blade,0,-.8,0,.9,1.6,"#dfe2e0",4);
  for(let k=0;k<3;k++){const a=k*PI*2/3,p=(r:number,w:number)=>[cos(a)*r-sin(a)*w,sin(a)*r+cos(a)*w,.3+.05*w];for(const [r0,r1,w0,w1] of [[.6,6,.6,1.5],[6,16,1.5,1.0],[16,27,1.0,.35]])for(const s of [1,-1]){const v=[p(r0,-w0*.35),p(r1,-w1*.35),p(r1,w1*.65),p(r0,w0*.65)];if(s>0)blade.quad(v[0],v[1],v[2],v[3],"#eceeec");else blade.quad(v[3],v[2],v[1],v[0],"#d3d6d4")}}
  const rotors=keep(new T.InstancedMesh(keep(blade.geometry()),props,max(1,mills.length)));rotors.frustumCulled=false;rotors.count=mills.length;mills.forEach((_,i)=>rotors.setColorAt(i,c.set("#ffffff")));rotors.instanceMatrix.setUsage(T.DynamicDrawUsage);world.add(rotors);
  // The letters.
  const sign=bigSign(),letters=new T.Mesh(keep(sign.face),keep(signMaterial(night,time))),steel=new T.Mesh(keep(sign.frame),props);letters.name="TOLLYWOOD";for(const o of [letters,steel]){o.castShadow=o.receiveShadow=true;world.add(o)}
  // Parking lots: bays, arrows, lamps, a ticket machine and a barrier.
  {const p=new Merge(),y=pavement+.012;for(const l of parkingLots){
    p.box(l.x,y-.02,l.z,l.halfX*2,.022,l.halfZ*2,"#55575a");for(const s of [-1,1]){for(let k=0;k<=l.bays;k++)p.box(l.x-l.halfX+2+k*2.9,y,l.z+s*(l.halfZ-3.1),.11,.008,5.4,"#dcdcd6");for(let k=0;k<l.bays;k++)p.box(l.x-l.halfX+2+(k+.5)*2.9,y,l.z+s*(l.halfZ-.65),1.7,.13,.16,"#a8a69c")}
    for(const s of [-1,0,1]){const x=l.x+s*l.halfX*.62;p.box(x,y,l.z,.16,6.2,.16,"#62686b");p.box(x,y+6.1,l.z,.3,.12,3.4,"#62686b");for(const e of [-1,1])p.box(x,y+6,l.z+e*1.5,.42,.12,.7,"#f3efd8")}
    p.box(l.x-l.halfX+.5,y,l.z+1,.55,1.5,.45,"#2c5f8f");p.box(l.x-l.halfX+.2,y+1,l.z+1,.05,.28,.3,"#dfe8ee");p.box(l.x-l.halfX+.3,y,l.z-1.6,.3,1,.3,"#c8ccca");p.box(l.x-l.halfX+.3,y+.9,l.z+.0,.09,.09,3,"#d9382c");
    for(let k=0;k<4;k++)p.bush(l.x+(k-1.5)*l.halfX*.5,y,l.z-l.halfZ-.8,2.4,.9,1,"#4b6e35",0,"",k)}
  const mesh=new T.Mesh(keep(p.geometry()),props);mesh.receiveShadow=true;world.add(mesh)}
  // ---- The second town ----
  const street=new Cells(170),town=new Merge(),steelwork=new Merge(),glow=new Merge(),rivet="#4d5a4a",y=pavement,ground=pavement-.14;
  // The elevated railway: riveted girders on double columns, with a track on top.
  {const e=elevated,top=e.y;for(const col of railColumns()){steelwork.box(col.x,ground,col.z,.5,top-ground-.9,.5,rivet);steelwork.box(col.x,ground,col.z,.95,.5,.95,"#8d8a80");for(const t of [.3,.6])steelwork.box(col.x,ground+(top-ground)*t,col.z,.62,.1,.62,"#3c473b")}
    for(let z=e.from;z<e.to;z+=6){for(const s of [-1,1]){steelwork.box(e.x+s*7.95,top-.9,z+3,.36,1.1,6.02,rivet);for(let r=0;r<4;r++)steelwork.box(e.x+s*8.16,top-.55,z+.8+r*1.5,.06,.5,.12,"#38432f")}steelwork.box(e.x,top-.75,z+3,15.6,.5,.34,"#465342");bar(steelwork,[e.x-7.8,top-.5,z],[e.x+7.8,top-.5,z+6],.14,"#465342");
      steelwork.box(e.x,top-.2,z+3,4.2,.16,6.02,"#6f685c");for(const s of [-1,1]){steelwork.box(e.x+s*.72,top-.04,z+3,.09,.15,6.02,"#8a6a52");steelwork.box(e.x+s*2.5,top+.75,z+3,.05,.05,6.02,"#5b6658");steelwork.box(e.x+s*2.5,top-.05,z,.06,.9,.06,"#5b6658")}for(let t=0;t<8;t++)steelwork.box(e.x,top-.06,z+t*.75,2.4,.1,.24,"#4b4338")}
  }
  // Two thick pipes along the right-hand pavement of the avenue, rising over every driveway.
  {const z=berlin.zs[berlin.wideZ]+12.9,tone="#b8708a";for(const o of [0,.62]){let up=1;for(let x=berlin.xs[0]+18;x<berlin.xs[4]-18;x+=6){const k=floor((x-berlin.xs[0])/6),cross=berlin.xs.some(v=>abs(v-x-3)<14),high=cross||k%13===6?4.9:1.05;if(high!==up){bar(steelwork,[x,y+up,z+o],[x,y+high,z+o],.42,tone);up=high}bar(steelwork,[x-.2,y+up,z+o],[x+6.2,y+up,z+o],.42,tone);if(!o&&!cross){steelwork.box(x+1,y,z+.3,.16,up,.16,"#70757a");steelwork.box(x+1,y+up-.36,z+.3,.2,.12,1.3,"#70757a")}}}}
  // Advertising columns, underground entrances, shelters, boxes, bins and bicycles.
  const walk=(x:number,z:number,yaw:number,pick:number,seed:number)=>{
    const town=street.at(x,z),s=sin(yaw),k=cos(yaw),put=(a:number,h:number,o:number,w:number,t:number,d:number,tone:string,turn=0)=>town.box(x+a*k+o*s,y+h,z-a*s+o*k,w,t,d,tone,yaw+turn);
    if(pick<.16){drum(town,x,y,z,.72,.35,"#3d4a3e",5);drum(town,x,y+.35,z,.66,2.5,["#d9c9a0","#c7d2cf","#d7b7a0"][floor(seed*3)],6);for(let q=0;q<5;q++){const a=q*1.256+seed*3;town.box(x+cos(a)*.66,y+.7+.3*(q%2),z+sin(a)*.66,.04,1.5,.7,["#b2392c","#2f5d8a","#e2b93c","#3b7a56","#232a33"][q],-a)}drum(town,x,y+2.85,z,.82,.16,"#3d4a3e",6);drum(town,x,y+3,z,.5,.28,"#4b5a4c",6)}
    else if(pick<.30){for(const a of [-1.25,1.25])put(a,0,0,.1,1.05,4.6,"#4a5560");put(0,0,-2.3,2.5,1.05,.1,"#4a5560");for(let q=0;q<8;q++)put(0,-.02-.0*q,-1.8+q*.52,2.3,.025+.0*q,.44,q%2?"#2c2e30":"#1e2022");put(1.25,1,2.3,.12,2.1,.12,"#4a5560");const g=[x+1.25*k+2.3*s,z-1.25*s+2.3*k];glow.box(g[0],y+2.7,g[1],.95,.95,.16,"#1d5fc4",yaw);glow.box(g[0]-.24*k,y+2.9,g[1]+.24*s,.13,.55,.2,"#ffffff",yaw);glow.box(g[0]+.24*k,y+2.9,g[1]-.24*s,.13,.55,.2,"#ffffff",yaw);glow.box(g[0],y+2.86,g[1],.6,.13,.2,"#ffffff",yaw)}
    else if(pick<.48){for(const a of [-1.9,1.9])put(a,0,-.6,.09,2.5,.09,"#3c4347");put(0,2.5,-.1,4.3,.1,1.7,"#3c4347");put(0,.35,-.68,4,1.9,.03,"#9fb4ba");put(-2,.35,-.1,.03,1.9,1.2,"#9fb4ba");put(0,.45,-.35,2.6,.07,.4,"#7a5a3c");put(1.95,.3,.1,.1,1.9,1.1,"#d9d5c8");put(2.8,0,.5,.07,2.7,.07,"#3c4347");drum(town,x+2.8*k+.5*s,y+2.5,z-2.8*s+.5*k,.28,.06,"#e2c43c",4)}
    else if(pick<.62){put(0,0,0,1.3,1.35,.42,"#8c948f");put(.0,.1,.22,.03,1.15,.02,"#6b736f");put(.35,.4,.222,.5,.4,.015,["#c9573a","#4a7fae","#dac14a"][floor(seed*3)])}
    else if(pick<.78){for(const a of [-.45,.45])put(a,0,0,.5,1,.46,a>0?"#c8502c":"#4d5558");put(1.4,0,0,.12,.95,.12,"#3c4347")}
    else for(let q=0;q<4;q++){const a=q*.72-1.1,t=["#b33a30","#2d5f92","#26292b","#3d7a50"][floor(hash(seed*99,q)*4)];put(a,0,0,.05,.8,.7,"#6b7174");for(const o of [-.5,.5]){for(const r of [0,PI/3,2*PI/3]){const d=.33;bar(town,[x+a*k+.14*k+(o+cos(r)*d)*s,y+.34+sin(r)*d,z-(a+.14)*s+(o+cos(r)*d)*k],[x+a*k+.14*k+(o-cos(r)*d)*s,y+.34-sin(r)*d,z-(a+.14)*s+(o-cos(r)*d)*k],.035,"#1f2122")}}const f=(o:number,h:number)=>[x+(a+.14)*k+o*s,y+h,z-(a+.14)*s+o*k];bar(town,f(-.5,.34),f(-.15,.82),.04,t);bar(town,f(-.15,.82),f(.38,.84),.04,t);bar(town,f(-.1,.32),f(.38,.8),.04,t);bar(town,f(.38,.95),f(.5,.34),.04,t);bar(town,f(-.18,.9),f(-.08,.32),.04,t);put(a+.14,.9,-.18,.14,.06,.26,"#26221e");put(a+.14,.98,.38,.46,.04,.04,"#26292b")}
  };
  cityBlocks.forEach((b,n)=>{if(b.town!=="berlin"||b.park)return;
    for(const [x0,z0,x1,z1,yaw] of [[b.west,b.north,b.east,b.north,PI],[b.east,b.south,b.west,b.south,0],[b.west,b.south,b.west,b.north,-PI/2],[b.east,b.north,b.east,b.south,PI/2]]){
      const run=hypot(x1-x0,z1-z0),ax=(x1-x0)/run,az=(z1-z0)/run,ox=-sin(yaw),oz=-cos(yaw);
      for(let s=16,k=0;s<run-14;s+=17,k++){const a=hash(n*41+k,yaw*3);if(a<.30)continue;walk(x0+ax*s+ox*1.55,z0+az*s+oz*1.55,yaw,hash(n*13+k,yaw+5),hash(n*7+k,yaw+9))}
      // Bollards at the corners.
      for(const e of [4.4,5.8,7.2])for(const t of [e,run-e])street.at(x0+ax*t,z0+az*t).box(x0+ax*t+ox*.45,y,z0+az*t+oz*.45,.15,.92,.15,"#4a4f52");
    }
  });
  // Gantries with signals over the avenue, and cables slung across the street.
  for(const x of berlin.xs.slice(1,4)){const z=berlin.zs[berlin.wideZ];for(const s of [-1,1]){const gx=x+s*12.5;for(const e of [-1,1])steelwork.box(gx,y,z+e*11.7,.24,6.6,.24,"#3f464a");steelwork.box(gx,y+6.3,z,.2,.26,23.6,"#3f464a");for(const o of [-7,-3,3,7]){steelwork.box(gx+s*.12,y+5,z+o,.34,1.15,.42,"#1d2022");glow.box(gx+s*.30,y+5.12,z+o,.06,.26,.26,"#2fe07a");steelwork.box(gx+s*.30,y+5.47,z+o,.05,.24,.24,"#3a2f16");steelwork.box(gx+s*.30,y+5.8,z+o,.05,.24,.24,"#3a1512")}}}
  for(let x=berlin.xs[0]+40;x<berlin.xs[4];x+=34){const z=berlin.zs[berlin.wideZ];for(let k=0;k<8;k++){const a=k/8,b=(k+1)/8,h=(t:number)=>y+10.6-1.5*sin(PI*t);bar(steelwork,[x,h(a),z-15+30*a],[x,h(b),z-15+30*b],.03,"#191b1c")}}
  // The television tower: a tapered shaft, a ball of steel and glass, and a striped mast.
  {const g=terrainAt(tvTower.x,tvTower.z),rings:[number,number,string][]=[[-14,8.6,"#a3a097"],[0,8.2,"#b6b3aa"],[22,5.6,"#bcb9b0"],[70,4.3,"#bfbcb3"],[130,3.4,"#c2bfb6"],[146,3.1,"#c2bfb6"]];
    const ring=(y0:number,r0:number,y1:number,r1:number,tone:(k:number)=>string,into:Merge,n=20)=>{for(let k=0;k<n;k++){const a=k/n*2*PI,b=(k+1)/n*2*PI,p=(r:number,h:number,t:number)=>[tvTower.x+cos(t)*r,g+h,tvTower.z+sin(t)*r];into.quad(p(r0,y0,b),p(r0,y0,a),p(r1,y1,a),p(r1,y1,b),tone(k))}};
    for(let i=0;i<rings.length-1;i++)ring(rings[i][0],rings[i][1],rings[i+1][0],rings[i+1][1],k=>k%2?rings[i][2]:"#b2afa6",town);
    for(let i=0;i<14;i++){const a=-PI/2+i/14*PI,b=a+PI/14,R=14.5;ring(154+sin(a)*R*.92,max(.1,cos(a)*R),154+sin(b)*R*.92,max(.1,cos(b)*R),k=>(k+i)%2?"#aeb7bd":"#8f9aa2",town,24)}
    for(const h of [150,157])ring(h,15.0,h+1.5,15.0,()=>"#ffe2a8",glow,24);for(let i=0;i<9;i++)ring(167+i*5,2.0-.19*i,172+i*5,1.81-.19*i,()=>i%2?"#e8e6df":"#c23a2c",town,8);ring(212,.5,213.2,.5,()=>"#ff2a1c",glow,8)}
  for(const [g,mat] of [[town.geometry(),props],[steelwork.geometry(),props]] as const){const mesh=new T.Mesh(keep(g),mat);mesh.castShadow=mesh.receiveShadow=true;world.add(mesh)}
  // Columns, shelters and bicycles are left out once they are too small to make out.
  const furniture=street.geometries().map(g=>{const mesh=new T.Mesh(keep(handOver(g)),props);mesh.castShadow=mesh.receiveShadow=true;world.add(mesh);return mesh});
  const beacon={value:1},lit=keep(new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}));
  lit.onBeforeCompile=(s:Shader)=>{s.uniforms.lampNight=night;s.uniforms.lampBlink=beacon;s.vertexShader=s.vertexShader.replace("#include <common>","#include <common>\nvarying float lampUp;").replace("#include <begin_vertex>","#include <begin_vertex>\nlampUp=position.y;");s.fragmentShader=s.fragmentShader.replace("#include <common>","#include <common>\nuniform float lampNight,lampBlink;varying float lampUp;").replace("#include <color_fragment>","#include <color_fragment>\ndiffuseColor.rgb*=mix(.55,1.9,lampNight)*(lampUp>220.?mix(.25,3.4,lampBlink):1.);")};
  const glowing=new T.Mesh(keep(glow.geometry()),lit);glowing.name="Town lights";world.add(glowing);
  // The yellow train, four cars long, with warm windows.
  const cars=new Merge(),panes=new Merge();for(let k=0;k<4;k++){const z=(k-1.5)*14.2;cars.box(0,.35,z,2.5,.75,13.6,"#2c2e30");cars.box(0,1,z,2.66,1.0,13.7,"#d3a51c");cars.box(0,2.95,z,2.66,.45,13.7,"#d3a51c");cars.box(0,3.4,z,2.3,.25,13.2,"#8f9290");for(let d=-3;d<=3;d++)for(const s of [-1,1]){cars.box(s*1.3,1.9,z+d*1.96,.08,1.1,.34,"#d3a51c");panes.box(s*1.28,2.0,z+d*1.96+.98,.03,.95,1.55,"#ffdfa2")}for(const e of [-1,1]){cars.box(0,1.95,z+e*6.8,2.6,1.05,.06,"#26292b");for(const s of [-1,1])cars.box(s*.8,0,z+e*4.4,.14,.8,1.9,"#1e2021")}}
  for(const e of [-1,1])for(const s of [-.8,.8])panes.box(s,1.15,e*28.3,.3,.24,.05,e>0?"#fff3d6":"#ff3a24");
  const train=new T.Group();train.name="Elevated train";train.add(Object.assign(new T.Mesh(keep(cars.geometry()),props),{castShadow:true}),new T.Mesh(keep(panes.geometry()),lit));train.position.set(elevated.x,elevated.y+.02,elevated.from);world.add(train);
  // Chairs on the lift go up on one side and down on the other.
  const lifts:[T.Vector3,T.Vector3][]=[];{const l=regionProps.filter(p=>p.kind==="lift");let from:typeof l[number]|undefined,last:typeof l[number]|undefined;for(const p of l){if(last&&hypot(p.x-last.x,p.z-last.z)>160){if(from&&last!==from)lifts.push([new T.Vector3(from.x,from.y+9.1,from.z),new T.Vector3(last.x,last.y+9.1,last.z)]);from=p}from??=p;last=p}if(from&&last&&from!==last)lifts.push([new T.Vector3(from.x,from.y+9.1,from.z),new T.Vector3(last.x,last.y+9.1,last.z)])}
  const chair=new Merge();chair.box(0,-3,0,.07,3,.07,"#4a5256");chair.box(0,-3.2,.2,1.7,.08,.5,"#b2362a");chair.box(0,-3.2,-.05,1.7,.7,.06,"#b2362a");const perLine=22,chairs=keep(new T.InstancedMesh(keep(chair.geometry()),props,max(1,lifts.length*perLine)));chairs.count=lifts.length*perLine;chairs.frustumCulled=false;for(let i=0;i<chairs.count;i++)chairs.setColorAt(i,c.set("#ffffff"));chairs.instanceMatrix.setUsage(T.DynamicDrawUsage);world.add(chairs);
  const o=new T.Object3D(),run=elevated.to-elevated.from-60;
  return {
    /** Moves what moves, and leaves out what is too far off to be seen. */
    update(camera:T.Camera,now:number){
      const {x,z}=camera.position;for(const o of furniture){const b=o.geometry.boundingSphere!;o.visible=hypot(b.center.x-x,b.center.z-z)-b.radius<210}
      for(const [mesh,reach] of far){const b=(mesh as T.InstancedMesh).boundingSphere!;mesh.visible=hypot(b.center.x-x,b.center.z-z)-b.radius<reach}
      rotors.visible=x>300;if(rotors.visible){mills.forEach((p,i)=>{o.rotation.set(0,p.yaw,0);o.position.set(p.x+sin(p.yaw)*3.9*p.size,p.y+67.6*p.size,p.z+cos(p.yaw)*3.9*p.size);o.scale.setScalar(p.size);o.rotateZ(-now*(.85+.3*p.tone)-p.tone*6);o.updateMatrix();rotors.setMatrixAt(i,o.matrix)});rotors.instanceMatrix.needsUpdate=true}
      // The train waits at each end, pulls away, and slows before the other.
      const there=hypot(x-elevated.x,z-940)<1500;train.visible=there;if(there){const t=(now/34)%2,u=t<1?t:2-t,s=u<.12?0:u>.88?1:(v=>v*v*v*(v*(v*6-15)+10))((u-.12)/.76);train.position.z=elevated.from+30+run*s}
      chairs.visible=z<-2300&&lifts.length>0;if(chairs.visible){let n=0;for(const [a,b] of lifts){const yaw=atan2(b.x-a.x,b.z-a.z);for(let i=0;i<perLine;i++){const t=(i/perLine*2+now*.006)%2,back=t>1,u=back?2-t:t,side=back?-2.5:2.5;o.position.lerpVectors(a,b,u);o.position.y-=2.2*sin(PI*((u*9)%1));o.position.x+=cos(yaw)*side;o.position.z-=sin(yaw)*side;o.rotation.set(0,yaw+(back?PI:0),0);o.scale.setScalar(1);o.updateMatrix();chairs.setMatrixAt(n++,o.matrix)}}chairs.instanceMatrix.needsUpdate=true}
      beacon.value=(now%1.6)<.8?1:0;
    },
  };
}
