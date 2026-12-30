/** The laminated pane is specified in chassis metres, not in screen coordinates.
 * z is forward-negative, y is above the rig origin (0.72m from the ground).
 * The ray/plane test in Display uses the same surface for tint, water and wipers. */
import type {Car} from "./physics.ts";
export type Pane={bottomY:number;topY:number;bottomZ:number;topZ:number;bottomHalf:number;topHalf:number};
const sedan={bottomY:.17,topY:.68,bottomZ:-.91,topZ:-.32,bottomHalf:.79,topHalf:.65};
const sport={bottomY:-.035,topY:.43,bottomZ:-.93,topZ:-.35,bottomHalf:.78,topHalf:.62};
const tall={bottomY:.40,topY:.97,bottomZ:-1.02,topZ:-.35,bottomHalf:.88,topHalf:.74};
const panes:Partial<Record<Car,Pane>>={
  "bmw-m2":sedan,"bmw-m4":sedan,"mercedes-e":{...sedan,bottomZ:-1.02,topZ:-.40},
  "bmw-e30":{...sedan,bottomY:.11,topY:.63,bottomZ:-.86,topZ:-.28},
  amg:{...sedan,topY:.65,bottomZ:-.95,topZ:-.34},
  porsche:{...sport,bottomY:.10,topY:.60,bottomZ:-.91,topZ:-.33},
  "huracan-lp":sport,huracan:sport,"audi-r8":{...sport,bottomY:.035,topY:.51,bottomZ:-.87,topZ:-.29},
  "bmw-x5m":tall,defender:{...tall,bottomY:.69,topY:1.24,bottomZ:-1.04,topZ:-.37},
  raptor:{...tall,bottomY:.65,topY:1.28,bottomZ:-1.48,topZ:-.82,bottomHalf:1,topHalf:.82},
  "evo-ix":{...sedan,bottomZ:-.90,topZ:-.32},challenger:{...sedan,bottomZ:-.92,topZ:-.29},
  mustang:{...sport,bottomY:.09,topY:.59,bottomZ:-.76,topZ:-.15}
};
export const paneFor=(car:Car):Pane=>panes[car]??sedan;
/** Intersect a local-space camera ray with the raked, tapered windshield.
 * Returns windshield UV and parameter along the ray, or null outside glass. */
export function paneHit(p:Pane,eye:readonly number[],ray:readonly number[]){
  const dy=p.topY-p.bottomY,dz=p.topZ-p.bottomZ,den=ray[1]*dz-ray[2]*dy;
  if(Math.abs(den)<1e-8)return null;
  const t=((p.bottomY-eye[1])*dz-(p.bottomZ-eye[2])*dy)/den;
  if(t<=0)return null;
  const y=eye[1]+ray[1]*t,q=(y-p.bottomY)/dy,half=p.bottomHalf+(p.topHalf-p.bottomHalf)*q;
  const u=(eye[0]+ray[0]*t)/half*.5+.5;
  return q>=0&&q<=1&&u>=0&&u<=1?{u,v:q,t}:null;
}
