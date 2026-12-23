import type { Car, RoadMap } from "./physics";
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
const graphicsKey="apex.graphics.quality";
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
      car: ["porsche", "bmw-e30", "amg"] satisfies Car[],
      weather: Object.keys(weatherOptions),
      map: ["kaido", "city", "country", "highway", "valley", "alpine","dunes","snow"],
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
