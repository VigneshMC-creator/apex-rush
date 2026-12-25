import type {Car} from "./physics";

type Spot=[x:number,y:number,z:number];
/** Where each car's right-hand indicators sit, in metres from its middle and with
 * the ground at -0.72. Cars that carry modelled lamps measure these from them. */
export const signalSpots:Partial<Record<Car,{front:Spot;rear:Spot}>>={
  "bmw-e30":{front:[.66,-.27,-2.05],rear:[.64,-.06,2.07]},
};
export type Box={lo:Spot;hi:Spot};
export const emptyBox=():Box=>({lo:[1e9,1e9,1e9],hi:[-1e9,-1e9,-1e9]});
export function grow(b:Box,x:number,y:number,z:number){[x,y,z].forEach((v,k)=>{b.lo[k]=Math.min(b.lo[k],v);b.hi[k]=Math.max(b.hi[k],v)})}
export const filled=(b:Box)=>b.lo[0]<1e8;
/** Indicators take the outer part of a lamp cluster. */
export const outerEdge=(b:Box)=>b.hi[0]-(b.hi[0]-b.lo[0])*.36;
