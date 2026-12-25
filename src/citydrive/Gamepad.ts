/** Xbox-style controllers: left stick steers, the triggers are real pedals. */
export type Pad={steer:number;gas:number;drift:boolean;boost:boolean;connected:boolean};
const pad:Pad={steer:0,gas:0,drift:false,boost:false,connected:false},held:boolean[]=[];
// Buttons that act like a key: the bumpers shift gear, Y camera, Start engine, B reset, up headlights.
const keys:Record<number,string>={5:"Period",4:"Comma",3:"KeyC",9:"KeyB",1:"KeyR",12:"KeyL",8:"Escape"};
/** Past a small dead zone the stick is gentle near its centre. */
export const stick=(x:number)=>{const a=Math.abs(x);return a<.09?0:Math.sign(x)*Math.pow(Math.min(1,(a-.09)/.87),1.45)};
export function readPad():Pad{
  const found=typeof navigator!=="undefined"&&navigator.getGamepads?[...navigator.getGamepads()].find(p=>p?.connected&&p.mapping==="standard"):undefined;
  pad.connected=!!found;
  if(!found){pad.steer=pad.gas=0;pad.drift=pad.boost=false;return pad}
  pad.steer=-stick(found.axes[0]??0);
  pad.gas=(found.buttons[7]?.value??0)-(found.buttons[6]?.value??0);
  if(Math.abs(pad.gas)<.04)pad.gas=0;
  pad.drift=!!found.buttons[0]?.pressed;pad.boost=!!found.buttons[2]?.pressed;
  for(const [index,code] of Object.entries(keys)){
    const i=+index,down=!!found.buttons[i]?.pressed;
    if(down&&!held[i])for(const type of ["keydown","keyup"])window.dispatchEvent(new KeyboardEvent(type,{code,key:code==="Escape"?"Escape":code.slice(3).toLowerCase(),bubbles:true}));
    held[i]=down;
  }
  return pad;
}
let nextRumble=0;
/** The heavy motor carries the road and knocks, the light one the tyres. */
export function rumble(now:number,heavy:number,light:number){
  if(now<nextRumble||!pad.connected||heavy+light<.03)return;nextRumble=now+90;
  const actuator=[...navigator.getGamepads()].find(p=>p?.connected)?.vibrationActuator;
  void actuator?.playEffect?.("dual-rumble",{duration:130,strongMagnitude:Math.min(1,heavy),weakMagnitude:Math.min(1,light)}).catch(()=>{});
}
