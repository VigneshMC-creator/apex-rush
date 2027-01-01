import type {CentreStyle,ClusterStyle} from "./Cluster";
import type {Car} from "./physics";

export type Point=readonly [number,number,number];
/** Where the driver sits, in metres from the middle of the car at road level.
 * Every height follows the real car: a Huracán driver looks out at one metre, a
 * Raptor driver at one and three quarters. */
export type Seat={eye:Point;pitch:number;wide:Point;widePitch:number;
  /** The same cockpit as a sister model, moved to where this car needs it. */
  from?:string;shift?:Point;
  /** A live instrument panel set into the car's own dashboard. */
  dials?:{at:Point;size:readonly [number,number];tilt:number;style:ClusterStyle};
  /** The screen in the middle of the dashboard, with a live map. turn leans it towards the driver. */
  centre?:{at:Point;size:readonly [number,number];tilt:number;turn?:number;style:CentreStyle};
  /** Glass laid over a mirror the model only hints at: where, how large, and which way it faces. */
  mirror?:{at:Point;size:readonly [number,number];face:Point};
};
export const ownCabins={
  "huracan-lp":{eye:[-.36,.965,.17],pitch:.08,wide:[0,.98,.42],widePitch:.14,dials:{at:[-.36,.745,-.56],size:[.31,.115],tilt:-.32,style:"sport"},mirror:{at:[-.012,.985,-.434],size:[.178,.036],face:[-.258,-.020,.966]}},
  "bmw-m4":{eye:[-.372,1.17,.24],pitch:.10,wide:[0,1.18,.62],widePitch:.16,dials:{at:[-.392,.888,-.553],size:[.285,.112],tilt:-.14,style:"digital"},centre:{at:[-.012,.905,-.484],size:[.262,.098],tilt:-.10,turn:.06,style:"bmw"}},
  "evo-ix":{eye:[-.40,1.13,.12],pitch:.10,wide:[0,1.16,.55],widePitch:.16,dials:{at:[.396,.785,-.709],size:[.318,.125],tilt:-.15,style:"twin"}},
  raptor:{eye:[-.45,1.72,-.30],pitch:.10,wide:[0,1.72,.10],widePitch:.16,dials:{at:[-.45,1.37,-1.19],size:[.33,.13],tilt:-.3,style:"twin"}},
  challenger:{eye:[-.38,1.17,.28],pitch:.10,wide:[0,1.18,.6],widePitch:.16,dials:{at:[-.38,.838,-.585],size:[.32,.118],tilt:-.3,style:"twin"},centre:{at:[-.004,.848,-.474],size:[.160,.112],tilt:-.52,style:"star"}},
  mustang:{eye:[-.356,.98,.56],pitch:.08,wide:[0,.99,.85],widePitch:.13},
  "bmw-x5m":{eye:[-.40,1.42,.10],pitch:.12,wide:[0,1.44,.55],widePitch:.18,dials:{at:[-.418,1.082,-.690],size:[.235,.118],tilt:-.20,style:"digital"},centre:{at:[-.045,1.135,-.612],size:[.262,.098],tilt:-.17,turn:.02,style:"bmw"},mirror:{at:[-.028,1.463,-.488],size:[.205,.056],face:[-.278,-.032,.960]}},
  "mercedes-e":{eye:[-.365,1.17,.14],pitch:.10,wide:[0,1.19,.55],widePitch:.16,centre:{at:[0,.988,-.712],size:[.142,.080],tilt:-.20,style:"star"},mirror:{at:[-.019,1.236,-.362],size:[.250,.068],face:[-.327,-.056,.943]}},
  huracan:{from:"huracan-lp",eye:[-.36,.965,.17],pitch:.08,wide:[0,.98,.42],widePitch:.14,dials:{at:[-.36,.745,-.56],size:[.31,.115],tilt:-.32,style:"sport"},mirror:{at:[-.012,.985,-.434],size:[.178,.036],face:[-.258,-.020,.966]}},
  "bmw-m2":{from:"bmw-m4",eye:[-.372,1.17,.24],pitch:.10,wide:[0,1.18,.62],widePitch:.16,dials:{at:[-.392,.888,-.553],size:[.285,.112],tilt:-.14,style:"digital"},centre:{at:[-.012,.905,-.484],size:[.262,.098],tilt:-.10,turn:.06,style:"bmw"}},
  // Their source models came without a cockpit, so each borrows one from its closest relative.
  "audi-r8":{from:"huracan-lp",shift:[0,.06,.06],eye:[-.36,1.045,.24],pitch:.08,wide:[0,1.06,.50],widePitch:.14,dials:{at:[-.36,.745,-.56],size:[.31,.115],tilt:-.32,style:"sport"},mirror:{at:[-.012,.985,-.434],size:[.178,.036],face:[-.258,-.020,.966]}},
  defender:{from:"bmw-x5m",shift:[0,.27,-.02],eye:[-.42,1.70,.10],pitch:.12,wide:[0,1.72,.55],widePitch:.18,dials:{at:[-.418,1.082,-.690],size:[.235,.118],tilt:-.20,style:"twin"},centre:{at:[-.045,1.135,-.612],size:[.262,.098],tilt:-.17,turn:.02,style:"star"},mirror:{at:[-.028,1.463,-.488],size:[.205,.056],face:[-.278,-.032,.960]}},
} as const satisfies Partial<Record<Car,Seat>>;
export type CabinCar=keyof typeof ownCabins;
/** The file that holds this car's cockpit. */
export const cabinFile=(id:CabinCar):string=>(ownCabins[id] as Seat).from??id;
// Only the Evo donor has its steering column on the right.
export const cabinDirection=(id:CabinCar)=>id==="evo-ix"?-1:1;
/** The Porsche's cockpit is part of a model of the whole car. */
export const porscheCabin="./porsche_911_with_interior.glb";
/** The file with the cockpit of this car. The Mercedes carries its own inside the body. */
export const cabinPath=(car:Car):string|null=>car==="amg"?null:car in ownCabins?`./garage/${cabinFile(car as CabinCar)}-cabin.glb`:porscheCabin;
export type Link={saveData?:boolean;effectiveType?:string;type?:string};
/** Whether a cabin may be fetched before anyone asks for it. Small ones always may. The large
 * one is left alone where data costs money, where it would crawl, or where memory is short. */
export function mayPreload(path:string,link?:Link,memory?:number){
  if(link?.saveData)return false;
  if(path!==porscheCabin)return true;
  return link?.type!=="cellular"&&!/2g|3g/.test(link?.effectiveType??"")&&(memory??8)>=4;
}
