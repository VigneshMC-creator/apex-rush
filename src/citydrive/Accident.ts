/** What happens to a car once the crash takes over: it lifts off, rolls over its own corners
 * and comes to rest on its wheels, its side or its roof. Seen from behind, a car is a box that
 * stands on whichever corner is lowest, and its weight turns it towards the nearest flat side. */
const g=9.81,{abs,cos,hypot,max,min,PI,sign,sin}=Math;
export type Body={half:number;tall:number;mass:number};
/** How high the middle of the box lies when it is turned by `roll` and touches the ground. */
export const restHeight=(b:Body,roll:number)=>b.half*abs(sin(roll))+b.tall/2*abs(cos(roll));
export class Tumble{
  /** Height of the middle above where it rests, its speed upwards, and the turn about the long axis. */
  lift=0;rise=0;roll=0;rate=0;pitch=0;nod=0;
  /** Seconds since the last corner hit the ground hard, for the sound and the sparks. */
  knock=0;
  get busy(){return abs(sin(this.roll*2))>.01||this.lift>.002||abs(this.rate)>.02||abs(this.rise)>.05||abs(this.nod)>.02}
  /** True once the box no longer stands on its wheels. */
  get over(){return cos(this.roll)<.75}
  /** A blow: `side` is the change of speed to the left at bumper height, `ahead` the one along the car, in m/s. */
  hit(b:Body,side:number,ahead:number,low=.42){
    const arm=max(.05,b.tall/2-low),turn=b.half*b.half+b.tall*b.tall/4;
    // Tyres hold the bottom while the blow moves the rest: beyond some speed the car goes over them.
    const trip=max(0,abs(side)-4.2);this.rate+=-sign(side)*min(5.2,trip*(arm+.30)/turn*.95);
    this.rise+=min(3.6,trip*.22+max(0,abs(ahead)-9)*.13);this.nod+=max(-1.5,min(1.5,ahead*.055))*(abs(ahead)>6?1:.3);
  }
  step(b:Body,dt:number){
    this.knock+=dt;const turn=(b.half*b.half+b.tall*b.tall/4)*.72,grounded=this.lift<=.004;
    if(grounded){
      // The weight works on the corner that touches. On a flat side nothing is left to turn.
      const flat=abs(sin(this.roll*2))<.05;
      if(!flat||abs(this.rate)>.5)this.rate+=-g*slope(b,this.roll)/turn*dt;
      this.rate*=Math.exp(-dt*(flat?5.5:.9));if(flat&&abs(this.rate)<.35){this.rate=0;this.roll=settle(this.roll)}
    }else this.rate*=Math.exp(-dt*.05);
    const before=restHeight(b,this.roll);this.roll+=this.rate*dt;const rest=restHeight(b,this.roll);
    // In the air it falls. On the ground it follows its corners up and down.
    if(grounded&&this.rise<=.05){const up=(rest-before)/dt;if(up<-2.2){this.lift=before-rest;this.rise=max(-1,up*.5)}else{this.lift=0;this.rise=0}}
    else{
      this.rise-=g*dt;this.lift+=this.rise*dt-(rest-before);
      if(this.lift<=0){this.lift=0;if(this.rise<-1.3){this.knock=0;this.rise*=-.24;this.rate*=.72}else this.rise=0}
    }
    this.nod+=(-this.pitch*46-this.nod*(this.lift>.02?1.2:9))*dt;this.pitch=max(-.55,min(.55,this.pitch+this.nod*dt));
  }
  /** How far the body is raised above the place where it would stand on its wheels. */
  raised(b:Body){return this.lift+restHeight(b,this.roll)-b.tall/2}
}
/** How steeply the middle rises as the box turns on. */
const slope=(b:Body,roll:number)=>{const s=sin(roll),c=cos(roll);return b.half*c*(sign(s)||0)-b.tall/2*s*(sign(c)||1)};
/** The flat side nearest to this angle. */
const settle=(roll:number)=>Math.round(roll/(PI/2))*(PI/2);

export type Box={x:number;z:number;yaw:number;vx:number;vz:number;spin:number;halfWidth:number;halfLength:number;mass:number};
/** Where two turned boxes overlap least: the way out for the first, and how deep they are in. */
export function overlap(a:Box,b:Box){
  if(hypot(a.x-b.x,a.z-b.z)>hypot(a.halfWidth,a.halfLength)+hypot(b.halfWidth,b.halfLength))return null;
  let best=1e9,nx=0,nz=0;
  for(const q of [a,b]){const s=sin(q.yaw),c=cos(q.yaw);for(const [x,z] of [[c,-s],[s,c]]){
    const half=(o:Box)=>{const t=sin(o.yaw),u=cos(o.yaw);return o.halfWidth*abs(u*x-t*z)+o.halfLength*abs(t*x+u*z)},d=(a.x-b.x)*x+(a.z-b.z)*z,deep=half(a)+half(b)-abs(d);
    if(deep<=0)return null;if(deep<best){best=deep;const k=sign(d)||1;nx=x*k;nz=z*k}
  }}
  return {nx,nz,deep:best};
}
/** Two vehicles share momentum and spin where they touch. Returns how hard they met, in m/s. */
export function collide(a:Box,b:Box,nx:number,nz:number,bounce=.14){
  // The point of contact lies between the two middles, no further out than either body reaches.
  const reach=(o:Box,dx:number,dz:number)=>{const s=sin(o.yaw),c=cos(o.yaw),p=max(-o.halfWidth,min(o.halfWidth,dx*c-dz*s)),q=max(-o.halfLength,min(o.halfLength,dx*s+dz*c));return [p*c+q*s,-p*s+q*c]};
  const [ax,az]=reach(a,b.x-a.x,b.z-a.z),[bx,bz]=reach(b,a.x+ax-b.x,a.z+az-b.z);
  const vx=a.vx+a.spin*az-(b.vx+b.spin*bz),vz=a.vz-a.spin*ax-(b.vz-b.spin*bx),into=-(vx*nx+vz*nz);if(into<=0)return 0;
  const ia=a.mass*(a.halfLength**2+a.halfWidth**2)/3,ib=b.mass*(b.halfLength**2+b.halfWidth**2)/3,ra=az*nx-ax*nz,rb=bz*nx-bx*nz,push=(1+bounce)*into/(1/a.mass+1/b.mass+ra*ra/ia+rb*rb/ib);
  const along=vx*nz-vz*nx,sa=az*nz+ax*nx,sb=bz*nz+bx*nx,grab=max(-.35*push,min(.35*push,-along/(1/a.mass+1/b.mass+sa*sa/ia+sb*sb/ib)));
  a.vx+=(push*nx+grab*nz)/a.mass;a.vz+=(push*nz-grab*nx)/a.mass;a.spin+=(push*ra+grab*sa)/ia;
  b.vx-=(push*nx+grab*nz)/b.mass;b.vz-=(push*nz-grab*nx)/b.mass;b.spin-=(push*rb+grab*sb)/ib;return into;
}
