import { crossesDunesFinish, duneX, duneWidth, type Drive, type RoadMap, type Car } from "./physics";
import type { Weather, NeonColor } from "./settings";
export const finishZ = -1200;
export type RaceKind = "ai" | "friend";
export type RaceResult = "win" | "loss" | "cancelled";
export type Position = {x:number;z:number;yaw:number;speed:number;map:RoadMap;car:Car;paint?:string;nickname?:string;scratches?:number[];
  worldTime?:number;vx?:number;vz?:number;steer?:number;distance?:number;lights?:boolean;braking?:boolean;left?:boolean;right?:boolean;signalOn?:boolean;signalPhaseMs?:number;
  dashNeon?:boolean;doorNeon?:boolean;neonColor?:NeonColor;engine?:boolean;interior?:boolean;temp?:number;rpm?:number;gear?:number;fuel?:number;time:"day"|"evening"|"night";weather:Weather};
export const raceLane = (z:number, lane:number) => duneX(z)+lane*duneWidth(z);
export class Race {
  elapsed = 0;
  countdown = 3;
  startAt?:number;
  private previousZ=0;
  result?: RaceResult;
  finished = false;
  placed = false;
  rivalZ = 0;
  private rivalSpeed = 0;
  constructor(readonly kind:RaceKind,readonly host:boolean){}
  place(drive:Drive){
    drive.x = drive.previousX = raceLane(0,this.host?2.4:-2.4);
    drive.z = drive.previousZ = 0;
    drive.yaw = drive.previousYaw = 0;
    drive.vx = drive.vz = 0;
    this.placed = true;
    this.previousZ=0;
    if(this.kind==="ai"&&this.startAt===undefined)this.go();
  }
  go(){this.startAt=performance.now()+3000;}
  advance(dt:number,drive:Drive){
    if(this.result || !this.placed)return;
    if(this.startAt===undefined)return;
    this.countdown=Math.max(0,(this.startAt-performance.now())/1000);
    if(this.countdown>0)return;
    this.elapsed=(performance.now()-this.startAt)/1000;
    if(this.kind==="ai"){
      const target=43+2.5*Math.sin(this.elapsed*.27);
      this.rivalSpeed=Math.min(target,this.rivalSpeed+4.8*dt);
      this.rivalZ-=this.rivalSpeed*dt/duneWidth(this.rivalZ);
    }
    if(drive.crashed){this.result="loss";return}
    if(!this.finished&&crossesDunesFinish(this.previousZ,drive.x,drive.z,finishZ))this.finished=true;
    this.previousZ=drive.z;
    if(this.kind==="ai"){
      if(this.finished)this.result="win";
      else if(this.rivalZ<=finishZ)this.result="loss";
    }
  }
}
