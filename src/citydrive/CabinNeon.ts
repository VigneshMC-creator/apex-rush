import { SRGBColorSpace, type Color } from "three";
import type { NeonColor } from "./settings";

const colors = {
  blue: "#75b8ff",
  red: "#ff4161",
  green: "#49f08c",
  purple: "#bd77ff",
  amber: "#ffb85b",
  white: "#ecf8ff",
} as const;

export function setCabinNeon(color: Color, option: NeonColor, time: number) {
  if (option === "rgb") color.setHSL((time / 18) % 1, 0.89, 0.63, SRGBColorSpace);
  else color.set(colors[option]);
}
