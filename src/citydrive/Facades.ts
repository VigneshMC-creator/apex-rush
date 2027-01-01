import * as T from "three";
import {Cells,SmallBoxes} from "./OpenWorldBuild";
import {openBuildings,pavement,type Building} from "./OpenWorldMap";
import {noiseGlsl} from "./Townscape";

type Shader=Parameters<T.Material["onBeforeCompile"]>[0];
const {abs,cos,floor,max,min,PI,round,sin}=Math;
const hash=(a:number,b=0)=>{const v=sin(a*127.1+b*311.7)*43758.5453;return v-floor(v)};
/** What a house is built like. Widths and heights in metres: one window axis and one storey,
 * the opening in the wall, how high its sill lies and how deep the glass sits in the wall. */
export type HouseType={id:string;bay:number;storey:number;wide:number;high:number;sill:number;deep:number};
export const houseTypes:readonly HouseType[]=[
  {id:"brick warehouse",bay:3.5,storey:3.8,wide:2.35,high:2.35,sill:.85,deep:.32},
  {id:"old stucco house",bay:2.55,storey:3.65,wide:1.18,high:2.2,sill:.72,deep:.25},
  {id:"concrete ribs",bay:1.8,storey:3.5,wide:1.34,high:2.5,sill:.55,deep:.45},
  {id:"glass front",bay:1.5,storey:3.7,wide:1.42,high:3.05,sill:.42,deep:.06},
  {id:"prefab block",bay:3.6,storey:2.9,wide:2.05,high:1.42,sill:.88,deep:.25},
  {id:"tiled corner house",bay:2.9,storey:3.2,wide:1.95,high:1.65,sill:.9,deep:.25},
  {id:"render and timber",bay:3.1,storey:3.1,wide:1.5,high:2.25,sill:.12,deep:.28},
];
export const shopFloor=4.3;
/** The type that suits a plot: offices are tall, homes are not. */
export function houseType(b:Building,id:number){
  const storeys=(b.height-shopFloor)/3.4,pick=hash(id,41);
  // The second town: stucco and brick along the streets, panel and ribbed concrete behind them.
  if(b.berlin)return storeys>12?[2,4,3][floor(pick*3)]:[1,1,1,0,1,4,2,0,3,1][floor(pick*10)];
  if(storeys>12)return pick<.5?3:2;
  if(storeys>7)return [2,3,4,5][floor(pick*4)];
  return [0,1,1,4,5,6,0][floor(pick*7)];
}
/** A house as stacked boxes: each step is narrower than the one below. */
export function houseSteps(b:Building,id:number){
  const type=houseTypes[houseType(b,id)],base=pavement+shopFloor,total=max(1,round((b.y+b.height-base)/type.storey));
  const cuts=total>9?[round(total*(.45+.25*b.tint)),total]:type.id==="tiled corner house"&&total>3?[total-2,total-1,total]:[total];
  let from=0;return cuts.map((to,k)=>{const scale=k?total>9?.78:1-.17*k:1,step={from,to,hx:b.halfX*scale,hz:b.halfZ*scale};from=to;return step});
}
const sides=[[0,1],[1,0],[0,-1],[-1,0]] as const;
const stones=["#8a7468","#cfc6b2","#b3b0a8","#9aa0a3","#c4c0b4","#a89a8c","#d5d0c6"];
const shutters=["#3f5148","#5b2f27","#33424f","#6d6350"];

