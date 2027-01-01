/** Everything else on the road. Sizes are half extents in metres, and drive both
 * the models and the collisions, so what you see is what you hit. */
export type FleetKind={
  id:string;label:string;halfLength:number;halfWidth:number;height:number;
  /** Wheel radius, tyre width, and each axle's distance ahead of the middle. */
  wheel:number;tyre:number;axles:readonly number[];track:number;paints:readonly string[];
};
const family=["#d9dcdc","#1d2226","#8f979c","#a3201f","#1c3f6e","#f0efe9","#3c4a44","#6d7479"] as const;
const car=(id:string,label:string,length:number,width:number,height:number,wheel:number,front:number,rear:number,paints:readonly string[]=family,tyre=.225):FleetKind=>
  ({id,label,halfLength:length/2,halfWidth:width/2,height,wheel,tyre,axles:[front,-rear],track:width/2-tyre/2-.012,paints});
export const fleet:readonly FleetKind[]=[
  car("hatch","City hatchback",3.95,1.72,1.49,.305,1.22,1.32,["#c8102e","#e8e9e6","#2f6db5","#20262b","#d8a51c","#7c8a8f"]),
  car("sedan","Family saloon",4.78,1.84,1.45,.325,1.40,1.40),
  car("executive","Executive saloon",4.96,1.89,1.46,.345,1.47,1.48,["#101316","#22303f","#c9ccce","#4b4f54","#5a1a20"],.245),
  car("estate","Estate car",4.76,1.83,1.50,.33,1.41,1.40),
  car("crossover","Crossover",4.52,1.86,1.67,.355,1.33,1.35,["#e9eae7","#5d1f1c","#23323c","#8c6a3f","#1b1e20","#4f6b7c"],.235),
  car("offroader","Boxy 4x4",4.72,1.94,1.96,.40,1.38,1.42,["#5b6349","#d6d1c0","#1c1f21","#7b2a1c","#4b5a63"],.275),
  car("pickup","Off-road pick-up",5.42,2.02,1.99,.44,1.62,1.62,["#b5381d","#202427","#e6e6e2","#3f5a72","#77744f"],.305),
  car("coupe","Sports coupé",4.62,1.88,1.35,.35,1.34,1.38,["#0f4fa8","#b9bcc0","#d6420f","#16181b","#f1f1ee"],.265),
  car("supercar","Mid-engined supercar",4.53,1.98,1.17,.35,1.33,1.31,["#e0a800","#c21b17","#3f8f2f","#e9ebec","#22252a"],.295),
  car("keivan","Kei van",3.39,1.47,1.89,.265,1.18,1.24,["#eef0ee","#c9d3d4","#8fb0a6","#2e3a40"],.165),
  car("minivan","People carrier",4.92,1.85,1.89,.34,1.50,1.48,["#eceded","#191c1f","#5a5562","#8f979c"]),
  car("taxi","Taxi",4.70,1.76,1.51,.315,1.38,1.40,["#1f2a44","#e3b31c","#15171a"]),
  {id:"boxtruck",label:"Box lorry",halfLength:3.95,halfWidth:1.16,height:3.18,wheel:.41,tyre:.24,axles:[2.55,-1.95],track:.98,paints:["#e9ebea","#1f5fa6","#d8dadb","#2f7a4c"]},
  {id:"tipper",label:"Tipper lorry",halfLength:3.95,halfWidth:1.24,height:3.05,wheel:.50,tyre:.30,axles:[2.55,-1.05,-2.30],track:1.0,paints:["#d9820f","#1f7a55","#b52a1e","#2c5f9e"]},
  {id:"hauler",label:"Container lorry",halfLength:5.9,halfWidth:1.25,height:3.80,wheel:.50,tyre:.30,axles:[4.55,.65,-3.35,-4.60],track:1.0,paints:["#8f1f22","#1d4f86","#e0e2e1","#2b2f33"]},
  {id:"citybus",label:"City bus",halfLength:5.55,halfWidth:1.25,height:3.05,wheel:.48,tyre:.29,axles:[3.15,-2.55],track:1.02,paints:["#e7e4d6","#c33a26","#2f7f8c"]},
  {id:"coach",label:"Touring coach",halfLength:5.95,halfWidth:1.25,height:3.55,wheel:.50,tyre:.30,axles:[3.65,-2.45,-3.70],track:1.02,paints:["#f2f2ef","#23406b","#7d1d3a"]},
  {id:"sportbike",label:"Sports motorbike",halfLength:1.02,halfWidth:.36,height:1.50,wheel:.305,tyre:.15,axles:[.70,-.71],track:0,paints:["#1f7a2e","#c4161c","#16479b","#17191c"]},
  {id:"tourer",label:"Adventure motorbike",halfLength:1.10,halfWidth:.45,height:1.72,wheel:.33,tyre:.13,axles:[.78,-.76],track:0,paints:["#c9ccca","#d06a12","#27333c"]},
  {id:"scooter",label:"Scooter",halfLength:.92,halfWidth:.34,height:1.60,wheel:.23,tyre:.11,axles:[.63,-.62],track:0,paints:["#e8e6dd","#7fb0b8","#b3261f","#26292c"]},
];
const at=(id:string)=>fleet.findIndex(k=>k.id===id);
/** A believable mix: mostly cars, a lorry or bus every so often, a few bikes. */
const mix=["sedan","hatch","crossover","sportbike","boxtruck","keivan","coupe","offroader","taxi","citybus","estate","pickup","minivan","tourer","hatch","tipper","executive","supercar","crossover","coach","scooter","sedan","keivan","hauler","pickup","hatch","offroader","executive","sportbike","taxi","estate","crossover"].map(at);
const small=["hatch","sedan","keivan","crossover","taxi","coupe","estate","executive","scooter","offroader","pickup","minivan","supercar"].map(at);
/** City streets and bays only fit vehicles that can park and turn there. */
/** What stands at the car meet, from index `openTraffic` on. */
const guests=["coupe","supercar","executive","hatch","coupe","offroader","sedan","supercar","pickup","estate"].map(at);
export const fleetIndex=(map:string,i:number)=>map==="kaido"&&i>=288?guests[(i*7+1)%guests.length]:map==="city"?small[(i*5+2)%small.length]:mix[(i*7+3)%mix.length];
export const fleetOf=(map:string,i:number)=>fleet[fleetIndex(map,i)];
/** A believable weight for the size, in kilograms. Used when two vehicles meet. */
export const fleetMass=(k:FleetKind)=>k.halfLength*k.halfWidth*k.height*4*(isBike(k)?120:112);
export const isBike=(kind:FleetKind)=>kind.track===0;
