/** What makes each car drive like itself. Forces are per kilogram throughout,
 * so every figure below is an acceleration and no masses are needed. */
export type Handling={
  /** Engine output in watts per kilogram, and the most the gearing can push. */
  power:number;pull:number;
  /** Share of the drive that goes to the front wheels. */
  frontDrive:number;
  /** Tyre grip, height of the centre of gravity and weight on the front axle. */
  mu:number;cg:number;frontWeight:number;
  /** Suspension: bounce rate, its damping and the anti-roll bars. */
  spring:number;damping:number;bars:number;
};
export const handling:Record<"porsche"|"bmw-e30"|"amg"|"bmw-x5m"|"defender"|"huracan"|"audi-r8"|"bmw-m2"|"mercedes-e"|"huracan-lp"|"bmw-m4"|"evo-ix"|"raptor"|"challenger"|"mustang",Handling>={
  // Rear engine, four driven wheels: enormous traction, light steering.
  porsche:{power:275,pull:10.4,frontDrive:.20,mu:1.52,cg:.46,frontWeight:.41,spring:120,damping:.50,bars:40},
  // Light and soft. It leans, talks and slides early.
  "bmw-e30":{power:118,pull:6.6,frontDrive:0,mu:1.33,cg:.50,frontWeight:.52,spring:86,damping:.46,bars:34},
  // Big V8 in front, driven at the back. The throttle steers it.
  amg:{power:232,pull:9.4,frontDrive:0,mu:1.50,cg:.52,frontWeight:.54,spring:104,damping:.48,bars:44},
  // Two and a bit tonnes that corner far better than they should.
  "bmw-x5m":{power:200,pull:9.2,frontDrive:.36,mu:1.38,cg:.60,frontWeight:.52,spring:104,damping:.54,bars:56},
  // A V10 behind the seats and drive to all four wheels.
  huracan:{power:300,pull:10.9,frontDrive:.30,mu:1.60,cg:.43,frontWeight:.42,spring:132,damping:.54,bars:48},
  "audi-r8":{power:250,pull:10.2,frontDrive:.30,mu:1.53,cg:.45,frontWeight:.44,spring:120,damping:.53,bars:46},
  // Short, stiff and eager to rotate.
  "bmw-m2":{power:196,pull:8.8,frontDrive:0,mu:1.47,cg:.49,frontWeight:.52,spring:112,damping:.52,bars:44},
  // A long-legged saloon that soaks up the road.
  "mercedes-e":{power:150,pull:7.6,frontDrive:0,mu:1.36,cg:.53,frontWeight:.52,spring:92,damping:.54,bars:44},
  // The standard road car: a touch softer than the race-bodied one.
  "huracan-lp":{power:285,pull:10.8,frontDrive:.30,mu:1.56,cg:.44,frontWeight:.43,spring:126,damping:.54,bars:47},
  // Wide tyres, lots of torque, driven at the back.
  "bmw-m4":{power:222,pull:9.4,frontDrive:0,mu:1.53,cg:.49,frontWeight:.52,spring:122,damping:.54,bars:50},
  // Rally bred: light, short and driven by all four wheels, on tarmac or mud. Its
  // active differentials cancel the weight of the nose, so it balances like less.
  "evo-ix":{power:178,pull:9,frontDrive:.46,mu:1.48,cg:.50,frontWeight:.53,spring:104,damping:.56,bars:46},
  // Two and a half tonnes on long, soft springs. It heaves and leans, and nothing upsets it.
  raptor:{power:140,pull:7.2,frontDrive:.42,mu:1.14,cg:.80,frontWeight:.55,spring:62,damping:.50,bars:52},
  // Far more engine than tyre. The nose lifts and the back steps out.
  challenger:{power:258,pull:9.6,frontDrive:0,mu:1.38,cg:.55,frontWeight:.57,spring:84,damping:.46,bars:38},
  // A 1970 circuit racer: stiff, low and nervous.
  mustang:{power:238,pull:9.2,frontDrive:0,mu:1.46,cg:.47,frontWeight:.55,spring:128,damping:.46,bars:42},
  // Tall, soft and unhurried: the body moves before the car does.
  defender:{power:132,pull:7,frontDrive:.42,mu:1.18,cg:.68,frontWeight:.51,spring:88,damping:.54,bars:58},
};
export const gravity=9.81;
const {abs,atan,max,min,sin,sqrt}=Math;
/** Share of its grip a tyre returns at a slip angle in radians. It builds
 * steeply, peaks near eight degrees and then lets go gently as it slides. */