/** Walls for the shader, and everything that stands out from them as real geometry. */
export function cityWalls(){
  const position:number[]=[],normal:number[]=[],facade:number[]=[];
  openBuildings.forEach((b,id)=>{
    const k=houseType(b,id),t=houseTypes[k],base=pavement+shopFloor,seed=hash(id,7);
    for(const {from,to,hx,hz} of houseSteps(b,id))for(const [nx,nz] of sides){
      const half=nx?hz:hx,out=nx?hx:hz,bays=max(1,round(half*2/t.bay)),fit=bays*t.bay/(half*2),low=base+from*t.storey,top=base+to*t.storey;
      for(const [s,y] of [[-1,low],[1,low],[1,top],[-1,low],[1,top],[-1,top]] as const){position.push(b.x+nx*out+nz*s*half,y,b.z+nz*out-nx*s*half);normal.push(nx,0,nz);facade.push((s+1)*half*fit+bays*t.bay*floor(seed*9),y-base,k+.5,seed*.98+.01)}
    }
  });
  const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(position,3));g.setAttribute("normal",new T.Float32BufferAttribute(normal,3));g.setAttribute("facade",new T.Float32BufferAttribute(facade,4));g.computeBoundingSphere();return g;
}
/** What stands out from the walls of some of the houses, given by their numbers. */
export function facadeParts(ids:readonly number[]){
  const near=new SmallBoxes(),green=new Cells(),always=new Cells();let parts=0;
  ids.forEach(id=>{const b=openBuildings[id];
    const k=houseType(b,id),t=houseTypes[k],base=pavement+shopFloor,steps=houseSteps(b,id),stone=stones[k],m=always.at(b.x,b.z),n=near,plant=green.at(b.x,b.z),seed=hash(id,7);
    const put=(cells:Boxes,x:number,y:number,z:number,w:number,h:number,d:number,c:string,yaw=0)=>{cells.box(x,y,z,w,h,d,c,yaw);parts++};
    steps.forEach((step,level)=>{
      const {hx,hz}=step,low=base+step.from*t.storey,top=base+step.to*t.storey,last=level===steps.length-1;
      for(const [nx,nz] of sides){
        const half=nx?hz:hx,out=nx?hx:hz,bays=max(1,round(half*2/t.bay));
        const at=(s:number,o:number):[number,number]=>[b.x+nx*(out+o)+nz*s,b.z+nz*(out+o)-nx*s],size=(a:number,d:number):[number,number]=>nx?[d,a]:[a,d];
        // Ledges, ribs and piers: the parts that catch the light and throw shade.
        const wide=half*2+.1,axis=half*2/bays;
        if(k===1){for(let f=step.from;f<step.to;f+=f?1:2){const [x,z]=at(0,.06),[w,d]=size(wide,f===1?.34:.18);put(n,x,base+f*t.storey-.10,z,w,f===1?.26:.14,d,stone)}
          // A hood and a sill to every window of the better floors.
          for(let f=step.from;f<step.to;f++)for(let i=0;i<bays;i++){const s=-half+(i+.5)*axis,y=base+f*t.storey,[x,z]=at(s,.07),[w,d]=size(t.wide+.34,.24);put(n,x,y+t.sill-.12,z,w,.12,d,stone);if(f<2||f%2===0){const [hw,hd]=size(t.wide+.5,.28);put(n,x,y+t.sill+t.high+.14,z,hw,.15,hd,stone)}}}
        if(k===0)for(let i=0;i<=bays;i++){const s=-half+i*axis,[x,z]=at(max(-half+.2,min(half-.2,s)),.10),[w,d]=size(.52,.22);put(m,x,low,z,w,top-low,d,"#7c4a38");if(i<bays)for(let f=step.from;f<step.to;f++){const [cx,cz]=at(s+axis/2,.05),[cw,cd]=size(t.wide+.2,.16);put(n,cx,base+f*t.storey+t.sill-.14,cz,cw,.14,cd,"#a9a094")}}
        if(k===2)for(let i=0;i<=bays;i++){const [x,z]=at(-half+i*axis,.20),[w,d]=size(.30,.46);put(m,x,low,z,w,top-low+.4,d,"#b9b5ab")}
        if(k===4){for(let f=step.from;f<step.to;f++)if((floor(seed*7)+(nx?1:0))%2===0)for(let i=1;i<bays;i+=3){
          // Loggias in the colour of their stairway.
          const s=-half+(i+.5)*axis,y=base+f*t.storey,[x,z]=at(s,.62),[w,d]=size(axis*.94,1.24),[fx,fz]=at(s,1.22),[fw,fd]=size(axis*.94,.09);put(n,x,y-.02,z,w,.16,d,"#aaa69b");put(n,fx,y+.14,fz,fw,.92,fd,["#b46a3c","#4f7a86","#b9a24e","#8a5a5f"][floor(seed*17)%4]);put(n,fx,y+1.06,fz,fw,.05,fd*1.5,"#5d6265")}}
        if(k===5||k===6)for(let f=step.from+1;f<=step.to;f++){const [x,z]=at(0,.03),[w,d]=size(wide,.14);put(n,x,base+f*t.storey-.16,z,w,.16,d,k===6?"#8c6a48":stone)}
        // Balconies with a rail of bars, on the old houses and the timber ones.
        if((k===1||k===6)&&(nx+nz)*(id%2?1:-1)>0&&level===0)for(let f=step.from+1;f<step.to;f++)for(let i=1;i<bays-1;i+=2){
          const s=-half+(i+.5)*axis,y=base+f*t.storey,reach=1.15,[x,z]=at(s,reach/2),[w,d]=size(axis*.96,reach);put(n,x,y-.06,z,w,.16,d,"#9c978b");
          for(const e of [-1,1]){const [bx,bz]=at(s+e*axis*.34,.3),[bw,bd]=size(.14,.55);put(n,bx,y-.38,bz,bw,.32,bd,stone)}
          const [rx,rz]=at(s,reach-.05),[rw,rd]=size(axis*.96,.05);put(n,rx,y+1.06,rz,rw,.06,rd,"#24282a");put(n,rx,y+.16,rz,rw,.04,rd,"#24282a");
          for(let q=0;q<=7;q++){const [qx,qz]=at(s+(q/7-.5)*axis*.93,reach-.05);put(n,qx,y+.18,qz,.025,.9,.025,"#24282a")}
          for(const e of [-1,1]){const [ex,ez]=at(s+e*axis*.47,reach/2),[ew,ed]=size(.04,reach);put(n,ex,y+1.06,ez,ew,.05,ed,"#24282a")}
          if(hash(id*31+f,i)>.55){const [px,pz]=at(s-axis*.25,reach-.28);put(n,px,y+.10,pz,.42,.34,.3,"#8a4f35");plant.bush(px,y+.4,pz,.6,.55,.5,"#4b7238",0,"#d8527c",i)}
        }
        // Wall units, pipes and vents, mostly on the side nobody looks at.
        const back=(nx+nz)*(id%2?1:-1)<0;
        if(k!==3&&level===0){
          for(const e of back?[-.96,.2,.96]:[.97]){const [x,z]=at(e*half*.99,.09);put(n,x,pavement+.2,z,.12,top-pavement-.3,.12,k===0?"#4b4f50":"#8e918d");for(let y=pavement+2.5;y<top;y+=3.2)put(n,x,y,z,.18,.07,.18,"#5c6061")}
          for(let f=step.from;f<step.to;f++)for(let i=0;i<bays;i++)if(hash(id*13+f*7,i+nx*3+nz*5)<(back?.34:k===5?.16:.05)){
            const s=-half+(i+.5)*axis+t.wide*.5+.42,y=base+f*t.storey+t.sill-.1;if(s>half-.5)continue;const [x,z]=at(s,.24),[w,d]=size(.80,.34);put(n,x,y,z,w,.56,d,"#d5d7d2");const [gx,gz]=at(s-.1,.42),[gw,gd]=size(.46,.02);put(n,gx,y+.06,gz,gw,.44,gd,"#4a4f51");const [vx,vz]=at(s,.20),[vw,vd]=size(.9,.05);put(n,vx,y-.05,vz,vw,.05,vd,"#6a6f70")
          }
          if(back&&k===0||back&&k===5&&seed>.5){
            // A fire escape: a landing at every floor and a flight between each two.
            const s=half*(seed*.8-.4);for(let f=step.from;f<step.to;f++){const y=base+f*t.storey,[x,z]=at(s,.68),[w,d]=size(3.4,1.1);put(n,x,y+.35,z,w,.07,d,"#3a3330");const [rx,rz]=at(s,1.2),[rw,rd]=size(3.4,.04);for(const h of [.75,1.25])put(n,rx,y+h,rz,rw,.04,rd,"#3a3330");
              if(f<step.to-1)for(let q=0;q<11;q++){const u=q/10,[sx,sz]=at(s+(f%2?-1:1)*(1.25-2.5*u),.85),[sw,sd]=size(.30,.62);put(n,sx,y+.5+u*(t.storey-.25),sz,sw,.05,sd,"#463d39")}
              for(const e of [-1,1]){const [px,pz]=at(s+e*1.66,1.18);put(n,px,y+.35,pz,.05,t.storey,.05,"#3a3330")}}
          }
          if(seed>.35&&seed<.75&&!back){const [x,z]=at(half*.55,.34);put(n,x,base+1,z,.34,top-base-.6,.34,"#9aa09f")}
          // Shutters give some of the old houses a second colour.
          if(k===1&&seed>.6)for(let f=step.from;f<min(step.to,4);f++)for(let i=0;i<bays;i++)for(const e of [-1,1]){const [x,z]=at(-half+(i+.5)*axis+e*(t.wide/2+.27),.05),[w,d]=size(.46,.06);put(n,x,base+f*t.storey+t.sill,z,w,t.high,d,shutters[floor(seed*40)%4])}
        }
        // The roof edge: a cornice on old houses, a plain coping on new ones.
        const [x,z]=at(0,k===1?.22:.04),[w,d]=size(wide+(k===1?.7:.2),k===1?.72:.34);put(m,x,top-(k===1?.35:.12),z,w,k===1?.42:k===3?.5:1.05,d,k===1?stone:k===0?"#6d4434":stone);
        if(k===1)for(let q=0;q<bays*3;q++){const [cx,cz]=at(-half+(q+.5)*half*2/(bays*3),.18),[cw,cd]=size(.16,.34);put(n,cx,top-.62,cz,cw,.28,cd,stone)}
      }
      if(!last&&hash(id,level+60)>.4)for(let q=0;q<4;q++)plant.bush(b.x+hx*(.9-.02*q)*(q%2?1:-1),top+.1,b.z+hz*(.8-.5*q),1.2,.8,1.2,"#56803f",0,"#c9b04a",q);
      if(last)roofTop(m,n,b,id,top,hx,hz,put,seed,step.to);
    });
    // Awnings over some of the shops, in stripes.
    if(seed>.3)for(const [nx,nz] of sides){if(hash(id,nx*3+nz+90)<.45)continue;const half=nx?b.halfZ:b.halfX,out=nx?b.halfX:b.halfZ,units=max(2,round(half*2/5)),i=floor(hash(id,nx+nz*2+70)*units),s=-half+(i+.5)*half*2/units,tone=["#8f2f28","#2e5a4a","#2f4a6b","#9a7a3a"][floor(seed*23)%4];
      for(let q=0;q<8;q++){const a=s+(q-3.5)*.52,o=.72,x=b.x+nx*(out+o)+nz*a,z=b.z+nz*(out+o)-nx*a,[w,d]=nx?[1.35,.52]:[.52,1.35];put(n,x,pavement+2.95,z,w,.06,d,q%2?"#e9e4d8":tone);const o2=1.38,[w2,d2]=nx?[.04,.52]:[.52,.04];put(n,b.x+nx*(out+o2)+nz*a,pavement+2.74,b.z+nz*(out+o2)-nx*a,w2,.24,d2,q%2?"#e9e4d8":tone)}}
  });
  return {near,green:green.geometries(),always:always.geometries(),parts};
}
type Boxes={box(x:number,y:number,z:number,w:number,h:number,d:number,color:string,yaw?:number):void};
/** Everything that gathers on a roof over the years. */
function roofTop(m:Boxes,n:Boxes,b:Building,id:number,y:number,hx:number,hz:number,put:(cells:Boxes,x:number,y:number,z:number,w:number,h:number,d:number,c:string,yaw?:number)=>void,seed:number,storeys:number){
  const X=(u:number)=>b.x+hx*u,Z=(v:number)=>b.z+hz*v;
  put(m,X(-.35),y,Z(.3),hx*.55,2.9,hz*.5,"#a29f96");put(m,X(-.35),y+2.9,Z(.3),hx*.55+.4,.2,hz*.5+.4,"#77756f");put(n,X(-.35)+hx*.28+.02,y+.05,Z(.3),.05,2.1,.95,"#4c5a5e");
  for(let k=0;k<2+id%3;k++){const x=X(.08+.26*k),z=Z(-.4-.18*(k%2));put(n,x,y+.3,z,1.7,1.25,1.15,"#c4c8c6");put(n,x,y+1.55,z,1.05,.12,.85,"#33383a");put(n,x,y,z,1.5,.3,1,"#55585a");for(const e of [-.5,.5])put(n,x+e,y+.5,z+.59,.5,.85,.02,"#5b6163")}
  // Water tanks: a round steel one on legs, or a wooden barrel with hoops and a pointed lid.
  const tank=(x:number,z:number,wood:boolean)=>{const legs=wood?3.1:1.5,r=wood?1.45:1.15,h=wood?2.9:1.9;
    for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]])put(m,x+i*r*.72,y,z+j*r*.72,.13,legs,.13,"#5e5a55");put(n,x,y+legs*.5,z,r*1.5,.08,.08,"#5e5a55");put(n,x,y+legs*.5,z,.08,.08,r*1.5,"#5e5a55");put(m,x,y+legs-.1,z,r*1.9,.14,r*1.9,"#4f4a45");
    for(let q=0;q<4;q++)put(m,x,y+legs,z,r*1.66,h,r*.72,wood?q%2?"#6b4a33":"#775339":q%2?"#cfd4d2":"#dadedb",q*PI/4);
    if(wood){for(let q=1;q<5;q++)for(let w=0;w<4;w++)put(n,x,y+legs+q*h/5,z,r*1.70,.06,r*.74,"#3b3632",w*PI/4);for(let q=0;q<5;q++)for(let w=0;w<2;w++)put(m,x,y+legs+h+q*.2,z,r*(1.9-.38*q),.22,r*(1.9-.38*q),"#4a3a2f",w*PI/4)}else for(let w=0;w<4;w++)put(m,x,y+legs+h,z,r*1.2,.22,r*.5,"#b9bfbd",w*PI/4)};
  if(storeys<14&&seed>.28)tank(X(.5),Z(.48),seed>.62);if(storeys<10&&seed>.8)tank(X(.5),Z(-.02),false);
  // Aerials, dishes and ducts.
  for(let k=0;k<1+id%2;k++){const x=X(-.7+.5*k),z=Z(-.72);put(n,x,y,z,.05,3.6,.05,"#6e7375");for(let q=0;q<5;q++)put(n,x,y+2.3+q*.26,z,1.1-.14*q,.03,.03,"#8b9092")}
  if(seed>.45){const x=X(.82),z=Z(-.78);put(n,x,y+1,z,.07,.9,.07,"#7b8082");for(let w=0;w<3;w++)put(n,x+.08,y+1.55,z+.12,.9,.5,.07,"#dfe2df",.6+w*.02)}
  for(let k=0;k<3;k++)put(n,X(-.05+.2*k),y,Z(.82),.38,1+.5*(k%2),.38,"#9aa0a0");put(n,X(.15),y+.35,Z(-.05),hx*1.1,.42,.42,"#a7adad");
  if(storeys>9){put(m,X(-.35),y+3,Z(.3),.2,8,.2,"#c23a2b");put(m,X(-.35),y+11,Z(.3),.35,.3,.35,"#ff5a40")}
}

