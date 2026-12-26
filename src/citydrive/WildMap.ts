// Wild Coast: the off-road square in the west of the world, 2 x 2 km. Pure data and
// maths, so physics, the picture, the map and the tests all read the same ground.
import {fbm,smoothstep} from "./Noise.ts";

export type WildSpot={x:number;z:number;name:string;note:string};
export type Trail={name:string;closed:boolean;half:number;x:Float32Array;z:Float32Array;s:Float32Array;mud:Float32Array};
const {abs,min,max,floor,hypot,sin,atan2}=Math;
const clamp=(v:number,a:number,b:number)=>v<a?a:v>b?b:v,mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const hash=(x:number,z:number)=>{let h=Math.imul(x|0,374761393)+Math.imul(z|0,668265263)|0;h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967296};

export const wildHalf=1024,wildCell=2,wildGrid=wildHalf*2/wildCell+1;
/** Where the middle of the square lies in the world. */
export const wildX=-3072;
export const inWild=(x:number,z:number)=>x<wildX+wildHalf&&abs(z)<wildHalf;
/** The shoreline. The sea lies to the north, where the sun goes down. */
export const wildCoast=(x:number)=>-640+55*sin((x-wildX)/240+.6)+24*sin((x-wildX)/91+2);
export const wildLakes=[
  {name:"Heron Lake",x:wildX-360,z:45,halfX:150,halfZ:112,level:13.5,deep:6},
  {name:"Eagle Tarn",x:wildX+420,z:468,halfX:88,halfZ:70,level:43,deep:5},
] as const;
type Lake=(typeof wildLakes)[number];
/** 0 in the middle of a lake and 1 along its shore. */
export function lakeEdge(l:Lake,x:number,z:number){const u=(x-l.x)/l.halfX,v=(z-l.z)/l.halfZ,a=atan2(v,u);return hypot(u,v)/(1+.09*sin(3*a+l.x-wildX)+.05*sin(5*a+1.3)+.025*sin(9*a))}