export const tyre=(slip:number,stiffness:number)=>sin(1.42*atan(stiffness*slip));
/** Grip left for cornering once driving or braking has used its part. */
export const cornering=(used:number,cap:number)=>sqrt(max(.05,1-min(1,abs(used)/max(cap,.01))**2));
/** Engine output over the rev range, 1 at the shift point. */
export const powerCurve=(revs:number)=>{const x=max(.1,min(1.04,revs));return 1.55*x-.55*x*x*x};
export const smooth=(x:number,a:number,b:number)=>{const t=max(0,min(1,(x-a)/(b-a)));return t*t*(3-2*t)};

/** Height of the road's own texture under a tyre: ripples, patches and joints
 * that no map stores but every driver feels. */
export function roadTexture(x:number,z:number,surface:"asphalt"|"concrete"|"grass"){
  const ripple=sin(x*1.9+z*1.3)+.7*sin(z*2.7-x*.8)+.5*sin(x*4.1+z*3.6);
  // Long and shallow: open ground sways the car a little and never rattles it.
  if(surface==="grass")return .006*(sin(x*.31+z*.22)+sin(z*.43-x*.17))+.0008*ripple;
  const patch=max(0,sin(x*.13+z*.071)+sin(z*.17-x*.05)-1.05);
  return (surface==="concrete"?.0022:.0013)*ripple+.006*patch*sin(z*1.15+x*.9);
}


/** Bicycle geometry with a modest understeer allowance. At parking speeds the
 * physical rack reaches full lock; at speed the limit follows available tyre
 * force, rather than retaining a fixed extra angle at motorway speeds. */
export function steeringLock(speed:number,wheelbase:number,rack:number,grip:number){
  const v=Math.abs(speed), lateral=Math.max(1,grip*gravity*.95);
  const geometric=Math.atan(wheelbase*lateral/Math.max(1,v*v));
  // Keep some steering travel for tyre slip on fast bends. The yaw and
  // combined tyre-force limits still cap lateral acceleration.
  const slipAllowance=.065*smooth(v,3,12)*(1-.82*smooth(v,24,60));
  return Math.min(rack,geometric+slipAllowance);
}
/** A non-overshooting, rate-limited steering rack (rad/s). */
export function steeringRack(current:number,target:number,speed:number,dt:number,direct=false,sensitivity=.65,heldSeconds=1){
  const fast=smooth(Math.abs(speed),5,38);
  const reversing=current*target<0;
  const returning=Math.abs(target)<Math.abs(current)||reversing;
  const gain=.58+.75*Math.max(.2,Math.min(1,sensitivity));
  // For keys the target is always full lock. Vary how quickly it builds,
  // keeping the same maximum angle and predictable release at every setting.
  // Keep the first part of a motorway correction precise. A sustained
  // press ramps up continuously, and countersteer bypasses the ramp.
  const correction=smooth(Math.abs(speed),21,27)*(1-smooth(heldSeconds,.078,.118));
  const response=direct?56:returning?34:(17-3*fast)*gain*(1-.68*correction);
  const rate=(returning?4.4:3.7)*(1-.36*fast)*(direct?2.6:returning?1:gain);
  const change=(target-current)*(1-Math.exp(-response*dt));
  const next=current+Math.max(-rate*dt,Math.min(rate*dt,change));
  return Math.abs(target-next)<.00008?target:next;
}
/** Severity is based on closing delta-v, not speed along the obstacle. */
export function impactSeverity(normalSpeed:number,threshold=22){
  return Math.min(1,Math.max(0,normalSpeed)/threshold);
}

/** Tyres gain less grip than load: the more an axle carries, the less each kilogram
 * brings. It is why heavy weight transfer costs cornering speed in real cars. */
export const loadSensitivity=(load:number,rest:number)=>Math.max(.80,Math.min(1.06,1-.14*(load/Math.max(.1,rest)-1)));
/** How much of the air's resistance disappears behind another vehicle. `gap` is the clear
 * distance in metres, `aside` how far off its line, `bulk` the frontal area it hides behind. */
export function slipstream(gap:number,aside:number,bulk:number){
  if(gap<0||gap>42)return 0;
  const near=1-smooth(gap,4,42),line=1-smooth(Math.abs(aside),.5,1.9);
  return Math.min(.42,.085*bulk)*near*line;
}
