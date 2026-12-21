import type {Position} from "./Race";

export class RemoteMotion{
  private samples:{pose:Position;at:number}[]=[];
  clear(){this.samples=[]}
  push(pose:Position,at:number){
    const previous=this.samples.at(-1);
    if(previous&&(previous.pose.map!==pose.map||Math.hypot(pose.x-previous.pose.x,pose.z-previous.pose.z)>35||at-previous.at>900))this.clear();
    this.samples.push({pose,at});
    if(this.samples.length>12)this.samples.shift();
  }
  sample(now:number):Position|undefined{
    const samples=this.samples,last=samples.at(-1);
    if(!last)return;
    const target=now-90;
    for(let i=1;i<samples.length;i++){
      const a=samples[i-1],b=samples[i];
      if(target>b.at)continue;
      const t=Math.max(0,Math.min(1,(target-a.at)/Math.max(1,b.at-a.at)));
      const mix=(x:number,y:number)=>x+(y-x)*t;
      const yaw=a.pose.yaw+Math.atan2(Math.sin(b.pose.yaw-a.pose.yaw),Math.cos(b.pose.yaw-a.pose.yaw))*t;
      return {...b.pose,x:mix(a.pose.x,b.pose.x),z:mix(a.pose.z,b.pose.z),yaw,
        speed:mix(a.pose.speed,b.pose.speed),steer:mix(a.pose.steer??0,b.pose.steer??0),
        distance:mix(a.pose.distance??0,b.pose.distance??0)};
    }
    if(target<=last.at)return last.pose;
    const dt=Math.min(.10,(target-last.at)/1000);
    // Extrapolate briefly, then hold the last predicted pose on packet loss.
    const vx=last.pose.vx??0,vz=last.pose.vz??0;
    return {...last.pose,x:last.pose.x+vx*dt,z:last.pose.z+vz*dt,
      distance:(last.pose.distance??0)+last.pose.speed/3.6*dt};
  }
}
