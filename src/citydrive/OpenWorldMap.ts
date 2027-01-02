// Kaido: an 8 x 8 km free-roam world. This module is pure data and maths, so
// physics, rendering, GPS and the unit tests all read exactly the same world.
import {fbm,smoothstep} from "./Noise.ts";
import {gateHeight,inWild,wildHalf,wildInland,wildPlaces,wildRegion,wildX} from "./WildMap.ts";
export {fbm,smoothstep};
export type Spot={x:number;z:number;name?:string;/** Height, where roads cross over each other. */y?:number};
export type RoadKind="expressway"|"main"|"lane"|"avenue"|"street";
export type OpenRoad={
  name:string;kind:RoadKind;half:number;
  /** Samples every ~4 m. */
  x:Float32Array;z:Float32Array;y:Float32Array;s:Float32Array;
  rail:Uint8Array;tunnel:Uint8Array;
  /** 1 where the road is carried above the ground: bridges, flyovers and viaducts. */
  deck:Uint8Array;
  /** Sample indices at which another road joins. */
  joints:number[];
};

const {abs,min,max,floor,hypot,sqrt,sin,cos,exp,PI}=Math;
const clamp=(v:number,a:number,b:number)=>v<a?a:v>b?b:v;
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;

/** The world is 10.24 km each way: 105 square kilometres. */
export const worldHalf=5120,worldCell=4,worldGrid=worldHalf*2/worldCell+1;
/** How far one can drive from the middle. West of the wild coast there is only sea. */
export const driveLimit=5044,westLimit=4020;

function hash(x:number,z:number){
  let h=Math.imul(x|0,374761393)+Math.imul(z|0,668265263)|0;
  h=Math.imul(h^(h>>>13),1274126177);
  return ((h^(h>>>16))>>>0)/4294967296;
}
export const cityArea={west:500,east:1100,north:500,south:1100,block:150,height:18};
/** Towns are street grids on level ground: where their streets run, and which of them are avenues. */
export type Town={id:"hoshina"|"berlin";xs:readonly number[];zs:readonly number[];wideX:number;wideZ:number};
export const towns:readonly Town[]=[
  {id:"hoshina",xs:[500,650,800,950,1100],zs:[500,650,800,950,1100],wideX:2,wideZ:2},
  {id:"berlin",xs:[3880,4090,4300,4510,4720],zs:[640,790,940,1090,1240],wideX:-1,wideZ:2},
];
export const berlin=towns[1];
const outside=(t:Town,x:number,z:number)=>hypot(max(t.xs[0]-x,x-t.xs[t.xs.length-1],0),max(t.zs[0]-z,z-t.zs[t.zs.length-1],0));
const townMask=(t:Town,x:number,z:number)=>1-smoothstep(outside(t,x,z),60,230);
/** How much of a town there is at a point, 0 to 1. */
export const cityMask=(x:number,z:number)=>x<2400?townMask(towns[0],x,z):townMask(berlin,x,z);
export const townAt=(x:number,z:number,room=0)=>towns.find(t=>outside(t,x,z)<=room);
/** The hill behind the city that carries the big letters. Its steep side looks at the streets. */
export const signHill={x:720,z:-150,high:118};
const hill=(x:number,z:number)=>{const u=(x-signHill.x)/158,v=(z-signHill.z)/(z>signHill.z?92:128),q=u*u+v*v;return q>12?0:signHill.high*exp(-q/2)};
/** The highest hill of the world, with one house on top. From there city, coast and sunset all lie in view. */
export const homeHill={x:-800,z:-360,top:440,flat:50,foot:662};
/** The paved yard in front of the house, its walls, and where the owner's cars stand. */
export const homeYard={x:-805,z:-345,halfX:20,halfZ:10.5};
export const homeWalls:{x:number;z:number;halfX:number;halfZ:number}[]=[{x:-796,z:-327,halfX:13,halfZ:5.5},{x:-795,z:-313.4,halfX:17,halfZ:.15},{x:-811.9,z:-317.5,halfX:.15,halfZ:4},{x:-778.1,z:-317.5,halfX:.15,halfZ:4}];
export const homeCars:{model:string;x:number;z:number;yaw:number}[]=[{model:"exotic",x:-808,z:-341,yaw:.12},{model:"executive",x:-803.4,z:-341,yaw:.05},{model:"pickup",x:-798.6,z:-341.2,yaw:-.04}];
export const homePorsche={x:-793.8,z:-341,yaw:-.10};
/** How high the hill stands at a distance from its middle: a level top, then even sides. */
const homeSlope=(r:number)=>{const d=max(0,r-homeHill.flat);return homeHill.top-.56*d*d/(d+15)};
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
/** The middle of the spiral that lifts the skyway to the expressway. */
export const loopBridge={x:1720,z:560,radius:80};
function naturalHeight(x:number,z:number,withMound=true){
  // Open sea, and what lies hidden under the off-road square, need no working out.
  if(z>1815)return -13;
  if(x<-2535&&abs(z)>wildHalf+262)return -13;
  if(x<wildX+wildHalf-26&&abs(z)<wildHalf-26)return -20;
  const snow=snowMask(x,z),desert=desertMask(x,z),valley=valleyMask(x,z);
  const h=snow>=1||desert>=1||valley>=1?0:homeland(x,z);
  let land=finishLand(x,z,h,snow,desert,valley)+(withMound?mound(x,z):0)+hill(x,z);
  // No other summit comes near the one with the house on it.
  if(land>370)land=370+(land-370)*.26;
  const r=hypot(x-homeHill.x,z-homeHill.z);
  if(r<homeHill.foot+120){const side=homeSlope(r)+9*(fbm(x/110+4,z/110-9,3)-.5)*smoothstep(r,90,240),gap=max(0,26-abs(side-land));land=max(side,land)+gap*gap/104;if(r<homeHill.flat+8)land=mix(homeHill.top,land,smoothstep(r,homeHill.flat-4,homeHill.flat+8))}
  return land;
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
  h+=smoothstep(max(x,-z),4760,5080)*(80+130*fbm(x/300,z/300,3));
  // The second town stands on a plain of its own.
  if(x>3400)h=mix(h,cityArea.height,townMask(berlin,x,z));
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
  // Level ground inside the loop bridge, where the cars meet.
  h=mix(17.6,h,smoothstep(hypot(x-loopBridge.x,z-loopBridge.z),102,152));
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
type Plan={name:string;kind:RoadKind;points:[number,number][];straight?:boolean;
  /** The height wanted at each point, for roads that leave the ground. */
  lift?:(number|null)[];
  /** The steepest it may climb, where that differs from others of its kind. */
  grade?:number};
/** A spiral that tightens towards the top, so that the climb stays even all the way. */
const homeRoad=()=>{
  const from:[number,number]=[-172,-150],dx=from[0]-homeHill.x,dz=from[1]-homeHill.z,r0=hypot(dx,dz),a0=Math.atan2(dz,dx),out:[number,number][]=[from],pull=.164,end=Math.log(r0/66)/pull;
  for(let t=.16;t<end;t+=max(.10,min(.34,52/(r0*exp(-pull*t))))){const r=r0*exp(-pull*t);out.push([homeHill.x+Math.cos(a0+t)*r,homeHill.z+sin(a0+t)*r])}
  const a=a0+end;out.push([homeHill.x+Math.cos(a+.25)*46,homeHill.z+sin(a+.25)*46],[homeHill.x+Math.cos(a+.9)*24,homeHill.z+sin(a+.9)*24]);return out;
};
/** A climbing turn: points on a widening circle, so no two ever coincide. */
const spiral=(from:number,to:number,step=45)=>{
  const out:[number,number][]=[];
  for(let a=from;a<=to;a+=step){const r=loopBridge.radius+a*.006,t=a*PI/180;out.push([Math.round((loopBridge.x+r*sin(t))*10)/10,Math.round((loopBridge.z+r*cos(t))*10)/10])}
  return out;
};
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
  // Above the city: a flyover along Matsuri-dori that dives under the expressway,
  // then climbs a full turn of a loop bridge to join it.
  {name:"Hoshina Skyway",kind:"expressway",points:[[260,818],[300,742],[380,672],[490,650],[575,650],[725,650],[875,650],[1025,650],[1180,648],[1330,643],[1440,640],[1540,640],[1610,640],...spiral(0,540),[1650,490],[1585,520]],
    lift:[null,19,23.4,27.6,28,28,28,28,26.5,22,19.4,18.6,18.6,...Array.from({length:13},(_,i)=>19.4+min(i,9)*2.62),43,null]},
  // Over the bay, high enough for ships to pass below.
  {name:"Shiokaze Bay Bridge",kind:"expressway",points:[[300,1562],[400,1664],[540,1768],[700,1800],[870,1800],[1040,1800],[1200,1768],[1380,1650],[1520,1480]],lift:[null,10.5,18.5,24.5,26.5,24.5,18.5,10.5,null]},
  // Under the expressway and then below the valley road.
  {name:"Higashi Underpass",kind:"main",points:[[1100,500],[1215,568],[1255,690],[1256,790],[1254,890],[1250,985],[1240,1080],[1200,1220],[1120,1430]],lift:[null,18,17.4,16.4,14.4,9.6,14.4,null,null]},
  // Cherry trees all the way from the city to the sea.
  {name:"Hanami Boulevard",kind:"avenue",points:[[500,1100],[450,1216],[402,1336],[338,1446],[300,1562]],grade:.07},
  // Hairpins with the city below.
  {name:"Hoshina Skyline",kind:"lane",points:[[800,500],[826,392],[742,286],[604,212],[498,282],[392,236],[292,318],[306,436],[186,520],[46,610]],grade:.1},
  // East: over the plain to the second town, back through the desert, and up along the ridge.
  {name:"Spree Link",kind:"main",points:[[3420,1040],[3620,1012],[3770,948],[3880,940]]},
  {name:"Salt Flats Road",kind:"main",points:[[3300,-1080],[3690,-1180],[4120,-1070],[4430,-720],[4500,-250],[4390,190],[4300,430],[4300,640]]},
  {name:"Eagle Ridge Road",kind:"lane",points:[[4720,940],[4870,820],[4905,570],[4800,320],[4930,60],[4810,-240],[4900,-520],[4700,-800],[4430,-720]],grade:.1},
  // North: hairpins through the snow to the highest road of all, and down the far side.
  {name:"Tengu Climb",kind:"lane",points:[[420,-3290],[300,-3510],[610,-3670],[250,-3850],[640,-4010],[270,-4200],[720,-4350],[1160,-4430],[1610,-4310],[1990,-3980],[2070,-3500],[1970,-2990],[1900,-2420]],grade:.096},
  // Up the hill behind the letters, with the whole city below.
  // From the hairpin of the pass twice round the hill to the house on its top.
  {name:"Skyview Drive",kind:"lane",points:homeRoad(),grade:.108},
  {name:"Tollywood Drive",kind:"lane",points:[[742,286],[872,214],[960,104],[1010,-40],[940,-170],[1000,-290],[880,-352],[760,-300],[640,-330],[560,-240],[640,-176],[720,-150]],grade:.1},
  // Into the middle of the loop bridge, where the cars meet.
  {name:"Apex Meet",kind:"lane",points:[[1610,640],[1642,592],[1690,562],[1768,556]],lift:[null,18.4,18.2,18.2]},
];
for(let i=0;i<5;i++){
  const line=cityArea.west+i*cityArea.block,kind:RoadKind=i===2?"avenue":"street";
  const steps=[0,1,2,3,4].map(n=>cityArea.west+n*cityArea.block);
  plans.push({name:["Nishi Street","Sakura Street","Chuo Boulevard","Hikari Street","Higashi Street"][i],kind,straight:true,points:steps.map(z=>[line,z] as [number,number])});
  plans.push({name:["Kita-dori","Matsuri-dori","Hoshina Avenue","Ginza-dori","Minami-dori"][i],kind,straight:true,points:steps.map(x=>[x,line] as [number,number])});
}