/** Smooth curve through the given points, sampled every few metres. */
function curve(points:readonly (readonly [number,number])[],closed:boolean,step=3){
  const n=points.length,at=(i:number)=>closed?points[(i%n+n)%n]:points[clamp(i,0,n-1)],xs:number[]=[],zs:number[]=[];
  for(let i=0;i<(closed?n:n-1);i++){
    const [a,b,c,d]=[at(i-1),at(i),at(i+1),at(i+2)],count=max(4,Math.round(hypot(c[0]-b[0],c[1]-b[1])/1.5));
    for(let k=0;k<count;k++){const t=k/count,t2=t*t,t3=t2*t,f=(j:0|1)=>.5*(2*b[j]+(c[j]-a[j])*t+(2*a[j]-5*b[j]+4*c[j]-d[j])*t2+(3*b[j]-a[j]-3*c[j]+d[j])*t3);xs.push(f(0));zs.push(f(1))}
  }
  const last=closed?at(0):at(n-1);xs.push(last[0]);zs.push(last[1]);
  const x=[xs[0]],z=[zs[0]],s=[0];let far=0,due=step;
  for(let i=1;i<xs.length;i++){const l=hypot(xs[i]-xs[i-1],zs[i]-zs[i-1]);while(far+l>=due){const t=(due-far)/l;x.push(mix(xs[i-1],xs[i],t));z.push(mix(zs[i-1],zs[i],t));s.push(due);due+=step}far+=l}
  return {x:Float32Array.from(x),z:Float32Array.from(z),s:Float32Array.from(s)};
}
// Points below are measured from the middle of the square.
const coast=(x:number)=>wildCoast(x+wildX),place=(p:readonly (readonly [number,number])[])=>p.map(([x,z])=>[x+wildX,z] as const);
const beachLine=[270,180,90,0,-90,-180,-270,-360].map(x=>[x,coast(x)+27] as const);
const river=curve(place([[-318,-52],[-250,-130],[-190,-215],[-128,-318],[-70,-430],[-26,-545],[-6,-640],[0,-760]]),false,3);
const riverLength=river.s[river.s.length-1];
const riverLevel=(s:number)=>mix(wildLakes[0].level-.1,.05,smoothstep(s/riverLength,.02,.80));
/** Trails: name, points, closed, and muddy stretches as shares of the length. */
const plans:readonly [string,readonly (readonly [number,number])[],boolean,readonly (readonly [number,number,number])[]][]=[
  ["Mud Run",[[150,20],[172,-118],[92,-238],[-18,-305],[-122,-332],[-240,-326],[-400,-268],[-540,-150],[-592,20],[-540,184],[-402,254],[-240,226],[-118,152],[0,118],[90,96]],true,[[.075,.155,1],[.335,.43,1],[.52,.57,.8],[.70,.76,.9],[.86,.93,1]]],
  ["Ridge Trail",[[150,20],[288,62],[422,132],[560,244],[602,402],[530,560],[402,604],[290,545],[250,420],[182,300],[122,184],[90,96]],false,[[.72,.80,.8]]],
  ["Beach Run",[[172,-118],[268,-222],[330,-360],[332,-500],...beachLine,[-455,coast(-455)+70],[-492,-400],[-400,-268]],false,[]],
  ["Dune Hop",[[332,-500],[452,coast(452)+92],[590,-500],[690,-380],[662,-222],[520,-128],[392,-42],[288,62]],false,[[.86,.92,.7]]],
  ["Coast Gate",[[1026,60],[930,34],[800,-44],[660,-76],[520,-128]],false,[]],
  ["Bog Forest",[[-540,184],[-642,330],[-566,500],[-384,584],[-182,562],[-62,442],[-4,284],[0,118]],false,[[.10,.22,1],[.36,.50,1],[.66,.78,1]]],
];
export const wildRiver={...river,level:Float32Array.from(river.s,riverLevel),width:Float32Array.from(river.s,s=>5.2+4.4*smoothstep(s/riverLength,.1,.9)+1.2*sin(s*.05))};
export const wildTrails:readonly Trail[]=plans.map(([name,points,closed,wet])=>{
  const c=curve(place(points),closed),length=c.s[c.s.length-1],mud=c.s.map(s=>{const t=s/length;let m=0;for(const [a,b,k] of wet)m=max(m,k*smoothstep(t,a,a+.012)*(1-smoothstep(t,b-.012,b)));return m});
  return {name,closed,half:3.3,...c,mud};
});
/** Table-top jumps on the dune trail: where, how high and how long. */
export const gateHeight=92;
const jumps=[[.30,1.25,17],[.42,1.5,19],[.55,1.1,16]] as const;