/** Walls worked out per pixel: real depth in every window, rooms behind the glass and a surface for each kind of house. */
export function facadeMaterial(night:{value:number},sun:{value:T.Vector3}){
  const material=new T.MeshStandardMaterial({roughness:.9,metalness:0,envMapIntensity:1.1});material.name="Facades";
  const pick=(f:(t:HouseType)=>number)=>houseTypes.map((t,i)=>`k==${i}?${f(t).toFixed(3)}:`).join("")+"1.";
  material.onBeforeCompile=(s:Shader)=>{
    s.uniforms.night=night;s.uniforms.sunWay=sun;
    s.vertexShader=s.vertexShader.replace("#include <common>","#include <common>\nattribute vec4 facade;varying vec4 vFacade;varying vec3 wallAt,wallOut;").replace("#include <begin_vertex>","#include <begin_vertex>\nvFacade=facade;wallAt=position;wallOut=normal;");
    s.fragmentShader=s.fragmentShader.replace("#include <common>",`#include <common>
      varying vec4 vFacade;varying vec3 wallAt,wallOut;uniform float night;uniform vec3 sunWay;${noiseGlsl}
      float line_(float d,float w,float px){return (1.-smoothstep(w,w+px,d))*min(1.,w*2./max(px,1e-4)+.15);}`)
      .replace("#include <color_fragment>",`
        int k=int(floor(vFacade.z));float own=vFacade.w;
        float bay=${pick(t=>t.bay)},storey=${pick(t=>t.storey)},deep=${pick(t=>t.deep)};vec2 open_=vec2(${pick(t=>t.wide)},${pick(t=>t.high)});float sill=${pick(t=>t.sill)};
        vec2 wall=vFacade.xy,px2=vec2(length(vec2(dFdx(wall.x),dFdy(wall.x))),length(vec2(dFdx(wall.y),dFdy(wall.y))));float px=max(px2.x,px2.y)+1e-4;
        vec3 along=vec3(wallOut.z,0.,-wallOut.x),look=normalize(wallAt-cameraPosition);vec3 in_=vec3(dot(look,along),look.y,max(.06,-dot(look,wallOut)));
        vec2 cell=vec2(wall.x/bay,wall.y/storey),id=floor(cell);vec2 at=(fract(cell)-vec2(.5,0.))*vec2(bay,storey);
        float room=landHash(id+floor(own*97.)),room2=landHash(id*1.7+floor(own*53.)+5.),room3=landHash(id+floor(own*31.)+11.),far_=smoothstep(.07,.30,px);
        vec2 half_=open_*.5,from=at-vec2(0.,sill+half_.y),edge=half_-abs(from);float hole=smoothstep(-px2.x*.5,px2.x*.5,edge.x)*smoothstep(-px2.y*.5,px2.y*.5,edge.y);
        vec3 tone=vec3(.5);float rough_=.9,pane=0.,lamp=0.;vec2 bump=vec2(0.),turned=vec2(0.);vec3 inside=vec3(0.);
        float warm=landNoise(wall*.21+own*40.),fine=landNoise(wall*3.1+own*20.),streak=landNoise(vec2(wall.x*1.9+own*9.,wall.y*.13));
        // ---- The wall itself ----
        if(k==0||k==5){
          vec2 size=k==0?vec2(.25,.0771):vec2(.105,.052);vec2 b=wall/size;float row=floor(b.y);b.x+=k==0?.5*mod(row,2.):0.;vec2 f=fract(b),brick=floor(b);float joint=k==0?.010:.004,show=1.-smoothstep(.006,k==0?.030:.016,px);
          float gap=max(line_(min(f.x,1.-f.x)*size.x,joint*.5,px),line_(min(f.y,1.-f.y)*size.y,joint*.5,px))*show,each=landHash(brick+own*7.),burnt=step(.90,each);
          vec3 clay=k==0?mix(vec3(.235,.088,.058),vec3(.315,.135,.080),own)*mix(1.,.55+.75*each,.75)*(1.-.45*burnt):mix(mix(vec3(.38,.33,.26),vec3(.30,.33,.34),step(.5,own)),vec3(.34,.20,.15),step(.78,own))*(.90+.20*each);
          tone=mix(clay*(.88+.20*fine),k==0?vec3(.30,.285,.26):clay*.62,gap);rough_=k==0?.90:mix(.34,.8,gap);
          bump=(vec2(smoothstep(.0,.08,f.x)-smoothstep(.92,1.,f.x),smoothstep(.0,.16,f.y)-smoothstep(.84,1.,f.y))-1.)*-.0;bump+=vec2((f.x<.5?-1.:1.)*line_(min(f.x,1.-f.x)*size.x,joint,px),(f.y<.5?-1.:1.)*line_(min(f.y,1.-f.y)*size.y,joint,px))*.55*show+(vec2(each,landHash(brick+3.))-.5)*.10*show;
        }else if(k==1){
          vec3 paint=own<.25?vec3(.56,.48,.33):own<.5?vec3(.52,.50,.46):own<.75?vec3(.55,.43,.35):vec3(.42,.47,.45);tone=paint*(.84+.14*warm+.08*fine);
          // Banded stone on the first floor, smooth plaster above, and a fine crack here and there.
          float band=step(wall.y,storey),y=fract(wall.y/.46);float cut=line_(min(y,1.-y)*.46,.014,px)*band;tone*=1.-.42*cut;bump.y+=(y<.5?-1.:1.)*cut*.6;
          float crack=abs(landNoise(wall*vec2(1.3,.9)+own*60.)-.5);tone*=1.-.35*(1.-smoothstep(.0,.006+px*.3,crack))*step(.70,warm)*(1.-far_);
          float chip=smoothstep(.80,.84,landNoise(wall*1.15+own*33.))*step(.62,landNoise(wall*.17+3.));tone=mix(tone,vec3(.27,.15,.11)*(.8+.5*fine),chip*.85);rough_=.93;
          // The raised frame round each window.
          float frame_=step(max(abs(from.x)-half_.x,abs(from.y)-half_.y),.15)*(1.-hole);tone=mix(tone,paint*1.16,frame_);
        }else if(k==2||k==4){
          vec2 size=k==2?vec2(bay*2.,storey):vec2(bay,storey);vec2 f=fract(wall/size),e=min(f,1.-f)*size;float seam=max(line_(e.x,.012,px),line_(e.y,.012,px)),board=landNoise(vec2(wall.x*.7,floor(wall.y/.14)));
          tone=(k==2?vec3(.40,.39,.365):mix(vec3(.44,.43,.40),mix(vec3(.50,.40,.28),vec3(.33,.40,.43),step(.5,fract(own*7.))),.35*step(.45,own)))*(.80+.16*warm+.10*board+.08*fine);
          tone*=1.-.55*seam;bump+=vec2(f.x<.5?-1.:1.,f.y<.5?-1.:1.)*seam*.5;float pit=smoothstep(.83,.90,landNoise(wall*23.))*(1.-smoothstep(.01,.04,px));tone*=1.-.35*pit;rough_=.88;
        }else if(k==3){tone=mix(vec3(.075,.085,.095),vec3(.20,.21,.215),step(.55,own));rough_=.38;float joint=max(line_(min(fract(cell.x),1.-fract(cell.x))*bay,.006,px),line_(abs(at.y-.40),.006,px));tone*=1.-.6*joint;}
        else{
          float wood=step(.44,fract(cell.x*.5+own));vec2 plank=vec2(wall.x/.145,wall.y);float n_=landHash(vec2(floor(plank.x),floor(own*9.))),grain=landNoise(vec2(wall.x*34.,wall.y*1.1+n_*30.)),gap=line_(min(fract(plank.x),1.-fract(plank.x))*.145,.006,px);
          tone=mix(vec3(.60,.585,.55)*(.86+.14*warm+.06*fine),vec3(.235,.135,.075)*(.62+.45*n_+.45*grain)*(1.-.6*gap),wood);bump.x+=(fract(plank.x)<.5?-1.:1.)*gap*wood*.5;rough_=mix(.92,.72,wood);
        }
        // Years of rain: dark runs below sills and ledges, and soot where it stays dry.
        float below=step(abs(from.x),half_.x+.06)*smoothstep(sill,0.,at.y)*step(at.y,sill),run=smoothstep(.42,.80,streak);
        tone*=1.-(k==3?.12:.34)*run*(.35+.65*below)*(1.-.4*far_);tone*=1.-.26*smoothstep(storey-.34,storey-.02,at.y)*(k==3?.3:1.);tone*=mix(.72,1.,smoothstep(0.,2.2,wall.y));
        tone*=1.-.30*(1.-smoothstep(0.,.10,max(abs(from.x)-half_.x,abs(from.y)-half_.y)))*(1.-hole)*(1.-far_);
        // ---- The window ----
        if(hole>.004){
          vec2 glass=from+in_.xy/in_.z*deep,rest=half_-abs(glass);vec3 sun_=vec3(dot(sunWay,along),sunWay.y,dot(sunWay,wallOut));vec3 opening;float openRough=.9,isPane=0.,isLamp=0.;vec2 openTurn=vec2(0.),openBump=vec2(0.);vec3 openInside=vec3(0.);
          if(min(rest.x,rest.y)<0.&&far_<.9){
            // The side of the opening: the jamb, the sill or the lintel above.
            bool flank=rest.x/max(abs(in_.x),.001)<rest.y/max(abs(in_.y),.001);openTurn=flank?vec2(-sign(glass.x),0.):vec2(0.,-sign(glass.y));
            opening=(k==0?vec3(.20,.085,.058):k==3?vec3(.10):tone*.92)*(flank?.72:glass.y>0.?.40:1.02);
          }else{
            // Frames and bars in front of the pane, each as wide as it is or as a pixel.
            float bars=line_(min(rest.x,rest.y),.055,px);vec2 g=glass;
            if(k==0){vec2 f=abs(fract((g/open_+.5)*vec2(4.,4.)+.5)-.5)*open_/vec2(4.,4.);bars=max(bars,max(line_(f.x,.014,px),line_(f.y,.014,px)));}
            else if(k==1||k==6){bars=max(bars,line_(abs(g.x),.045,px));if(k==1)bars=max(bars,max(line_(abs(g.y-half_.y*.42),.045,px),line_(abs(abs(g.x)-half_.x*.5),.012,px)*.0));}
            else if(k==4||k==5)bars=max(bars,line_(abs(g.x+(k==5?half_.x*.0:half_.x*.30)),.040,px));
            else if(k==2)bars=max(bars,line_(abs(g.y+half_.y*.30),.030,px));
            vec3 frame_=k==0?vec3(.045,.050,.052):k==1?mix(vec3(.55,.54,.50),vec3(.20,.12,.075),step(.6,own)):k==6?vec3(.16,.10,.065):k==3?vec3(.10,.11,.12):mix(vec3(.50,.50,.48),vec3(.07,.075,.08),step(.5,own));
            // A room four metres deep, seen through the glass.
            vec2 spot=vec2(glass.x,glass.y+sill+half_.y);vec3 box=vec3(bay*.5,storey-.25,4.2);vec3 t=vec3((sign(in_.x)*box.x-spot.x)/(in_.x+sign(in_.x)*1e-4),((in_.y>0.?box.y:0.)-spot.y)/(in_.y+sign(in_.y)*1e-4),box.z/in_.z);float hit=min(t.x,min(t.y,t.z));vec3 p=vec3(spot,0.)+in_*hit;
            vec3 paper=mix(vec3(.50,.44,.36),mix(vec3(.36,.42,.42),vec3(.52,.50,.46),step(.5,room3)),step(.33,room2));
            vec3 seen=hit==t.y?(in_.y>0.?vec3(.60,.58,.54):vec3(.20,.135,.085)):paper*(hit==t.z?1.:.78);
            if(hit==t.z){float shelf=step(p.y,1.05+1.1*step(.6,room2))*step(abs(p.x-(room-.5)*bay*.5),.75);seen=mix(seen,vec3(.12,.085,.06)*(1.+.6*step(.5,fract(p.y*2.7))),shelf);vec2 art=abs(vec2(p.x+(room-.5)*bay*.5,p.y-1.65))-vec2(.38,.28);seen=mix(seen,mix(vec3(.30,.12,.10),vec3(.10,.18,.24),room3),step(max(art.x,art.y),0.)*step(.45,room2));}
            vec3 bulb=vec3(0.,storey-.65,2.1);float glow_=1.1/(.5+dot(p-bulb,p-bulb)*.55);
            // Curtains drawn to the sides, a blind let down, or nothing at all.
            float drawn=room2<.52?mix(.18,.62,room3):0.,side_=step(half_.x*(1.-drawn),abs(glass.x)),fold=.72+.28*sin(glass.x*46.+room*20.),shade=room2>.80&&k!=3?step(half_.y*(1.-2.*room3*.72),glass.y):0.,office=k==3||k==2?step(.72,room2)*step(half_.y*(1.-1.5*room3),glass.y)*(.80+.20*step(.3,fract(glass.y*16.))):0.;
            float cloth=max(side_*fold,max(shade,office));vec3 cloths=mix(mix(vec3(.50,.47,.41),vec3(.36,.20,.17),step(.8,room)),vec3(.46,.46,.44),max(shade,office));
            vec3 view=mix(seen*.85,cloths*(cloth>0.?cloth:1.),step(.01,cloth));
            // By day a room is far darker than the street. About one in eight has a light on.
            float lit=step(k==2||k==3?.60:.70,landHash(vec2(k==2||k==3?floor(id.x/3.):id.x,id.y)+own*71.)),day=step(.875,room);
            vec3 light=mix(vec3(1.,.66,.34),vec3(.86,.93,1.),k==2||k==3?step(.35,room3):step(.93,room3));
            openInside=view*(1.-bars)*(.055+light*(night*lit*(1.3*glow_+.35)*1.5+(1.-night)*day*glow_*.34));
            opening=mix(vec3(.010,.013,.015),frame_*(.9+.2*fine),bars);openRough=mix(.045+.04*room,.5,bars);isPane=1.-bars;openBump=(vec2(room,room2)-.5)*.022*isPane;
            // The wall throws its shadow on the glass and the frame.
            if(sun_.z>.02){vec2 sh=half_-abs(glass+sun_.xy/sun_.z*deep);float sunny=smoothstep(-.02,.02,min(sh.x,sh.y));opening*=mix(.45,1.,sunny);}else opening*=.8;
            opening*=mix(1.,smoothstep(0.,.16,min(rest.x,rest.y)+.05),.5);
          }
          // Far off a window is its average, so that nothing flickers.
          vec3 mean_=mix(vec3(.030,.036,.042),tone*.35,.25);opening=mix(opening,mean_,far_);openInside=mix(openInside,vec3(.9,.66,.42)*night*step(.66,room)*.55,far_);openRough=mix(openRough,.16,far_);isPane=mix(isPane,.85,far_);openTurn*=1.-far_;
          tone=mix(tone,opening,hole);rough_=mix(rough_,openRough,hole);pane=isPane*hole;inside=openInside*hole;turned=openTurn*step(.5,hole);bump=mix(bump,openBump,hole);
        }
        bump*=1.-far_;diffuseColor.rgb=tone;`)
      .replace("#include <roughnessmap_fragment>","float roughnessFactor=rough_;")
      .replace("#include <normal_fragment_maps>",`{vec3 a_=(viewMatrix*vec4(along,0.)).xyz,u_=(viewMatrix*vec4(0.,1.,0.,0.)).xyz;
        if(dot(turned,turned)>.1)normal=normalize(a_*turned.x+u_*turned.y+normal*.12);else normal=normalize(normal+a_*bump.x+u_*bump.y);}`)
      .replace("#include <emissivemap_fragment>","totalEmissiveRadiance+=inside;")
      .replace("#include <lights_physical_fragment>",`#include <lights_physical_fragment>
        material.specularColor=mix(material.specularColor,vec3(.065),pane);material.specularF90=mix(.55,1.,pane);`);
  };
  return material;
}