{
  const names={x:["Warschauer Straße","Kastanienallee","Friedrichsweg","Bergmannstraße","Ostring"],z:["Linienstraße","Torstraße","Karl-Allee","Oranienstraße","Uferstraße"]};
  berlin.xs.forEach((x,i)=>plans.push({name:names.x[i],kind:"street",straight:true,points:berlin.zs.map(z=>[x,z] as [number,number])}));
  berlin.zs.forEach((z,i)=>plans.push({name:names.z[i],kind:i===berlin.wideZ?"avenue":"street",straight:true,points:berlin.xs.map(x=>[x,z] as [number,number])}));
}
const jointKey=(p:readonly number[])=>p[0]+","+p[1];
const jointUse=new Map<string,number>();
for(const plan of plans)for(const p of plan.points)jointUse.set(jointKey(p),(jointUse.get(jointKey(p))??0)+1);
// The road to the wild coast meets the first trail at a fixed level.
jointUse.set("-2064,60",2);

function tracePlan(plan:Plan){
  const {points}=plan,xs:number[]=[],zs:number[]=[],joints:number[]=[],marks:number[]=[];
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
    marks.push(xs.length);
    for(let n=0;n<count;n++){
      const t=n/count,a=t*t,b=a*t;
      for(const [k,out] of [[0,xs],[1,zs]] as const)
        out.push((2*b-3*a+1)*p1[k]+(b-2*a+t)*t1[k]+(3*a-2*b)*p2[k]+(b-a)*t2[k]);
    }
  }
  const end=points[points.length-1];
  if((jointUse.get(jointKey(end))??0)>1)joints.push(xs.length);
  marks.push(xs.length);xs.push(end[0]);zs.push(end[1]);
  return {xs,zs,joints,marks};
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
const gradeOf=(plan:Plan)=>plan.grade??(plan.lift?.062:maxGrade[plan.kind]);
/** Straight slopes between the wanted heights. Points without one follow the land. */
function liftedProfile(plan:Plan,marks:number[],s:Float32Array,land:number[]){
  const wanted=marks.map((at,i)=>plan.lift![i]??land[at]),y=land.slice();
  for(let k=0;k<marks.length-1;k++)for(let i=marks[k];i<=marks[k+1];i++)
    y[i]=mix(wanted[k],wanted[k+1],(s[i]-s[marks[k]])/max(.01,s[marks[k+1]]-s[marks[k]]));
  return y;
}
function buildRoads():OpenRoad[]{
  const traced=plans.map(tracePlan);
  const profiles=plans.map((plan,r)=>{
    const {xs,zs}=traced[r],s=new Float32Array(xs.length);
    for(let i=1;i<xs.length;i++)s[i]=s[i-1]+hypot(xs[i]-xs[i-1],zs[i]-zs[i-1]);
    let y=xs.map((x,i)=>max(5.4,naturalHeight(x,zs[i],false)));
    if(plan.lift)y=liftedProfile(plan,traced[r].marks,s,y);
    const radius=plan.lift?6:plan.kind==="expressway"?34:plan.kind==="lane"?11:18;
    y=limitGrade(smoothProfile(y,radius,3),s,gradeOf(plan));
    return {s,y:smoothProfile(y,5,2)};
  });
  // Every road through a junction shares one level there. City crossings stay
  // on the city plateau; the others move until each link fits its road's grade.
  const flat=14,levels=new Map<string,{y:number;n:number;pinned:boolean}>();
  const at=(r:number,i:number)=>Math.round(traced[r].xs[i])+","+Math.round(traced[r].zs[i]);
  plans.forEach((_,r)=>traced[r].joints.forEach(i=>{
    const x=traced[r].xs[i],z=traced[r].zs[i],key=at(r,i),level=levels.get(key);
    const gate=x<-2060,pinned=gate||!!townAt(x,z,1),fixed=gate?gateHeight:cityArea.height;
    if(level){level.y=pinned?fixed:(level.y*level.n+profiles[r].y[i])/(level.n+1);level.n++}
    else levels.set(key,{y:pinned?fixed:profiles[r].y[i],n:1,pinned});
  }));
  for(let pass=0;pass<400;pass++)plans.forEach((plan,r)=>{
    const {joints}=traced[r],{s}=profiles[r];
    for(let n=1;n<joints.length;n++){
      const a=levels.get(at(r,joints[n-1]))!,b=levels.get(at(r,joints[n]))!;
      if(a===b)continue;
      const room=.92*gradeOf(plan)*max(0,s[joints[n]]-s[joints[n-1]]-2*flat),gap=b.y-a.y,over=abs(gap)-room;
      if(over<=0||a.pinned&&b.pinned)continue;
      const move=Math.sign(gap)*over,share=a.pinned?0:b.pinned?1:.5;
      a.y+=move*share;b.y-=move*(1-share);
    }
  });
  return plans.map((plan,r)=>{
    const {xs,zs,joints}=traced[r],{s}=profiles[r],grade=gradeOf(plan);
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
    const y=easeProfile(fit(smoothProfile(fit(profiles[r].y),3,2)),held,plan.lift?2600:plan.kind==="expressway"?60000:plan.kind==="main"?26000:plan.kind==="lane"?7000:3000);
    const n=xs.length,rail=new Uint8Array(n),tunnel=new Uint8Array(n),deck=new Uint8Array(n),half=halfWidth[plan.kind];
    for(let i=0;i<n;i++){
      const natural=naturalHeight(xs[i],zs[i]);
      if(plan.lift&&y[i]-max(natural,-2)>(plan.name==="Hoshina Skyway"&&xs[i]>1640?-9:4.2))deck[i]=1;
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
    return {name:plan.name,kind:plan.kind,half,x:Float32Array.from(xs),z:Float32Array.from(zs),y:Float32Array.from(y),s,rail,tunnel,deck,joints};
  });
}
export const openRoads=buildRoads();
/** Places where one road passes over another, and by how much. */
export type Crossing={over:OpenRoad;under:OpenRoad;i:number;j:number;x:number;z:number;rise:number};
export const openCrossings:Crossing[]=[];
{
  // Roads that cross without a junction need a bridge. The upper one is carried over the other.
  const near=new Map<string,[number,number][]>(),size=40,keyAt=(x:number,z:number)=>floor(x/size)+","+floor(z/size);
  openRoads.forEach((road,r)=>{for(let i=0;i<road.x.length;i++){const k=keyAt(road.x[i],road.z[i]),list=near.get(k);if(list)list.push([r,i]);else near.set(k,[[r,i]])}});
  openRoads.forEach((road,r)=>{if(!plans[r].lift)return;
    for(let i=0;i<road.x.length-1;i++){
      const a=floor(road.x[i]/size),b=floor(road.z[i]/size);
      for(let u=a-1;u<=a+1;u++)for(let v=b-1;v<=b+1;v++)for(const [q,j] of near.get(u+","+v)??[]){
        const other=openRoads[q];if(j>=other.x.length-1||q===r&&j<=i+20||q!==r&&plans[q].lift&&q<r)continue;
        // Two short pieces cross where each lies on both sides of the other.
        const ax=road.x[i],az=road.z[i],bx=road.x[i+1]-ax,bz=road.z[i+1]-az,cx=other.x[j]-ax,cz=other.z[j]-az,dx=other.x[j+1]-other.x[j],dz=other.z[j+1]-other.z[j],d=bx*dz-bz*dx;
        if(abs(d)<1e-6)continue;const t=(cx*dz-cz*dx)/d,w=(cx*bz-cz*bx)/d;
        if(t<0||t>=1||w<0||w>=1)continue;
        const rise=road.y[i]-other.y[j];if(abs(rise)<3.5)continue;
        openCrossings.push(rise>0?{over:road,under:other,i,j,x:ax+bx*t,z:az+bz*t,rise}:{over:other,under:road,i:j,j:i,x:ax+bx*t,z:az+bz*t,rise:-rise});
      }
    }
  });
  for(const c of openCrossings){
    const slant=abs((c.over.x[c.i+1]-c.over.x[c.i])*(c.under.z[c.j+1]-c.under.z[c.j])-(c.over.z[c.i+1]-c.over.z[c.i])*(c.under.x[c.j+1]-c.under.x[c.j]))/(hypot(c.over.x[c.i+1]-c.over.x[c.i],c.over.z[c.i+1]-c.over.z[c.i])*hypot(c.under.x[c.j+1]-c.under.x[c.j],c.under.z[c.j+1]-c.under.z[c.j]));
    const reach=(c.under.half+8+c.rise*.9)/max(.35,slant);
    for(let i=0;i<c.over.x.length;i++)if(abs(c.over.s[i]-c.over.s[c.i])<reach)c.over.deck[i]=1;
  }
  for(const road of openRoads){
    // No single posts of ground between two spans, and no spans too short to be a bridge.
    for(const [value,least] of [[0,7],[1,5]])for(let i=0;i<road.deck.length;){let j=i;while(j<road.deck.length&&road.deck[j]===road.deck[i])j++;if(road.deck[i]===value&&j-i<least&&i>0&&j<road.deck.length)road.deck.fill(1-value,i,j);i=j}
    for(let i=0;i<road.deck.length;i++)if(road.deck[i])road.rail[i]=1;
  }
}

// Flat segment index used by every road query.
const segRoad:number[]=[],segStart:number[]=[];
const roadCell=48,reach=34,wideReach=48,roadCells=new Map<number,number[]>();
const cellKey=(a:number,b:number)=>(a+512)*1024+b+512;
openRoads.forEach((road,r)=>{
  for(let i=0;i<road.x.length-1;i++){
    const id=segRoad.length;segRoad.push(r);segStart.push(i);
    const lowX=floor((min(road.x[i],road.x[i+1])-wideReach)/roadCell),highX=floor((max(road.x[i],road.x[i+1])+wideReach)/roadCell);
    const lowZ=floor((min(road.z[i],road.z[i+1])-wideReach)/roadCell),highZ=floor((max(road.z[i],road.z[i+1])+wideReach)/roadCell);
    for(let a=lowX;a<=highX;a++)for(let b=lowZ;b<=highZ;b++){
      const key=cellKey(a,b),list=roadCells.get(key);if(list)list.push(id);else roadCells.set(key,[id]);
    }
  }
});
export type RoadHit={road:OpenRoad;index:number;t:number;distance:number;side:number;edge:number;y:number;x:number;z:number;dirX:number;dirZ:number};
/** Stands for "on the ground": any height below every road. */
export const onGround=-1e6;
/** Closest road, measured from its edge. Undefined beyond ~34 m. Where roads cross over
 * each other, `at` is the height of whoever asks: a bridge overhead is not their road,
 * nor is a street far below. Without it every road counts. */
export function nearestRoad(x:number,z:number,at?:number):RoadHit|undefined{
  const list=roadCells.get(cellKey(floor(x/roadCell),floor(z/roadCell)));
  if(!list)return;
  let best=Infinity,seg=-1,bestT=0,bestD=0;
  for(const id of list){
    const road=openRoads[segRoad[id]],i=segStart[id];
    if(at!==undefined){const y=road.y[i];if(at-y>4||road.deck[i]&&y-at>2.6)continue}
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

/** True where a bridge or flyover passes overhead. */
export function roofAt(x:number,z:number,y:number){
  for(const id of roadCells.get(cellKey(floor(x/roadCell),floor(z/roadCell)))??[]){
    const road=openRoads[segRoad[id]],i=segStart[id];if(road.y[i]-y<3||!road.deck[i])continue;
    const dx=road.x[i+1]-road.x[i],dz=road.z[i+1]-road.z[i],t=clamp(((x-road.x[i])*dx+(z-road.z[i])*dz)/(dx*dx+dz*dz),0,1);
    if(hypot(x-road.x[i]-dx*t,z-road.z[i]-dz*t)<road.half+1)return true;
  }
  return false;
}
// A guardrail never crosses the mouth of another road.
openRoads.forEach((road,r)=>{
  for(let i=0;i<road.x.length;i++){
    if(!road.rail[i])continue;
    const x=road.x[i],z=road.z[i];
    for(const id of roadCells.get(cellKey(floor(x/roadCell),floor(z/roadCell)))??[]){
      if(segRoad[id]===r)continue;
      const other=openRoads[segRoad[id]],k=segStart[id];if(abs(other.y[k]-road.y[i])>3)continue;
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

/** Paved ground beside a road. It is laid along the road's own edge, so a car can
 * always turn in, and it keeps the road's level all the way across. */
export type Pad={kind:"fuel"|"meet";name:string;road:OpenRoad;side:1|-1;from:number;to:number;depth:number;tone:string;
  /** Its middle at the road's edge, the height there and the heading of the road. */
  x:number;z:number;y:number;yaw:number;mid:number};
export const padRise=.03;
export const roadNamed=(name:string)=>openRoads.find(r=>r.name===name)!;
/** A point beside the road: metres along from sample `i` and metres out from the edge. */
export function beside(road:OpenRoad,i:number,side:number,out:number,along=0){
  let k=i;if(along){const want=road.s[i]+along;while(k<road.s.length-2&&road.s[k+1]<want)k++;while(k>0&&road.s[k]>want)k--}
  const a=max(0,k-1),b=min(road.x.length-1,k+1),dx=road.x[b]-road.x[a],dz=road.z[b]-road.z[a],l=hypot(dx,dz),t=along?(road.s[i]+along-road.s[k])/max(.1,road.s[k+1]-road.s[k]):0;
  const off=(road.half+out)*side;
  return {x:mix(road.x[k],road.x[min(k+1,road.x.length-1)],t)-dz/l*off,z:mix(road.z[k],road.z[min(k+1,road.z.length-1)],t)+dx/l*off,y:mix(road.y[k],road.y[min(k+1,road.y.length-1)],t),yaw:Math.atan2(dx,dz)};
}
export const pads:Pad[]=[];
function addPad(kind:Pad["kind"],name:string,roadName:string,near:[number,number],side:1|-1,length:number,depth:number,tone:string,search=260){
  const road=roadNamed(roadName);let mid=-1,best=Infinity,start=0,d0=Infinity;
  for(let i=0;i<road.x.length;i++){const d=hypot(road.x[i]-near[0],road.z[i]-near[1]);if(d<d0){d0=d;start=i}}
  // The flattest, straightest piece of road close to where the station is wanted.
  for(let i=0;i<road.x.length;i++){
    const away=abs(road.s[i]-road.s[start]);if(away>search||road.s[i]<length/2+24||road.s[road.s.length-1]-road.s[i]<length/2+4)continue;
    let a=i,b=i;while(a>0&&road.s[i]-road.s[a]<length/2+8)a--;while(b<road.x.length-1&&road.s[b]-road.s[i]<length/2+8)b++;
    if(road.deck.subarray(a,b+1).includes(1)||road.tunnel.subarray(a,b+1).includes(1))continue;
    const turn=(p:number,q:number)=>{const u=Math.atan2(road.x[p+1]-road.x[p],road.z[p+1]-road.z[p])-Math.atan2(road.x[q]-road.x[q-1],road.z[q]-road.z[q-1]);return abs(Math.atan2(sin(u),cos(u)))};
    let land=0;for(const e of [6,depth]){const p=beside(road,i,side,e);land=max(land,abs(naturalHeight(p.x,p.z)-road.y[i]))
      // Room for the whole yard: no other road may run through it.
      for(const at of [-length/2,0,length/2]){const q=beside(road,i,side,e,at),other=nearestRoad(q.x,q.z);if(other&&other.road!==road&&other.edge<5)land+=99}}
    const cost=away*.004+abs(road.y[b]-road.y[a])*2.2+turn(a,b)*60+land*.28;
    if(cost<best){best=cost;mid=i}
  }
  if(mid<0)return;
  const p=beside(road,mid,side,0);
  pads.push({kind,name,road,side,from:road.s[mid]-length/2,to:road.s[mid]+length/2,depth,tone,x:p.x,z:p.z,y:p.y,yaw:p.yaw,mid});
  for(let i=0;i<road.s.length;i++)if(road.s[i]>road.s[mid]-length/2-5&&road.s[i]<road.s[mid]+length/2+5)road.rail[i]=0;
}
addPad("fuel","Sugi","Sugi Avenue",[-560,870],-1,58,29,"#1d8a4c");
addPad("fuel","Shiokaze Coast","Shiokaze Coast Road",[-300,1520],-1,62,29,"#e8742c",420);
addPad("fuel","Hoshina City","Higashi Underpass",[1215,1180],-1,56,28,"#d8302a");
addPad("fuel","Red Dunes","Red Dune Highway",[3120,-800],1,60,29,"#c9461c",420);
addPad("fuel","Ember Valley","Ember Valley Loop",[2700,680],1,56,28,"#1f63b5",500);
addPad("fuel","Frost Summit","Frost Summit Climb",[520,-3270],1,54,27,"#e08a1e",900);
addPad("fuel","Kita Mountain","Kita Mountain Route",[-1450,-560],1,54,27,"#7a3fb0",600);
addPad("meet","Loop Bridge","Apex Meet",[1735,558],-1,58,29,"#ff3b30");
addPad("meet","Loop Bridge","Apex Meet",[1735,558],1,58,29,"#2f7bff");
export const fuelStations=pads.filter(p=>p.kind==="fuel");
/** The pad a road position lies on, if any. */
export function padOn(hit:RoadHit|undefined){
  if(!hit||hit.edge<0)return;
  const s=hit.road.s[hit.index]+hit.t*(hit.road.s[hit.index+1]-hit.road.s[hit.index]);
  return pads.find(p=>p.road===hit.road&&p.side===hit.side&&hit.edge<=p.depth&&s>=p.from&&s<=p.to);
}
export const padAt=(x:number,z:number)=>padOn(nearestRoad(x,z,onGround));
/** True on a yard or within `room` metres of one. */
export const nearPad=(x:number,z:number,room=4)=>pads.some(p=>{
  const r=(p.to-p.from)/2+room;if(abs(x-p.x)>r+p.depth+room||abs(z-p.z)>r+p.depth+room)return false;
  const dx=x-p.x,dz=z-p.z,along=dx*sin(p.yaw)+dz*cos(p.yaw),out=(-dx*cos(p.yaw)+dz*sin(p.yaw))*p.side;return abs(along)<r&&out>-room&&out<p.depth+room;
});
/** Two islands of two pumps each, in line with the road, with a lane on either side. */
export type Pump=Spot&{y:number;yaw:number;pad:Pad};
export const fuelPumps:Pump[]=fuelStations.flatMap(pad=>[8.6,16.6].flatMap(out=>[-7,7].map(along=>{const p=beside(pad.road,pad.mid,pad.side,out,along);return {...p,y:p.y+padRise,pad}})));
export function fuelStationNear(x:number,z:number,reach=70){return fuelStations.find(p=>hypot(p.x-x,p.z-z)<reach)}
/** True beside a pump, close enough for the hose. */
export const fuelPumpAt=(x:number,z:number)=>fuelPumps.some(p=>hypot(p.x-x,p.z-z)<5.2);
/** Small squares that together stand for a box turned to follow its road. */
function turnedSolid(x:number,z:number,w:number,d:number,yaw:number){
  const unit=min(w,d),long=max(w,d),n=max(1,Math.round(long/unit)),dx=w>=d?cos(yaw):sin(yaw),dz=w>=d?-sin(yaw):cos(yaw),h=unit/2*min(1.25,abs(sin(yaw))+abs(cos(yaw)))*.94;
  return Array.from({length:n},(_,k)=>{const t=(k+.5)/n*long-long/2;return {x:x+dx*t,z:z+dz*t,halfX:h,halfZ:h}});
}
const padSolids:OpenSolid[]=[
  ...fuelPumps.map(p=>({x:p.x,z:p.z,halfX:.62,halfZ:.62})),
  ...fuelStations.flatMap(p=>{const shop=beside(p.road,p.mid,p.side,25.3);return turnedSolid(shop.x,shop.z,5.4,19,p.yaw)}),
  ...fuelStations.flatMap(p=>[-11.5,11.5].flatMap(along=>[5,20.2].map(out=>{const q=beside(p.road,p.mid,p.side,out,along);return {x:q.x,z:q.z,halfX:.3,halfZ:.3}}))),
];
/** Columns that carry the raised roads. Two stand beside a street that runs beneath, one alone elsewhere. */
export type Pier=OpenSolid&{y:number;top:number;yaw:number;width:number;twin:boolean};
export const deckPiers:Pier[]=[];
const deckDepth=1.5;
for(const road of openRoads){
  let last=-1e9;
  for(let i=1;i<road.x.length-1;i++){
    if(!road.deck[i])continue;
    const sea=road.name==="Shiokaze Bay Bridge"&&road.x[i]>560&&road.x[i]<1180;
    if(sea||road.s[i]-last<30)continue;
    const c=beside(road,i,1,-road.half),street=(x:number,z:number)=>nearestRoad(x,z,onGround)??undefined;
    const ground=(x:number,z:number)=>max(-14,terrainHeightRaw(x,z));
    if(road.y[i]-ground(c.x,c.z)<4.6)continue;
    const centre=street(c.x,c.z),spread=road.half-1.6;
    const options:[number,number][][]=!centre||centre.edge>1.6?[[[0,2.4]]]:[];
    options.push([[-spread,1.5],[spread,1.5]],[[-spread-2.2,1.5],[spread+2.2,1.5]]);
    for(const legs of options){
      const spots=legs.map(([o,w])=>({...beside(road,i,1,-road.half+o),w}));
      if(spots.some(p=>{const hit=street(p.x,p.z);return hit&&(hit.edge<1.15||!!padOn(hit)&&hit.edge<24)}))continue;
      // A lower turn of the same bridge must not run into a column either.
      if(spots.some(p=>openRoads.some(o=>{if(hypot(o.x[0]-p.x,o.z[0]-p.z)>6000)return false;if(o!==road&&!o.deck.includes(1))return false;for(let j=0;j<o.x.length;j++)if(o.deck[j]&&o.y[j]<road.y[i]-3&&hypot(o.x[j]-p.x,o.z[j]-p.z)<o.half+2)return true;return false})))continue;
      for(const p of spots)deckPiers.push({x:p.x,z:p.z,halfX:p.w/2,halfZ:p.w/2,y:ground(p.x,p.z)-1,top:road.y[i]-deckDepth,yaw:p.yaw,width:p.w,twin:legs.length>1});
      last=road.s[i];break;
    }
  }
}
/** The height of the land before roads are cut into it, good enough to stand a column on. */
function terrainHeightRaw(x:number,z:number){return naturalHeight(x,z)}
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
      if(road.tunnel[n]||road.deck[n])continue;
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
  // Where a road lifts off, the bank of its last stretch on the ground must not reach up through the bridge.
  for(const road of openRoads)for(let n=0;n<road.x.length;n++){
    if(!road.deck[n])continue;const r=road.half+5,top=road.y[n]-.46;
    for(let j=Math.ceil((road.z[n]-r+worldHalf)/worldCell);j<=(road.z[n]+r+worldHalf)/worldCell;j++)for(let i=Math.ceil((road.x[n]-r+worldHalf)/worldCell);i<=(road.x[n]+r+worldHalf)/worldCell;i++){
      const k=j*size+i;if(h[k]>top&&hypot(i*worldCell-worldHalf-road.x[n],j*worldCell-worldHalf-road.z[n])<r)h[k]=top;
    }
  }
  // Yards lie just under their paving, and the land around eases up or down to them.
  for(const pad of pads){
    const r=hypot((pad.to-pad.from)/2,pad.depth)+22,m=beside(pad.road,pad.mid,pad.side,pad.depth/2);
    for(let j=floor((m.z-r+worldHalf)/worldCell);j<=Math.ceil((m.z+r+worldHalf)/worldCell);j++)for(let i=floor((m.x-r+worldHalf)/worldCell);i<=Math.ceil((m.x+r+worldHalf)/worldCell);i++){
      const x=i*worldCell-worldHalf,z=j*worldCell-worldHalf,dx=x-m.x,dz=z-m.z,along=abs(dx*sin(pad.yaw)+dz*cos(pad.yaw))-(pad.to-pad.from)/2,across=abs(dx*cos(pad.yaw)-dz*sin(pad.yaw))-pad.depth/2,k=j*size+i;
      const out=max(along,across);if(out>16)continue;
      const other=nearestRoad(x,z,onGround);if(other&&other.road!==pad.road&&other.edge<6)continue;
      if(other&&other.road===pad.road&&other.edge<verge&&out>0)continue;
      const level=other?.road===pad.road?other.y:pad.y;
      h[k]=mix(level-.22,h[k],smoothstep(out,4.5,16));
    }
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
export type Block={west:number;east:number;north:number;south:number;park:boolean;town:Town["id"]};
export const cityBlocks:Block[]=towns.flatMap(t=>{
  const half=(wide:boolean)=>(wide?halfWidth.avenue:halfWidth.street)+.3,out:Block[]=[];
  for(let row=0;row<t.zs.length-1;row++)for(let col=0;col<t.xs.length-1;col++)
    out.push({west:t.xs[col]+half(col===t.wideX),east:t.xs[col+1]-half(col+1===t.wideX),north:t.zs[row]+half(row===t.wideZ),south:t.zs[row+1]-half(row+1===t.wideZ),park:t.id==="hoshina"?row===2&&col===1:row===3&&col===2,town:t.id});
  return out;
});
export const pavement=cityArea.height+.14;
export function blockAt(x:number,z:number){
  const second=x>2400,t=towns[second?1:0],n=t.xs.length-1,m=t.zs.length-1;if(x<t.xs[0]||x>t.xs[n]||z<t.zs[0]||z>t.zs[m])return;
  let col=0,row=0;while(col<n-1&&x>t.xs[col+1])col++;while(row<m-1&&z>t.zs[row+1])row++;
  const block=cityBlocks[(second?16:0)+row*n+col];
  return x>=block.west&&x<=block.east&&z>=block.north&&z<=block.south?block:undefined;
}
/** Height between two road points on a curve, so the slope never changes in a step. */
function roadHeight(road:OpenRoad,i:number,t:number){
  const y=road.y,a=y[i],b=y[i+1],m=(b-(y[i-1]??2*a-b))/2,n=((y[i+2]??2*b-a)-a)/2,u=t*t,w=u*t;
  return (2*w-3*u+1)*a+(w-2*u+t)*m+(3*u-2*w)*b+(w-u)*n;
}
export function openGround(x:number,z:number,at=onGround){
  const hit=nearestRoad(x,z,at);
  if(hit&&hit.road.deck[hit.index]&&hit.edge<shoulder)return hit.y;
  if(blockAt(x,z))return pavement;
  if(!hit||hit.edge>=shoulder)return hit&&padOn(hit)?hit.y+padRise:terrainAt(x,z);
  if(hit.edge<=0||hit.road.tunnel[hit.index])return hit.y;
  if(padOn(hit))return hit.y+padRise*smoothstep(hit.edge,0,.6);
  return mix(hit.y,terrainAt(x,z),smoothstep(hit.edge,0,shoulder));
}
/** On the paving around the house on the hill. */
export const atHome=(x:number,z:number)=>abs(x-homeYard.x)<homeYard.halfX&&abs(z-homeYard.z)<homeYard.halfZ||abs(x+795)<17&&z>-333&&z<-313;
export function openSurface(x:number,z:number,at=onGround):"asphalt"|"grass"|"concrete"{
  const hit=nearestRoad(x,z,at);
  if(hit&&hit.edge<=.35)return "asphalt";
  if(hit&&padOn(hit))return "concrete";
  const block=blockAt(x,z);
  return block&&!block.park||atHome(x,z)?"concrete":"grass";
}

export type OpenSolid={x:number;z:number;halfX:number;halfZ:number};
export type Building=OpenSolid&{y:number;height:number;style:number;tint:number;
  /** A house in the second town, which builds in a manner of its own. */
  berlin?:boolean};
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
    const height=9+seed*13+core*core*(24+hash(id,5)*66),x=cx+(horizontal?along:sign*(setback+4-depth*.35)),z=cz+(horizontal?sign*(setback+4-depth*.35):along),halfX=horizontal?half:depth,halfZ=horizontal?depth:half;
    // The rows of two streets meet at the corner, and only one of them can have the plot.
    if(openBuildings.some(b=>abs(b.x-x)<b.halfX+halfX-2&&abs(b.z-z)<b.halfZ+halfZ-2))continue;
    openBuildings.push({
      x,z,halfX,halfZ,y:cityArea.height-1,height:height+1,style:floor(hash(id,11)*4),tint:hash(id,13),
    });
  }
}
/** A yellow train runs on steel legs above Friedrichsweg, from one end of the second town to the other. */
export const elevated={x:4300,from:652,to:1234,y:cityArea.height+7.6};
/** Its columns stand on both kerbs, except where a street crosses. */
export function railColumns():OpenSolid[]{
  const out:OpenSolid[]=[];for(let z=elevated.from;z<=elevated.to;z+=18)if(!berlin.zs.some((c,i)=>abs(c-z)<(i===berlin.wideZ?halfWidth.avenue:halfWidth.street)+2.2))for(const s of [-1,1])out.push({x:elevated.x+s*(halfWidth.street+.75),z,halfX:.32,halfZ:.32});return out;
}
/** The tower at the end of Karl-Allee. */
export const tvTower={x:4838,z:1006,high:214};
/** Courtyards of the second town: clear ground inside each block, for cars and whatever gathers there. */
export const courtyards:{x:number;z:number;halfX:number;halfZ:number}[]=[];
// Houses stand wall to wall along the pavement, with a narrow alley now and then.
for(const [n,b] of cityBlocks.entries()){
  if(b.town!=="berlin"||b.park)continue;const walk=4.3,deep=12.6;
  const put=(x:number,z:number,halfX:number,halfZ:number,height:number)=>{const id=openBuildings.length+1;openBuildings.push({x,z,halfX,halfZ,y:cityArea.height-1,height:height+1,style:floor(hash(id,11)*4),tint:hash(id,13),berlin:true})};
  const row=(from:number,to:number,place:(mid:number,half:number,height:number)=>void,salt:number)=>{
    let at=from;for(let k=0;at<to-9&&k<20;k++){let wide=12+hash(n*31+k,salt)*11;if(to-at-wide<10)wide=to-at;place(at+wide/2,wide/2,17+hash(n*17+k,salt+5)**1.3*22);at+=wide+(hash(n*7+k,salt+9)>.86?4.2:0)}
  };
  const w=b.west+walk,e=b.east-walk,a=b.north+walk,c=b.south-walk;
  row(w,e,(m,h,y)=>put(m,a+deep/2,h,deep/2,y),1);row(w,e,(m,h,y)=>put(m,c-deep/2,h,deep/2,y),2);
  row(a+deep+.5,c-deep-.5,(m,h,y)=>put(w+deep/2,m,deep/2,h,y),3);row(a+deep+.5,c-deep-.5,(m,h,y)=>put(e-deep/2,m,deep/2,h,y),4);
  const x=(w+e)/2,z=(a+c)/2,room={x:(e-w)/2-deep-3,z:(c-a)/2-deep-3};
  // Behind the front row either a tall block rises or the yard stays open.
  if(hash(n,77)>.42)for(const s of hash(n,78)>.5?[-1,1]:[hash(n,79)>.5?1:-1])put(x+s*room.x*.52,z,room.x*.24,room.z*.50,46+hash(n,80+s)*52);
  else courtyards.push({x,z,halfX:room.x,halfZ:room.z});
}
/** Skyscrapers around the old grid. Their glass is drawn by a shader of its own. */
export type Tower=OpenSolid&{y:number;height:number;shape:0|1|2|3;tone:number;seed:number};
export const openTowers:Tower[]=[];
{
  const spots:[number,number][]=[];
  for(let n=0;n<11;n++)spots.push([528+n*54,452-(n%3)*9]);
  for(let n=0;n<10;n++)spots.push([556+n*53,1143+(n%3)*8]);
  for(let n=0;n<9;n++)spots.push([1152,545+n*60]);
  for(let n=0;n<8;n++)spots.push([449-(n%2)*8,560+n*62]);
  for(const [x,z] of [[1330,560],[1390,540],[1345,900],[1400,930],[1150,1200],[1080,1215],[980,1222],[880,1208],[620,1225],[700,1212],[560,392],[690,384],[930,392],[1050,384]])spots.push([x,z]);
  for(const [x,z] of [[3960,566],[4180,560],[4420,566],[4620,560],[3806,700],[3800,1120],[4010,1316],[4220,1322],[4460,1318],[4650,1312],[4800,1180]])spots.push([x,z]);
  spots.forEach(([x,z],n)=>{
    const seed=hash(n*13+5,n*7),halfX=10.5+hash(n,21)*6,halfZ=10.5+hash(n,22)*6,height=66+hash(n,23)**1.5*150;
    for(const [i,j] of [[0,0],[-1,-1],[1,-1],[-1,1],[1,1],[0,1],[0,-1],[1,0],[-1,0]]){const hit=nearestRoad(x+i*halfX,z+j*halfZ);if(hit&&hit.edge<4.5)return}
    if(nearPad(x,z,20))return;
    const corners=[[-1,-1],[1,-1],[-1,1],[1,1]].map(([i,j])=>terrainAt(x+i*halfX,z+j*halfZ)),low=min(...corners);if(max(...corners)-low>7||low<9)return;
    if(openBuildings.some(b=>abs(b.x-x)<b.halfX+halfX+3&&abs(b.z-z)<b.halfZ+halfZ+3)||openTowers.some(b=>abs(b.x-x)<b.halfX+halfX+5&&abs(b.z-z)<b.halfZ+halfZ+5))return;
    openTowers.push({x,z,halfX,halfZ,y:low-1,height,shape:floor(hash(n,24)*4) as Tower["shape"],tone:hash(n,25),seed});
  });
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
    const hit=nearestRoad(x+a,z+b);if(hit&&hit.edge<3||nearPad(x+a,z+b,6))return;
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
export type Landmark={kind:"turbine"|"lighthouse"|"observatory"|"barn"|"lodge"|"lift"|"arch";x:number;z:number;turn?:number;tone?:string;to?:[number,number]};
export const landmarks:Landmark[]=[
  ...[[1840,-380],[1905,-640],[1850,-920],[1960,-1200],[1870,-1480],[3560,-420],[3640,-760],[3700,-1120],[3560,-1420],[1700,1720-460],[1560,1240],[3620,520],[3700,820]].map(([x,z],i)=>({kind:"turbine" as const,x,z,turn:.5+(i%3)*.12})),
  {kind:"lighthouse",x:1700,z:1575},{kind:"observatory",x:-80,z:-3290,turn:.3},
  {kind:"barn",x:2960,z:950,turn:.4},{kind:"barn",x:3180,z:1160,turn:1.3},{kind:"barn",x:2440,z:900,turn:-.3},{kind:"barn",x:2020,z:760,turn:.8},{kind:"barn",x:2620,z:1250,turn:2},
  {kind:"lodge",x:-520,z:-2660,turn:.5},{kind:"lodge",x:190,z:-3420+70,turn:-.2},{kind:"lodge",x:560,z:-3360,turn:.1},{kind:"lodge",x:760,z:-2010,turn:1.1},
  {kind:"lift",x:260,z:-3080,turn:.2,to:[300,-2930]},{kind:"lift",x:300,z:-2930,turn:.2,to:[345,-2780]},{kind:"lift",x:345,z:-2780,turn:.2},
  {kind:"arch",x:2740,z:-900,turn:.7},{kind:"arch",x:3080,z:-1840,turn:-.5},{kind:"arch",x:2260,z:-1330,turn:1.9},
];
const landmarkSize={turbine:[2,2],lighthouse:[4,4],observatory:[8,6.5],barn:[7.5,7.5],lodge:[6.5,5],lift:[.6,.6],arch:[0,0]} as const;
/** The solid parts of the landmarks. Those too close to a road are left out of both. */
for(let i=landmarks.length-1;i>=0;i--){const l=landmarks[i],[a]=landmarkSize[l.kind],hit=nearestRoad(l.x,l.z);if(hit&&hit.edge<a+3||nearPad(l.x,l.z,a+6))landmarks.splice(i,1)}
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
      if(!hit||hit.edge<gap-.4||nearPad(x,z,1)||openHouses.some(h=>abs(h.x-x)<h.halfX+1&&abs(h.z-z)<h.halfZ+1)){run++;continue}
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
  for(const side of [-1,1] as const)line("Hanami Boulevard",30,480,34,side,"lamp",1.2);
  for(const name of ["Karl-Allee","Friedrichsweg","Kastanienallee","Bergmannstraße","Torstraße","Oranienstraße","Linienstraße","Uferstraße","Warschauer Straße","Ostring"])for(const side of [-1,1] as const)line(name,20,830,28,side,"lamp",1.1);
  for(const name of ["Nishi Street","Hikari Street","Ginza-dori"])line(name,30,600,42,1,"utility",1);
}
export type Tree={x:number;z:number;y:number;height:number;kind:0|1|2|3|4;turn:number;tone:number};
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
// Cherry trees along the boulevard, the skyline road, the fields and the lake.
const blossomRoads=["Hanami Boulevard","Hoshina Skyline","Apex Meet"].map(roadNamed);
for(const [name,from,until,every,gap] of [["Hanami Boulevard",18,500,9.5,3.6],["Hoshina Skyline",26,900,15,4.4],["Apex Meet",8,70,12,4],["Minori Farm Road",120,760,19,5],["Sugi Avenue",1300,2080,21,5.4],["Shiokaze Coast Road",900,1900,34,5.6]] as const){
  const road=roadNamed(name);
  for(let at=from;at<min(until,road.s[road.s.length-1]-14);at+=every)for(const side of [-1,1]){
    const i=road.s.findIndex(v=>v>=at),p=beside(road,i,side,gap+hash(i,side+7)*1.4),hit=nearestRoad(p.x,p.z);
    if(road.deck[i]||!hit||hit.edge<3.2||nearPad(p.x,p.z,3)||openPoles.some(o=>abs(o.x-p.x)<2.6&&abs(o.z-p.z)<2.6)||openHouses.some(h=>abs(h.x-p.x)<h.halfX+4&&abs(h.z-p.z)<h.halfZ+4)||openTowers.some(h=>abs(h.x-p.x)<h.halfX+4&&abs(h.z-p.z)<h.halfZ+4))continue;
    const key=cellKey(floor(p.x/treeTile),floor(p.z/treeTile)),tree:Tree={x:p.x,z:p.z,y:terrainAt(p.x,p.z),height:7.4+hash(i,side+3)*2.8,kind:4,turn:hash(i,side+1)*6.28,tone:hash(i,side+9)};
    const list=avenueTrees.get(key);if(list)list.push(tree);else avenueTrees.set(key,[tree]);
  }
}
/** The park in mid town: a pond with cherry trees round it. */
export const cityPark={x:725,z:875,pond:{x:731,z:868,halfX:31,halfZ:21}};
for(let n=0;n<34;n++){
  const a=n*2.39996,r=.34+.62*Math.sqrt((n+.5)/34),x=cityPark.x+sin(a)*60*r,z=cityPark.z+cos(a)*58*r,u=(x-cityPark.pond.x)/(cityPark.pond.halfX+5),v=(z-cityPark.pond.z)/(cityPark.pond.halfZ+5);
  if(u*u+v*v<1||abs(x-cityPark.x)<4.5||abs(z-cityPark.z-2)<4.5)continue;
  const key=cellKey(floor(x/treeTile),floor(z/treeTile)),tree:Tree={x,z,y:pavement-.05,height:n%4===3?9+hash(n,4)*3:6.6+hash(n,4)*2.6,kind:n%4===3?1:4,turn:hash(n,5)*6.28,tone:hash(n,6)};
  const list=avenueTrees.get(key);if(list)list.push(tree);else avenueTrees.set(key,[tree]);
}
/** The boulders round the pond keep cars out of the water. */
const gardenSolids:OpenSolid[]=Array.from({length:44},(_,i)=>{const a=i/44*2*PI,r=1+.10*sin(a*3+.7)+.06*sin(a*5+2),p=cityPark.pond;return {x:p.x+cos(a)*p.halfX*r,z:p.z+sin(a)*p.halfZ*r,halfX:1.15,halfZ:1.15}});
gardenSolids.push({x:cityPark.x-40,z:cityPark.z+36,halfX:5.5,halfZ:4});
/** How thick the air is with petals, 0 to 1. */
export function blossomAt(x:number,z:number){
  const park=1-smoothstep(hypot(x-cityPark.x,z-cityPark.z),55,110),street=(1-smoothstep(abs(x-650),12,34))*cityMask(x,z);
  if(max(park,street)>.9)return 1;
  const hit=nearestRoad(x,z,onGround);return max(park,street,hit&&blossomRoads.includes(hit.road)?1-smoothstep(hit.edge,8,30):0);
}
// Street trees stand in the pavement along every block.
for(const b of cityBlocks)if(!b.park)for(const [x0,z0,x1,z1] of [[b.west,b.north,b.east,b.north],[b.west,b.south,b.east,b.south],[b.west,b.north,b.west,b.south],[b.east,b.north,b.east,b.south]]){
  const run=hypot(x1-x0,z1-z0),inX=z0===z1?0:x0===b.west?1.5:-1.5,inZ=z0===z1?(z0===b.north?1.5:-1.5):0;
  for(let s=13;s<run-12;s+=19){
    const x=x0+(x1-x0)*s/run+inX,z=z0+(z1-z0)*s/run+inZ;if(openPoles.some(p=>abs(p.x-x)<3&&abs(p.z-z)<3))continue;
    // Nothing tall grows below the flyover.
    const above=nearestRoad(x,z);if(above&&above.edge<2.5&&above.road.deck[above.index])continue;
    const pink=abs(x-650)<12||abs(z-950)<14&&x<800;
    const key=cellKey(floor(x/treeTile),floor(z/treeTile)),tree:Tree={x,z,y:pavement-.05,height:6.4+hash(x,z)*1.8,kind:pink?4:1,turn:hash(z,x)*6.28,tone:hash(x+3,z)};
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
/** The nine letters on the hill, each on its own piece of ground, looking down on the city. */
export const signLetters=(()=>{
  const text="TOLLYWOOD",wide=[11,12.5,9.5,9.5,11.5,15.5,12.5,12.5,12].map(w=>w*1.75),gap=4.6,total=wide.reduce((a,b)=>a+b,0)+gap*(wide.length-1),level=terrainAt(signHill.x,signHill.z)-36;let at=signHill.x-total/2;
  return [...text].map((letter,i)=>{
    const x=at+wide[i]/2;at+=wide[i]+gap;
    // Down the slope from the top until the ground is as low as it should be.
    let z=signHill.z;while(z<signHill.z+190&&terrainAt(x,z)>level-3*sin(i*.9))z+=.5;
    return {letter,x,z,y:min(terrainAt(x-wide[i]/2,z),terrainAt(x+wide[i]/2,z),terrainAt(x,z)),wide:wide[i],high:26,lean:(hash(i,91)-.5)*.05};
  });
})();
export type PropKind="pumpjack"|"cactus"|"turbine"|"solar"|"oiltank"|"barn"|"haybale"|"greenhouse"|"watertower"|"silo"|"cabin"|"lift"|"snowfence"|"container"|"umbrella"|"vines"|"tractor"|"tent"|"picnic"|"rocks"|"parkmeter";
export type RegionProp={kind:PropKind;x:number;y:number;z:number;yaw:number;size:number;tone:number;solid:boolean};
/** What stands about in each part of the country, and would look wrong in any other. */
export const regionProps:RegionProp[]=[];
/** Places by the road that do something for whoever stops there. */
export type UsefulKind="wash"|"garage"|"pump"|"radar"|"game"|"lighthouse"|"ferris"|"view";
export type UsefulPlace={kind:UsefulKind;x:number;y:number;z:number;yaw:number;region:string};
export const usefulPlaces:UsefulPlace[]=[];
{
  const body:Partial<Record<PropKind,[number,number]>>={pumpjack:[3.4,1.5],turbine:[1.7,1.7],oiltank:[5.2,5.2],barn:[7.4,5.2],haybale:[.8,.7],greenhouse:[3.3,8.3],watertower:[2.6,2.6],silo:[2.2,2.2],cabin:[4.6,3.8],container:[1.3,3.1],tractor:[1.1,1.9],rocks:[1.6,1.3],solar:[1.9,1.1],picnic:[1,1],lift:[.6,.6]};
  const taken=new Map<number,OpenSolid[]>(),cell=(x:number,z:number)=>cellKey(floor(x/64),floor(z/64));
  for(const o of [...openHouses,...openBuildings,...openPoles,...landmarkSolids,...padSolids,...deckPiers,...openTowers])for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){const k=cell(o.x+a*64,o.z+b*64),l=taken.get(k);if(l)l.push(o);else taken.set(k,[o])}
  const add=(kind:PropKind,x:number,z:number,yaw:number,size=1,tone=hash(x|0,z|0))=>{regionProps.push({kind,x,y:terrainAt(x,z),z,yaw,size,tone,solid:!!body[kind]});const w=body[kind];if(w){const q=max(...w)*size,o={x,z,halfX:q,halfZ:q},k=cell(x,z),l=taken.get(k);if(l)l.push(o);else taken.set(k,[o])}};
  const free=(x:number,z:number,room:number)=>!(taken.get(cell(x,z))??[]).some(o=>abs(o.x-x)<o.halfX+room&&abs(o.z-z)<o.halfZ+room)&&!nearPad(x,z,room+3)&&!inWild(x,z)&&lakeShore(x,z)>1.15;
  /** Goes along the roads and puts things beside them where the country is right for it. */
  const along=(kind:PropKind,every:number,from:number,to:number,where:(x:number,z:number)=>boolean,salt:number,level=5)=>{
    const room=max(...(body[kind]??[.5]))+1.2;
    for(const [r,road] of openRoads.entries()){if(road.kind==="street"||road.kind==="avenue")continue;let due=every*hash(r,salt);
      for(let i=6;i<road.x.length-6;i++){if(road.s[i]<due)continue;due+=every*(.55+.9*hash(r*977+i,salt));if(road.deck[i]||road.tunnel[i])continue;
        const side=hash(i,salt+r)>.5?1:-1,out=from+(to-from)*hash(i*3,salt+7)+room,p=beside(road,i,side,out),hit=nearestRoad(p.x,p.z,onGround);if(!where(p.x,p.z)||hit&&hit.edge<room+1.5||!free(p.x,p.z,room))continue;
        const y=terrainAt(p.x,p.z);if(y<2.5||max(abs(terrainAt(p.x+room,p.z)-y),abs(terrainAt(p.x,p.z+room)-y),abs(terrainAt(p.x-room,p.z)-y),abs(terrainAt(p.x,p.z-room)-y))>level*.25+room*.16)continue;
        add(kind,p.x,p.z,kind==="container"||kind==="greenhouse"||kind==="vines"?p.yaw:p.yaw+(hash(i,salt+3)-.5)*1.2,.9+.25*hash(i,salt+5));
      }}
  };
  const dry=(x:number,z:number)=>desertMask(x,z)>.75,cold=(x:number,z:number)=>snowMask(x,z)>.75,farm=(x:number,z:number)=>fieldMask(x,z)>.6,green=(x:number,z:number)=>valleyMask(x,z)>.7&&cityMask(x,z)<.05,shore=(x:number,z:number)=>z>1380&&z<1660&&x>-1600&&x<2100;
  along("pumpjack",330,16,70,(x,z)=>dry(x,z),11);along("oiltank",900,22,60,(x,z)=>dry(x,z)&&x>3000,12);along("cactus",36,4,60,dry,13,9);along("rocks",120,5,40,(x,z)=>dry(x,z)||cold(x,z),14,9);
  along("barn",620,20,60,(x,z)=>green(x,z)||farm(x,z),15);along("silo",760,16,50,(x,z)=>green(x,z)||farm(x,z),16);along("haybale",70,6,55,(x,z)=>green(x,z)||farm(x,z),17);along("tractor",560,8,30,(x,z)=>green(x,z)||farm(x,z),18);
  along("greenhouse",170,12,46,farm,19);along("vines",46,10,70,green,20,7);along("watertower",900,18,55,(x,z)=>farm(x,z)||green(x,z)||dry(x,z)||x<-500&&z>200&&z<1300,21);
  along("cabin",430,14,44,cold,22);along("snowfence",95,6,16,cold,23,9);along("container",150,7,26,(x,z)=>shore(x,z)&&x>-700,24);along("umbrella",42,20,80,(x,z)=>shore(x,z)&&z>1560,25,8);
  along("tent",700,16,40,(x,z)=>cityMask(x,z)<.05&&!dry(x,z)&&!cold(x,z)&&z<300,26);along("picnic",420,7,16,(x,z)=>cityMask(x,z)<.05&&!dry(x,z)&&!cold(x,z),27);
  // Wind turbines stand on the high ground by the salt flats, and a field of solar panels below them.
  for(const [x,z] of [[3560,-760],[3760,-840],[3960,-760],[3640,-1400],[3900,-1380],[4180,-1330],[4640,-1060],[4680,-380],[4660,-80],[4700,180],[4180,-420],[4240,-120],[3980,-60],[4990,360],[5000,-420]]as const){const hit=nearestRoad(x,z);if((!hit||hit.edge>14)&&free(x,z,4))add("turbine",x,z,.6+hash(x,z)*.3)}
  for(let i=0;i<14;i++)for(let j=0;j<6;j++){const x=4020+i*5.2,z=-900+j*8.4,hit=nearestRoad(x,z);if(!hit||hit.edge>8)add("solar",x,z,0)}
  // Services, games and sights, spread over every kind of country.
  {
    const lands:[string,(x:number,z:number)=>boolean][]=[["city",(x,z)=>cityMask(x,z)>.02&&cityMask(x,z)<.9||hypot(x-800,z-800)<900&&cityMask(x,z)<.05],["fields",farm],["valley",green],["desert",dry],["snow",cold],["coast",(x,z)=>shore(x,z)],["hills",(x,z)=>z<300&&z>-2000&&x<1900&&cityMask(x,z)<.05&&!dry(x,z)]];
    const flat=(x:number,z:number,r:number)=>{const y=terrainAt(x,z);return y>2.6&&[[r,0],[-r,0],[0,r],[0,-r],[r*.7,r*.7],[-r*.7,-r*.7]].every(([a,b])=>abs(terrainAt(x+a,z+b)-y)<.10+r*.055)};
    const place=(kind:UsefulKind,count:number,salt:number,out:number,room:number,only?:readonly string[])=>{
      for(const [region,where] of lands){if(only&&!only.includes(region))continue;let left=count;
        const roads=openRoads.map((road,r)=>({road,r,w:hash(r,salt)})).filter(({road})=>road.kind!=="street"&&road.kind!=="avenue").sort((a,b)=>a.w-b.w);
        for(const {road,r} of roads){if(!left)break;let skip=floor(8+30*hash(r,salt+1));
          for(let i=8;i<road.x.length-8&&left;i++){if(skip-->0||road.deck[i]||road.tunnel[i])continue;for(const side of hash(i,salt+r)>.5?[1,-1]:[-1,1]){const p=beside(road,i,side,out),hit=nearestRoad(p.x,p.z,onGround);
            if(!where(p.x,p.z)||hit&&hit.edge<room*.75||!free(p.x,p.z,room)||!flat(p.x,p.z,room)||usefulPlaces.some(q=>hypot(q.x-p.x,q.z-p.z)<(q.kind===kind?600:130)))continue;
            const yaw=Math.atan2(road.x[i+1]-road.x[i],road.z[i+1]-road.z[i]);usefulPlaces.push({kind,x:p.x,y:terrainAt(p.x,p.z),z:p.z,yaw,region});
            const o={x:p.x,z:p.z,halfX:room,halfZ:room};for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){const k=cell(p.x+a*64,p.z+b*64),l=taken.get(k);if(l)l.push(o);else taken.set(k,[o])}
            skip=120;left--;break}}}
      }
    };
    place("wash",1,301,8.5,5.5);place("garage",1,302,8.5,5.5);place("pump",1,303,7.5,5);place("radar",2,304,2.6,1.2);place("game",1,305,13,10);place("view",1,306,9,5);
    place("lighthouse",1,307,24,6,["coast"]);place("ferris",1,308,26,12,["coast","fields"]);
  }
  // A chair lift climbs from the road to the ridge above it.
  for(const [ax,az,bx,bz] of [[-360,-2980,-940,-3060],[820,-3200,1180,-3560]] as const)for(let k=0;k<=9;k++){const x=mix(ax,bx,k/9),z=mix(az,bz,k/9),hit=nearestRoad(x,z);if(!hit||hit.edge>2.5)add("lift",x,z,Math.atan2(bx-ax,bz-az))}
}
const bare=new Map<number,UsefulPlace[]>();for(const p of usefulPlaces)for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){const k=cellKey(floor(p.x/32)+a,floor(p.z/32)+b),l=bare.get(k);if(l)l.push(p);else bare.set(k,[p])}
/** The floor of a service, where nothing grows. */
export function trodden(x:number,z:number){
  if(atHome(x,z))return true;
  const l=bare.get(cellKey(floor(x/32),floor(z/32)));if(!l)return false;
  return l.some(p=>{const c=Math.cos(p.yaw),s=Math.sin(p.yaw),u=abs((x-p.x)*c-(z-p.z)*s),v=abs((x-p.x)*s+(z-p.z)*c);return p.kind==="wash"||p.kind==="garage"?u<3.5&&v<7.4:p.kind==="pump"||p.kind==="view"?u<4&&v<4:p.kind==="game"?u<8.4&&v<9.4:p.kind==="lighthouse"?u*u+v*v<17:p.kind==="ferris"&&u<6.8&&v<3.4});
}
export const propSolids:OpenSolid[]=[
  ...usefulPlaces.flatMap(p=>{const k=Math.cos(p.yaw),q=Math.sin(p.yaw),at=(x:number,z:number,half:number)=>({x:p.x+x*k+z*q,z:p.z-x*q+z*k,halfX:half,halfZ:half});
    return p.kind==="wash"||p.kind==="garage"?[-1,1].flatMap(a=>[-1,1].map(b=>at(a*2.55,b*3.4,.2))):p.kind==="pump"?[at(2.3,0,.5)]:p.kind==="radar"?[at(0,0,.2)]:p.kind==="lighthouse"?[at(0,0,3.1)]:p.kind==="ferris"?[at(-4.6,0,.9),at(4.6,0,.9)]:p.kind==="view"?[at(2.4,-1.2,.35)]:[]}),
  ...regionProps.filter(p=>p.solid).flatMap(p=>{const [w,d]=({pumpjack:[1.5,3.4],turbine:[1.7,1.7],oiltank:[5.2,5.2],barn:[7.2,5],haybale:[.7,.7],greenhouse:[3.2,8.2],watertower:[2.3,2.3],silo:[2.1,2.1],cabin:[4.4,3.6],container:[1.25,3.05],tractor:[1,1.8],rocks:[1.3,1.1],solar:[1.8,1],picnic:[.9,.9],lift:[.4,.4]} as Record<string,[number,number]>)[p.kind];return turnedSolid(p.x,p.z,w*p.size,d*p.size,p.yaw)}),
  ...signLetters.map(l=>({x:l.x,z:l.z,halfX:l.wide/2,halfZ:1.2})),
  ...homeWalls,{x:homePorsche.x,z:homePorsche.z,halfX:1,halfZ:2.3},
  // Columns of the elevated railway, and the foot of the tower at the end of the avenue.
  ...railColumns(),{x:tvTower.x,z:tvTower.z,halfX:8.5,halfZ:8.5},
];
const houseCells=new Map<number,OpenSolid[]>();
for(const solid of [...propSolids,...openHouses,...openBuildings,...openPoles,...landmarkSolids,...padSolids,...deckPiers,...openTowers,...gardenSolids]){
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
    if(abs(x-signHill.x)<150&&z>signHill.z-6&&z<signHill.z+150||abs(x)>worldHalf-8||abs(z)>worldHalf-8||inWild(x,z)||nearPad(x,z,5)||Math.abs(x+350)<45&&z>1580&&z<1710)continue;
    const snow=snowMask(x,z),desert=desertMask(x,z);if(desert>.35&&hash(a*5+u,b*9+v)>.05)continue;
    const city=cityMask(x,z),field=fieldMask(x,z),woods=smoothstep(fbm(x/170+40,z/170,3),.36,.54);
    const hit=nearestRoad(x,z),edge=hit?.edge??99;
    let density=mix(.34+.62*woods,.012,max(field,smoothstep(city,.2,.8)));
    // The valley is meadow with scattered groves, and landmarks stand in the open.
    const green=valleyMask(x,z);if(green>.2)density*=1-green*(woods>.75?.35:.86);
    if(landmarks.some(l=>abs(l.x-x)<34&&abs(l.z-z)<34))density=0;
    // Nothing stands between the house on the hill and its view.
    const home=hypot(x-homeHill.x,z-homeHill.z);if(home<175)continue;if(home<420)density*=.45;
    if(usefulPlaces.some(l=>{const r=l.kind==="game"?17:l.kind==="ferris"||l.kind==="lighthouse"?24:l.kind==="radar"?4:12;return abs(l.x-x)<r&&abs(l.z-z)<r}))continue;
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
    // Groups of wild cherry between the city and the lake.
    const cherry=snow<.1&&desert<.1&&z>150&&x<1500&&fbm(x/130+60,z/130-9,2)>.60&&pick<.55&&edge>6;
    const kind:Tree["kind"]=desert>.35?3:cherry?4:snow>.5?(pick<.10?3:grove>.44?0:2):edge<7&&!covered&&pick<.62||pick<.16?3:grove>.54?0:pick<.8?1:2;
    const size=hash(a*23+u,b*31+v+77);
    list.push({x,z,y,kind,height:kind===3?1.5+size*1.9:kind===4?7+size*3.6:kind===0?17+size*10:kind===1?9+size*6:11+size*7,turn:id*6.28,tone:size});
  }
  if(treeCache.size>5000)treeCache.clear();
  treeCache.set(key,list);return list;
}
export const trunkRadius=(tree:Tree)=>tree.kind===3?0:tree.kind===4?.032*tree.height:tree.kind===0?.013*tree.height+.12:.018*tree.height;

// ---- Routing -------------------------------------------------------------
type Link={to:number;road:number;from:number;until:number;length:number};
export const junctions:Spot[]=[];
const links:Link[][]=[],junctionAt=new Map<string,number>(),onRoad=openRoads.map(()=>[] as {index:number;node:number}[]);
openRoads.forEach((road,r)=>{
  const stops=[...new Set([0,...road.joints,road.x.length-1])];
  let previous=-1,last=0;
  for(const index of stops){
    const key=Math.round(road.x[index])+","+Math.round(road.z[index]);let node=junctionAt.get(key);
    if(node===undefined){node=junctions.length;junctions.push({x:road.x[index],z:road.z[index],y:road.y[index]});links.push([]);junctionAt.set(key,node)}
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
  for(let i=from;direction>0?i<until:i>until;i+=direction*step)out.push({x:road.x[i],z:road.z[i],y:road.y[i]});
  out.push({x:road.x[until],z:road.z[until],y:road.y[until]});return out;
}
function anyRoad(x:number,z:number,at?:number){
  const hit=nearestRoad(x,z,at)??nearestRoad(x,z);if(hit)return {r:openRoads.indexOf(hit.road),i:hit.index};
  let best=Infinity,r=0,i=0;
  openRoads.forEach((road,a)=>{for(let n=0;n<road.x.length;n+=4){const d=(road.x[n]-x)**2+(road.z[n]-z)**2;if(d<best){best=d;r=a;i=n}}});
  return {r,i};
}
export function snapToRoad(x:number,z:number,at?:number){
  const {r,i}=anyRoad(x,z,at),road=openRoads[r],j=min(i,road.x.length-2);
  return {road,index:j,x:road.x[j],z:road.z[j],y:road.y[j],yaw:Math.atan2(road.x[j]-road.x[j+1],road.z[j]-road.z[j+1])};
}
let routeKey="",routeCache:Spot[]=[];
/** Shortest road route. The result starts at `start` and ends at `end`. */
export function openRoute(start:Spot,end:Spot,range=Infinity):Spot[]{
  const a=anyRoad(start.x,start.z,start.y),b=anyRoad(end.x,end.z,end.y),key=[a.r,a.i>>1,b.r,b.i].join("/");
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
type Circuit={x:Float32Array;z:Float32Array;y:Float32Array;step:number;length:number;
  /** The fastest anyone drives on this round, in metres a second, and the share of it that suits each place. */
  top:number;pace:Float32Array;
  /** How far the road turns within the next stretch, in radians. Left is positive. */
  turn:Float32Array;
  /** The crossing at each place, or the next one: its number, the way to its stop line (nought
   * inside), the direction it is entered in and how far this round turns on it. */
  crossing:Int16Array;line:Float32Array;entry:Float32Array;through:Float32Array};
/** What people drive on each kind of road, in metres a second. */
const usual:Record<RoadKind,number>={expressway:25.5,main:19,lane:14,avenue:14.5,street:10.5};
/** Crossings are places where at least three ways meet, with room round them for the widest road. */
const crossings=junctions.flatMap((p,node)=>{
  if((links[node]?.length??0)<3)return [];let half=0;
  onRoad.forEach((list,r)=>{if(list.some(q=>q.node===node))half=max(half,openRoads[r].half)});return [{x:p.x,z:p.z,y:p.y,room:half+4.2}];
});
function crossingAt(x:number,z:number,y:number){for(let i=0;i<crossings.length;i++){const c=crossings[i];if(abs(c.x-x)<c.room&&abs(c.z-z)<c.room&&hypot(c.x-x,c.z-z)<c.room&&(c.y===undefined||abs(c.y-y)<3.5))return i}return -1}
function circuit(stops:Spot[],lane:number):Circuit{
  const raw:Spot[]=[];
  stops.forEach((stop,i)=>{
    raw.push(...openRoute(stop,stops[(i+1)%stops.length]).slice(1,-1));
  });
  // Uniform spacing, then a keep-left offset with rounded junction corners.
  const dense:Spot[]=[];const step=3;let carry=0;
  for(let i=0;i<raw.length;i++){
    const p=raw[i],q=raw[(i+1)%raw.length],d=hypot(q.x-p.x,q.z-p.z);if(d<.01)continue;
    while(carry<d){dense.push({x:mix(p.x,q.x,carry/d),z:mix(p.z,q.z,carry/d),y:mix(p.y!,q.y!,carry/d)});carry+=step}
    carry-=d;
  }
  const n=dense.length,x=new Float32Array(n),z=new Float32Array(n),y=Float32Array.from(dense,p=>p.y!);
  dense.forEach((p,i)=>{
    const a=dense[(i+n-2)%n],b=dense[(i+2)%n],l=hypot(b.x-a.x,b.z-a.z)||1;
    const offset=laneOffset(nearestRoad(p.x,p.z,p.y)?.road,!!lane);
    x[i]=p.x+(b.z-a.z)/l*offset;z[i]=p.z-(b.x-a.x)/l*offset;
  });
  for(let pass=0;pass<9;pass++){
    const px=x.slice(),pz=z.slice();
    for(let i=0;i<n;i++){const a=(i+n-1)%n,b=(i+1)%n;x[i]=.5*px[i]+.25*(px[a]+px[b]);z[i]=.5*pz[i]+.25*(pz[a]+pz[b])}
  }
  // A driver knows the road: slow enough for every bend, braking before it and not in it.
  const way=new Float32Array(n),v=new Float32Array(n),turn=new Float32Array(n),round=(i:number)=>((i%n)+n)%n,bend=(a:number,b:number)=>Math.atan2(sin(b-a),cos(b-a));
  for(let i=0;i<n;i++)way[i]=Math.atan2(x[round(i+1)]-x[i],z[round(i+1)]-z[i]);
  for(let i=0;i<n;i++){
    const curve=abs(bend(way[round(i-2)],way[round(i+2)]))/(4*step),road=nearestRoad(x[i],z[i],y[i])?.road;
    v[i]=min(usual[road?.kind??"lane"],sqrt(2.5/max(curve,.0008)));let sum=0;for(let k=0;k<8;k++)sum+=bend(way[round(i+k)],way[round(i+k+1)]);turn[i]=sum;
  }
  for(let pass=0;pass<2;pass++){for(let i=n-1;i>=0;i--)v[i]=min(v[i],sqrt(v[round(i+1)]**2+2*2.1*step));for(let i=0;i<n;i++)v[i]=min(v[i],sqrt(v[round(i-1)]**2+2*1.5*step))}
  let top=0;for(const q of v)top=max(top,q);const pace=v.map(q=>q/top);
  const crossing=new Int16Array(n).fill(-1),line=new Float32Array(n).fill(1e3),entry=new Float32Array(n),through=new Float32Array(n),inside=new Int16Array(n).fill(-1);
  for(let i=0;i<n;i++)inside[i]=crossingAt(x[i],z[i],y[i]);
  for(let i=0;i<n;i++){
    if(inside[i]<0||inside[round(i-1)]===inside[i])continue;
    let last=i;while(inside[round(last+1)]===inside[i]&&last-i<40)last++;const turned=bend(way[round(i-3)],way[round(last+2)]);
    for(let k=i;k<=last;k++){const q=round(k);crossing[q]=inside[i];line[q]=0;entry[q]=way[round(i-3)];through[q]=turned}
    for(let k=1;k<36;k++){const q=round(i-k);if(inside[q]>=0)break;crossing[q]=inside[i];line[q]=k*step;entry[q]=way[round(i-3)];through[q]=turned}
  }
  return {x,z,y,step,length:n*step,top,pace,turn,crossing,line,entry,through};
}
// A height picks the street below where a flyover passes over it.
const loop=(points:[number,number,number?][])=>{const spots:Spot[]=points.map(([x,z,y])=>y===undefined?{x,z}:{x,z,y});return [spots,[...spots].reverse()]};
const grandTour=loop([[-1280,908],[260,818],[800,800],[1390,762],[1520,-450],[150,-1290],[-1250,-905],[-1690,500]]);
const passTour=loop([[46,610],[34,-292],[-190,-1060],[-850,-1215],[-1490,-450],[-1120,315],[-450,860]]);
const coastTour=loop([[-1712,1190],[-300,1520],[800,1290],[800,860],[500,800],[-900,880]]);
const northTour=loop([[-250,-1880],[-600,-2980],[900,-3120],[1560,-2660],[2320,-2260],[2960,-560],[1622,100],[1520,-450],[1420,-1200],[980,-2230],[330,-1620],[150,-1290]]);
const valleyTour=loop([[2010,40],[3080,760],[3260,1360],[2300,1290],[1540,1060],[1100,950],[1100,800],[1390,762],[1585,520]]);
const capeTour=loop([[1120,1430],[1840,1390],[1960,1160],[1540,1060],[1100,950],[950,800],[800,1290]]);
const skyTour=loop([[260,818],[725,650],[1180,648],[1610,640],[1585,520],[1390,762],[950,800],[650,800]]);
const bayTour=loop([[402,1336],[540,1768],[1040,1800],[1380,1650],[1840,1390],[1960,1160],[1540,1060],[1100,950],[950,1100],[650,1100]]);
const eastTour=loop([[1255,690],[1250,985],[1200,1220],[1120,1430],[676,1470],[402,1336],[500,800,18],[650,650,18],[800,650,18],[950,500,18]]);
const berlinTour=loop([[3880,790,18],[4300,790,18],[4720,790,18],[4720,1090,18],[4300,1090,18],[3880,1090,18]]);
const alleeTour=loop([[3880,940,18],[4300,940,18],[4510,940,18],[4510,640,18],[4090,640,18],[4090,1240,18],[3880,1240,18]]);
const farEastTour=loop([[3420,1040],[3880,940,18],[4300,940,18],[4300,640,18],[4390,190],[4430,-720],[3300,-1080],[2960,-560],[1622,100],[2010,40],[3080,760]]);
const cityTour=loop([[650,650,18],[800,650,18],[950,650,18],[950,800,18],[950,950,18],[800,950,18],[650,950,18],[650,800,18]]);
export const circuits=[
  circuit(grandTour[0],0),circuit(grandTour[1],1),circuit(coastTour[0],0),circuit(coastTour[1],1),
  circuit(passTour[0],0),circuit(passTour[1],1),circuit(cityTour[0],1),circuit(cityTour[1],1),
  circuit(northTour[0],0),circuit(northTour[1],1),circuit(valleyTour[0],0),circuit(valleyTour[1],1),circuit(capeTour[0],0),circuit(capeTour[1],1),
  circuit(skyTour[0],0),circuit(skyTour[1],1),circuit(bayTour[0],0),circuit(bayTour[1],1),circuit(eastTour[0],0),circuit(eastTour[1],0),
  circuit(berlinTour[0],0),circuit(berlinTour[1],0),circuit(alleeTour[0],0),circuit(alleeTour[1],0),circuit(farEastTour[0],0),circuit(farEastTour[1],1),
];
const shares=[0,1,2,3,8,9,4,5,14,15,6,7,10,11,16,17,18,19,12,13,0,1,14,16,20,21,22,23,24,25];
export const openTraffic=360;
/** Cars that stand: rows at the meet and a few at the shops of the filling stations. */
export const openParked:(Spot&{y:number;yaw:number;model?:string})[]=[];
for(const c of homeCars)openParked.push({...c,y:homeHill.top+.05});
for(const pad of pads){
  const put=(along:number,out:number,turn:number)=>{const p=beside(pad.road,pad.mid,pad.side,out,along);openParked.push({x:p.x,z:p.z,y:p.y,yaw:p.yaw+turn})};
  if(pad.kind==="fuel"){put(-8.5,20.9+.2,Math.PI/2*-pad.side);continue}
  for(const [out,turn] of [[9.5,1],[24.6,-1]] as const)for(let k=-6;k<=6;k++){
    // Gaps are left for whoever arrives, and for driving through.
    if(hash(k*7+out*3,pad.side*11+4)<.34||abs(k)===1&&out<12)continue;
    put(k*4,out,Math.PI/2*pad.side*turn+(hash(k,pad.side+out)-.5)*.07);
  }
}
/** Parking lots: rows of bays in open yards, with whoever left their car there. */
export const parkingLots:{x:number;z:number;halfX:number;halfZ:number;bays:number}[]=[];
{
  const lot=(x:number,z:number,halfX:number,halfZ:number)=>{
    const bays=floor((halfX*2-4)/2.9);if(bays<4||halfZ<8.5)return;const n=parkingLots.length;parkingLots.push({x,z,halfX,halfZ,bays});
    for(let k=0;k<bays;k++)for(const s of [-1,1])if(hash(n*53+k,s+61)<.42)openParked.push({x:x-halfX+2+(k+.5)*2.9,z:z+s*(halfZ-3.1),y:pavement,yaw:(s>0?0:Math.PI)+(hash(k,n+s)-.5)*.05});
    // Every third lot has the red supercar in it.
    if(n%3===0){const z1=z-(halfZ-3.1),at=x-halfX+2+1.5*2.9,own=openParked.find(p=>abs(p.x-at)<1&&abs(p.z-z1)<1);if(own)own.model="redclassic";else openParked.push({x:at,z:z1,y:pavement,yaw:Math.PI,model:"redclassic"})}
  };
  for(const y of courtyards)lot(y.x,y.z,min(y.halfX,34),min(y.halfZ,15));
  for(const [i,b] of cityBlocks.entries())if(b.town==="hoshina"&&!b.park&&i%2===1)lot((b.west+b.east)/2,(b.north+b.south)/2,26,14);
}
export const openVehicles=openTraffic+openParked.length;
/** Each vehicle's round and its place in the row on it, worked out once. */
const places=Array.from({length:openTraffic},(_,i)=>{
  const m=shares.length,which=shares[i%m],path=circuits[which],rank=floor(i/m)*shares.filter(s=>s===which).length+shares.slice(0,i%m).filter(s=>s===which).length,total=openTraffic/m*shares.filter(s=>s===which).length;
  return {path,start:(rank+.37)/total*path.length};
});
let placeAt=0;
function placeOf(i:number,time:number){const {path,start}=places[i];placeAt=((start+time*path.top)%path.length+path.length)%path.length/path.step;return path}
/** What the road asks of a vehicle where it is now: the share of its top speed, and the bend ahead. */
export type RoadAhead={pace:number;turn:number;top:number;crossing:number;line:number;entry:number;through:number};
export function openTrafficRoad(i:number,time:number,out:RoadAhead){
  if(i>=openTraffic){out.pace=out.turn=0;out.top=1;out.crossing=-1;return}
  const path=placeOf(i,time),n=path.pace.length,a=floor(placeAt)%n,t=placeAt-floor(placeAt);out.top=path.top;out.pace=mix(path.pace[a],path.pace[(a+1)%n],t);out.turn=path.turn[a];
  out.crossing=path.crossing[a];out.line=max(0,path.line[a]-t*path.step);out.entry=path.entry[a];out.through=path.through[a];
}
export function openTrafficPose(i:number,time:number,out:{x:number;z:number;y?:number;yaw:number;vx:number;vz:number}){
  if(i>=openTraffic){const p=openParked[i-openTraffic];out.x=p.x;out.z=p.z;out.y=p.y;out.yaw=p.yaw;out.vx=out.vz=0;return}
  const path=placeOf(i,time),speed=path.top,u=placeAt;
  const n=path.x.length,a=floor(u)%n,b=(a+1)%n,c=(a+2)%n,t=u-floor(u);
  out.x=mix(path.x[a],path.x[b],t);out.z=mix(path.z[a],path.z[b],t);out.y=mix(path.y[a],path.y[b],t);
  const dx=mix(path.x[b]-path.x[a],path.x[c]-path.x[b],t),dz=mix(path.z[b]-path.z[a],path.z[c]-path.z[b],t),l=hypot(dx,dz)||1;
  out.vx=dx/l*speed;out.vz=dz/l*speed;out.yaw=Math.atan2(dx,dz);
}

// ---- Named places --------------------------------------------------------
export const openPlaces:(Spot&{name:string;note:string})[]=[
  {name:"Sugi Avenue",x:-1420,z:905,note:"Cedar-lined road"},
  {name:"Mizuho Lake",x:-1150,z:901,note:"Lakeside view and floating gate"},
  {name:"Minori Fields",x:-300,z:1262,note:"Rice farms"},
  {name:"Hoshina City",x:800,z:725,y:18,note:"Downtown grid"},
  {name:"Kaido Expressway",x:1585,z:520,note:"High-speed run"},
  {name:"Tanzawa Tunnel",x:1235,z:-835,note:"Mountain bore"},
  {name:"Takamine Pass",x:34,z:-292,note:"Hairpin climb"},
  {name:"Kita Mountains",x:-1250,z:-905,note:"Northern forest"},
  {name:"Shiokaze Boatyard",x:-350,z:1527,note:"Marina, dock and boats beside the bay"},
  {name:"Shiokaze Coast",x:-300,z:1520,note:"Seaside cruise"},
  {name:"Frost Summit",x:-120,z:-3200,note:"Hairpins up into the snow"},
  {name:"Pine Hollow",x:760,z:-1840,note:"Quiet road under the peaks"},
  {name:"Red Dunes",x:3300,z:-1080,note:"Desert highway"},
  {name:"Mesa Road",x:2600,z:-1080,note:"Between the red cliffs"},
  {name:"Ember Valley",x:3080,z:760,note:"Green loop in the hills"},
  {name:"Cape Road",x:1520,z:1480,note:"New coast road"},
  {name:"Wild Coast",x:-2040,z:58,note:"Where the off-road trails begin"},
  {name:"Skyway Flyover",x:875,z:650,y:28,note:"Above the city streets"},
  {name:"Loop Bridge",x:1720,z:640,y:19.4,note:"A full climbing turn to the expressway"},
  {name:"Apex Meet",x:1690,z:562,y:18.2,note:"Car park inside the loop bridge"},
  {name:"Shiokaze Bay Bridge",x:700,z:1800,y:24.5,note:"Suspension bridge over the bay"},
  {name:"Higashi Underpass",x:1255,z:690,y:17.4,note:"Below the expressway and the valley road"},
  {name:"Hanami Boulevard",x:450,z:1216,y:17,note:"Cherry blossom down to the sea"},
  {name:"Skyline Drive",x:604,z:212,note:"Sweeping bends above the city"},
  {name:"Berlin",x:4090,z:940,y:18,note:"Old houses, high-rises and the TV tower"},
  {name:"Tollywood Hill",x:742,z:286,note:"The climb up to the big letters"},
  {name:"Skyview House",x:-818,z:-353,note:"The highest hill, with the whole world below"},
  {name:"Skyview Drive",x:-172,z:-150,note:"Private road up to the house on the hill"},
  {name:"Tengu Climb",x:420,z:-3290,note:"Hairpins through the snow"},
  {name:"Salt Flats",x:4120,z:-1070,note:"Oil pumps and wind turbines"},
  {name:"Eagle Ridge",x:4905,z:570,note:"Up and down along the eastern edge"},
  ...fuelStations.map(p=>{const at=beside(p.road,p.mid,p.side,-p.road.half);return {name:"Apex Fuel · "+p.name,x:at.x,z:at.z,y:at.y,note:"Filling station, open all day"}}),
  ...wildPlaces.filter(p=>p.name!=="Base Camp"||true).map(p=>({...p})),
];
export function openRegion(x:number,z:number){
  if(hypot(x-homeHill.x,z-homeHill.z)<330)return "Skyview Hill";
  if(inWild(x,z))return wildRegion(x,z);
  if(x<-1760&&abs(z-20)<260)return "Wild Coast";
  if(snowMask(x,z)>.5)return "Frost Summit";
  if(townAt(x,z,60)===berlin)return "Berlin";
  if(hypot(x-signHill.x,z-signHill.z)<330)return "Tollywood Hill";
  if(x>4650&&z<900)return "Eagle Ridge";
  if(desertMask(x,z)>.5)return x>3600?"Salt Flats":x>2900?"Red Dunes":"Mesa Country";
  if(valleyMask(x,z)>.5)return "Ember Valley";
  if(z<-1500)return "Pine Hollow";
  if(hypot(x-loopBridge.x,z-loopBridge.z)<115)return "Loop Bridge";
  if(z>1625&&x>330&&x<1420)return "Shiokaze Bay Bridge";
  if(z>1110&&z<1540&&x>290&&x<530)return "Hanami Boulevard";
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
