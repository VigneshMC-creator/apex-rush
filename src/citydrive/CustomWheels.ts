import * as T from "three";
import {rubberDetail} from "./VehicleFinish";
import {mirrorCoat} from "./VehicleReflection";
import type {TyreId,WheelSet} from "./WheelSets";

const {cos,sin,PI,hypot,pow,abs,min,max}=Math;
/** Collects quads for one surface. x runs across the wheel, positive outwards. */
class Shape{
  p:number[]=[];n:number[]=[];
  quad(q:number[][],m:number[]|number[][],want?:number[]){
    const each=Array.isArray(m[0])?m as number[][]:[m,m,m,m] as number[][];
    const e=[0,1,2].map(k=>q[1][k]-q[0][k]),f=[0,1,2].map(k=>q[2][k]-q[0][k]),c=[e[1]*f[2]-e[2]*f[1],e[2]*f[0]-e[0]*f[2],e[0]*f[1]-e[1]*f[0]],g=want??each[0];
    const order=c[0]*g[0]+c[1]*g[1]+c[2]*g[2]<0?[0,2,1,0,3,2]:[0,1,2,0,2,3];
    for(const i of order){this.p.push(...q[i]);this.n.push(...each[i])}
  }
  /** A flat face that works out its own direction. `want` says roughly which way is out. */
  flat(q:number[][],want:number[]){
    const e=[0,1,2].map(k=>q[1][k]-q[0][k]),f=[0,1,2].map(k=>q[3][k]-q[0][k]);let n=[e[1]*f[2]-e[2]*f[1],e[2]*f[0]-e[0]*f[2],e[0]*f[1]-e[1]*f[0]];const l=hypot(n[0],n[1],n[2])||1;
    n=n.map(v=>v/l);if(n[0]*want[0]+n[1]*want[1]+n[2]*want[2]<0)n=n.map(v=>-v);this.quad(q,n);
  }
  /** Turns a profile of [across, radius] points round the axle. */
  lathe(profile:number[][],segments:number,facing:1|-1,smooth=true){
    const normal=profile.map((_,i)=>{const a=profile[max(0,i-1)],c=profile[min(profile.length-1,i+1)],x=-(c[1]-a[1]),r=c[0]-a[0],l=hypot(x,r)||1;return [facing*-x/l,facing*-r/l]});
    for(let i=0;i<profile.length-1;i++){
      const c=profile[i],d=profile[i+1],u=d[1]-c[1],w=-(d[0]-c[0]),l=hypot(u,w)||1,hard=[facing*u/l,facing*w/l];
      for(let j=0;j<segments;j++){
        const q:number[][]=[],n:number[][]=[];
        for(const [a,b] of [[i,j],[i+1,j],[i+1,j+1],[i,j+1]]){const t=2*PI*b/segments,m=smooth?normal[a]:hard;q.push([profile[a][0],cos(t)*profile[a][1],sin(t)*profile[a][1]]);n.push([m[0],cos(t)*m[1],sin(t)*m[1]])}
        this.quad(q,n);
      }
    }
  }
  geometry(mirror:number){
    const p=Float32Array.from(this.p),n=Float32Array.from(this.n);
    if(mirror<0)for(let i=0;i<p.length;i+=9){for(let k=0;k<9;k+=3){p[i+k]*=-1;n[i+k]*=-1}for(let k=0;k<3;k++){let t=p[i+3+k];p[i+3+k]=p[i+6+k];p[i+6+k]=t;t=n[i+3+k];n[i+3+k]=n[i+6+k];n[i+6+k]=t}}
    const g=new T.BufferGeometry();g.setAttribute("position",new T.BufferAttribute(p,3));g.setAttribute("normal",new T.BufferAttribute(n,3));return g;
  }
}
type Section={at:number;half:number;x:number;deep:number};
/** One spoke, swept from the hub to the rim: a crowned face, bevels and flanks. */
function spoke(face:Shape,side:Shape,r0:number,r1:number,steps:number,shape:(t:number)=>Section){
  const cut=(t:number)=>{const {at,half,x,deep}=shape(t),r=r0+(r1-r0)*t,c=[cos(at),sin(at)],q=[-sin(at),cos(at)],P=(dx:number,h:number)=>[x-dx,c[0]*r+q[0]*h,c[1]*r+q[1]*h];
    return {q,p:[P(deep,-half*1.18),P(half*.34,-half*1.04),P(0,-half*.66),P(0,half*.66),P(half*.34,half*1.04),P(deep,half*1.18)]}};
  for(let j=0;j<steps;j++){const a=cut(j/steps),b=cut((j+1)/steps);
    for(let e=0;e<5;e++)(e===0||e===4?side:face).flat([a.p[e],b.p[e],b.p[e+1],a.p[e+1]],e===2?[1,0,0]:[.4,a.q[0]*(e-2),a.q[1]*(e-2)])}
}
function bolts(into:Shape,count:number,ring:number,size:number,from:number,to:number,sides=6){
  for(let i=0;i<count;i++){const a=2*PI*(i+.5)/count,c=[cos(a)*ring,sin(a)*ring];
    for(let j=0;j<sides;j++){const u=2*PI*j/sides,v=2*PI*(j+1)/sides,p=(w:number,x:number)=>[x,c[0]+cos(w)*size,c[1]+sin(w)*size];
      into.flat([p(u,from),p(v,from),p(v,to),p(u,to)],[0,cos((u+v)/2),sin((u+v)/2)]);into.flat([p(u,to),p(v,to),[to,c[0],c[1]],[to,c[0],c[1]]],[1,0,0])}}
}
/** The tyre: a carcass, and for loose ground real rubber blocks standing off it. */
function tyre(shape:Shape,lugs:Shape,R:number,W:number,rim:number,kind:TyreId){
  const knobbly=kind==="mud"||kind==="terrain",depth=kind==="mud"?.021:kind==="terrain"?.012:0,r=R-depth,k=min(1.4,(r-rim)/.08),flat=knobbly?.80:.86;
  shape.lathe([[W*.84,rim+.002],[W*.95,rim+.014*k],[W*.99,rim+.034*k],[W,rim+(r-rim)*.55],[W*.985,r-.026*k],[W*.945,r-.010*k],[W*flat,r-.002],[W*.4,r],[0,r],[-W*.4,r],[-W*flat,r-.002],[-W*.945,r-.010*k],[-W*.985,r-.026*k],[-W,rim+(r-rim)*.55],[-W*.95,rim+.014*k],[-W*.84,rim+.002]],80,1);
  if(!knobbly)return;
  const block=(x0:number,x1:number,a0:number,a1:number,skew:number,low=r-.006,high=R)=>{
    const P=(x:number,a:number,q:number)=>[x,cos(a)*q,sin(a)*q],mid=(a0+a1)/2+skew/2,s=.10,xi=x0+(x1-x0)*s,xo=x1-(x1-x0)*s,d=(a1-a0)*s,top=[P(xi,a0+d,high),P(xo,a0+skew+d,high),P(xo,a1+skew-d,high),P(xi,a1-d,high)],base=[P(x0,a0,low),P(x1,a0+skew,low),P(x1,a1+skew,low),P(x0,a1,low)],up=[0,cos(mid),sin(mid)],along=[0,-sin(mid),cos(mid)];
    lugs.flat(top,up);lugs.flat([base[0],base[1],top[1],top[0]],along.map(v=>-v));lugs.flat([base[3],base[2],top[2],top[3]],along);lugs.flat([base[0],base[3],top[3],top[0]],[-1,0,0]);lugs.flat([base[1],base[2],top[2],top[1]],[1,0,0]);
  };
  const n=kind==="mud"?22:34,step=2*PI/n;
  for(let i=0;i<n;i++){const a=i*step;
    for(const s of [-1,1]){
      const b=a+(s>0?step*.5:0),wide=step*(kind==="mud"?.56:.66)*(i%2&&kind==="mud"?.82:1);
      block(s>0?W*.52:-W*1.015,s>0?W*1.015:-W*.52,b,b+wide,0);
      // Shoulder lugs carry on down the sidewall and bite at an angle.
      if(kind==="mud")block(s>0?W*.93:-W*1.05,s>0?W*1.05:-W*.93,b+wide*.1,b+wide*.9,0,R-.060,R-.012);
      block(s>0?W*.05:-W*.43,s>0?W*.43:-W*.05,b+step*.18,b+step*(kind==="mud"?.62:.74),s*step*.24);
    }}
}
/** Builds a complete wheel in metres, axle along x, outside face towards +x. */
function build(set:WheelSet,R:number,width:number){
  const face=new Shape(),dark=new Shape(),lip=new Shape(),steel=new Shape(),rubber=new Shape(),lugs=new Shape();
  const W=width/2,off=set.tyre==="mud"||set.tyre==="terrain",ratio=(off?.655:.735)+set.size*.034,rim=R*ratio,k=rim/.27,id=set.rim==="factory"?"twin":set.rim;
  tyre(rubber,lugs,R,W,rim,set.tyre);
  const deep=id==="dish"?.60:id==="beadlock"?.20:id==="rally"?.34:.18,floor=W*(.84-deep);
  // Lip, then the barrel seen between the spokes.
  (id==="dish"||id==="mesh"?lip:face).lathe([[W*.86,rim+.010*k],[W*.895,rim+.004*k],[W*.89,rim-.006*k],[W*.86,rim-.013*k],[W*.80,rim-.016*k],[floor,rim-.024*k]],80,-1);
  dark.lathe([[floor,rim-.024*k],[W*.1,rim-.040*k],[-W*.5,rim-.034*k],[-W*.88,rim-.004*k]],64,-1);
  const r0=.050*k,r1=rim-.020*k,X=(t:number)=>floor-.012*k+.022*k*pow(t,2)-(id==="rally"?.030*k*sin(t*PI*.9):.006*k*sin(t*PI));
  const straight=(count:number,half:(t:number)=>number,thick:number,bend=0,steps=8)=>{for(let i=0;i<count;i++)spoke(face,dark,r0,r1,steps,t=>({at:2*PI*i/count+bend*t*t,half:half(t)*k,x:X(t),deep:(thick-.010*t)*k}))};
  if(id==="twin")for(let i=0;i<5;i++)for(const o of [-1,1])spoke(face,dark,r0,r1,10,t=>({at:2*PI*i/5+o*(.115+.165*pow(t,.85)-.045*t*t),half:(.0125-.0045*t+.004*pow(t,7))*k,x:X(t),deep:(.038-.014*t)*k}));
  else if(id==="ten")straight(10,t=>.0130-.0050*t+.0055*pow(t,8),.040);
  else if(id==="rally")straight(6,t=>.0250-.0050*t+.0100*pow(t,5),.046);
  else if(id==="turbine")straight(18,t=>.0072+.0040*t+.0040*pow(t,8),.034,.34);
  else if(id==="dish")straight(5,t=>.0330-.0060*t+.0080*pow(t,4),.050);
  else if(id==="mesh"){for(let i=0;i<14;i++)for(const o of [-1,1])spoke(face,dark,r0*1.25,r1,8,t=>({at:2*PI*i/14+o*.36*t,half:(.0056-.0010*t)*k,x:X(t)-(o>0?.0025*k:0),deep:.020*k}))}
  else{
    // Beadlock: a pressed steel disc with eight windows and a bolted outer ring.
    straight(8,t=>.0290+.0140*t*t,.030);face.lathe([[floor+.012*k,r1-.050*k],[floor+.014*k,r1-.026*k],[floor+.006*k,r1]],72,-1);
    lip.lathe([[W*.90,rim-.016*k],[W*.965,rim-.012*k],[W*.972,rim+.014*k],[W*.93,rim+.022*k]],72,-1,false);bolts(steel,24,rim+.001*k,.0052*k,W*.96,W*.96+.007*k);
  }
  if(id==="mesh"||id==="dish")bolts(steel,id==="mesh"?28:20,rim-.022*k,.0034*k,W*.80-.012*k,W*.80+.004*k);
  // Hub, wheel nuts and centre cap.
  const hub=X(0)+.004*k;face.lathe([[hub-.055*k,.074*k],[hub-.012*k,.070*k],[hub,.062*k],[hub+.001*k,.034*k]],48,-1);
  bolts(steel,id==="beadlock"||id==="rally"?6:5,.0500*k,.0078*k,hub-.004*k,hub+.014*k);
  dark.lathe([[hub,.034*k],[hub+.014*k,.032*k],[hub+.018*k,.026*k],[hub+.019*k,.0005]],36,-1);
  return {face,dark,lip,steel,rubber,lugs,behind:X(0)-.060*k};
}
type Place={spin:T.Object3D;radius:number;axis:"x"|"z";side:number;width:number;units:number};
/** Parts of the car's own wheel that a new wheel replaces. The brake stays. */
export type OwnWheel={rim:T.Object3D[];tyre:T.Object3D[];hasDisc:boolean};
export function customWheels(places:Place[],own:OwnWheel[]){
  let applied="",groups:T.Group[]=[],owned:{dispose():void}[]=[];
  const clear=()=>{groups.forEach(g=>g.removeFromParent());owned.forEach(o=>o.dispose());groups=[];owned=[]};
  return {
    /** Rebuilds only when the choice changes. Returns the rim material's paint key. */
    apply(set:WheelSet,bodyColor:string){
      const key=JSON.stringify(set);if(key===applied)return;applied=key;clear();
      const all=set.rim!=="factory"||set.size>0,rubberOnly=!all&&set.tyre!=="road",change=all||rubberOnly;
      const color=set.color||bodyColor,shine=T.MathUtils.clamp(new T.Color(color).getHSL({h:0,s:0,l:0}).l*1.6,0,1);
      const make=(m:T.Material)=>{owned.push(m);if(m instanceof T.MeshStandardMaterial)mirrorCoat(m);return m};
      const face=make(new T.MeshStandardMaterial({color,metalness:.55+.4*shine,roughness:.26-.10*shine,envMapIntensity:1.25}));
      const lip=make(new T.MeshStandardMaterial({color:"#dfe3e6",metalness:1,roughness:.11,envMapIntensity:1.3})),dark=make(new T.MeshStandardMaterial({color:new T.Color(color).multiplyScalar(.30),metalness:.6,roughness:.42}));
      const steel=make(new T.MeshStandardMaterial({color:"#b9bec3",metalness:.95,roughness:.28})),lug=make(new T.MeshStandardMaterial({color:"#0b0c0c",metalness:0,roughness:.93,envMapIntensity:.4})),disc=make(new T.MeshStandardMaterial({color:"#6f7276",metalness:.95,roughness:.36,side:T.DoubleSide}));
      const cache=new Map<string,ReturnType<typeof build>>();
      places.forEach((w,i)=>{
        const mine=own[i];for(const o of mine.rim)o.visible=!all&&!(rubberOnly&&!mine.tyre.length);for(const o of mine.tyre)o.visible=!change;
        if(!change)return;
        const size=w.radius.toFixed(3)+"/"+w.width.toFixed(3);let made=cache.get(size);if(!made)cache.set(size,made=build(set,w.radius,w.width));
        const g=new T.Group();g.name="Custom wheel";if(w.axis==="z")g.rotation.y=-PI/2;g.scale.setScalar(1/w.units);
        const withRim=all||!mine.tyre.length,put=(shape:Shape,m:T.Material)=>{if(!shape.p.length)return null;const geometry=shape.geometry(w.side),mesh=new T.Mesh(geometry,m);mesh.castShadow=mesh.receiveShadow=true;owned.push(geometry);g.add(mesh);return mesh};
        const carcass=put(made.rubber,lug);put(made.lugs,lug);
        if(withRim){put(made.face,face);put(made.dark,dark);put(made.lip,lip);put(made.steel,steel)}
        if(withRim&&!mine.hasDisc){const plate=new T.RingGeometry(w.radius*.22,w.radius*.52,48).rotateY(PI/2).translate(w.side*Math.min(w.width*.12,made.behind),0,0),mesh=new T.Mesh(plate,disc);owned.push(plate);g.add(mesh)}
        w.spin.add(g);groups.push(g);g.updateWorldMatrix(true,true);
        if(carcass&&(set.tyre==="road"||set.tyre==="slick")){const base=make(new T.MeshStandardMaterial({color:"#0e0f10",roughness:.86,envMapIntensity:.45})) as T.MeshStandardMaterial;carcass.material=make(rubberDetail(base,carcass,g,w.radius))}
      });
    },
    dispose:clear,
  };
}
/** Sorts a wheel's meshes into rim, tyre and brake by the names their makers gave them. */
export function sortWheel(root:T.Object3D):OwnWheel{
  const out:OwnWheel={rim:[],tyre:[],hasDisc:false};
  root.traverse(o=>{if(!(o instanceof T.Mesh))return;const name=((o.material as T.Material).name||"")+" "+o.name;
    if(/tyre|tire|tread|rubber/i.test(name))out.tyre.push(o);else if(/disc|brake|rotor|calip/i.test(name))out.hasDisc=true;else out.rim.push(o)});
  return out;
}
