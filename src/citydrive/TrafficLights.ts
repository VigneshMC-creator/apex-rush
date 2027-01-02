import {crossings,nearestRoad,openBuildings,propSolids,treesIn,treeTile} from "./OpenWorldMap.ts";

const {abs,cos,floor,hypot}=Math;
/** One round of the lights, in seconds: one street, a pause in which the crossing empties, then the other. */
export const lightRound=44;
const green=17,amber=3,half=lightRound/2;
/** How long before green the red lamp is joined by the yellow one. */
const ready=1.2;
export type Light="green"|"amber"|"red"|"ready";

/** One approach to a crossing: where its stop line lies and where its post stands, beside the lane that drives in. */
export type Approach={crossing:number;
  /** The way a car drives in, as a step in x and z. */
  fx:number;fz:number;
  /** The middle of the stop line, its half width, and the foot of the post. */
  x:number;z:number;y:number;reach:number;postX:number;postZ:number;across:0|1;offset:number};
/** Whether a post can stand here: off the road, and not inside a house, a tree or anything else. */
function free(x:number,z:number,y:number){
  const hit=nearestRoad(x,z,y);if(hit&&hit.edge<.4)return false;
  if(openBuildings.some(b=>abs(b.x-x)<b.halfX+.5&&abs(b.z-z)<b.halfZ+.5)||propSolids.some(q=>abs(q.x-x)<q.halfX+.4&&abs(q.z-z)<q.halfZ+.4))return false;
  const u=floor(x/treeTile),v=floor(z/treeTile);for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(const t of treesIn(u+i,v+j))if(hypot(t.x-x,t.z-z)<1.1)return false;
  return true;
}
/** Every approach with lights: the crossings of both towns where four streets meet. */
export const approaches:Approach[]=[];
/** The start of each crossing's round, and how far before the crossing each street has its stop line: behind the
 * zebra, which ends 6.8 m beyond the kerb. Crossings without lights are not in the list. */
export const lit=new Map<number,{offset:number;back:[number,number]}>();
crossings.forEach((c,i)=>{
  const arms=([[1,0],[-1,0],[0,1],[0,-1]] as const).flatMap(([dx,dz])=>{
    const hit=nearestRoad(c.x+dx*(c.room+6),c.z+dz*(c.room+6),c.y);
    return hit&&hit.edge<-1&&(hit.road.kind==="avenue"||hit.road.kind==="street")&&abs((c.y??0)-18)<.5?[{dx,dz,half:hit.road.half}]:[];
  });
  if(arms.length<4)return;
  // Neighbours follow each other, so that whoever keeps to the pace of the town meets green more than once.
  const offset=((c.x+c.z)/11.5%lightRound+lightRound)%lightRound;const back:[number,number]=[0,0];for(const a of arms){const k=a.dx?1:0;back[k]=Math.max(back[k],a.half+7.7-c.room)}lit.set(i,{offset,back});
  for(const a of arms){
    // A car drives in against the arm and keeps to the left of it.
    const fx=-a.dx,fz=-a.dz,lx=fz,lz=-fx,far=c.room+back[a.dx?1:0],x=c.x+a.dx*far,z=c.z+a.dz*far;
    // Beside the stop line, or a few steps further back where something else stands there already.
    let postX=x+lx*(a.half+.75),postZ=z+lz*(a.half+.75);
    search:for(const back of [0,.8,1.6,2.4,3.2,4,-.8,-1.6])for(const out of [.75,1.1,1.5]){const px=x+a.dx*back+lx*(a.half+out),pz=z+a.dz*back+lz*(a.half+out);if(free(px,pz,c.y??18)){postX=px;postZ=pz;break search}}
    approaches.push({crossing:i,fx,fz,x:x+lx*a.half/2,z:z+lz*a.half/2,y:c.y??18,reach:a.half/2-.35,postX,postZ,across:fx?1:0,offset});
  }
});
const phase=(t:number,across:number,offset:number):Light=>{
  const at=(((t+offset+(across?half:0))%lightRound)+lightRound)%lightRound;
  return at<green?"green":at<green+amber?"amber":at>=lightRound-ready?"ready":"red";
};
/** What someone sees who drives into a crossing in the direction `entry`. Nothing where there are no lights. */
export function lightFor(crossing:number,time:number,entry:number):Light|undefined{
  const own=lit.get(crossing);return own&&phase(time,abs(cos(entry))>.7071?0:1,own.offset);
}
/** How far before the crossing itself the stop line lies. */
export const stopBack=(crossing:number,entry:number)=>lit.get(crossing)?.back[abs(cos(entry))>.7071?0:1]??0;
export const lightOf=(a:Approach,time:number)=>phase(time,a.across,a.offset);
/** The approach somebody is on, or nothing: for the tests and for whoever wants to know what the next light shows. */
export const approachNear=(x:number,z:number,within=30)=>approaches.reduce<Approach|undefined>((best,a)=>{const d=hypot(a.x-x,a.z-z);return d<within&&(!best||d<hypot(best.x-x,best.z-z))?a:best},undefined);
/** The same rule for the lamps in the picture, so that what you see is what traffic obeys. */
export const lightGlsl=`
  // x green, y yellow, z red
  vec3 lightPhase(float time_,float across_,float offset_){
    float at_=mod(time_+offset_+across_*${half.toFixed(1)},${lightRound.toFixed(1)});
    return vec3(1.-step(${green.toFixed(1)},at_),max(step(${green.toFixed(1)},at_)*(1.-step(${(green+amber).toFixed(1)},at_)),step(${(lightRound-ready).toFixed(1)},at_)),step(${(green+amber).toFixed(1)},at_));
  }`;
