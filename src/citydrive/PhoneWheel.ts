import type Peer from "peerjs";
import type {DataConnection} from "peerjs";
import {Relay} from "./Relay.ts";

/** A phone fixed to a steering wheel. The phone measures how far the wheel is
 * turned and sends it straight to the game on the computer. */
export type WheelInput={turn:number;gas:number;brake:number;drift:boolean;boost:boolean};
const rest:WheelInput={turn:0,gas:0,brake:0,drift:false,boost:false};
const room="apex-wheel-",letters="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const wheelCodePattern=/^[A-HJ-NP-Z2-9]{6}$/;
export const cleanWheelCode=(text:string)=>text.toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,6);

const wrap=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a)),rad=Math.PI/180;
/** Turns a phone's orientation into the angle of the wheel it is fixed to. It
 * works at any mounting position and rake, and counts past half a turn. */
export class WheelAngle{
  /** Radians to the left of centre. */
  angle=0;
  private last?:number[];
  private upright?:number;
  centre(){this.angle=0;this.upright=undefined;this.last=undefined}
  update(alpha:number,beta:number,gamma:number,dt:number){
    const a=alpha*rad,b=beta*rad,g=gamma*rad,[ca,sa,cb,sb,cg,sg]=[Math.cos(a),Math.sin(a),Math.cos(b),Math.sin(b),Math.cos(g),Math.sin(g)];
    // Phone to world, row by row.
    const m=[ca*cg-sa*sb*sg,-cb*sa,cg*sa*sb+ca*sg,cg*sa+ca*sb*sg,ca*cb,sa*sg-ca*cg*sb,-cb*sg,sb,cb*cg];
    const p=this.last;this.last=m;
    if(p){
      // The part of this small movement that turns about the screen's own axis.
      const r=(i:number,j:number)=>p[i]*m[j]+p[i+3]*m[j+3]+p[i+6]*m[j+6];
      this.angle+=Math.atan2(r(1,0)-r(0,1),r(0,0)+r(1,1));
    }
    // Gravity never drifts. Where the wheel stands up enough to feel it, it
    // slowly corrects the sum of all those small movements.
    const lean=Math.hypot(m[6],m[7]),up=Math.atan2(m[7],m[6]);
    if(lean>.25){
      if(this.upright===undefined)this.upright=up+this.angle;
      this.angle+=wrap(wrap(this.upright-up)-wrap(this.angle))*Math.min(1,dt*2.2*lean*lean);
    }
    return this.angle;
  }
}
/** Steering from -1 (right) to 1 (left) for a wheel that turns `range` degrees in all. */
export const wheelTurn=(angle:number,range:number)=>{const t=angle/rad/(range/2),a=Math.abs(t),free=.012;return a<free?0:Math.sign(t)*Math.min(1,(a-free)/(1-free))};
/** Sensitivity from 1 to 13, as the degrees the phone turns from full left to full
 * right. The last steps need only 15, 10 and 5 degrees each way. */
export const wheelRanges=[720,540,360,270,210,160,120,90,70,50,30,20,10] as const;
/** A steady hand still trembles. The smaller the range, the more of that is held
 * back, while a real turn passes straight through. */
export function steadyTurn(before:number,now:number,range:number,dt:number){
  const apart=Math.abs(now-before),calm=Math.min(1,range/90),speed=6+34*calm+520*apart*apart+70*apart;
  return before+(now-before)*(1-Math.exp(-Math.min(.1,dt)*speed));
}
export const defaultSensitivity=7;
const gainKey="apex.wheel.gain";
/** The computer's own adjustment on top, in percent. */
export function storedWheelGain(){try{const v=Number(localStorage.getItem(gainKey));if(v>=40&&v<=300)return v}catch{/* Use the default. */}return 100}

const between=(v:unknown,low:number,high:number)=>typeof v==="number"&&Number.isFinite(v)?Math.min(high,Math.max(low,v)):0;
export function readWheelMessage(value:unknown):WheelInput|undefined{
  if(!value||typeof value!=="object")return;
  const m=value as Record<string,unknown>;if(m.k!=="w")return;
  return {turn:between(m.t,-1,1),gas:between(m.g,0,1),brake:between(m.b,0,1),drift:m.d===1,boost:m.n===1};
}

/** Services that tell a device its own public address, and one that can carry the data. */
export const iceServers=[{urls:["stun:stun.l.google.com:19302","stun:stun.cloudflare.com:3478"]},{urls:["turn:eu-0.turn.peerjs.com:3478","turn:us-0.turn.peerjs.com:3478"],username:"peerjs",credential:"peerjsp"}];

