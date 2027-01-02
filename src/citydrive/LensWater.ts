/** Water that lands on the glass in front of your eyes: single drops as long as it rains, and a burst
 * when the car runs through a puddle or something big goes by in the wet. */
const {exp,hypot,max,min}=Math;
export class LensWater{
  /** How wet the glass is, seconds since the last burst, how strong it was, and its number. */
  wet=0;age=99;force=0;serial=0;time=0;
  private next=4;private beat=0;private near=false;
  private random:()=>number;
  constructor(random:()=>number=Math.random){this.random=random}
  /** Water hits the glass. A burst that is still running is only replaced by a stronger one. */
  burst(force:number){if(this.age<.9&&force<this.force*exp(-this.age*1.1))return;this.age=0;this.force=min(1,max(0,force));this.serial=(this.serial+1)%97}
  step(dt:number,now:{raining:boolean;wetness:number;speed:number;x:number;z:number;traffic?:readonly {x:number;z:number}[]}){
    if(!(dt>0))return;dt=min(dt,.1);this.time=(this.time+dt)%3600;this.age=min(99,this.age+dt);
    const goal=now.raining?min(1,.35+now.wetness*.65):0;this.wet+=(goal-this.wet)*(1-exp(-dt*(goal>this.wet?.9:.55)));if(this.wet<.003&&!goal)this.wet=0;
    if(now.wetness<.3||now.speed<35){this.next=max(this.next,1.2);return}
    // The faster the car, the sooner the next puddle and the harder it hits.
    const pace=min(1,(now.speed-35)/140);this.next-=dt*(.55+1.1*pace);
    if(this.next<=0){this.burst(.35+.65*pace);this.next=5+this.random()*8}
    if(this.beat++%10===0&&now.traffic){
      let by=false;for(const t of now.traffic)if(hypot(t.x-now.x,t.z-now.z)<6.5){by=true;break}
      if(by&&!this.near)this.burst(.55+.45*pace);this.near=by;
    }
  }
}
