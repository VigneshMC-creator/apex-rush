import {homeSlots} from "./HomeHill.ts";
import {cars,type Car} from "./physics.ts";

/** The cars in front of the house on the hill. They stay as the player left them, also after a restart. */
const key="apex.home.cars",first:readonly Car[]=["huracan","mercedes-e","raptor","porsche"];
export function readHome(text:string|null):Car[]{
  try{const v=JSON.parse(text??"") as unknown;if(Array.isArray(v)&&v.length===homeSlots.length&&v.every(c=>(cars as readonly string[]).includes(c as string)))return v as Car[]}catch{/* Use the first four. */}
  return [...first];
}
let parked:Car[]|undefined;const heard=new Set<()=>void>();
export const homeGarage={
  get():readonly Car[]{if(!parked){let text:string|null=null;try{text=localStorage.getItem(key)}catch{/* Session only */}parked=readHome(text)}return parked},
  /** The driver gets into the car at a place and leaves the old one there. Gives back the car to drive. */
  swap(slot:number,mine:Car):Car{const all=[...this.get()],theirs=all[slot];if(!theirs)return mine;all[slot]=mine;parked=all;try{localStorage.setItem(key,JSON.stringify(all))}catch{/* Session only */}for(const f of heard)f();return theirs},
  subscribe(f:()=>void){heard.add(f);return ()=>{heard.delete(f)}},
};
