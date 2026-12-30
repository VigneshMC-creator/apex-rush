// Kaido: an 8 x 8 km free-roam world. This module is pure data and maths, so
// physics, rendering, GPS and the unit tests all read exactly the same world.
import {fbm,smoothstep} from "./Noise.ts";
import {gateHeight,inWild,wildHalf,wildInland,wildPlaces,wildRegion,wildX} from "./WildMap.ts";
export {fbm,smoothstep};
export type Spot={x:number;z:number;name?:string};
export type RoadKind="expressway"|"main"|"lane"|"avenue"|"street";
export type OpenRoad={
  name:string;kind:RoadKind;half:number;
  /** Samples every ~4 m. */
  x:Float32Array;z:Float32Array;y:Float32Array;s:Float32Array;
  rail:Uint8Array;tunnel:Uint8Array;
  /** Sample indices at which another road joins. */
  joints:number[];
};

const {abs,min,max,floor,hypot,sqrt,sin,cos,exp,PI}=Math;
const clamp=(v:number,a:number,b:number)=>v<a?a:v>b?b:v;
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;

export const worldHalf=4096,worldCell=4,worldGrid=worldHalf*2/worldCell+1;
export const driveLimit=4020;

function hash(x:number,z:number){
  let h=Math.imul(x|0,374761393)+Math.imul(z|0,668265263)|0;
  h=Math.imul(h^(h>>>13),1274126177);
  return ((h^(h>>>16))>>>0)/4294967296;
}
export const cityArea={west:500,east:1100,north:500,south:1100,block:150,height:18};
export function cityMask(x:number,z:number){
  const dx=max(cityArea.west-x,x-cityArea.east,0),dz=max(cityArea.north-z,z-cityArea.south,0);
  return 1-smoothstep(hypot(dx,dz),60,230);
}
/** Open farmland, where rice plots replace woodland. */
export function fieldMask(x:number,z:number){
  const plain=smoothstep(x,-880,-760)*(1-smoothstep(x,380,440))*smoothstep(z,470,560)*(1-smoothstep(z,1330,1430));
  return plain*(1-cityMask(x,z));
}
/** Snow lies on the northern summits, 0 to 1. */
export const snowMask=(x:number,z:number)=>smoothstep(-z+90*(fbm(x/260+2,z/260,2)-.5),2080,2420)*(1-smoothstep(x,2050,2500));
/** Red sand and rock in the east. */
export const desertMask=(x:number,z:number)=>smoothstep(x+160*(fbm(x/300+7,z/300,2)-.5),2120,2560)*(1-smoothstep(z,60,430));
/** The green valley in the south-east. */
export const valleyMask=(x:number,z:number)=>smoothstep(x,1720,2080)*smoothstep(z,190,520)*(1-smoothstep(z,1500,1640));
function lowland(x:number,z:number){
  const south=smoothstep(z,120,620),ridge=smoothstep(abs(x),1780,1960)*(1-smoothstep(abs(x),2040,2320));
  return max(south*(1-.75*ridge),cityMask(x,z));
}
function mound(x:number,z:number){
  return 86*exp(-((x-960)**2+(z+1000)**2)/(2*118**2));
}
/** A lake below Sugi Avenue, close to where every drive begins. */
export const lake={x:-1166,z:1152,halfX:222,halfZ:204,level:14.3};
/** 0 in the middle of the lake, 1 along its shore and more on land. */
export function lakeShore(x:number,z:number){
  const u=(x-lake.x)/lake.halfX,v=(z-lake.z)/lake.halfZ,a=Math.atan2(v,u);
  return hypot(u,v)/(1+.085*sin(3*a+.6)+.05*sin(5*a+2.2)+.025*sin(9*a));
}
/** Height of open water at a point: the lake here, the sea elsewhere. */
export const waterLevel=(x:number,z:number)=>lakeShore(x,z)<1.25?lake.level:0;
function naturalHeight(x:number,z:number,withMound=true){
  // Open sea, and what lies hidden under the off-road square, need no working out.
  if(z>1815)return -13;
  if(x<-2535&&abs(z)>wildHalf+262)return -13;
  if(x<wildX+wildHalf-26&&abs(z)<wildHalf-26)return -20;
  const snow=snowMask(x,z),desert=desertMask(x,z),valley=valleyMask(x,z);
  const h=snow>=1||desert>=1||valley>=1?0:homeland(x,z);
  return finishLand(x,z,h,snow,desert,valley)+(withMound?mound(x,z):0);
}
/** The first country: hills, the plain, the city plateau and its coast. */
function homeland(x:number,z:number){
  const low=lowland(x,z);
  const plain=13+7*fbm(x/420+3,z/420,3)+2.4*fbm(x/90,z/90,2);
  const ridge=1-abs(2*fbm(x/760+11,z/760-4,4)-1);
  const hills=26+185*ridge*ridge*(.55+.6*fbm(x/1500,z/1500+8,2))+16*fbm(x/120,z/120,3);
  let h=mix(hills,plain,low);
  h=mix(h,plain,.94*fieldMask(x,z));
  h=mix(h,cityArea.height,cityMask(x,z));
  return h;
}
function finishLand(x:number,z:number,h:number,snow:number,desert:number,valley:number){
  if(snow>0){
    // Summits rise towards the north and stand as sharp ridges.
    const peak=1-abs(2*fbm(x/640-3,z/640+9,4)-1);h=mix(h,60+120*smoothstep(-z,2150,3250)+210*peak*peak+14*fbm(x/90,z/90,3),snow);
  }
  if(desert>0){
    // Long dunes, with flat-topped mesas standing out of them.
    const sway=x*.92+z*.38+70*fbm(x/260,z/260,2),dune=abs(sin(sway/86)),mesa=fbm(x/330+21,z/330-6,3);
    h=mix(h,26+15*dune*dune+12*fbm(x/420,z/420,2)+74*smoothstep(mesa,.585,.625)+34*smoothstep(mesa,.66,.69),desert);
  }
  if(valley>0)h=mix(h,20+16*fbm(x/380+1,z/380+5,3)+70*smoothstep(abs(z-1020),470,760)+3*fbm(x/70,z/70,2),valley);
  // High ground closes the world in the north and east.
  h+=smoothstep(max(x,-z),3780,4060)*(80+130*fbm(x/300,z/300,3));
  // The western edge runs out into the sea, except where the wild coast stands.
  h=mix(h,-13,smoothstep(-x,2230,2520));
  const inside=abs(z)-wildHalf,border=wildX+wildHalf;
  h=mix(gateHeight,h,smoothstep(hypot(x-border,z-60),80,330));
  if(x<border+320&&inside<260){
    // Along the off-road square both grounds follow one line, so there is no step.
    const zz=clamp(z,-wildHalf,wildHalf),xx=min(x,border),edge=wildInland(xx,zz),apart=max(0,hypot(max(0,x-border),max(0,inside)));
    h=mix(edge,h,smoothstep(apart,0,x>border?300:240));
    if(x<border&&inside<0)h=edge-min(16,min(border-x,-inside)*2.2);
  }
  // The southern shore runs down through a beach into the bay.
  const shore=1668+22*sin(x/310)+10*sin(x/97);
  h=mix(h,6.2,smoothstep(z,shore-330,shore-150));
  h=mix(h,-13,smoothstep(z,shore-70,shore+120));
  const q=abs(x-lake.x)<520&&abs(z-lake.z)<460?lakeShore(x,z):9;
  if(q<1.9){
    // A low bank all round, then a beach that slides into deep water.
    h=mix(max(h,lake.level+1.1+.5*fbm(x/40,z/40,2)),h,smoothstep(q,1.25,1.9));
    h=mix(lake.level-6.5*smoothstep(1-q,0,.42)-.25,h,smoothstep(q,.985,1.10));
  }
  return h;
}

const halfWidth:Record<RoadKind,number>={expressway:11.4,main:7.3,lane:5.8,avenue:10.6,street:7.2};
/** Distance from the centre line to the middle of the inner or outer lane. */
export const laneOffset=(road:{half:number;kind:RoadKind}|undefined,outer=false)=>
  !road?2.5:road.kind==="expressway"||road.kind==="avenue"?road.half*(outer?.7:.26):road.half*.47;
