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
  return -Math.sign(delta)*Math.min(1,Math.max(0,Math.abs(delta)-2)/23);
}
