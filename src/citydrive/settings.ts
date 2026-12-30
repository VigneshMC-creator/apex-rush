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
export function storedBlur():MotionBlur{try{const v=localStorage.getItem("apex.blur.stable");if(v==="off"||v==="edges")return v}catch{/* Use the default. */}return "off"}
export function storeBlur(v:MotionBlur){try{localStorage.setItem("apex.blur.stable",v)}catch{/* Session only */}}
/** How far the chase camera leans into a bend, in degrees. */
export function storedTilt(){try{const v=localStorage.getItem("apex.chase.tilt.stable");if(v!==null&&Number(v)>=0&&Number(v)<=10)return Number(v)}catch{/* Use the default. */}return 0}
export function storeTilt(v:number){try{localStorage.setItem("apex.chase.tilt.stable",String(v))}catch{/* Session only */}}
export function storedGearbox(){try{return localStorage.getItem("apex.gearbox")==="manual"}catch{return false}}
export function storeGearbox(manual:boolean){try{localStorage.setItem("apex.gearbox",manual?"manual":"auto")}catch{/* Session only */}}
export function storedTwoK(){try{return localStorage.getItem(twoKKey)==="on"}catch{return false}}
export function storeTwoK(on:boolean){try{localStorage.setItem(twoKKey,on?"on":"off")}catch{/* Session only */}}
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
  try{
    const stored=localStorage.getItem(graphicsKey);
    if(stored==="high"||stored==="medium"||stored==="low")defaults.quality=stored;
  }catch{}
  try {
    const s = JSON.parse(sessionStorage.getItem(key) ?? "{}");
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
