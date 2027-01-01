/** One clock for everything a wiper does: where the blades are, which glass they have
 * cleared, how long ago, and the sound they make. Each point of the glass works out from it
 * when a blade last went over it, so water comes off exactly where the rubber passes. */
export const aspect=1.75;
/** Blade angle in rest and how far it swings, in radians, measured on the glass itself. */
export const rest=.065,swing=1.50;
/** Two blades that swing the same way, as on a left-hand-drive car. Glass height is one. */
export const blades=[{x:.10,y:.03,from:.15,length:.91},{x:.93,y:.03,from:.15,length:.80}] as const;
const turn=Math.PI*2;
/** How far along its swing the blade is, from nought to one and back. */
export const swingAt=(phase:number)=>.5-.5*Math.cos(turn*phase);
/** Seconds since a blade last passed the point `share` of the way along the swing. */
export function sincePass(share:number,phase:number,period:number){
  const up=Math.acos(1-2*Math.min(1,Math.max(0,share)))/turn,down=1-up;
  return (phase>=down?phase-down:phase>=up?phase-up:phase+up)*period;
}
export class Wipers{
  phase=0;
  /** Seconds for one stroke up and back. */
  period=1.45;
  /** Seconds under way without a stop. Nought while the blades rest. */
  ran=0;
  /** Seconds the blades rested before this run, or have rested so far. */
  idle=1e3;
  strokes=0;
  get moving(){return this.ran>0}
  step(dt:number,on:boolean,kmh=0){
    if(!this.moving){
      this.idle=Math.min(1e3,this.idle+dt);if(!on)return;
      this.period=strokeTime(kmh);this.ran=1e-6;
    }
    this.ran+=dt;this.phase+=dt/this.period;
    if(this.phase<1)return;
    // A stroke is always finished, and the speed changes only between two strokes.
    this.strokes=(this.strokes+1)%64;this.phase-=Math.floor(this.phase);
    if(on){this.period=strokeTime(kmh);return}
    this.phase=0;this.ran=0;this.idle=0;
  }
  /** Seconds of rain on the glass at a point of the swing. */
  age(share:number){const s=sincePass(share,this.phase,this.period);return s>this.ran?s+this.idle:s}
}
/** The blades work faster the more water the speed throws at the glass. */
export const strokeTime=(kmh:number)=>1.45-.42*Math.min(1,Math.max(0,(Math.abs(kmh)-40)/90));
/** The player's own. */
export const wipers=new Wipers();

const f=(n:number)=>n.toFixed(4);
/** The same arithmetic for the glass shader. `wipe` holds phase, period, ran and idle. */
export const wiperGlsl=`
  const float bladeRest=${f(rest)},bladeSwing=${f(swing)};
  float sincePass(float share,out float side){
    float up=acos(1.-2.*clamp(share,0.,1.))/${f(turn)},down=1.-up;
    side=wipe.x>=down?2.:wipe.x>=up?1.:0.;
    float s=(side>1.5?wipe.x-down:side>.5?wipe.x-up:wipe.x+up)*wipe.y;
    return s>wipe.z?s+wipe.w:s;
  }
  // Seconds of rain on this point, the stroke that last cleared it, and how far along the blade it lies.
  vec3 rained(vec2 p){
    vec3 best=vec3(1000.,0.,0.);
    ${blades.map(b=>`{vec2 d=p-vec2(${f(b.x)},${f(b.y)});float r=length(d),a=atan(d.y,d.x),share=(a-bladeRest)/bladeSwing,side;
      if(r>${f(b.from)}&&r<${f(b.length)}&&share>-.01&&share<1.){float s=sincePass(share,side);if(s<best.x)best=vec3(s,side+1.,r);}}`).join("\n    ")}
    return best;
  }
  // The blades themselves: a thin rubber on a tapered arm. Coverage, sheen, and the water pushed ahead.
  vec3 bladesAt(vec2 p,float way){
    float angle=bladeRest+bladeSwing*(.5-.5*cos(${f(turn)}*wipe.x));vec3 o=vec3(0.);
    ${blades.map(b=>`{vec2 d=p-vec2(${f(b.x)},${f(b.y)}),along=vec2(cos(angle),sin(angle));float t=dot(d,along)/${f(b.length)},s=dot(d,vec2(-along.y,along.x));
      float bow=.006*sin(clamp((t-${f(b.from/b.length)})/${f(1-b.from/b.length)},0.,1.)*3.1416);
      float rubber=(1.-smoothstep(.0042,.0060,abs(s)))*smoothstep(${f(b.from/b.length-.01)},${f(b.from/b.length)},t)*(1.-smoothstep(.994,1.,t));
      float wide=mix(.0105,.0060,clamp(t/.58,0.,1.)),arm=(1.-smoothstep(wide-.0012,wide+.0008,abs(s-bow-.004)))*smoothstep(-.03,-.02,t)*(1.-smoothstep(.59,.60,t));
      float claw=(1.-smoothstep(.009,.011,abs(s-.002)))*(1.-smoothstep(.016,.019,abs(t-.585)));
      float solid=max(rubber,max(arm,claw));o.x=max(o.x,solid);o.y=max(o.y,solid*smoothstep(-.001,wide*.8,s-bow)*(.35+.65*arm));
      float ahead=s*way;o.z=max(o.z,smoothstep(.003,.006,ahead)*(1.-smoothstep(.010,.022,ahead))*step(${f(b.from/b.length)},t)*step(t,1.));}`).join("\n    ")}
    return o;
  }`;
