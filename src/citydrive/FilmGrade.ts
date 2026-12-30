import * as T from "three";
// Linear HDR lighting and compositing are completed by Display before this last
// camera transform. ACES preserves the shoulder of lamps and the low sun.
export const filmGrade=T.ACESFilmicToneMapping,filmExposure=1.04;