/** Land before lakes, river and trails. Also gives the country around the square its edge. */
export function wildInland(wx:number,z:number){
  const d=z-wildCoast(wx),x=wx-wildX;
  if(d<0)return max(-13,d*.052-.05);
  const dunes=2.9*fbm(x/34+9,z/22,3)*smoothstep(d,46,84)*(1-smoothstep(d,120,215));
  const beach=min(d,95)*.034+dunes,rise=smoothstep(d,95,330);
  const rolling=9+30*(fbm(x/230+3,z/230-7,4)-.32)+5*(fbm(x/52,z/52,3)-.5);
  const ridge=1-abs(2*fbm(x/420-4,z/420+11,4)-1),hills=78*ridge*ridge*smoothstep(z,60,620)*(.35+.65*smoothstep(x,-300,360));
  const rim=smoothstep(max(abs(x),z),830,1010)*(70+55*fbm(x/120,z/120,3));
  const h=beach+rise*(max(1.5,rolling)+hills)+rim*smoothstep(d,40,260);
  // A level saddle where the road from the east comes in.
  return mix(h,gateHeight,1-smoothstep(hypot(x-1024,z-60),80,330));
}
function lakes(x:number,z:number,h:number){
  for(const l of wildLakes){
    if(abs(x-l.x)>l.halfX*4||abs(z-l.z)>l.halfZ*4)continue;const q=lakeEdge(l,x,z);
    // The land falls gently towards the water instead of dropping into a bowl.
    h=min(h,l.level+2+22*max(0,q-1.15)+60*max(0,q-2.4)**2);if(q>=1.75)continue;
    h=mix(max(h,l.level+1+.5*fbm(x/30,z/30,2)),h,smoothstep(q,1.22,1.75));
    h=mix(l.level-l.deep*smoothstep(1-q,0,.45)-.2,h,smoothstep(q,.98,1.11));
  }
  return h;
}
export type Wild={
  height:Float32Array;
  /** Per cell: trail, mud, sand, and distance across the trail (128 = centre line, 14 steps a metre). */
  cover:Uint8Array;
  /** Water surface over each cell, or -99 where it is dry. */
  water:Float32Array;
};
let baked:Wild|undefined,work:Generator<void,Wild>|undefined;
/** The region is worked out once. Asking for it finishes the work at once. */
export function wild():Wild{
  if(baked)return baked;work??=bake();for(;;){const step=work.next();if(step.done)return baked=step.value}
}
/** Does a little of that work, for at most `ms` milliseconds. True once it is all done. */
export function prepareWild(ms:number){
  if(baked)return true;work??=bake();const until=performance.now()+ms;
  while(performance.now()<until){const step=work.next();if(step.done){baked=step.value;return true}}
  return false;
}
function* bake():Generator<void,Wild>{
  const n=wildGrid,height=new Float32Array(n*n),cover=new Uint8Array(n*n*4),water=new Float32Array(n*n).fill(-99),X=(i:number)=>i*wildCell-wildHalf+wildX,Z=(i:number)=>i*wildCell-wildHalf;
  // Relief is worked out every 4 m and filled in between. The shores of the lakes stay exact.
  for(let j=0;j<n;j+=2){for(let i=0;i<n;i+=2)height[j*n+i]=wildInland(X(i),Z(j));for(let i=1;i<n;i+=2)height[j*n+i]=(height[j*n+i-1]+height[j*n+i+1])/2;yield}
  for(let j=1;j<n;j+=2)for(let i=0;i<n;i++)height[j*n+i]=(height[(j-1)*n+i]+height[(j+1)*n+i])/2;
  for(let j=0;j<n;j++){for(let i=0;i<n;i++)height[j*n+i]=lakes(X(i),Z(j),height[j*n+i]);if(j%64===0)yield}
  const near=(x:number,z:number,r:number,visit:(k:number,d:number,dx:number,dz:number)=>void)=>{
    const a0=max(0,floor((x-wildX-r+wildHalf)/wildCell)),a1=min(n-1,Math.ceil((x-wildX+r+wildHalf)/wildCell)),b0=max(0,floor((z-r+wildHalf)/wildCell)),b1=min(n-1,Math.ceil((z+r+wildHalf)/wildCell));
    for(let b=b0;b<=b1;b++)for(let a=a0;a<=a1;a++){const dx=X(a)-x,dz=Z(b)-z,d=hypot(dx,dz);if(d<=r)visit(b*n+a,d,dx,dz)}
  };
  // The river cuts its own valley: a bed below the surface and banks that slope to the land.
  const best=new Float32Array(n*n).fill(1e9),level=new Float32Array(n*n),flow=new Float32Array(n*n);
  river.x.forEach((x,i)=>near(x,river.z[i],34,(k,d)=>{if(d<best[k]){best[k]=d;level[k]=riverLevel(river.s[i]);flow[k]=river.s[i]}}));
  for(let k=0;k<n*n;k++)if(best[k]<1e8){
    const w=5.2+4.4*smoothstep(flow[k]/riverLength,.1,.9)+1.2*sin(flow[k]*.05),d=best[k],pool=.55+.42*sin(flow[k]*.043+1);
    const bed=level[k]-pool*(1-min(1,(d/w)**2))-.02,bank=max(level[k]+.35+(d-w)*.10,mix(level[k]+.4,height[k],smoothstep(d,w,30)));
    height[k]=d<w?bed:mix(bed,min(max(height[k],level[k]+.3),bank),smoothstep(d,w,w+5));
  }
  const lookup=(field:Float32Array,x:number,z:number)=>{const u=clamp((x-wildX+wildHalf)/wildCell,0,n-1.001),v=clamp((z+wildHalf)/wildCell,0,n-1.001),a=floor(u),b=floor(v),s=u-a,t=v-b,k=b*n+a;return mix(mix(field[k],field[k+1],s),mix(field[k+n],field[k+n+1],s),t)};
  yield;
  // Trails follow the land, but evenly: every bump longer than a car is worn away.
  const weight=new Float32Array(n*n),target=new Float32Array(n*n),closest=new Float32Array(n*n).fill(1e9);
  for(const t of wildTrails){
    yield;const m=t.x.length;let y=Float32Array.from(t.x,(x,i)=>lookup(height,x,t.z[i]));
    const wrap=(i:number)=>t.closed?((i%(m-1))+(m-1))%(m-1):clamp(i,0,m-1);
    for(const r of [9,6,3]){const next=new Float32Array(m);for(let i=0;i<m;i++){let sum=0,all=0;for(let q=-r;q<=r;q++){const w=r+1-abs(q);sum+=y[wrap(i+q)]*w;all+=w}next[i]=sum/all}y=next}
    const length=t.s[m-1];
    // Fords stay shallow, and no bank is steeper than a loaded pickup can climb.
    for(let i=0;i<m;i++){let ford=99;for(let k=0;k<river.x.length;k+=2)if(hypot(river.x[k]-t.x[i],river.z[k]-t.z[i])<11)ford=min(ford,riverLevel(river.s[k]));if(ford<90)y[i]=min(y[i],ford-.24)}
    for(let pass=0;pass<(t.closed?2:1);pass++){for(let i=1;i<m;i++)y[i]=min(y[i],y[i-1]+.72);for(let i=m-2;i>=0;i--)y[i]=min(y[i],y[i+1]+.72);if(t.closed)y[0]=y[m-1]=min(y[0],y[m-1])}
    {const next=y.slice();for(let i=0;i<m;i++){let sum=0,all=0;for(let q=-2;q<=2;q++){const w=3-abs(q);sum+=y[wrap(i+q)]*w;all+=w}next[i]=sum/all}y=next}
    for(let i=0;i<m;i++){
      // Mud holes lie a little low, and the rest rolls gently.
      let up=0;
      if(t.name==="Dune Hop")for(const [at,high,long] of jumps){const d=t.s[i]-at*length;if(d>-long&&d<long)up=max(up,high*(d<0?smoothstep(d,-long,-2):1-smoothstep(d,3,long)))}
      y[i]+=up-t.mud[i]*(.22+.10*sin(t.s[i]*.31))+.07*sin(t.s[i]*.44)*(1-t.mud[i]);
    }
    for(let i=0;i<m;i++){
      const a=wrap(i-1),b=wrap(i+1),dx=t.x[b]-t.x[a],dz=t.z[b]-t.z[a],l=hypot(dx,dz)||1,nx=-dz/l,nz=dx/l;
      near(t.x[i],t.z[i],t.half+8.5,(k,d,ox,oz)=>{
        const w=(1-smoothstep(d,t.half+.4,t.half+8.5))**2+1e-4;weight[k]+=w;target[k]+=w*y[i];
        const c=k*4;if(d<closest[k]){closest[k]=d;cover[c+3]=clamp(Math.round(128+(ox*nx+oz*nz)*14),0,255);cover[c+1]=Math.round(255*t.mud[i]*(1-smoothstep(d,t.half+.6,t.half+4)))}
      });
    }
  }
  for(let k=0;k<n*n;k++){
    if(k%8192===0)yield;
    if(weight[k]){const d=closest[k],t=wildTrails[0].half;height[k]=mix(target[k]/weight[k],height[k],smoothstep(d,t+.4,t+8.5));cover[k*4]=Math.round(255*(1-smoothstep(d,t-.9,t+1.5)))}
    const x=X(k%n),z=Z(floor(k/n)),d=z-wildCoast(x);
    cover[k*4+2]=Math.round(255*(1-smoothstep(d+10*(fbm(x/19,z/19,2)-.5),96,150)));
    if(d<60)water[k]=0;
    for(const l of wildLakes)if(abs(x-l.x)<l.halfX*1.3&&abs(z-l.z)<l.halfZ*1.3&&lakeEdge(l,x,z)<1.14)water[k]=l.level;
    if(best[k]<13&&water[k]<level[k])water[k]=level[k];
  }
  return {height,cover,water};
}
const cellAt=(x:number,z:number)=>{const u=clamp((x-wildX+wildHalf)/wildCell,0,wildGrid-1.001),v=clamp((z+wildHalf)/wildCell,0,wildGrid-1.001),a=floor(u),b=floor(v);return {k:b*wildGrid+a,s:u-a,t:v-b}};
export function wildGround(x:number,z:number){
  const {height}=wild(),{k,s,t}=cellAt(x,z);
  // The same diagonal as the drawn ground, so wheels and earth always agree.
  const b=height[k+1],c=height[k+wildGrid],d=height[k+wildGrid+1];
  return s+t<1?height[k]+s*(b-height[k])+t*(c-height[k]):d+(1-s)*(c-d)+(1-t)*(b-d);
}
const layer=(field:0|1|2,x:number,z:number)=>{const {cover}=wild(),{k,s,t}=cellAt(x,z),n=wildGrid;return mix(mix(cover[k*4+field],cover[(k+1)*4+field],s),mix(cover[(k+n)*4+field],cover[(k+n+1)*4+field],s),t)/255};
/** Depth of water over the ground, in metres. */
export function wildDepth(x:number,z:number){const {water}=wild(),{k,s,t}=cellAt(x,z),w=water[(t>.5?k+wildGrid:k)+(s>.5?1:0)];return w<-90?0:max(0,w-wildGround(x,z))}
export type Feel={trail:number;mud:number;sand:number;water:number;grip:number;drag:number};
/** What the ground does to a tyre: grip, and how hard it is to push through. */
export function wildFeel(x:number,z:number):Feel{
  const trail=layer(0,x,z),mud=layer(1,x,z),sand=layer(2,x,z)*(1-mud),water=wildDepth(x,z),damp=sand*(1-smoothstep(wildGround(x,z),.35,1.2));
  // Packed earth holds best, then turf, then wet sand, dry sand and mud.
  const grip=mix(mix(mix(.62,.76,trail),mix(.52,.66,damp),sand),.43,mud)*(1-.16*min(1,water*2.2));
  return {trail,mud,sand,water,grip,drag:.22+.26*(1-trail)+sand*mix(.75,.25,damp)+mud*1.35+min(6,water*water*9+water*1.5)};
}