const maxGrade:Record<RoadKind,number>={expressway:.05,main:.07,lane:.105,avenue:.03,street:.03};
type Plan={name:string;kind:RoadKind;points:[number,number][];straight?:boolean};
const plans:Plan[]=[
  {name:"Sugi Avenue",kind:"main",points:[[-1650,900],[-1280,908],[-900,880],[-450,860],[0,850],[260,818],[500,800]]},
  {name:"Kaido Expressway",kind:"expressway",points:[[1100,800],[1390,762],[1585,520],[1622,100],[1520,-450],[1235,-835],[700,-1130],[150,-1290],[-400,-1330]]},
  {name:"Kita Mountain Route",kind:"main",points:[[-400,-1330],[-850,-1215],[-1250,-905],[-1490,-450],[-1620,50],[-1690,500],[-1650,900]]},
  {name:"Takamine Pass",kind:"lane",points:[[0,850],[46,610],[-70,385],[92,190],[-52,18],[-172,-150],[34,-292],[-138,-462],[60,-640],[-100,-815],[-190,-1060],[-400,-1330]]},
  {name:"Shiokaze Coast Road",kind:"main",points:[[-1650,900],[-1712,1190],[-1420,1462],[-900,1540],[-300,1520],[300,1562],[676,1470],[800,1290],[800,1100]]},
  {name:"Minori Farm Road",kind:"lane",points:[[-900,880],[-822,1070],[-640,1228],[-300,1262],[-52,1085],[0,850]]},
  {name:"Orchard Road",kind:"lane",points:[[-450,860],[-515,610],[-745,430],[-1120,315],[-1620,50]]},
  {name:"East Ridge Road",kind:"lane",points:[[60,-640],[430,-545],[840,-395],[1190,-420],[1520,-450]]},
  // North: hairpins up to the snow, then along the ridge.
  {name:"Frost Summit Climb",kind:"main",points:[[-400,-1330],[-560,-1640],[-250,-1880],[-640,-2110],[-240,-2330],[-640,-2540],[-210,-2760],[-600,-2980],[-120,-3200],[420,-3290],[900,-3120]]},
  {name:"Snowline Road",kind:"main",points:[[900,-3120],[1180,-2800],[1560,-2660],[1900,-2420],[2320,-2260]]},
  {name:"Pine Hollow Road",kind:"lane",points:[[150,-1290],[330,-1620],[760,-1840],[980,-2230],[860,-2680],[900,-3120]]},
  {name:"Larch Descent",kind:"lane",points:[[980,-2230],[1330,-2010],[1540,-1600],[1420,-1200],[1520,-450]]},
  // East: a fast desert highway and a rough road between the mesas.
  {name:"Red Dune Highway",kind:"expressway",points:[[1622,100],[2010,40],[2480,-190],[2960,-560],[3300,-1080],[3260,-1650],[2860,-2060],[2320,-2260]]},
  {name:"Mesa Road",kind:"lane",points:[[2480,-190],[2360,-640],[2600,-1080],[2480,-1540],[2320,-2260]]},
  {name:"Canyon Cut",kind:"lane",points:[[2600,-1080],[2920,-1240],[3260,-1650]]},
  // South-east: the valley loop and the road along the new coast.
  {name:"Ember Valley Loop",kind:"main",points:[[2010,40],[2180,380],[2560,640],[3080,760],[3420,1040],[3260,1360],[2780,1420],[2300,1290],[1960,1160],[1540,1060],[1100,950]]},
  {name:"Orchard Hill Road",kind:"lane",points:[[2560,640],[2600,960],[2380,1100],[2300,1290]]},
  {name:"Cape Road",kind:"main",points:[[800,1290],[1120,1430],[1520,1480],[1840,1390],[1960,1160]]},
  // West: down to the wild coast.
  {name:"Wild Coast Road",kind:"lane",points:[[-1620,50],[-1790,-60],[-1930,20],[-2064,60]]},
];
for(let i=0;i<5;i++){
  const line=cityArea.west+i*cityArea.block,kind:RoadKind=i===2?"avenue":"street";
  const steps=[0,1,2,3,4].map(n=>cityArea.west+n*cityArea.block);
  plans.push({name:["Nishi Street","Sakura Street","Chuo Boulevard","Hikari Street","Higashi Street"][i],kind,straight:true,points:steps.map(z=>[line,z] as [number,number])});
  plans.push({name:["Kita-dori","Matsuri-dori","Hoshina Avenue","Ginza-dori","Minami-dori"][i],kind,straight:true,points:steps.map(x=>[x,line] as [number,number])});
}

const jointKey=(p:readonly number[])=>p[0]+","+p[1];
const jointUse=new Map<string,number>();
for(const plan of plans)for(const p of plan.points)jointUse.set(jointKey(p),(jointUse.get(jointKey(p))??0)+1);
// The road to the wild coast meets the first trail at a fixed level.
jointUse.set("-2064,60",2);

function tracePlan(plan:Plan){
  const {points}=plan,xs:number[]=[],zs:number[]=[],joints:number[]=[];
  // Centripetal spacing avoids loops where control points bunch up.
  for(let i=0;i<points.length-1;i++){
    const p1=points[i],p2=points[i+1];
    const p0=points[i-1]??[2*p1[0]-p2[0],2*p1[1]-p2[1]],p3=points[i+2]??[2*p2[0]-p1[0],2*p2[1]-p1[1]];
    const d1=sqrt(hypot(p1[0]-p0[0],p1[1]-p0[1])),d2=sqrt(hypot(p2[0]-p1[0],p2[1]-p1[1])),d3=sqrt(hypot(p3[0]-p2[0],p3[1]-p2[1]));
    const tangent=(k:0|1,a:number)=>{
      if(plan.straight)return p2[k]-p1[k];
      return a===1?((p1[k]-p0[k])/d1-(p2[k]-p0[k])/(d1+d2)+(p2[k]-p1[k])/d2)*d2:
        ((p2[k]-p1[k])/d2-(p3[k]-p1[k])/(d2+d3)+(p3[k]-p2[k])/d3)*d2;
    };
    const t1=[tangent(0,1),tangent(1,1)],t2=[tangent(0,2),tangent(1,2)];
    const count=max(2,Math.round(hypot(p2[0]-p1[0],p2[1]-p1[1])/3.9));
    if((jointUse.get(jointKey(p1))??0)>1)joints.push(xs.length);
    for(let n=0;n<count;n++){
      const t=n/count,a=t*t,b=a*t;
      for(const [k,out] of [[0,xs],[1,zs]] as const)
        out.push((2*b-3*a+1)*p1[k]+(b-2*a+t)*t1[k]+(3*a-2*b)*p2[k]+(b-a)*t2[k]);
    }
  }
  const end=points[points.length-1];
  if((jointUse.get(jointKey(end))??0)>1)joints.push(xs.length);
  xs.push(end[0]);zs.push(end[1]);
  return {xs,zs,joints};
}

function smoothProfile(values:number[],radius:number,passes:number){
  let current=values;
  for(let pass=0;pass<passes;pass++){
    const total=new Float64Array(current.length+1);
    current.forEach((v,i)=>{total[i+1]=total[i]+v});
    current=current.map((_,i)=>{const a=max(0,i-radius),b=min(values.length,i+radius+1);return (total[b]-total[a])/(b-a)});
  }
  return current;
}
function limitGrade(y:number[],s:Float32Array,grade:number){
  const forward=y.slice(),backward=y.slice();
  for(let i=1;i<y.length;i++)forward[i]=clamp(y[i],forward[i-1]-grade*(s[i]-s[i-1]),forward[i-1]+grade*(s[i]-s[i-1]));
  for(let i=y.length-2;i>=0;i--)backward[i]=clamp(y[i],backward[i+1]-grade*(s[i+1]-s[i]),backward[i+1]+grade*(s[i+1]-s[i]));
  return forward.map((v,i)=>(v+backward[i])/2);
}

/** The profile closest to `y` with the least bending: solves (W + bend D'D) z = W y,
 * a five-diagonal system, in one pass down the road and one back. */
