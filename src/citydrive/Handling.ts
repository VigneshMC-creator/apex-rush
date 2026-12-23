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
export const handling:Record<"porsche"|"bmw-e30"|"amg",Handling>={
  // Rear engine, four driven wheels: enormous traction, light steering.
  porsche:{power:275,pull:10.4,frontDrive:.20,mu:1.52,cg:.46,frontWeight:.41,spring:120,damping:.50,bars:40},
  // Light and soft. It leans, talks and slides early.
  "bmw-e30":{power:118,pull:6.6,frontDrive:0,mu:1.33,cg:.50,frontWeight:.52,spring:86,damping:.46,bars:34},
  // Big V8 in front, driven at the back. The throttle steers it.
  amg:{power:232,pull:9.4,frontDrive:0,mu:1.50,cg:.52,frontWeight:.54,spring:104,damping:.48,bars:44},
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
  if(surface==="grass")return .016*(sin(x*.9+z*.6)+sin(z*1.4-x*.5))+.006*ripple;
  const patch=max(0,sin(x*.13+z*.071)+sin(z*.17-x*.05)-1.05);
  return (surface==="concrete"?.0022:.0013)*ripple+.006*patch*sin(z*1.15+x*.9);
}