export type WildTree={x:number;z:number;y:number;height:number;kind:0|1|2|3;turn:number;tone:number};
export type Boulder={x:number;z:number;y:number;r:number;turn:number;tall:number;tone:number};
export type WildSolid={x:number;z:number;halfX:number;halfZ:number};
export const wildCamp={x:wildX+196,z:52};
/** Buildings and large things a car cannot pass. */
export const wildSolids:readonly WildSolid[]=[{x:214,z:66,halfX:5.4,halfZ:4.2},{x:178,z:74,halfX:2.2,halfZ:1.6},{x:-60,z:coast(-60)+72,halfX:4.4,halfZ:3.4},{x:150,z:coast(150)+60,halfX:1.5,halfZ:1.5},{x:560,z:206,halfX:2.4,halfZ:2.4}].map(o=>({...o,x:o.x+wildX}));
let planted:{woods:WildTree[];palms:WildTree[];rocks:Boulder[];cells:Map<number,(WildTree|Boulder)[]>}|undefined;
const bucket=32,cellKey=(a:number,b:number)=>(a+256)*1024+b+256;
export function wildScenery(){
  if(planted)return planted;
  const {cover}=wild(),woods:WildTree[]=[],palms:WildTree[]=[],rocks:Boulder[]=[],cells=new Map<number,(WildTree|Boulder)[]>();
  const put=(o:WildTree|Boulder)=>{const k=cellKey(floor(o.x/bucket),floor(o.z/bucket)),l=cells.get(k);if(l)l.push(o);else cells.set(k,[o])};
  // Room beside the trail, measured straight from the baked map.
  const clear=(x:number,z:number,r:number)=>{for(const [a,b] of [[0,0],[r,0],[-r,0],[0,r],[0,-r]]){const {k}=cellAt(x+a,z+b);if(cover[k*4]>8)return false}return !wildSolids.some(s=>abs(x-s.x)<s.halfX+r+3&&abs(z-s.z)<s.halfZ+r+3)&&hypot(x-wildCamp.x,z-wildCamp.z)>26};
  const steep=(x:number,z:number)=>hypot(wildGround(x+2,z)-wildGround(x-2,z),wildGround(x,z+2)-wildGround(x,z-2))/4;
  const step=8.4,count=floor(2000/step);
  for(let b=0;b<count;b++)for(let a=0;a<count;a++){
    const id=hash(a*31+7,b*17+3),x=wildX-1000+(a+.1+.8*id)*step,z=-1000+(b+.1+.8*hash(a*13,b*29+5))*step,d=z-wildCoast(x);if(d<48)continue;
    const thick=smoothstep(fbm(x/150+30,z/150-12,3),.40,.60),palmy=d<150;
    const density=palmy?(d>62?.075:.02):mix(.05,.50,thick)*(1-.5*smoothstep(z,500,900)*0);
    if(hash(a*7+1,b*11+9)>density)continue;
    const shrub=!palmy&&hash(a+5,b+77)<.24;if(!clear(x,z,shrub?1.6:palmy?2.6:3.4)||wildDepth(x,z)>0)continue;
    const y=wildGround(x,z);if(steep(x,z)>.62||wildLakes.some(l=>lakeEdge(l,x,z)<1.08))continue;
    const size=hash(a*23,b*41),grove=fbm(x/210-9,z/210+4,2),tree:WildTree={x,z,y:y-.05,turn:id*6.28,tone:size,kind:0,height:0};
    if(palmy){tree.kind=0;tree.height=6.5+size*4.5;palms.push(tree)}
    else{tree.kind=shrub?3:grove>.55?0:hash(a*3,b*5)<.72?1:2;tree.height=tree.kind===3?1.3+size*1.6:tree.kind===0?16+size*11:tree.kind===1?9+size*6.5:11+size*8;woods.push(tree)}
    put(tree);
  }
  for(let i=0;i<620;i++){
    const x=wildX-950+1900*hash(i,901),z=-560+1500*hash(i,407),r=.45+1.5*hash(i,55)**2.4,wet=wildDepth(x,z);
    if(wet>.8||z-wildCoast(x)<8||!clear(x,z,r+2.4))continue;const hilly=steep(x,z);if(hilly<.10&&hash(i,3)>.28)continue;
    const rock:Boulder={x,z,y:wildGround(x,z)-r*.28,r,turn:hash(i,8)*6.28,tall:.62+.5*hash(i,12),tone:hash(i,21)};rocks.push(rock);if(r>.7)put(rock);
  }
  return planted={woods,palms,rocks,cells};
}
/** Trees and boulders close enough to touch. */
export function wildNear(x:number,z:number){return wildScenery().cells.get(cellKey(floor(x/bucket),floor(z/bucket)))??[]}
/** Radius of what a car would hit: a trunk, a boulder, or nothing for a shrub. */
export const wildRadius=(o:WildTree|Boulder)=>"r" in o?o.r*.86:o.kind===3?0:.016*o.height+.05;