function easeProfile(y:number[],weight:number[],bend:number){
  const n=y.length;if(n<5)return y;
  const a=new Float64Array(n),b=new Float64Array(n),c=new Float64Array(n),z=new Float64Array(n);
  for(let i=0;i<n;i++)a[i]=weight[i];
  for(let i=1;i<n-1;i++){a[i-1]+=bend;a[i]+=4*bend;a[i+1]+=bend;b[i-1]-=2*bend;b[i]-=2*bend;c[i-1]+=bend}
  const d=new Float64Array(n),e=new Float64Array(n),f=new Float64Array(n);
  for(let i=0;i<n;i++){
    const e1=i>0?e[i-1]:0,f2=i>1?f[i-2]:0,d1=i>0?d[i-1]:0,d2=i>1?d[i-2]:0;
    d[i]=a[i]-e1*e1*d1-f2*f2*d2;
    e[i]=(b[i]-(i>0?d1*e1*f[i-1]:0))/d[i];f[i]=c[i]/d[i];
    z[i]=weight[i]*y[i]-(i>0?e1*z[i-1]:0)-(i>1?f2*z[i-2]:0);
  }
  for(let i=n-1;i>=0;i--)z[i]=z[i]/d[i]-(i<n-1?e[i]*z[i+1]:0)-(i<n-2?f[i]*z[i+2]:0);
  return Array.from(z);
}
function buildRoads():OpenRoad[]{
  const traced=plans.map(tracePlan);
  const profiles=plans.map((plan,r)=>{
    const {xs,zs}=traced[r],s=new Float32Array(xs.length);
    for(let i=1;i<xs.length;i++)s[i]=s[i-1]+hypot(xs[i]-xs[i-1],zs[i]-zs[i-1]);
    let y=xs.map((x,i)=>max(5.4,naturalHeight(x,zs[i],false)));
    const radius=plan.kind==="expressway"?34:plan.kind==="lane"?11:18;
    y=limitGrade(smoothProfile(y,radius,3),s,maxGrade[plan.kind]);
    return {s,y:smoothProfile(y,5,2)};
  });
  // Every road through a junction shares one level there. City crossings stay
  // on the city plateau; the others move until each link fits its road's grade.
  const flat=14,levels=new Map<string,{y:number;n:number;pinned:boolean}>();
  const at=(r:number,i:number)=>Math.round(traced[r].xs[i])+","+Math.round(traced[r].zs[i]);
  plans.forEach((_,r)=>traced[r].joints.forEach(i=>{
    const x=traced[r].xs[i],z=traced[r].zs[i],key=at(r,i),level=levels.get(key);
    const gate=x<-2060,pinned=gate||x>=cityArea.west-1&&x<=cityArea.east+1&&z>=cityArea.north-1&&z<=cityArea.south+1,fixed=gate?gateHeight:cityArea.height;
    if(level){level.y=pinned?fixed:(level.y*level.n+profiles[r].y[i])/(level.n+1);level.n++}
    else levels.set(key,{y:pinned?fixed:profiles[r].y[i],n:1,pinned});
  }));
  for(let pass=0;pass<400;pass++)plans.forEach((plan,r)=>{
    const {joints}=traced[r],{s}=profiles[r];
    for(let n=1;n<joints.length;n++){
      const a=levels.get(at(r,joints[n-1]))!,b=levels.get(at(r,joints[n]))!;
      if(a===b)continue;
      const room=.92*maxGrade[plan.kind]*max(0,s[joints[n]]-s[joints[n-1]]-2*flat),gap=b.y-a.y,over=abs(gap)-room;
      if(over<=0||a.pinned&&b.pinned)continue;
      const move=Math.sign(gap)*over,share=a.pinned?0:b.pinned?1:.5;
      a.y+=move*share;b.y-=move*(1-share);
    }
  });
  return plans.map((plan,r)=>{
    const {xs,zs,joints}=traced[r],{s}=profiles[r],grade=maxGrade[plan.kind];
    const fit=(values:number[])=>values.map((v,i)=>{
      let low=-Infinity,high=Infinity,fixed:number|undefined;
      for(const joint of joints){
        const d=abs(s[i]-s[joint]),level=levels.get(at(r,joint))!.y,play=grade*max(0,d-flat);
        if(d<=flat)fixed=level;
        low=max(low,level-play);high=min(high,level+play);
      }
      return fixed??(low<=high?clamp(v,low,high):(low+high)/2);
    });
    // Engineers join two gradients with a long vertical curve. Junctions keep
    // their level, and everything between bends as gently as the land allows.
    const held=xs.map((_,i)=>joints.some(j=>abs(s[i]-s[j])<=8)?4e4:1);
    const y=easeProfile(fit(smoothProfile(fit(profiles[r].y),3,2)),held,plan.kind==="expressway"?60000:plan.kind==="main"?26000:plan.kind==="lane"?7000:3000);
    const n=xs.length,rail=new Uint8Array(n),tunnel=new Uint8Array(n),half=halfWidth[plan.kind];
    for(let i=0;i<n;i++){
      const natural=naturalHeight(xs[i],zs[i]);
      if(plan.kind==="expressway"&&hypot(xs[i]-960,zs[i]+1000)<190&&natural-y[i]>13)tunnel[i]=1;
      const clear=joints.every(j=>abs(s[i]-s[j])>26);
      const a=max(0,i-4),b=min(n-1,i+4);
      const turn=abs(Math.atan2((xs[i]-xs[a])*(zs[b]-zs[i])-(zs[i]-zs[a])*(xs[b]-xs[i]),(xs[i]-xs[a])*(xs[b]-xs[i])+(zs[i]-zs[a])*(zs[b]-zs[i])));
      const drop=max(abs(naturalHeight(xs[i]+14,zs[i])-y[i]),abs(naturalHeight(xs[i]-14,zs[i])-y[i]),abs(naturalHeight(xs[i],zs[i]+14)-y[i]),abs(naturalHeight(xs[i],zs[i]-14)-y[i]));
      const rural=plan.kind==="main"||plan.kind==="lane";
      if(clear&&(plan.kind==="expressway"||rural&&(drop>7||turn>.24&&drop>2.5)))rail[i]=1;
    }
    // Remove isolated posts and short gaps, then keep the tunnel continuous.
    for(let i=0;i<n;){let j=i;while(j<n&&rail[j]===rail[i])j++;if(rail[i]&&j-i<9)rail.fill(0,i,j);i=j}
    const first=tunnel.indexOf(1),last=tunnel.lastIndexOf(1);if(first>=0)tunnel.fill(1,first,last+1);
    return {name:plan.name,kind:plan.kind,half,x:Float32Array.from(xs),z:Float32Array.from(zs),y:Float32Array.from(y),s,rail,tunnel,joints};
  });
}
export const openRoads=buildRoads();

// Flat segment index used by every road query.
const segRoad:number[]=[],segStart:number[]=[];
const roadCell=48,reach=34,roadCells=new Map<number,number[]>();
const cellKey=(a:number,b:number)=>(a+512)*1024+b+512;
openRoads.forEach((road,r)=>{
  for(let i=0;i<road.x.length-1;i++){
    const id=segRoad.length;segRoad.push(r);segStart.push(i);
    const lowX=floor((min(road.x[i],road.x[i+1])-reach)/roadCell),highX=floor((max(road.x[i],road.x[i+1])+reach)/roadCell);
    const lowZ=floor((min(road.z[i],road.z[i+1])-reach)/roadCell),highZ=floor((max(road.z[i],road.z[i+1])+reach)/roadCell);
    for(let a=lowX;a<=highX;a++)for(let b=lowZ;b<=highZ;b++){
      const key=cellKey(a,b),list=roadCells.get(key);if(list)list.push(id);else roadCells.set(key,[id]);
    }
  }
});
export type RoadHit={road:OpenRoad;index:number;t:number;distance:number;side:number;edge:number;y:number;x:number;z:number;dirX:number;dirZ:number};
/** Closest road, measured from its edge. Undefined beyond ~34 m. */
export function nearestRoad(x:number,z:number):RoadHit|undefined{
  const list=roadCells.get(cellKey(floor(x/roadCell),floor(z/roadCell)));
  if(!list)return;
  let best=Infinity,seg=-1,bestT=0,bestD=0;
  for(const id of list){
    const road=openRoads[segRoad[id]],i=segStart[id];
    const ax=road.x[i],az=road.z[i],dx=road.x[i+1]-ax,dz=road.z[i+1]-az;
    const t=clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz),0,1);
    const px=x-ax-dx*t,pz=z-az-dz*t,d=sqrt(px*px+pz*pz),edge=d-road.half;
    if(edge<best){best=edge;seg=id;bestT=t;bestD=d}
  }
  if(seg<0||best>reach)return;
  const road=openRoads[segRoad[seg]],i=segStart[seg];
  const dx=road.x[i+1]-road.x[i],dz=road.z[i+1]-road.z[i],length=hypot(dx,dz);
  const px=road.x[i]+dx*bestT,pz=road.z[i]+dz*bestT;
  // Positive side is to the right when facing along increasing samples.
  const side=(x-px)*-dz+(z-pz)*dx>=0?1:-1;
  return {road,index:i,t:bestT,distance:bestD,side,edge:best,y:roadHeight(road,i,bestT),x:px,z:pz,dirX:dx/length,dirZ:dz/length};
}

