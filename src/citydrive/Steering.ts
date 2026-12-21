export function steeringPreference(){
  try{const v=Number(localStorage.getItem("apex.steering"));if(v>=20&&v<=100)return v}catch{}
  return 65;
}
export function gyroInput(beta:number,gamma:number,angle:number){
  const radians=angle*Math.PI/180;
  return gamma*Math.cos(radians)-beta*Math.sin(radians);
}
export function tiltTurn(value:number,neutral:number){
  const delta=value-neutral;
  const magnitude=Math.min(1,Math.max(0,Math.abs(delta)-2)/23);
  return Math.sign(delta)*magnitude*(.65+.35*magnitude);
}

export function smoothTilt(current:number,target:number,dt:number,speed:number){
  // Small corrections at speed are gently filtered, while a released or reversed
  // tilt recenters promptly. Time-based filtering works at any sensor rate.
  const settling=Math.abs(target)<Math.abs(current)||current*target<0;
  const rate=settling?15:12-4*Math.min(1,Math.max(0,speed/150));
  return current+(target-current)*(1-Math.exp(-rate*Math.max(0,Math.min(.1,dt))));
}