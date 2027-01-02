/** What makes a car look alive: a heavy body on soft springs. It leans out of a bend, dips its nose
 * under the brakes, sits down on its rear axle under power, bounces once or twice after a bump and
 * shakes a little with its engine. This only moves the picture of the body. The tyres stay on the
 * road and the handling does not change, so the car is as easy to drive as before. */
const {abs,exp,max,min,sin,sqrt,PI}=Math;

/** How a car is sprung: bounces a second, how fast they die away, and how far it leans for its weight. */
export type Springs={beat:number;calm:number;lean:number;dive:number;idle:number};
const sports:Springs={beat:2.1,calm:.42,lean:.0030,dive:.0021,idle:.8},saloon:Springs={beat:1.65,calm:.34,lean:.0047,dive:.0031,idle:.55},tall:Springs={beat:1.3,calm:.28,lean:.0068,dive:.0046,idle:.9};
export const springsOf=(height:number,car=""):Springs=>height>1.62?tall:height<1.30?sports:car==="challenger"||car==="mustang"?{...saloon,idle:1.5,lean:.0054,dive:.0036}:saloon;

export class BodyMotion{
  pitch=0;roll=0;heave=0;
  private pitchRate=0;private rollRate=0;private heaveRate=0;private clock=0;private lastSpeed=NaN;private lastRide=NaN;private rideRate=0;private push=0;private side=0;
  reset(){this.pitch=this.roll=this.heave=this.pitchRate=this.rollRate=this.heaveRate=this.push=this.side=this.rideRate=0;this.lastSpeed=this.lastRide=NaN}
  /** `speed` ahead in m/s, `sway` the sideways pull in m/s², `ride` the height of the body on the road,
   * `rough` how uneven the ground is from 0 to 1, `revs` from 0 to 1, `gas` the pedal. */
  step(dt:number,k:Springs,now:{speed:number;sway:number;ride:number;rough:number;revs:number;gas:number;engine:boolean}){
    if(!(dt>0))return;if(dt>.25||Number.isNaN(this.lastSpeed)){this.reset();this.lastSpeed=now.speed;this.lastRide=now.ride;return}
    const surge=max(-16,min(14,(now.speed-this.lastSpeed)/dt)),rise=(now.ride-this.lastRide)/dt,jolt=max(-30,min(30,(rise-this.rideRate)/dt));
    this.lastSpeed=now.speed;this.lastRide=now.ride;this.rideRate+=(rise-this.rideRate)*(1-exp(-30*dt));
    this.push+=(surge-this.push)*(1-exp(-14*dt));this.side+=(max(-22,min(22,now.sway))-this.side)*(1-exp(-14*dt));this.clock+=dt;
    // Small steps, or a stiff spring would run away on a slow computer.
    const steps=max(1,Math.ceil(dt/.008)),h=dt/steps,w=k.beat*2*PI,c=2*k.calm*w;
    const pace=min(1,abs(now.speed)/40),noise=(a:number,b:number)=>sin(this.clock*a)*sin(this.clock*b+1.7);
    const shake=now.rough*pace*(1+now.rough),wantPitch=this.push*k.dive+shake*.0042*noise(31,11.3),wantRoll=-this.side*k.lean+shake*.0058*noise(23,8.7);
    for(let i=0;i<steps;i++){
      this.pitchRate+=(w*w*(wantPitch-this.pitch)-c*this.pitchRate)*h;this.pitch+=this.pitchRate*h;
      this.rollRate+=(w*w*(wantRoll-this.roll)-c*this.rollRate)*h;this.roll+=this.rollRate*h;
      this.heaveRate+=(w*w*(shake*.006*noise(27,9.1)-this.heave)-c*this.heaveRate-jolt*.20)*h;this.heave+=this.heaveRate*h;
    }
    const most=k===tall?1.35:1;
    this.pitch=max(-.046*most,min(.046*most,this.pitch));this.roll=max(-.070*most,min(.070*most,this.roll));this.heave=max(-.050*most,min(.045*most,this.heave));
  }
  /** The engine rocks the body on its mounts: a tremble at rest, and a tilt when the pedal is pressed. */
  tremble(k:Springs,revs:number,gas:number,speed:number,engine:boolean){
    if(!engine)return 0;const still=1-min(1,abs(speed)/9),beat=this.clock*(38+revs*70);
    return k.idle*still*(.00055*sin(beat)+.00035*sin(beat*.5+.6)+.0042*gas*sqrt(max(0,revs)));
  }
}
