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

export type Seat={y:number;rise:number;road:number;pitch:number;roll:number};
/** How far the eyes may move against the cabin, in metres. A head stays well clear of the roof. */
export const headRoom=.03;
/** The driver's eyes: they ride out the bumps that shake the body, and nothing else. The road
 * may climb or fall as fast as it likes. Following its height with a delay alone once left
 * the eyes most of a metre behind on a fast slope, and the cabin slid past them.
 * Returns how far to move the eyes against the body. */
export function seatedEye(seat:Seat,roadY:number,bodyY:number,pitch:number,roll:number,dt:number,room=headRoom){
  const step=Math.max(1e-4,dt),climb=(roadY-seat.road)/step,ease=(rate:number)=>1-Math.exp(-rate*step);
  seat.road=roadY;
  // Carried along with the slope first, and only what is left is smoothed.
  seat.rise+=((Math.abs(climb)>40?0:climb)-seat.rise)*ease(9);
  seat.y+=seat.rise*step;seat.y+=(roadY-seat.y)*ease(6);
  seat.pitch+=(pitch-seat.pitch)*ease(7);seat.roll+=(roll-seat.roll)*ease(5);
  const apart=Math.max(-room,Math.min(room,seat.y-bodyY));
  seat.y=bodyY+Math.max(-room*2,Math.min(room*2,seat.y-bodyY));
  return apart;
}