// A guardrail never crosses the mouth of another road.
openRoads.forEach((road,r)=>{
  for(let i=0;i<road.x.length;i++){
    if(!road.rail[i])continue;
    const x=road.x[i],z=road.z[i];
    for(const id of roadCells.get(cellKey(floor(x/roadCell),floor(z/roadCell)))??[]){
      if(segRoad[id]===r)continue;
      const other=openRoads[segRoad[id]],k=segStart[id];
      if(hypot(other.x[k]-x,other.z[k]-z)<road.half+other.half+5){road.rail[i]=0;break}
    }
  }
});
export const railOffset=.95;
export const openTunnel=(()=>{
  const road=openRoads.find(r=>r.tunnel.includes(1))!;
  return {road,first:road.tunnel.indexOf(1),last:road.tunnel.lastIndexOf(1)};
})();
export function openTunnelBlend(x:number,z:number){
  const hit=nearestRoad(x,z);
  if(!hit||hit.road!==openTunnel.road||hit.edge>1.5||!hit.road.tunnel[hit.index])return 0;
  const s=hit.road.s,d=min(s[hit.index]-s[openTunnel.first],s[openTunnel.last]-s[hit.index]);
  return smoothstep(d,0,14);
}

/** Terrain heights on a 4 m grid, cut and filled around the road network. */
export const coastFuel={x:-300,z:1559,y:6.05,halfX:32,halfZ:20};
export const coastFuelNearby=(x:number,z:number)=>Math.abs(x-coastFuel.x)<55&&Math.abs(z-coastFuel.z)<48;
export const coastFuelPump=(x:number,z:number)=>Math.abs(x-coastFuel.x)<17&&Math.abs(z-coastFuel.z)<9&&Math.abs(z-coastFuel.z)>1.5;
export const coastForecourt=(x:number,z:number)=>Math.abs(x-coastFuel.x)<=coastFuel.halfX&&Math.abs(z-coastFuel.z)<=coastFuel.halfZ;
const fuelSolids=[{x:-322,z:1571,halfX:8,halfZ:5},...[-310,-300,-290].map(x=>({x,z:1559,halfX:.65,halfZ:.55})),...[-315,-285].flatMap(x=>[1551,1567].map(z=>({x,z,halfX:.35,halfZ:.35})))];
function buildTerrain(){
  const size=worldGrid,h=new Float32Array(size*size),near=new Uint8Array(size*size);
  // Natural relief is smooth, so evaluate every 8 m and interpolate between.
  for(let j=0;j<size;j+=2)for(let i=0;i<size;i+=2)h[j*size+i]=naturalHeight(i*worldCell-worldHalf,j*worldCell-worldHalf);
  for(let j=0;j<size;j+=2)for(let i=1;i<size;i+=2)h[j*size+i]=(h[j*size+i-1]+h[j*size+i+1])/2;
  for(let j=1;j<size;j+=2)for(let i=0;i<size;i++)h[j*size+i]=(h[(j-1)*size+i]+h[(j+1)*size+i])/2;
  const low=new Float32Array(size*size).fill(-1e4),high=new Float32Array(size*size).fill(1e4),nearest=new Float32Array(size*size).fill(1e4),level=new Float32Array(size*size);
  const bank=.62,verge=3.2,drop=.34;
  for(const road of openRoads){
    const spread=road.kind==="street"||road.kind==="avenue"?28:128;
    for(let n=0;n<road.x.length;n+=1){
      if(road.tunnel[n])continue;
      const x=road.x[n],z=road.z[n],y=road.y[n]-drop;
      // Full sampling next to the asphalt and a coarser stamp for wide banks.
      const radius=n%4===0?spread:road.half+14;
      const i0=max(0,Math.ceil((x-radius+worldHalf)/worldCell)),i1=min(size-1,floor((x+radius+worldHalf)/worldCell));
      const j0=max(0,Math.ceil((z-radius+worldHalf)/worldCell)),j1=min(size-1,floor((z+radius+worldHalf)/worldCell));
      for(let j=j0;j<=j1;j++){
        const dz=j*worldCell-worldHalf-z;
        for(let i=i0;i<=i1;i++){
          const dx=i*worldCell-worldHalf-x,d=sqrt(dx*dx+dz*dz);if(d>radius)continue;
          const k=j*size+i,q=max(0,d-road.half-verge),out=q*(bank+.006*q);
          if(y-out>low[k])low[k]=y-out;
          if(y+out<high[k])high[k]=y+out;
          const edge=d-road.half;
          if(edge<nearest[k]){nearest[k]=edge;level[k]=y}
          if(edge<4)near[k]=1;
        }
      }
    }
  }
  for(let k=0;k<h.length;k++){
    if(nearest[k]<verge)h[k]=level[k];
    else if(low[k]<=high[k])h[k]=clamp(h[k],low[k],high[k]);
    else h[k]=level[k];
  }
  // The hillside always covers the bore. Next to each portal the ground stays
  // at road level and is marked, so no triangle is drawn across the opening.
  for(const road of openRoads)for(let n=0;n<road.x.length;n++){
    if(!road.tunnel[n])continue;
    const r=road.half+4,first=road.tunnel.indexOf(1),last=road.tunnel.lastIndexOf(1);
    const inside=(x:number,z:number,end:number,step:number)=>{
      const dx=road.x[end+step]-road.x[end],dz=road.z[end+step]-road.z[end];
      return ((x-road.x[end])*dx+(z-road.z[end])*dz)/hypot(dx,dz);
    };
    for(let j=Math.ceil((road.z[n]-r+worldHalf)/worldCell);j<=(road.z[n]+r+worldHalf)/worldCell;j++)
      for(let i=Math.ceil((road.x[n]-r+worldHalf)/worldCell);i<=(road.x[n]+r+worldHalf)/worldCell;i++){
        if(hypot(i*worldCell-worldHalf-road.x[n],j*worldCell-worldHalf-road.z[n])>r)continue;
        const k=j*size+i,x=i*worldCell-worldHalf,z=j*worldCell-worldHalf;
        const deep=min(n-first<14?inside(x,z,first,1):99,last-n<14?inside(x,z,last,-1):99);
        if(deep<5){if(deep>-6)near[k]=2;
          // Outside the mouth the road may already have dropped, so never raise it.
          h[k]=deep>0?road.y[n]-drop:min(h[k],road.y[n]-drop)}
        else{near[k]=1;h[k]=max(h[k],road.y[n]+9.8)}
      }
  }
  for(let j=Math.floor((1535+worldHalf)/worldCell);j<=Math.ceil((1586+worldHalf)/worldCell);j++)for(let i=Math.floor((-340+worldHalf)/worldCell);i<=Math.ceil((-260+worldHalf)/worldCell);i++){
    const x=i*worldCell-worldHalf,z=j*worldCell-worldHalf,k=j*size+i;
    const d=Math.max(Math.abs(x-coastFuel.x)-coastFuel.halfX,Math.abs(z-coastFuel.z)-coastFuel.halfZ);
    h[k]=mix(coastFuel.y,h[k],smoothstep(d,0,8));
  }
  return {heights:h,near};
}
const terrain=buildTerrain();
/** 0 open ground, 1 beside a road, 2 in a tunnel mouth. */
export const terrainMask=terrain.near;
export const terrainHeights=terrain.heights;
export function terrainAt(x:number,z:number){
  const u=clamp((x+worldHalf)/worldCell,0,worldGrid-1.001),v=clamp((z+worldHalf)/worldCell,0,worldGrid-1.001);
  const i=floor(u),j=floor(v),a=u-i,b=v-j,k=j*worldGrid+i,h=terrain.heights;
  // Same diagonal as the rendered triangles.
  return a+b<1?h[k]*(1-a-b)+h[k+1]*a+h[k+worldGrid]*b:
    h[k+worldGrid+1]*(a+b-1)+h[k+1]*(1-b)+h[k+worldGrid]*(1-a);
}
export const shoulder=2.6;
/** Raised pavement around each city block. */
export type Block={west:number;east:number;north:number;south:number;park:boolean};
export const cityBlocks:Block[]=[];
{
  const edge=(line:number)=>(line===2?halfWidth.avenue:halfWidth.street)+.3,at=(line:number)=>cityArea.west+line*cityArea.block;
  for(let row=0;row<4;row++)for(let col=0;col<4;col++)
    cityBlocks.push({west:at(col)+edge(col),east:at(col+1)-edge(col+1),north:at(row)+edge(row),south:at(row+1)-edge(row+1),park:row===2&&col===1});
}
export const pavement=cityArea.height+.14;
export function blockAt(x:number,z:number){
  const col=floor((x-cityArea.west)/cityArea.block),row=floor((z-cityArea.north)/cityArea.block);
  if(col<0||row<0||col>3||row>3)return;
  const block=cityBlocks[row*4+col];
  return x>=block.west&&x<=block.east&&z>=block.north&&z<=block.south?block:undefined;
}
/** Height between two road points on a curve, so the slope never changes in a step. */
function roadHeight(road:OpenRoad,i:number,t:number){
  const y=road.y,a=y[i],b=y[i+1],m=(b-(y[i-1]??2*a-b))/2,n=((y[i+2]??2*b-a)-a)/2,u=t*t,w=u*t;
  return (2*w-3*u+1)*a+(w-2*u+t)*m+(3*u-2*w)*b+(w-u)*n;
}
export function openGround(x:number,z:number){
  if(coastForecourt(x,z))return coastFuel.y+.035;
  if(blockAt(x,z))return pavement;
  const hit=nearestRoad(x,z);
  if(!hit||hit.edge>=shoulder)return terrainAt(x,z);
  if(hit.edge<=0||hit.road.tunnel[hit.index])return hit.y;
  return mix(hit.y,terrainAt(x,z),smoothstep(hit.edge,0,shoulder));
}
export function openSurface(x:number,z:number):"asphalt"|"grass"|"concrete"{
  const hit=nearestRoad(x,z);
  if(hit&&hit.edge<=.35)return "asphalt";
  if(coastForecourt(x,z))return "concrete";
  const block=blockAt(x,z);
  return block&&!block.park?"concrete":"grass";
}