export type TrailHit={trail:Trail;index:number;x:number;z:number;distance:number;yaw:number};
export function nearestTrail(x:number,z:number):TrailHit{
  let best:TrailHit|undefined,far=1e9;
  for(const trail of wildTrails)for(let i=0;i<trail.x.length-1;i++){
    const ax=trail.x[i],az=trail.z[i],dx=trail.x[i+1]-ax,dz=trail.z[i+1]-az,t=clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1),0,1),px=ax+dx*t,pz=az+dz*t,d=hypot(x-px,z-pz);
    if(d<far){far=d;best={trail,index:i,x:px,z:pz,distance:d,yaw:atan2(-dx,-dz)}}
  }
  return best!;
}
/** A point part of the way along a trail. */
function along(trail:number,share:number){const t=wildTrails[trail],i=Math.round((t.x.length-1)*share);return {x:t.x[i],z:t.z[i]}}
export const wildPlaces:readonly WildSpot[]=[
  {name:"Base Camp",x:wildX+150,z:20,note:"Where every trail begins"},
  {name:"River Ford",x:wildX-122,z:-332,note:"Drive through the water"},
  {name:"Sunset Beach",x:wildX-90,z:coast(-90)+27,note:"Sand, palms and the pink sky"},
  {name:"Heron Lake",...along(0,.405),note:"Mud on one side, water on the other"},
  {name:"Ridge Lookout",x:wildX+560,z:244,note:"The whole coast from above"},
  {name:"Eagle Tarn",x:wildX+402,z:604,note:"A quiet lake in the hills"},
  {name:"Bog Forest",...along(5,.17),note:"The deepest mud"},
  {name:"Dune Jumps",...along(3,.27),note:"Three table-tops in the sand"},
];
export const wildSpawn=(()=>{const t=wildTrails[0],i=6,dx=t.x[i+1]-t.x[i],dz=t.z[i+1]-t.z[i];return {x:t.x[i],z:t.z[i],yaw:atan2(-dx,-dz)}})();
export function wildRegion(wx:number,z:number){
  const x=wx-wildX;
  if(z-wildCoast(wx)<120)return "Sunset Beach";
  if(lakeEdge(wildLakes[0],wx,z)<1.5)return "Heron Lake";
  if(lakeEdge(wildLakes[1],wx,z)<1.7)return "Eagle Tarn";
  if(x>380&&z<-80)return "Dune Country";
  if(z>220)return x<60?"Bog Forest":"Ridge Trail";
  return x>90&&z<120?"Base Camp":"Mud Run";
}
/** 1 on the open beach, 0 inland: how strongly the evening glow takes over the sky. */
export const beachGlow=(x:number,z:number)=>x>wildX+wildHalf+300?0:(1-smoothstep(z-wildCoast(x),110,330))*(1-smoothstep(x-wildX,wildHalf-60,wildHalf+240))*smoothstep(z,-1500,-1000);

