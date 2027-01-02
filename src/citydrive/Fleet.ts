import {inBerlin,openParked,openTraffic} from "./OpenWorldMap.ts";
import {fleetCars,type FleetModel} from "./FleetCars.ts";
/** Everything else on the road. Sizes are half extents in metres, and drive both
 * the models and the collisions, so what you see is what you hit. */
export type FleetKind={
  id:string;label:string;halfLength:number;halfWidth:number;height:number;
  /** Wheel radius, tyre width, and each axle's distance ahead of the middle. */
  wheel:number;tyre:number;axles:readonly number[];track:number;paints:readonly string[];
  /** The real car this one is drawn as, where there is one. */
  model?:FleetModel;
};
const family=["#d9dcdc","#1d2226","#8f979c","#a3201f","#1c3f6e","#f0efe9","#3c4a44","#6d7479"] as const;
const car=(id:string,label:string,length:number,width:number,height:number,wheel:number,front:number,rear:number,paints:readonly string[]=family,tyre=.225):FleetKind=>
  ({id,label,halfLength:length/2,halfWidth:width/2,height,wheel,tyre,axles:[front,-rear],track:width/2-tyre/2-.012,paints});
/** A real car, with the size and wheels of its model. */
const real=(id:string,label:string,model:FleetModel,paints:readonly string[]):FleetKind=>{const c=fleetCars[model];return {id,label,model,paints,halfLength:c.halfLength,halfWidth:c.halfWidth,height:c.height,wheel:c.wheel,tyre:c.tyre,axles:[c.wheels[0][2],c.wheels[2][2]],track:Math.abs(c.wheels[0][0])}};
const dark=["#101316","#22303f","#4b4f54","#5a1a20","#c9ccce","#e9e9e6"] as const;
export const fleet:readonly FleetKind[]=[
  car("hatch","City hatchback",3.95,1.72,1.49,.305,1.22,1.32,["#c8102e","#e8e9e6","#2f6db5","#20262b","#d8a51c","#7c8a8f"]),
  real("sedan","Sports saloon","evo-ix",["#e6e7e4","#b3b8bc","#1a1d20","#9c1b1b","#1d3f74"]),
  real("executive","Executive saloon","mercedes-e",dark),
  car("estate","Estate car",4.76,1.83,1.50,.33,1.41,1.40),
  real("crossover","Large SUV","bmw-x5m",["#e9eae7","#23323c","#1b1e20","#5d1f1c","#8a8f93","#33414d"]),
  real("offroader","Luxury 4x4","defender",["#5b6349","#d6d1c0","#1c1f21","#4b5a63","#e7e7e3","#7a4a2c"]),
  real("pickup","Off-road pick-up","raptor",["#b5381d","#202427","#e6e6e2","#3f5a72","#1d3f74"]),
  real("coupe","Sports coupé","bmw-m4",["#0f4fa8","#b9bcc0","#d6a10f","#16181b","#f1f1ee","#2f6a3a"]),
  real("supercar","Mid-engined supercar","audi-r8",["#e0a800","#c21b17","#e9ebec","#22252a","#2b5fb0"]),
  car("keivan","Kei van",3.39,1.47,1.89,.265,1.18,1.24,["#eef0ee","#c9d3d4","#8fb0a6","#2e3a40"],.165),
  car("minivan","People carrier",4.92,1.85,1.89,.34,1.50,1.48,["#eceded","#191c1f","#5a5562","#8f979c"]),
  real("taxi","Taxi","mercedes-e",["#e6dcb8"]),
  {id:"boxtruck",label:"Box lorry",halfLength:3.95,halfWidth:1.16,height:3.18,wheel:.41,tyre:.24,axles:[2.55,-1.95],track:.98,paints:["#e9ebea","#1f5fa6","#d8dadb","#2f7a4c"]},
  {id:"tipper",label:"Tipper lorry",halfLength:3.95,halfWidth:1.24,height:3.05,wheel:.50,tyre:.30,axles:[2.55,-1.05,-2.30],track:1.0,paints:["#d9820f","#1f7a55","#b52a1e","#2c5f9e"]},
  {id:"hauler",label:"Container lorry",halfLength:5.9,halfWidth:1.25,height:3.80,wheel:.50,tyre:.30,axles:[4.55,.65,-3.35,-4.60],track:1.0,paints:["#8f1f22","#1d4f86","#e0e2e1","#2b2f33"]},
  {id:"citybus",label:"City bus",halfLength:5.55,halfWidth:1.25,height:3.05,wheel:.48,tyre:.29,axles:[3.15,-2.55],track:1.02,paints:["#e7e4d6","#c33a26","#2f7f8c"]},
  {id:"coach",label:"Touring coach",halfLength:5.95,halfWidth:1.25,height:3.55,wheel:.50,tyre:.30,axles:[3.65,-2.45,-3.70],track:1.02,paints:["#f2f2ef","#23406b","#7d1d3a"]},
  // A car of our own: low, wide, engine in the middle under glass, always red and without a maker's name.
  {id:"doubledecker",label:"Yellow double-decker bus",halfLength:5.75,halfWidth:1.27,height:3.98,wheel:.48,tyre:.29,axles:[3.35,-2.55],track:1.03,paints:["#f2b400","#efae00"]},
  {id:"redclassic",label:"Red mid-engined supercar",halfLength:2.20,halfWidth:1.0,height:1.10,wheel:.345,tyre:.33,axles:[1.28,-1.22],track:.82,paints:["#c8100e","#b30d10","#d21a12"]},
  {id:"sportbike",label:"Sports motorbike",halfLength:1.02,halfWidth:.36,height:1.50,wheel:.305,tyre:.15,axles:[.70,-.71],track:0,paints:["#1f7a2e","#c4161c","#16479b","#17191c"]},
  {id:"tourer",label:"Adventure motorbike",halfLength:1.10,halfWidth:.45,height:1.72,wheel:.33,tyre:.13,axles:[.78,-.76],track:0,paints:["#c9ccca","#d06a12","#27333c"]},
  {id:"scooter",label:"Scooter",halfLength:.92,halfWidth:.34,height:1.60,wheel:.23,tyre:.11,axles:[.63,-.62],track:0,paints:["#e8e6dd","#7fb0b8","#b3261f","#26292c"]},
  {id:"cruiser",label:"Long cruiser",halfLength:1.20,halfWidth:.45,height:1.52,wheel:.32,tyre:.17,axles:[.88,-.78],track:0,paints:["#17181b","#5a1218","#1c3350","#b9b2a2"]},
  {id:"caferacer",label:"Café racer",halfLength:1.04,halfWidth:.37,height:1.52,wheel:.32,tyre:.12,axles:[.71,-.70],track:0,paints:["#1d3b2c","#b9bcbd","#7c1a1c","#c9a24a"]},
  {id:"enduro",label:"Enduro motorbike",halfLength:1.08,halfWidth:.43,height:1.78,wheel:.34,tyre:.10,axles:[.74,-.73],track:0,paints:["#e0580c","#1a4fb0","#e4c21a","#e9ebec"]},
  {id:"naked",label:"Naked street bike",halfLength:1.02,halfWidth:.39,height:1.54,wheel:.305,tyre:.16,axles:[.70,-.70],track:0,paints:["#d8c81c","#c4161c","#8d9296","#1b1d20"]},
  {id:"courier",label:"Delivery scooter",halfLength:.96,halfWidth:.35,height:1.62,wheel:.23,tyre:.11,axles:[.64,-.62],track:0,paints:["#c33a26","#e0a91c","#2f7f8c"]},
  real("compact","Compact coupé","bmw-m2",["#2a6fc0","#e8e9e6","#1a1c1f","#a8adb1","#b3261f"]),
  real("muscle","Muscle car","challenger",["#c8451b","#16181b","#e3e4e2","#5a2a86","#7c1518"]),
  real("exotic","V10 supercar","huracan",["#3f8f2f","#e8a200","#e9ebec","#d2400e","#1b1d20"]),
];
const at=(id:string)=>fleet.findIndex(k=>k.id===id);
/** A believable mix: mostly cars, a lorry or bus every so often, a few bikes. */
const mix=["compact","executive","sedan","crossover","muscle","coupe","sedan","hatch","crossover","sportbike","boxtruck","keivan","coupe","offroader","taxi","citybus","estate","pickup","minivan","tourer","hatch","caferacer","tipper","executive","redclassic","crossover","coach","cruiser","scooter","sedan","keivan","hauler","pickup","hatch","naked","offroader","executive","sportbike","taxi","estate","crossover"].map(at);
/** City streets and bays only fit vehicles that can park and turn there. */
const small=["compact","muscle","hatch","sedan","keivan","crossover","taxi","coupe","estate","executive","scooter","offroader","minivan","supercar"].map(at);
/** What stands at the car meet, from index `openTraffic` on. */
const guests=["exotic","muscle","compact","coupe","supercar","executive","hatch","coupe","offroader","sedan","supercar","pickup","estate"].map(at);
/** Riders like different machines: each round through the mix brings out other bikes. */
const garage=["sportbike","cruiser","enduro","tourer","caferacer","scooter","naked","courier"].map(at);
const turn=(k:number,round:number)=>{const g=garage.indexOf(k);return g<0?k:garage[(g+round*3)%garage.length]};
/** Some parked cars are a certain model, such as those in front of the house on the hill. */
const chosen=new Map(openParked.flatMap((p,i)=>p.model?[[openTraffic+i,at(p.model)] as const]:[]));
/** Berlin has its yellow double-deckers: one on every round, and in place of every other bus and lorry there. */
const wide=["citybus","coach","hauler","tipper"].map(at),deck=at("doubledecker");
export const fleetIndex=(map:string,i:number)=>{const k=pick(map,i);return map==="kaido"&&inBerlin(i)&&(i<30||wide.includes(k))?deck:k};
const pick=(map:string,i:number)=>map==="kaido"&&chosen.has(i)?chosen.get(i)!:map==="kaido"&&i>=360?guests[(i*7+1)%guests.length]:map==="city"?turn(small[(i*5+2)%small.length],i/small.length|0):turn(mix[(i*7+3)%mix.length],i/mix.length|0);
export const fleetOf=(map:string,i:number)=>fleet[fleetIndex(map,i)];
/** A believable weight for the size, in kilograms. Used when two vehicles meet. */
export const fleetMass=(k:FleetKind)=>k.halfLength*k.halfWidth*k.height*4*(isBike(k)?120:112);
export const isBike=(kind:FleetKind)=>kind.track===0;