export type OpenSolid={x:number;z:number;halfX:number;halfZ:number};
export type Building=OpenSolid&{y:number;height:number;style:number;tint:number};
export const openBuildings:Building[]=[];
for(let row=0;row<4;row++)for(let col=0;col<4;col++){
  const cx=cityArea.west+(col+.5)*cityArea.block,cz=cityArea.north+(row+.5)*cityArea.block;
  // One block stays open as a park. Towers gather around the main boulevard.
  if(row===2&&col===1)continue;
  const core=1-min(1,hypot(cx-800,cz-800)/320);
  for(let side=0;side<4;side++)for(let lot=0;lot<4;lot++){
    const id=openBuildings.length+1,seed=hash(id*17,row*31+col*7+side);
    const along=-45+lot*30,setback=48.5,half=10+hash(id,3)*3.6,depth=9+hash(id,9)*3.5;
    if(abs(along)>40&&side%2)continue;
    const horizontal=side<2,sign=side%2?1:-1;
    const height=9+seed*13+core*core*(24+hash(id,5)*66);
    openBuildings.push({
      x:cx+(horizontal?along:sign*(setback+4-depth*.35)),z:cz+(horizontal?sign*(setback+4-depth*.35):along),
      halfX:horizontal?half:depth,halfZ:horizontal?depth:half,y:cityArea.height-1,height:height+1,style:floor(hash(id,11)*4),tint:hash(id,13),
    });
  }
}
export type House=OpenSolid&{y:number;turn:0|1;style:number;w:number;d:number};
export const openHouses:House[]=[];
function placeHouse(name:string,along:number,side:1|-1,gap:number,style:number){
  const road=openRoads.find(r=>r.name===name)!;let i=0;while(i<road.s.length-2&&road.s[i]<along)i++;
  const dx=road.x[i+1]-road.x[i],dz=road.z[i+1]-road.z[i],l=hypot(dx,dz);
  const x=road.x[i]-dz/l*side*(road.half+gap),z=road.z[i]+dx/l*side*(road.half+gap);
  const turn:0|1=abs(dx)>abs(dz)?0:1,w=11+hash(along,style)*5,d=8+hash(style,along)*2.4;
  const halfX=(turn?d:w)/2,halfZ=(turn?w:d)/2;
  for(const [a,b] of [[0,0],[halfX,halfZ],[-halfX,halfZ],[halfX,-halfZ],[-halfX,-halfZ]]){
    const hit=nearestRoad(x+a,z+b);if(hit&&hit.edge<3)return;
  }
  openHouses.push({x,z,halfX,halfZ,y:min(terrainAt(x-halfX,z-halfZ),terrainAt(x+halfX,z-halfZ),terrainAt(x-halfX,z+halfZ),terrainAt(x+halfX,z+halfZ)),turn,style,w,d});
}
for(let n=0;n<10;n++)placeHouse("Sugi Avenue",790+n*118+hash(n,1)*36,n%2?1:-1,13+hash(n,2)*11,n%3);
for(let n=0;n<9;n++)placeHouse("Minori Farm Road",110+n*140+hash(n,4)*40,n%2?1:-1,12+hash(n,5)*9,n%3);
for(let n=0;n<10;n++)placeHouse("Shiokaze Coast Road",250+n*300+hash(n,6)*70,-1,13+hash(n,7)*8,n%3);
for(let n=0;n<14;n++)placeHouse("Ember Valley Loop",420+n*270+hash(n,8)*80,n%2?1:-1,14+hash(n,9)*12,n%3);
for(let n=0;n<5;n++)placeHouse("Orchard Hill Road",90+n*150,n%2?1:-1,12,n%3);
for(let n=0;n<7;n++)placeHouse("Cape Road",140+n*175,n%2?1:-1,13+hash(n,3)*8,n%3);
for(let n=0;n<5;n++)placeHouse("Pine Hollow Road",240+n*330,n%2?1:-1,14,n%3);
for(let n=0;n<5;n++)placeHouse("Orchard Road",160+n*170,n%2?1:-1,13,n%3);
for(let n=0;n<6;n++)placeHouse("Kita Mountain Route",2500+n*85,n%2?1:-1,14,n%3);

