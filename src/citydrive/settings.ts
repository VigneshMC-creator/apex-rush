import { cars, type Car, type RoadMap } from "./physics.ts";
export const weatherOptions = { clear: "Clear", rain: "Rain", "rain-4k": "4K rain", sandstorm:"Sandstorm" } as const;
export type Weather = keyof typeof weatherOptions;
export const neonColors = {
  blue: "Ice blue",
  red: "Red",
  green: "Green",
  purple: "Purple",
  amber: "Amber",
  white: "White",
  rgb: "RGB cycle",
} as const;
export type NeonColor = keyof typeof neonColors;
export type Settings = {
  quality: "low" | "medium" | "high";
  car: Car;
  map: RoadMap;
  time: "day" | "evening" | "night";
  temp: number;
  neonColor: NeonColor;
  weather: Weather;
};
const key = "apex.settings.v12";
const graphicsKey="apex.graphics.quality",twoKKey="apex.graphics.2k";
const chaseKey="apex.chase.size";
/** How large the car appears from behind, in percent. */
export function storedChaseSize(){try{const v=Number(localStorage.getItem(chaseKey));if(v>=80&&v<=140)return v}catch{}return 100}
export function storeChaseSize(v:number){try{localStorage.setItem(chaseKey,String(v))}catch{/* Session only */}}
/** Streaks at speed: none, only past the edges of the view, or over the whole picture like a film camera. */
export type MotionBlur="off"|"edges"|"film";
export function storedBlur():MotionBlur{try{const v=localStorage.getItem("apex.blur.v2");if(v==="off"||v==="edges")return v}catch{/* Use the default. */}return "edges"}
export function storeBlur(v:MotionBlur){try{localStorage.setItem("apex.blur.v2",v)}catch{/* Session only */}}
/** How far the chase camera leans into a bend, in degrees. */
export function storedTilt(){try{const v=localStorage.getItem("apex.chase.tilt.v2");if(v!==null&&Number(v)>=0&&Number(v)<=10)return Number(v)}catch{/* Use the default. */}return 2}
export function storeTilt(v:number){try{localStorage.setItem("apex.chase.tilt.v2",String(v))}catch{/* Session only */}}
/** How much a dry road mirrors, in percent. */
export function storedShine(){try{const v=localStorage.getItem("apex.road.shine");if(v!==null&&Number(v)>=0&&Number(v)<=100)return Number(v)}catch{/* Use the default. */}return 60}
export function storeShine(v:number){try{localStorage.setItem("apex.road.shine",String(v))}catch{/* Session only */}}
export type Look="cinematic"|"natural";
export function storedLook():Look{try{if(localStorage.getItem("apex.look")==="natural")return "natural"}catch{/* Use the default. */}return "cinematic"}
export function storeLook(v:Look){try{localStorage.setItem("apex.look",v)}catch{/* Session only */}}
export function storedGearbox(){try{return localStorage.getItem("apex.gearbox")==="manual"}catch{return false}}
export function storeGearbox(manual:boolean){try{localStorage.setItem("apex.gearbox",manual?"manual":"auto")}catch{/* Session only */}}
export function storedTwoK(){try{return localStorage.getItem(twoKKey)==="on"}catch{return false}}
export function storeTwoK(on:boolean){try{localStorage.setItem(twoKKey,on?"on":"off")}catch{/* Session only */}}
/** What gives way when the graphics chip cannot keep up. Someone who picks High wants to see
 * it, so there the picture is kept unless told otherwise. */
export type Priority="smooth"|"picture";
export function storedPriority():Priority|undefined{try{const v=localStorage.getItem("apex.graphics.priority");if(v==="smooth"||v==="picture")return v}catch{/* Use the default. */}return undefined}
export function storePriority(v:Priority){try{localStorage.setItem("apex.graphics.priority",v)}catch{/* Session only */}}
export const priorityFor=(quality:Settings["quality"],chosen?:Priority):Priority=>chosen??(quality==="high"?"picture":"smooth");
const savedKey="apex.settings.saved";
/** Written by the Save button. The next visit starts with these. */
export function saveForGood(settings:Settings){try{localStorage.setItem(savedKey,JSON.stringify(settings))}catch{/* Session only */}}
/** Each store is opened by itself, as a browser may block one and not the other. */
const read=(get:()=>string|null)=>{try{const v=JSON.parse(get()??"{}");return v&&typeof v==="object"?v:{}}catch{return {}}};
export function restore(low: boolean): Settings {
  const defaults: Settings = {
    quality: low ? "low" : "medium",
    car: "porsche",
    map: "kaido",
    time: "day",
    temp: 21,
    neonColor: "blue",
    weather: "clear",
  };
  // The quality has a place of its own, which "Start with low graphics" also writes to.
  let chosen:Partial<Settings>={};
  try{
    const stored=localStorage.getItem(graphicsKey);
    if(stored==="high"||stored==="medium"||stored==="low")chosen={quality:stored};
  }catch{}
  try {
    // What was saved for good, and on top of it what this tab has changed since.
    const s = {...read(()=>localStorage.getItem(savedKey)),...chosen,...read(()=>sessionStorage.getItem(key))};
    for (const [k, values] of Object.entries({
      quality: ["low", "medium", "high"],
      car: cars as readonly string[],
      weather: Object.keys(weatherOptions),
      // Everything now lies in one world. Older saves simply wake up in it.
      map: ["kaido"],
      time: ["day", "evening", "night"],
      neonColor: Object.keys(neonColors),
    })) {
      if (values.includes(s[k])) Object.assign(defaults, { [k]: s[k] });
    }
    if (Number.isInteger(s.temp) && s.temp >= 16 && s.temp <= 28)
      defaults.temp = s.temp;
  } catch {
    /* Storage can be disabled in private browsing. */
  }
  if(defaults.map!=="dunes"&&defaults.weather==="sandstorm")defaults.weather="clear";
  return defaults;
}
export function save(settings: Settings) {
  try{localStorage.setItem(graphicsKey,settings.quality)}catch{}
  try {
    sessionStorage.setItem(key, JSON.stringify(settings));
  } catch {
    /* Keep playing if storage is unavailable. */
  }
}
