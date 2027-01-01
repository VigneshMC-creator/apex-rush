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