/** Large things with a fixed place, one or more for every region. */
export type Landmark={kind:"turbine"|"lighthouse"|"observatory"|"fuel"|"barn"|"lodge"|"lift"|"arch";x:number;z:number;turn?:number;tone?:string;to?:[number,number]};
export const landmarks:Landmark[]=[
  ...[[1840,-380],[1905,-640],[1850,-920],[1960,-1200],[1870,-1480],[3560,-420],[3640,-760],[3700,-1120],[3560,-1420],[1700,1720-460],[1560,1240],[3620,520],[3700,820]].map(([x,z],i)=>({kind:"turbine" as const,x,z,turn:.5+(i%3)*.12})),
  {kind:"lighthouse",x:1700,z:1575},{kind:"observatory",x:-80,z:-3290,turn:.3},
  {kind:"fuel",x:2292,z:-52,turn:-.42,tone:"#d8302a"},{kind:"fuel",x:2700,z:738,turn:-.25,tone:"#1f63b5"},{kind:"fuel",x:-560,z:908,turn:-.04,tone:"#1d8a4c"},{kind:"fuel",x:1100,z:-3052,turn:.8,tone:"#e08a1e"},
  {kind:"barn",x:2960,z:950,turn:.4},{kind:"barn",x:3180,z:1160,turn:1.3},{kind:"barn",x:2440,z:900,turn:-.3},{kind:"barn",x:2020,z:760,turn:.8},{kind:"barn",x:2620,z:1250,turn:2},
  {kind:"lodge",x:-520,z:-2660,turn:.5},{kind:"lodge",x:190,z:-3420+70,turn:-.2},{kind:"lodge",x:560,z:-3360,turn:.1},{kind:"lodge",x:760,z:-2010,turn:1.1},
  {kind:"lift",x:260,z:-3080,turn:.2,to:[300,-2930]},{kind:"lift",x:300,z:-2930,turn:.2,to:[345,-2780]},{kind:"lift",x:345,z:-2780,turn:.2},
  {kind:"arch",x:2740,z:-900,turn:.7},{kind:"arch",x:3080,z:-1840,turn:-.5},{kind:"arch",x:2260,z:-1330,turn:1.9},
];
const landmarkSize={turbine:[2,2],lighthouse:[4,4],observatory:[8,6.5],fuel:[8,3.6],barn:[7.5,7.5],lodge:[6.5,5],lift:[.6,.6],arch:[0,0]} as const;
/** The solid parts of the landmarks. Those too close to a road are left out of both. */
for(let i=landmarks.length-1;i>=0;i--){const l=landmarks[i],[a]=landmarkSize[l.kind],hit=nearestRoad(l.x,l.z);if(hit&&hit.edge<a+3)landmarks.splice(i,1)}
export const landmarkSolids:OpenSolid[]=landmarks.filter(l=>landmarkSize[l.kind][0]>0).map(l=>{const [a,b]=landmarkSize[l.kind],s=abs(sin(l.turn??0)),k=abs(Math.cos(l.turn??0));return {x:l.x,z:l.z,halfX:a*k+b*s,halfZ:a*s+b*k}});

export type Pole=OpenSolid&{y:number;yaw:number;run:number;kind:"utility"|"lamp"};
export const openPoles:Pole[]=[];
{
  let run=0;
  const line=(name:string,from:number,until:number,every:number,side:1|-1,kind:Pole["kind"],gap:number)=>{
    const road=openRoads.find(r=>r.name===name)!;run++;
    for(let s=from,i=0;s<min(until,road.s[road.s.length-1]-12);s+=every){
      while(i<road.s.length-2&&road.s[i+1]<s)i++;
      const dx=road.x[i+1]-road.x[i],dz=road.z[i+1]-road.z[i],l=hypot(dx,dz),off=(road.half+gap)*side;
      const x=road.x[i]-dz/l*off,z=road.z[i]+dx/l*off,hit=nearestRoad(x,z);
      if(!hit||hit.edge<gap-.4||openHouses.some(h=>abs(h.x-x)<h.halfX+1&&abs(h.z-z)<h.halfZ+1)){run++;continue}
      openPoles.push({x,z,halfX:.17,halfZ:.17,y:openGround(x,z),yaw:Math.atan2(dx*side,dz*side),run,kind});
    }
  };
  line("Sugi Avenue",760,2140,38,1,"utility",2.5);
  line("Minori Farm Road",20,1340,40,1,"utility",2.4);
  line("Shiokaze Coast Road",30,2900,42,1,"utility",2.6);
  line("Orchard Road",30,1480,40,-1,"utility",2.5);
  line("Kita Mountain Route",2100,2860,40,1,"utility",2.6);
  line("Ember Valley Loop",300,4300,42,1,"utility",2.6);line("Cape Road",30,1320,42,-1,"utility",2.6);line("Red Dune Highway",60,3800,46,1,"utility",6);line("Frost Summit Climb",40,1500,42,-1,"utility",2.8);line("Snowline Road",40,1600,42,1,"utility",2.8);
  for(const name of ["Chuo Boulevard","Hoshina Avenue"])for(const side of [-1,1] as const)line(name,24,600,31,side,"lamp",1.1);
  for(const name of ["Nishi Street","Sakura Street","Hikari Street","Matsuri-dori","Ginza-dori"])line(name,30,600,42,1,"utility",1);
}
export type Tree={x:number;z:number;y:number;height:number;kind:0|1|2|3;turn:number;tone:number};
export const treeTile=64;
const treeCache=new Map<number,Tree[]>();
const avenueTrees=new Map<number,Tree[]>();
{
  const road=openRoads[0];
  for(let i=8;i<road.s.length&&road.s[i]<735;i+=2)for(const side of [-1,1]){
    if(hash(i,side*5+9)<.12)continue;
    const dx=road.x[i+1]-road.x[i],dz=road.z[i+1]-road.z[i],l=hypot(dx,dz),off=road.half+4.1+hash(i,side+3)*2.6;
    const x=road.x[i]-dz/l*off*side,z=road.z[i]+dx/l*off*side;
    if((nearestRoad(x,z)?.edge??9)<3.4)continue;
    // The cedars part where the lake lies below the road.
    if(z>lake.z-300&&z>road.z[i]&&x>lake.x-205&&x<lake.x+190)continue;
    const key=cellKey(floor(x/treeTile),floor(z/treeTile)),tree:Tree={x,z,y:terrainAt(x,z),height:25+hash(i,side)*9,kind:0,turn:hash(i,2)*6.28,tone:hash(i,8)};
    const list=avenueTrees.get(key);if(list)list.push(tree);else avenueTrees.set(key,[tree]);
  }
}
// Street trees stand in the pavement along every block.
for(const b of cityBlocks)if(!b.park)for(const [x0,z0,x1,z1] of [[b.west,b.north,b.east,b.north],[b.west,b.south,b.east,b.south],[b.west,b.north,b.west,b.south],[b.east,b.north,b.east,b.south]]){
  const run=hypot(x1-x0,z1-z0),inX=z0===z1?0:x0===b.west?1.5:-1.5,inZ=z0===z1?(z0===b.north?1.5:-1.5):0;
  for(let s=13;s<run-12;s+=19){
    const x=x0+(x1-x0)*s/run+inX,z=z0+(z1-z0)*s/run+inZ;if(openPoles.some(p=>abs(p.x-x)<3&&abs(p.z-z)<3))continue;
    const key=cellKey(floor(x/treeTile),floor(z/treeTile)),tree:Tree={x,z,y:pavement-.05,height:6.4+hash(x,z)*1.8,kind:1,turn:hash(z,x)*6.28,tone:hash(x+3,z)};
    const list=avenueTrees.get(key);if(list)list.push(tree);else avenueTrees.set(key,[tree]);
  }
}
const coastRoad=openRoads.find(r=>r.name==="Shiokaze Coast Road")!;
const coastLine=(x:number)=>{
  let i=0;while(i<coastRoad.x.length-1&&coastRoad.x[i]>coastRoad.x[i+1])i++;
  // Past its western bend the road runs steadily east until the city turn.
  let low=i,high=coastRoad.x.length-1;while(high>low+1&&coastRoad.x[high]>=798)high--;
  while(high-low>1){const m=(low+high)>>1;if(coastRoad.x[m]<x)low=m;else high=m}
  return coastRoad.z[low];
};
const houseCells=new Map<number,OpenSolid[]>();
for(const solid of [...openHouses,...openBuildings,...openPoles,...landmarkSolids,...fuelSolids]){
  for(let a=floor((solid.x-solid.halfX-6)/treeTile);a<=floor((solid.x+solid.halfX+6)/treeTile);a++)
    for(let b=floor((solid.z-solid.halfZ-6)/treeTile);b<=floor((solid.z+solid.halfZ+6)/treeTile);b++){
      const key=cellKey(a,b),list=houseCells.get(key);if(list)list.push(solid);else houseCells.set(key,[solid]);
    }
}
export const solidsNear=(x:number,z:number)=>houseCells.get(cellKey(floor(x/treeTile),floor(z/treeTile)))??[];
/** Deterministic woodland for one 64 m tile. 0 cedar, 1 broadleaf, 2 pine, 3 shrub. */
export function treesIn(a:number,b:number):Tree[]{
  const key=cellKey(a,b),cached=treeCache.get(key);if(cached)return cached;
  const list:Tree[]=(avenueTrees.get(key)??[]).slice(),step=6.4,solids=houseCells.get(key)??[];
  for(let n=0;n<100;n++){
    const u=n%10,v=floor(n/10),id=hash(a*131+u,b*137+v),x=a*treeTile+(u+.1+.8*id)*step,z=b*treeTile+(v+.1+.8*hash(a*71+u,b*53+v+900))*step;
    if(abs(x)>worldHalf-8||abs(z)>worldHalf-8||inWild(x,z)||coastFuelNearby(x,z)||Math.abs(x+350)<45&&z>1580&&z<1710)continue;
    const snow=snowMask(x,z),desert=desertMask(x,z);if(desert>.35&&hash(a*5+u,b*9+v)>.05)continue;
    const city=cityMask(x,z),field=fieldMask(x,z),woods=smoothstep(fbm(x/170+40,z/170,3),.36,.54);
    const hit=nearestRoad(x,z),edge=hit?.edge??99;
    let density=mix(.34+.62*woods,.012,max(field,smoothstep(city,.2,.8)));
    // The valley is meadow with scattered groves, and landmarks stand in the open.
    const green=valleyMask(x,z);if(green>.2)density*=1-green*(woods>.75?.35:.86);
    if(landmarks.some(l=>abs(l.x-x)<34&&abs(l.z-z)<34))density=0;
    // Hedgerow trees keep long farm roads from feeling empty.
    if(field>.5&&edge>5&&edge<16)density=.085;
    if(hit&&hit.edge<4&&hit.road.tunnel[hit.index])density=.95;
    if(hash(a*17+u*3,b*29+v*5)>density)continue;
    // Keep the bay in view along the coast road, with a few pines on the dunes.
    if(x>-1500&&x<760&&z>coastLine(x)&&hash(a+u*5,b+v*9)>(edge<12?.03:.06))continue;
    const covered=hit&&hit.road.tunnel[hit.index]&&terrainAt(x,z)>hit.y+9;
    if(edge<3.6&&!covered||hit?.road.name==="Sugi Avenue"&&hit.road.s[hit.index]<735&&edge<9)continue;
    const y=terrainAt(x,z),shoreline=lakeShore(x,z);if(y<2.4||shoreline<1.06)continue;
    // An open view down to the water, with a few pines on the far bank.
    if(shoreline<1.7&&z<lake.z&&abs(x-lake.x)<215||shoreline<1.16&&hash(a+u*7,b+v*3)>.22)continue;
    if(solids.some(s=>abs(x-s.x)<s.halfX+3.5&&abs(z-s.z)<s.halfZ+3.5))continue;
    const pick=hash(a*7+u*11,b*13+v*19),grove=fbm(x/240-20,z/240+6,2);
    const kind:Tree["kind"]=desert>.35?3:snow>.5?(pick<.10?3:grove>.44?0:2):edge<7&&!covered&&pick<.62||pick<.16?3:grove>.54?0:pick<.8?1:2;
    const size=hash(a*23+u,b*31+v+77);
    list.push({x,z,y,kind,height:kind===3?1.5+size*1.9:kind===0?17+size*10:kind===1?9+size*6:11+size*7,turn:id*6.28,tone:size});
  }
  if(treeCache.size>5000)treeCache.clear();
  treeCache.set(key,list);return list;
}
export const trunkRadius=(tree:Tree)=>tree.kind===3?0:tree.kind===0?.013*tree.height+.12:.018*tree.height;

