import {usefulPlaces,type UsefulKind,type UsefulPlace} from "./OpenWorldMap.ts";
import type {Car,Drive} from "./physics.ts";

/** What a stop is good for, and what the driver reads. */
export const services:Partial<Record<UsefulKind,{name:string;done:string;seconds:number}>>={
  wash:{name:"Car wash",done:"Car washed and shining",seconds:2.5},garage:{name:"Garage",done:"Bodywork repaired",seconds:2},pump:{name:"Self-service pump",done:"Tank full",seconds:2},view:{name:"Viewpoint",done:"Enjoy the view. Press C for other cameras",seconds:1.5},
};
/** The service the car stands at, if any. */
export const serviceAt=(x:number,z:number):UsefulPlace|undefined=>usefulPlaces.find(p=>services[p.kind]&&Math.hypot(p.x-x,p.z-z)<4.2);
/** Counts the time a car has stood at a service, and does the work once per visit. */
export class ServiceStop{
  private at:UsefulPlace|undefined;private stood=0;private served=false;
  /** From 0 to 1 while the work goes on. */
  progress=0;
  step(dt:number,s:Drive,car:Car):string|undefined{
    const here=serviceAt(s.x,s.z);if(here!==this.at){this.at=here;this.stood=0;this.served=false;this.progress=0}
    if(!here||this.served||s.speed>6||s.crashed){if(!here||s.speed>6){this.stood=0;this.progress=0}return}
    const work=services[here.kind]!;this.stood+=Math.max(0,Math.min(.1,dt));this.progress=Math.min(1,this.stood/work.seconds);if(this.stood<work.seconds)return;
    this.served=true;if(here.kind==="wash")s.dirt=0;else if(here.kind==="garage")s.mend();else if(here.kind==="pump")s.refuel(car);return work.name+" · "+work.done;
  }
  get place(){return this.at}
}
/** Light things that fly when a car hits them: cones, barrels, crates, tyres and bales. They come back by themselves. */
export type Loose={kind:0|1|2|3;home:readonly [number,number,number];x:number;y:number;z:number;vx:number;vy:number;vz:number;turn:number;tip:number;spin:number;roll:number;away:number;awake:boolean};
export const looseSize=[[.19,.72],[.30,.88],[.36,.66],[.33,.24]] as const;
export function looseThings():Loose[]{
  const out:Loose[]=[],hash=(n:number)=>{const v=Math.sin(n*127.1)*43758.5453;return v-Math.floor(v)};
  usefulPlaces.forEach((p,n)=>{
    const c=Math.cos(p.yaw),s=Math.sin(p.yaw),put=(x:number,z:number,kind:Loose["kind"],up=0)=>{const home=[p.x+x*c+z*s,p.y+up,p.z-x*s+z*c] as const;out.push({kind,home,x:home[0],y:home[1],z:home[2],vx:0,vy:0,vz:0,turn:hash(n*31+out.length)*6.28,tip:0,spin:0,roll:0,away:0,awake:false})};
    if(p.kind==="game"){
      // Skittles for cars: ten barrels in a triangle, a wall of crates, and a slalom of cones.
      for(let row=0;row<4;row++)for(let k=0;k<=row;k++)put((k-row/2)*.95,2+row*.9,1);
      for(let k=0;k<4;k++)for(let h=0;h<3;h++)put(-6+k*.80,-1,2,h*.67);for(let k=0;k<7;k++)put(k%2?4.6:6.4,-7+k*2.6,0);for(let k=0;k<5;k++)put(-5+(k%3)*.7,6+(k>2?.7:0),3,k>2?.02:0);
    }else if(p.kind==="garage"||p.kind==="wash"){for(const z of [-5.2,5.2])for(const x of [-2.9,2.9])put(x,z,0);if(p.kind==="garage")for(let h=0;h<4;h++)put(3.5,1.4,3,h*.25)}
  });
  return out;
}
/** Moves what was hit. Gives back how hard the car was touched, for the sound. */
export function kick(things:readonly Loose[],dt:number,car:{x:number;z:number;y:number;yaw:number;vx:number;vz:number;half:number;long:number},ground:(x:number,z:number)=>number){
  let hit=0;if(!(dt>0))return hit;const c=Math.cos(car.yaw),s=Math.sin(car.yaw),speed=Math.hypot(car.vx,car.vz);
  for(const t of things){
    const dx=t.x-car.x,dz=t.z-car.z;
    if(Math.abs(dx)<6&&Math.abs(dz)<6&&speed>.4&&t.y-car.y<1.3){
      const [r]=looseSize[t.kind],across=dx*c-dz*s,along=dx*s+dz*c;
      if(Math.abs(across)<car.half+r&&Math.abs(along)<car.long+r){
        // Pushed out to the nearest side, and sent off faster than the car.
        const ox=car.half+r-Math.abs(across),oz=car.long+r-Math.abs(along),sx=ox<oz?Math.sign(across)||1:0,sz=ox<oz?0:Math.sign(along)||1,nx=sx*c+sz*s,nz=-sx*s+sz*c,into=car.vx*nx+car.vz*nz;
        t.x+=nx*Math.min(ox,oz);t.z+=nz*Math.min(ox,oz);const force=Math.max(1.2,into*1.15-(t.vx*nx+t.vz*nz));
        t.vx+=nx*force+car.vx*.18;t.vz+=nz*force+car.vz*.18;t.vy+=Math.min(6.5,1+speed*.17);t.spin+=(across>0?1:-1)*Math.min(12,speed*.7);t.roll=Math.min(14,3+speed*.6);t.awake=true;t.away=0;hit=Math.max(hit,Math.min(1,speed/22));
      }
    }
    if(!t.awake){if(t.home[0]!==t.x||t.home[2]!==t.z||t.tip!==0){t.away+=dt;if(t.away>25&&Math.hypot(t.x-car.x,t.z-car.z)>60&&Math.hypot(t.home[0]-car.x,t.home[2]-car.z)>60){[t.x,t.y,t.z]=t.home;t.tip=0;t.away=0}}continue}
    t.vy-=9.8*dt;t.x+=t.vx*dt;t.y+=t.vy*dt;t.z+=t.vz*dt;t.turn+=t.spin*dt;t.tip+=t.roll*dt;
    const low=ground(t.x,t.z);if(t.y<low){t.y=low;if(t.vy<-1.2)t.vy*=-.34;else t.vy=0;const rub=Math.exp(-3.4*dt);t.vx*=rub;t.vz*=rub;t.spin*=rub;t.roll*=rub;
      if(t.vy===0&&Math.hypot(t.vx,t.vz)<.25){t.vx=t.vz=t.spin=t.roll=0;t.tip=Math.round(t.tip/(Math.PI/2))*Math.PI/2;t.awake=false;t.away=0}}
  }
  return hit;
}
