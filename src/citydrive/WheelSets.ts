import type {Car} from "./physics";

export const rims={factory:"Original",twin:"Twin-spoke",ten:"Ten-spoke",mesh:"Mesh",rally:"Rally six",turbine:"Turbine",dish:"Deep dish",beadlock:"Beadlock"} as const;
export const rimColors=[["#c9cdd1","Silver"],["#f1f3f4","Polished"],["#4a4e53","Gunmetal"],["#0c0d0f","Gloss black"],["#7a5230","Bronze"],["#c39a3c","Gold"],["#eceeee","White"],["#a8141c","Red"],["#1b4fa8","Blue"]] as const;
export const caliperColors=[["","Original"],["#b01212","Red"],["#e0a800","Yellow"],["#1a56b8","Blue"],["#1f8a4a","Green"],["#111214","Black"]] as const;
export const tyres={road:"Road",slick:"Semi-slick",terrain:"All-terrain",mud:"Mud"} as const;
export const tyreNotes={road:"Balanced in the dry and the wet",slick:"Most grip on dry tarmac, poor in rain and dirt",terrain:"Good everywhere, best on gravel and grass",mud:"Digs into mud and sand, loose on tarmac"} as const;
export const rimSizes={0:"Standard",1:"+1 inch",2:"+2 inch"} as const;
export type RimId=keyof typeof rims;export type TyreId=keyof typeof tyres;export type RimSize=0|1|2;
export type WheelSet={rim:RimId;color:string;tyre:TyreId;size:RimSize;caliper:string};
export const originalWheels:WheelSet={rim:"factory",color:"#c9cdd1",tyre:"road",size:0,caliper:""};
export type Ground="tarmac"|"loose"|"mud";
/** How each tyre changes grip, on dry tarmac, on loose ground and in mud. */
export const tyreGrip:Record<TyreId,Record<Ground,number>>={
  road:{tarmac:1,loose:1,mud:1},slick:{tarmac:1.06,loose:.84,mud:.72},terrain:{tarmac:.95,loose:1.20,mud:1.28},mud:{tarmac:.88,loose:1.26,mud:1.62},
};
const key="apex.garage.v1";
type Garage={wheels:Partial<Record<Car,WheelSet>>;paint:Partial<Record<Car,string>>};
/** Wheels and paint are remembered on this device. Anything unknown is ignored. */
export function storedGarage():Garage{
  const out:Garage={wheels:{},paint:{}};
  try{
    const raw=JSON.parse(localStorage.getItem(key)??"{}") as {wheels?:Record<string,Partial<WheelSet>>;paint?:Record<string,string>},hex=/^#[0-9a-f]{6}$/i;
    for(const [car,w] of Object.entries(raw.wheels??{}))if(w&&w.rim! in rims&&w.tyre! in tyres&&[0,1,2].includes(w.size!)&&hex.test(w.color??""))
      out.wheels[car as Car]={rim:w.rim!,tyre:w.tyre!,size:w.size!,color:w.color!,caliper:hex.test(w.caliper??"")?w.caliper!:""};
    for(const [car,p] of Object.entries(raw.paint??{}))if(hex.test(p))out.paint[car as Car]=p;
  }catch{/* Start from the originals. */}
  return out;
}
export function storeGarage(garage:Garage){try{localStorage.setItem(key,JSON.stringify(garage))}catch{/* Session only */}}