// ---- Routing -------------------------------------------------------------
type Link={to:number;road:number;from:number;until:number;length:number};
export const junctions:Spot[]=[];
const links:Link[][]=[],junctionAt=new Map<string,number>(),onRoad=openRoads.map(()=>[] as {index:number;node:number}[]);
openRoads.forEach((road,r)=>{
  const stops=[...new Set([0,...road.joints,road.x.length-1])];
  let previous=-1,last=0;
  for(const index of stops){
    const key=Math.round(road.x[index])+","+Math.round(road.z[index]);let node=junctionAt.get(key);
    if(node===undefined){node=junctions.length;junctions.push({x:road.x[index],z:road.z[index]});links.push([]);junctionAt.set(key,node)}
    onRoad[r].push({index,node});
    if(previous>=0){
      const length=road.s[index]-road.s[last];
      links[previous].push({to:node,road:r,from:last,until:index,length});
      links[node].push({to:previous,road:r,from:index,until:last,length});
    }
    previous=node;last=index;
  }
});
function section(road:OpenRoad,from:number,until:number,step=1){
  const out:Spot[]=[],direction=until>=from?1:-1;
  for(let i=from;direction>0?i<until:i>until;i+=direction*step)out.push({x:road.x[i],z:road.z[i]});
  out.push({x:road.x[until],z:road.z[until]});return out;
}
function anyRoad(x:number,z:number){
  const hit=nearestRoad(x,z);if(hit)return {r:openRoads.indexOf(hit.road),i:hit.index};
  let best=Infinity,r=0,i=0;
  openRoads.forEach((road,a)=>{for(let n=0;n<road.x.length;n+=4){const d=(road.x[n]-x)**2+(road.z[n]-z)**2;if(d<best){best=d;r=a;i=n}}});
  return {r,i};
}
export function snapToRoad(x:number,z:number){
  const {r,i}=anyRoad(x,z),road=openRoads[r],j=min(i,road.x.length-2);
  return {road,index:j,x:road.x[j],z:road.z[j],yaw:Math.atan2(road.x[j]-road.x[j+1],road.z[j]-road.z[j+1])};
}
let routeKey="",routeCache:Spot[]=[];
/** Shortest road route. The result starts at `start` and ends at `end`. */
export function openRoute(start:Spot,end:Spot,range=Infinity):Spot[]{
  const a=anyRoad(start.x,start.z),b=anyRoad(end.x,end.z),key=[a.r,a.i>>1,b.r,b.i].join("/");
  if(key!==routeKey){
    routeKey=key;
    const from=openRoads[a.r],to=openRoads[b.r],cost=new Array<number>(junctions.length).fill(Infinity),via=new Array<{node:number;link?:Link}|undefined>(junctions.length);
    const open=new Set<number>();
    for(const {index,node} of onRoad[a.r]){const d=abs(from.s[index]-from.s[a.i]);if(d<cost[node]){cost[node]=d;via[node]={node:-1};open.add(node)}}
    while(open.size){
      let node=-1;for(const n of open)if(node<0||cost[n]<cost[node])node=n;
      open.delete(node);
      for(const link of links[node])if(cost[node]+link.length<cost[link.to]-.01){cost[link.to]=cost[node]+link.length;via[link.to]={node,link};open.add(link.to)}
    }
    let best=a.r===b.r?abs(from.s[a.i]-from.s[b.i]):Infinity,exit=-1;
    for(const {index,node} of onRoad[b.r]){const d=cost[node]+abs(to.s[index]-to.s[b.i]);if(d<best-.01){best=d;exit=node}}
    if(exit<0)routeCache=section(from,a.i,b.i,2);
    else{
      const parts:Spot[][]=[section(to,onRoad[b.r].find(p=>p.node===exit)!.index,b.i,2)];
      let node=exit;
      while(via[node]!.link){const step=via[node]!;parts.push(section(openRoads[step.link!.road],step.link!.from,step.link!.until,2));node=step.node}
      parts.push(section(from,a.i,onRoad[a.r].filter(p=>p.node===node).reduce((p,q)=>abs(from.s[p.index]-from.s[a.i])<=abs(from.s[q.index]-from.s[a.i])?p:q).index,2));
      routeCache=parts.reverse().flat();
    }
  }
  const out:Spot[]=[start];let distance=0,previous=start;
  for(const p of routeCache){
    distance+=hypot(p.x-previous.x,p.z-previous.z);previous=p;
    if(distance>range)return out;
    out.push(p);
  }
  out.push(end);return out;
}

