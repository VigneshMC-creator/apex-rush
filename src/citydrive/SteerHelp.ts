import {laneOffset,nearestRoad} from "./OpenWorldMap.ts";

/** Steering help: a light hand on the wheel that follows the bend and eases the car back
 * to the lane it is in. It never fights the driver. Steering the other way, sliding, the
 * handbrake or an indicator makes it let go. */
export type HelpLevel="off"|"light"|"strong";
export const helpGain={off:0,light:.42,strong:.80} as const;
const key="apex.steer.help";
export function storedHelp():HelpLevel{try{const v=localStorage.getItem(key);if(v==="off"||v==="light"||v==="strong")return v}catch{/* Use the default. */}return "light"}
export function storeHelp(v:HelpLevel){try{localStorage.setItem(key,v)}catch{/* Session only */}}
export type HelpCar={x:number;z:number;yaw:number;vx:number;vz:number;drift:number;rideHeight:number};
export type HelpInput={turn:number;drift:boolean;signal:boolean;wheelbase:number;lock:number};
const smooth=(v:number,a:number,b:number)=>{const t=Math.min(1,Math.max(0,(v-a)/(b-a)));return t*t*(3-2*t)};

/** The angle, in radians, that the help would add at the front wheels. Left is positive. */
export function laneHelp(car:HelpCar,input:HelpInput,level:HelpLevel):number{
  const gain=helpGain[level],speed=Math.hypot(car.vx,car.vz);
  if(!gain||input.drift||input.signal||speed<3)return 0;
  const fx=-Math.sin(car.yaw),fz=-Math.cos(car.yaw);if(car.vx*fx+car.vz*fz<0)return 0;
  const hit=nearestRoad(car.x,car.z,car.rideHeight);if(!hit||hit.edge>.6)return 0;
  const along=hit.dirX*fx+hit.dirZ*fz,way=along>=0?1:-1,line=Math.abs(along);
  // Across the road, or turning into another one: this is the driver's business.
  const aligned=smooth(line,.80,.94);if(!aligned)return 0;
  const road=hit.road,reach=Math.min(46,Math.max(9,speed*.80)),right=hit.side*hit.distance*way;
  // Whichever lane the car is in is the right one.
  const near=laneOffset(road),far=laneOffset(road,true),lanes=far>near+1?[near,far,-near,-far]:[near,-near];
  let lane=lanes[0];for(const l of lanes)if(Math.abs(l-right)<Math.abs(lane-right))lane=l;
  const off=lane-right,held=1-smooth(Math.abs(off),near*.55,near*.98),goal=right+(Math.abs(off)<.3?0:off-Math.sign(off)*.3)*held;
  let i=hit.index+(way>0?1:0),gone=0,x=hit.x,z=hit.z,dx=hit.dirX*way,dz=hit.dirZ*way;
  while(gone<reach){
    if(i<0||i>=road.x.length)break;
    const sx=road.x[i]-x,sz=road.z[i]-z,l=Math.hypot(sx,sz);if(l>.01){dx=sx/l;dz=sz/l}
    const take=Math.min(l,reach-gone);x+=dx*take;z+=dz*take;gone+=take;i+=way;
  }
  // The road ends here, and so does the help.
  const ahead=smooth(gone/reach,.55,.95);if(!ahead)return 0;
  const tx=x-dz*goal-car.x,tz=z+dx*goal-car.z,away=Math.max(4,Math.hypot(tx,tz));
  // Left of the nose is positive.
  const aside=(fz*tx-fx*tz)/away,wanted=Math.atan(2*input.wheelbase*aside/away);
  const against=input.turn*wanted<0?1-Math.min(1,Math.abs(input.turn)*1.7):1-.35*Math.min(1,Math.abs(input.turn));
  const most=input.lock*(level==="strong"?.85:.5),angle=wanted*gain*against*aligned*ahead*smooth(speed,3,9)*(1-Math.min(1,car.drift*3));
  return Math.max(-most,Math.min(most,angle));
}