/** The game's side: waits for one phone that knows the code. */
export class PhoneWheel{
  status:"off"|"opening"|"waiting"|"connected"|"error"="off";
  code="";
  message="";
  onChange?:()=>void;
  /** Called when a gear button on the phone is pressed: 1 up, -1 down. */
  onShift?:(way:1|-1)=>void;
  /** Steering strength set on this computer, 1 as sent by the phone. */
  gain=storedWheelGain()/100;
  setGain(percent:number){this.gain=percent/100;try{localStorage.setItem(gainKey,String(percent))}catch{/* Session only */}}
  /** Direct is quickest. The relay works on networks that keep devices apart. */
  route:"direct"|"relay"|""="";
  private peer?:Peer;private link?:DataConnection;private input=rest;private at=0;private round=0;private buzzed=0;private relay?:Relay;private watch=0;
  private paddle(data:unknown){const m=data as {k?:string;s?:number};if(m?.k!=="s")return false;if(m.s===1||m.s===-1)this.onShift?.(m.s);return true}
  private change(status:PhoneWheel["status"],message=""){this.status=status;this.message=message;this.onChange?.()}
  async open(){
    this.close();const round=++this.round,random=crypto.getRandomValues(new Uint8Array(6));
    this.code=Array.from(random,n=>letters[n%letters.length]).join("");this.change("opening");
    // Both routes open at once, and either alone is enough to drive.
    const relay=this.relay=new Relay("game",this.code);
    relay.onOpen=()=>{if(round===this.round&&this.status==="opening")this.change("waiting")};
    relay.onMessage=data=>{
      if(round!==this.round)return;const m=data as {k?:string};if(this.paddle(data))return;
      if(m?.k==="hi"){relay.send({k:"ok"});if(!this.link?.open){this.at=performance.now();this.route="relay";if(this.status!=="connected")this.change("connected")}return}
      const input=readWheelMessage(data);if(input&&!this.link?.open){this.input=input;this.at=performance.now();if(this.status!=="connected"){this.route="relay";this.change("connected")}}
    };
    clearInterval(this.watch);
    this.watch=setInterval(()=>{if(this.route==="relay"&&!this.link&&this.status==="connected"&&performance.now()-this.at>5000){this.input=rest;this.route="";this.change("waiting","The phone went quiet. Open the link on it again.")}},1000) as unknown as number;
    let PeerClient:typeof Peer;
    try{PeerClient=(await import("peerjs")).default}catch{if(round===this.round&&!relay.open)this.change("error","Could not load the connection. Check your internet and try again.");return}
    if(round!==this.round)return;
    const peer=this.peer=new PeerClient(room+this.code,{secure:true,config:{iceServers}}),current=()=>round===this.round;
    peer.on("open",()=>{if(current()&&this.status==="opening")this.change("waiting")});
    peer.on("connection",link=>{
      if(!current()||link.metadata?.kind!=="apex-wheel"){link.close();return}
      // The newest phone wins, so reloading the page on the phone just works.
      const old=this.link;this.link=link;old?.close();
      link.on("open",()=>{if(this.link===link){this.route="direct";this.change("connected")}});
      link.on("data",data=>{if(this.link===link&&this.paddle(data))return;const input=this.link===link?readWheelMessage(data):undefined;if(input){this.input=input;this.at=performance.now()}});
      const gone=()=>{if(this.link!==link)return;this.link=undefined;this.route="";this.input=rest;if(current())this.change("waiting","The phone disconnected. Open the link on it again.")};
      link.on("close",gone);link.on("error",gone);
    });
    peer.on("disconnected",()=>{if(current()&&!peer.destroyed)try{peer.reconnect()}catch{/* The link to the phone does not need the server. */}});
    peer.on("error",error=>{if(current()&&!this.link&&!relay.open&&this.status!=="connected")this.change("error",error.type==="network"||error.type==="server-error"?"No connection to the pairing service. Check your internet and try again.":"Pairing failed. Try again.")});
  }
  close(){this.round++;clearInterval(this.watch);this.relay?.send({k:"bye"});this.relay?.close();this.relay=undefined;this.route="";this.link?.close();this.peer?.destroy();this.link=this.peer=undefined;this.input=rest;this.at=0;this.code="";this.change("off")}
  /** The latest input, or nothing when the phone has gone quiet. */
  read(now=performance.now()):WheelInput|undefined{return this.status==="connected"&&now-this.at<(this.route==="relay"?1200:600)?(this.gain===1?this.input:{...this.input,turn:Math.max(-1,Math.min(1,this.input.turn*this.gain))}):undefined}
  /** Lets the wheel tremble with a crash or rough ground, on phones that can. */
  buzz(strength:number,now=performance.now()){
    if(strength<.08||now-this.buzzed<(this.link?.open?140:450)||this.status!=="connected")return;this.buzzed=now;
    try{(this.link?.open?this.link:this.relay)?.send({k:"v",ms:Math.round(20+Math.min(1,strength)*110)})}catch{/* Not worth a retry. */}
  }
}
/** Opens the same page on a phone. A phone cannot reach "localhost", so a copy
 * running on this computer points at the published game instead. */
export function wheelLink(code:string,here:Pick<Location,"hostname"|"origin"|"pathname">=location){
  const local=/^(localhost|127\.|\[::1\])/.test(here.hostname),base=local?"https://vigneshmc-creator.github.io/apex-rush/":here.origin+here.pathname.replace(/index\.html$/,"");
  return base+"#wheel="+code;
}