// ---- Traffic -------------------------------------------------------------
type Circuit={x:Float32Array;z:Float32Array;step:number;length:number};
function circuit(stops:Spot[],lane:number):Circuit{
  const raw:Spot[]=[];
  stops.forEach((stop,i)=>{
    const a=anyRoad(stop.x,stop.z),next=stops[(i+1)%stops.length];
    void a;raw.push(...openRoute(stop,next).slice(1,-1));
  });
  // Uniform spacing, then a keep-left offset with rounded junction corners.
  const dense:Spot[]=[];const step=3;let carry=0;
  for(let i=0;i<raw.length;i++){
    const p=raw[i],q=raw[(i+1)%raw.length],d=hypot(q.x-p.x,q.z-p.z);if(d<.01)continue;
    while(carry<d){dense.push({x:mix(p.x,q.x,carry/d),z:mix(p.z,q.z,carry/d)});carry+=step}
    carry-=d;
  }
  const n=dense.length,x=new Float32Array(n),z=new Float32Array(n);
  dense.forEach((p,i)=>{
    const a=dense[(i+n-2)%n],b=dense[(i+2)%n],l=hypot(b.x-a.x,b.z-a.z)||1;
    const offset=laneOffset(nearestRoad(p.x,p.z)?.road,!!lane);
    x[i]=p.x+(b.z-a.z)/l*offset;z[i]=p.z-(b.x-a.x)/l*offset;
  });
  for(let pass=0;pass<9;pass++){
    const px=x.slice(),pz=z.slice();
    for(let i=0;i<n;i++){const a=(i+n-1)%n,b=(i+1)%n;x[i]=.5*px[i]+.25*(px[a]+px[b]);z[i]=.5*pz[i]+.25*(pz[a]+pz[b])}
  }
  return {x,z,step,length:n*step};
}
const loop=(points:[number,number][])=>{const spots=points.map(([x,z])=>({x,z}));return [spots,[...spots].reverse()]};
const grandTour=loop([[-1280,908],[260,818],[800,800],[1390,762],[1520,-450],[150,-1290],[-1250,-905],[-1690,500]]);
const passTour=loop([[46,610],[34,-292],[-190,-1060],[-850,-1215],[-1490,-450],[-1120,315],[-450,860]]);
const coastTour=loop([[-1712,1190],[-300,1520],[800,1290],[800,860],[500,800],[-900,880]]);
const northTour=loop([[-250,-1880],[-600,-2980],[900,-3120],[1560,-2660],[2320,-2260],[2960,-560],[1622,100],[1520,-450],[1420,-1200],[980,-2230],[330,-1620],[150,-1290]]);
const valleyTour=loop([[2010,40],[3080,760],[3260,1360],[2300,1290],[1540,1060],[1100,950],[1100,800],[1390,762],[1585,520]]);
const capeTour=loop([[1120,1430],[1840,1390],[1960,1160],[1540,1060],[1100,950],[950,800],[800,1290]]);
const cityTour=loop([[650,725],[800,650],[950,800],[800,950]]);
const circuits=[
  circuit(grandTour[0],0),circuit(grandTour[1],1),circuit(coastTour[0],0),circuit(coastTour[1],1),
  circuit(passTour[0],0),circuit(passTour[1],1),circuit(cityTour[0],1),circuit(cityTour[1],1),
  circuit(northTour[0],0),circuit(northTour[1],1),circuit(valleyTour[0],0),circuit(valleyTour[1],1),circuit(capeTour[0],0),circuit(capeTour[1],1),
];
const shares=[0,1,2,3,8,9,4,5,0,1,6,7,10,11,2,3,8,9,12,13,0,1,6,7];
export const openTraffic=288;
export function openTrafficPose(i:number,time:number,out:{x:number;z:number;yaw:number;vx:number;vz:number}){
  const m=shares.length,which=shares[i%m],path=circuits[which],rank=floor(i/m)*shares.filter(s=>s===which).length+shares.slice(0,i%m).filter(s=>s===which).length;
  const total=openTraffic/m*shares.filter(s=>s===which).length,speed=(which<2?17:which<4?14:which<6?12.5:which<8?9:which<10?15.5:13.5);
  const u=(((rank+.37)/total*path.length+time*speed)%path.length+path.length)%path.length/path.step;
  const n=path.x.length,a=floor(u)%n,b=(a+1)%n,c=(a+2)%n,t=u-floor(u);
  out.x=mix(path.x[a],path.x[b],t);out.z=mix(path.z[a],path.z[b],t);
  const dx=mix(path.x[b]-path.x[a],path.x[c]-path.x[b],t),dz=mix(path.z[b]-path.z[a],path.z[c]-path.z[b],t),l=hypot(dx,dz)||1;
  out.vx=dx/l*speed;out.vz=dz/l*speed;out.yaw=Math.atan2(dx,dz);
}

// ---- Named places --------------------------------------------------------
export const openPlaces:(Spot&{name:string;note:string})[]=[
  {name:"Sugi Avenue",x:-1420,z:905,note:"Cedar-lined road"},
  {name:"Mizuho Lake",x:-1150,z:901,note:"Lakeside view and floating gate"},
  {name:"Minori Fields",x:-300,z:1262,note:"Rice farms"},
  {name:"Hoshina City",x:800,z:650,note:"Downtown grid"},
  {name:"Kaido Expressway",x:1585,z:520,note:"High-speed run"},
  {name:"Tanzawa Tunnel",x:1235,z:-835,note:"Mountain bore"},
  {name:"Takamine Pass",x:34,z:-292,note:"Hairpin climb"},
  {name:"Kita Mountains",x:-1250,z:-905,note:"Northern forest"},
  {name:"Apex Coast Fuel & Parking",x:-300,z:1528,note:"Fuel, parking and rest stop"},
  {name:"Shiokaze Boatyard",x:-350,z:1527,note:"Marina, dock and boats beside the bay"},
  {name:"Shiokaze Coast",x:-300,z:1520,note:"Seaside cruise"},
  {name:"Frost Summit",x:-120,z:-3200,note:"Hairpins up into the snow"},
  {name:"Pine Hollow",x:760,z:-1840,note:"Quiet road under the peaks"},
  {name:"Red Dunes",x:3300,z:-1080,note:"Desert highway"},
  {name:"Mesa Road",x:2600,z:-1080,note:"Between the red cliffs"},
  {name:"Ember Valley",x:3080,z:760,note:"Green loop in the hills"},
  {name:"Cape Road",x:1520,z:1480,note:"New coast road"},
  {name:"Wild Coast",x:-2040,z:58,note:"Where the off-road trails begin"},
  ...wildPlaces.filter(p=>p.name!=="Base Camp"||true).map(p=>({...p})),
];
export function openRegion(x:number,z:number){
  if(inWild(x,z))return wildRegion(x,z);
  if(x<-1760&&abs(z-20)<260)return "Wild Coast";
  if(snowMask(x,z)>.5)return "Frost Summit";
  if(desertMask(x,z)>.5)return x>2900?"Red Dunes":"Mesa Country";
  if(valleyMask(x,z)>.5)return "Ember Valley";
  if(z<-1500)return "Pine Hollow";
  if(x>1130&&z>1100)return "Cape Road";
  if(hypot(x-1235,z+835)<230)return "Tanzawa Tunnel";
  if(cityMask(x,z)>.6)return "Hoshina City";
  if(lakeShore(x,z)<1.62)return "Mizuho Lake";
  if(z>1400)return "Shiokaze Coast";
  if(fieldMask(x,z)>.5)return "Minori Fields";
  if(x>1250)return "Kaido Expressway";
  if(z<-880)return "Kita Mountains";
  if(z<430)return x<-900?"Kita Mountains":"Takamine Pass";
  return x<-740?"Sugi Avenue":"Hoshina Outskirts";
}
export const openSpawn=(()=>{
  const road=openRoads[0];let i=0;while(road.s[i]<150)i++;
  const dx=road.x[i+1]-road.x[i],dz=road.z[i+1]-road.z[i],l=hypot(dx,dz);
  const side=laneOffset(road);return {x:road.x[i]+dz/l*side,z:road.z[i]-dx/l*side,yaw:Math.atan2(-dx,-dz)};
})();
