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
function direction(code:string){
  if(code==="KeyA"||code==="ArrowLeft")return 1;
  if(code==="KeyD"||code==="ArrowRight")return -1;
  return 0;
}

/** Keyboard and touch have distinct owners. Repeated keydown events never
 * move an older key ahead of the latest steering command. */
export class DriveButtons {
  private held=new Map<string|number,string>();
  private pending=0;
  private pressedAt=0;

  add(code:string,owner:string|number=code,now=performance.now()){
    if(this.held.get(owner)===code)return;
    this.held.delete(owner);
    this.held.set(owner,code);
    const turn=direction(code);
    if(turn){this.pending=turn;this.pressedAt=now}
  }
  delete(owner:string|number){this.held.delete(owner)}
  clear(){this.held.clear();this.pending=0}
  has(code:string){
    if(this.held.has(code))return true;
    for(const value of this.held.values())if(value===code)return true;
    return false;
  }
  /** A complete tap between two frames still gets one simulation update.
   * Discard old taps after a stall, focus loss or pause. */
  steering(consume:boolean,now=performance.now()){
    let turn=0;
    for(const code of this.held.values())turn=direction(code)||turn;
    if(!turn && now-this.pressedAt<=120)turn=this.pending;
    if(consume)this.pending=0;
    return turn;
  }
}

export function steeringInput(buttons:number,wheel:number|undefined,stick:number,tilt:number){
  if(buttons)return {turn:buttons,direct:false};
  if(wheel && Math.abs(wheel)>.003)return {turn:wheel,direct:true};
  return {turn:stick||tilt,direct:false};
}