/** Distances to one destination along the trails, worked out once per destination. */
let field:{x:number;z:number;far:Float32Array;next:Int32Array}|undefined;
const nodes=(()=>{const list:{x:number;z:number}[]=[],links:number[][]=[],step=4;
  for(const t of wildTrails){let last=-1;for(let i=0;i<t.x.length;i=i+step<t.x.length||i===t.x.length-1?i+step:t.x.length-1){const id=list.length;list.push({x:t.x[i],z:t.z[i]});links.push([]);if(last>=0){links[last].push(id);links[id].push(last)}last=id}}
  for(let a=0;a<list.length;a++)for(let b=a+1;b<list.length;b++)if(!links[a].includes(b)&&hypot(list[a].x-list[b].x,list[a].z-list[b].z)<7.5){links[a].push(b);links[b].push(a)}
  return {list,links}})();
const nearestNode=(x:number,z:number)=>{let best=0,far=1e9;nodes.list.forEach((n,i)=>{const d=hypot(n.x-x,n.z-z);if(d<far){far=d;best=i}});return best};
/** The way along the trails from one point to another. */
export function wildRoute(start:{x:number;z:number},end:{x:number;z:number},range=Infinity){
  if(!field||field.x!==end.x||field.z!==end.z){
    const n=nodes.list.length,far=new Float32Array(n).fill(1e9),next=new Int32Array(n).fill(-1),done=new Uint8Array(n);far[nearestNode(end.x,end.z)]=0;
    for(;;){let at=-1;for(let i=0;i<n;i++)if(!done[i]&&far[i]<1e9&&(at<0||far[i]<far[at]))at=i;if(at<0)break;done[at]=1;
      for(const k of nodes.links[at]){const d=far[at]+hypot(nodes.list[k].x-nodes.list[at].x,nodes.list[k].z-nodes.list[at].z);if(d<far[k]){far[k]=d;next[k]=at}}}
    field={x:end.x,z:end.z,far,next};
  }
  const out=[{x:start.x,z:start.z}];let at=nearestNode(start.x,start.z),gone=0;
  while(at>=0&&gone<range){const p=nodes.list[at],q=out[out.length-1];gone+=hypot(p.x-q.x,p.z-q.z);out.push({x:p.x,z:p.z});at=field.next[at]}
  if(at<0)out.push({x:end.x,z:end.z});return out;
}
/** The grass of the coast. It ends where the coast ends: beyond, the other half of the
 * world has ground and grass of its own, and tufts planted here would hang in the air. */
export function wildTuft(x:number,z:number,tone:number,out:{y:number;tall:number;tone:number}){
  out.tall=0;if(!inWild(x,z)||x<wildX-wildHalf)return;
  const f=wildFeel(x,z);out.y=wildGround(x,z)-.05;if(f.water>.02||f.mud>.15||f.trail>.35)return;
  if(f.sand>.45){if(f.sand<.98&&tone>.62||z-wildCoast(x)>58&&tone>.86){out.tall=.5+tone*.5;out.tone=.7+tone*.25}return}
  out.tall=(.30+.75*fbm(x/14,z/14,2)*(.45+.9*tone))*(1-f.trail);
}
