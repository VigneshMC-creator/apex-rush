const turnTo=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a));

export function trackHeading(swing:{yaw:number,rate:number}, yaw:number,
  slipping:number, drift:number, pace:number, step:number){
  // Exact critically damped response over one frame, on the shortest arc.
  const omega=10-2*pace;
  const goal=yaw+slipping*(.24+.32*drift);
  const error=turnTo(swing.yaw-goal);
  const decay=Math.exp(-omega*step), impulse=swing.rate+omega*error;
  const next=goal+(error+impulse*step)*decay;
  swing.rate=(swing.rate-omega*impulse*step)*decay;
  const limit=.24+.19*drift;
  const lag=turnTo(next-yaw);
  swing.yaw=yaw+Math.max(-limit,Math.min(limit,lag));
  if(Math.abs(lag)>limit && swing.rate*lag>0)swing.rate=0;
}

// Project the front wheels' curve into a short look-ahead. Blend with
// measured yaw so a slide follows travel, even during opposite lock.
export function bendPreview(steer:number,yawRate:number,kmh:number,base:number,drift:number){
  const speed=Math.max(0,kmh)/3.6;
  const predicted=Math.max(-1.2,Math.min(1.2,speed*Math.tan(steer)/base));
  const lead=.32*(1-Math.min(1,Math.max(0,drift)));
  const rate=yawRate+(predicted-yawRate)*lead;
  return Math.max(-.16,Math.min(.16,rate*.21))*Math.min(1,speed/10);
}

/** The follow shot, after the way racing games frame a car: low and close at rest. With
 * speed it falls back a little while the lens opens, so the car keeps its place and the
 * road seems to rush. `pull` is the smoothed push of the engine or the brakes. */
export function followShot(pace:number,pull:number,tall:number,far=false){
  const suv=tall>1.7?.5:0;
  return far?{radius:5.1+suv+1.1*pace+.6*pull,height:tall+.98+.14*pace-.05*pull,dip:.150-.022*pace,lead:3.2+2.4*pace,fov:54+11*pace**1.25}
    :{radius:2.72+suv+.86*pace+.62*pull,height:tall+.47+.12*pace-.07*pull,dip:.112-.018*pace,lead:2.4+2.2*pace,fov:56+14*pace**1.25};
}
