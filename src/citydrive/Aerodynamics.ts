import type {Car} from "./physics.ts";

// Gameplay estimates for the stock silhouettes, not wind-tunnel measurements.
// Cd × frontal area (m²), downforce area (m²), front aerodynamic balance.
export const aero:Record<Car,readonly [number,number,number]>={
  porsche:[.64,.27,.39], "bmw-e30":[.70,.015,.48], amg:[.70,.12,.47],
  "bmw-x5m":[1.02,.055,.49], defender:[1.26,0,.5],
  huracan:[.68,.32,.40], "audi-r8":[.69,.21,.41], "bmw-m2":[.72,.10,.46],
  "mercedes-e":[.59,.035,.49], "huracan-lp":[.67,.29,.40],
  "bmw-m4":[.74,.16,.46], "evo-ix":[.76,.18,.44], raptor:[1.43,0,.50],
  challenger:[.86,.07,.45], mustang:[.97,.06,.47],
};

export function airLoads(car:Car,kg:number,forward:number,lateral:number){
  const [area,down,balance]=aero[car];
  const pressure=.5*1.225/kg;
  // A yawed car presents more area. Resist a slide even at zero forward speed.
  const side=Math.abs(lateral),speed=Math.hypot(forward,lateral);
  const drag=pressure*forward*(area*speed+side*.45);
  const cross=pressure*lateral*(area*speed+side*2.2);
  // The splitter and diffuser lose effectiveness in yaw and in reverse.
  const vertical=forward>0?pressure*down*forward**2*forward/(forward+side):0;
  return {drag,cross,front:vertical*balance,rear:vertical*(1-balance)};
}
