import type { Car, RoadMap } from "./physics";
export type Settings = {
  quality: "low" | "medium" | "high";
  car: Car;
  map: RoadMap;
  time: "day" | "evening" | "night";
  temp: number;
};
const key = "apex.settings.v11";
export function restore(low: boolean): Settings {
  const defaults: Settings = {
    quality: low ? "low" : "medium",
    car: "porsche",
    map: "city",
    time: "day",
    temp: 21,
  };
  try {
    const s = JSON.parse(sessionStorage.getItem(key) ?? "{}");
    for (const [k, values] of Object.entries({
      quality: ["low", "medium", "high"],
      car: ["porsche", "bmw-e30", "toyota-fortuner", "ferrari-laferrari"],
      map: ["city", "country", "highway"],
      time: ["day", "evening", "night"],
    })) {
      if (values.includes(s[k])) Object.assign(defaults, { [k]: s[k] });
    }
    if (Number.isInteger(s.temp) && s.temp >= 16 && s.temp <= 28)
      defaults.temp = s.temp;
  } catch {
    /* Storage can be disabled in private browsing. */
  }
  return defaults;
}
export function save(settings: Settings) {
  try {
    sessionStorage.setItem(key, JSON.stringify(settings));
  } catch {
    /* Keep playing if storage is unavailable. */
  }
}
