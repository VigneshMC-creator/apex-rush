// The browser owns playback controls and volume. Only process the in-game player.
export function cabinMusic(player: HTMLAudioElement) {
  const ctx = new AudioContext();
  const bass = ctx.createBiquadFilter();
  bass.type = "lowshelf";
  bass.frequency.value = 112;
  const glass = ctx.createBiquadFilter();
  glass.type = "lowpass";
  glass.Q.value = -3;
  const direct = ctx.createGain();
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -7;
  limiter.knee.value = 8;
  limiter.ratio.value = 8;
  limiter.attack.value = 0.004;
  limiter.release.value = 0.18;
  const room = ctx.createGain();
  // Short, asymmetric first reflections suggest glass and door panels.
  for (const [seconds,pan] of [[.006,-.65],[.011,.58]]) {
    const delay = ctx.createDelay(.03);
    delay.delayTime.value = seconds;
    const side = ctx.createStereoPanner();
    side.pan.value = pan;
    room.connect(delay).connect(side).connect(limiter);
  }
  const source = ctx.createMediaElementSource(player);
  source.connect(bass).connect(glass).connect(direct).connect(limiter);
  glass.connect(room);
  limiter.connect(ctx.destination);
  let first=true;
  return {
    resume: () => ctx.resume(),
    set(inside:boolean,boost:number) {
      const change=(param:AudioParam,value:number)=>{
        if(first)param.value=value;
        else param.setTargetAtTime(value,ctx.currentTime,.046);
      };
      change(bass.gain,inside?boost:boost*.48);
      change(glass.frequency,inside?Math.min(19000,ctx.sampleRate*.46):2800);
      change(direct.gain,inside?Math.pow(10,-boost*.45/20):.51);
      change(room.gain,inside?.059:.012);
      first=false;
    },
    dispose(){source.disconnect();void ctx.close()},
  };
}
