import { starterSamples } from "./starter";
let starter: AudioBuffer | undefined,
  crank: AudioBufferSourceNode | undefined,
  startTime = -Infinity;
export function ignition(on: boolean,silent=false) {
  if (!ctx || !volume) return;
  const now = ctx.currentTime;
  rumble?.gain.setTargetAtTime(0,now,.035);
  crank?.stop();
  crank = undefined;
  volume.gain.cancelScheduledValues(now);
  volume.gain.setTargetAtTime(0, now, 0.045);
  if(silent){startTime=now;return;}
  if (!on) {
    clickAudio();
    startTime = -Infinity;
    return;
  }
  startTime = now;
  if (!starter) {
    const data = starterSamples(ctx.sampleRate);
    starter = ctx.createBuffer(1, data.length, ctx.sampleRate);
    starter.copyToChannel(data, 0);
  }
  const source = ctx.createBufferSource();
  crank = source;
  source.buffer = starter;
  source.connect(ctx.destination);
  source.onended = () => {
    source.disconnect();
    if (crank === source) crank = undefined;
  };
  source.start();
}
let lastGear=1,rumble:GainNode|undefined,breath:GainNode|undefined,pulse:OscillatorNode|undefined;
let ctx: AudioContext | undefined,
  engine: OscillatorNode | undefined,
  volume: GainNode | undefined,
  filter: BiquadFilterNode | undefined;
export function unlockAudio() {
  try {
    if (!ctx) {
      ctx = new AudioContext();
      engine = ctx.createOscillator();
      engine.setPeriodicWave(
        ctx.createPeriodicWave(
          new Float32Array(10),
          new Float32Array([
            0, 0.94, 0.68, 0.48, 0.26, 0.32, 0.11, 0.18, 0.09, 0.06,
          ]),
        ),
      );
      const wobble = ctx.createOscillator(),
        mod = ctx.createGain();
      wobble.frequency.value = 4.7;
      mod.gain.value = 0.93;
      wobble.connect(mod).connect(engine.frequency);
      wobble.start();
      filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 180;
      volume = ctx.createGain();
      volume.gain.value = 0;
      engine.connect(filter).connect(volume).connect(ctx.destination);
      engine.start();
      pulse=ctx.createOscillator();
      pulse.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(9),new Float32Array([0,.54,.1,.37,.08,.19,.03,.09,.05])));
      rumble=ctx.createGain();rumble.gain.value=0;
      const air=ctx.createBufferSource(),noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
      const data=noise.getChannelData(0);
      for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
      air.buffer=noise;air.loop=true;
      breath=ctx.createGain();breath.gain.value=0;
      const pipe=ctx.createBiquadFilter();pipe.type="lowpass";pipe.frequency.value=740;
      pulse.connect(rumble).connect(pipe);air.connect(breath).connect(pipe);
      pipe.connect(ctx.destination);pulse.start();air.start();
    }
    void ctx.resume();
  } catch {}
}
export function engineAudio(on:boolean,speed:number,gas:number,car:string,gear:number,inside:boolean){
  if(!ctx||!engine||!filter||!volume||!rumble||!pulse||!breath)return;
  const t=ctx.currentTime;
  const porsche=car==="porsche";
  const level=on && car!=="amg" ? Math.max(0,Math.min(1,(t-startTime-.95)/.72)):0;
  const load=Number(gas*(gear<0?-1:1)>0);
  const rpm=Math.min(7400,Math.max(850,speed*3.6*([0,175,94,66,50,40,32][Math.abs(gear)]??175))+load*390);
  // Three firing events per revolution, plus a quieter bank pulse and air noise.
  const hz=rpm/20;
  const shift=gear>lastGear && load;
  lastGear=gear;
  engine.frequency.setTargetAtTime(porsche?hz:42+Math.min(245,speed*4.1+Math.abs(gas)*24),t,.12);
  pulse.frequency.setTargetAtTime(hz*.5,t,.12);
  filter.frequency.setTargetAtTime(porsche?(inside?310:480)+hz*1.4+load*(inside?190:530):245+speed*12+Math.abs(gas)*195,t,.11);
  const mix=level*(porsche&&inside?.72:1)*(porsche&&shift?.48:1);
  volume.gain.setTargetAtTime(mix*(.075+(porsche?load:Math.abs(gas))*.06),t,.075);
  rumble.gain.setTargetAtTime(porsche?mix*(.034+.052*load):0,t,.09);
  breath.gain.setTargetAtTime(porsche?mix*(.014+.072*load):0,t,.1);
}
export function clickAudio(start = false) {
  if (!ctx) return;
  const t = ctx.currentTime,
    o = ctx.createOscillator(),
    g = ctx.createGain();
  o.type = "triangle";
  o.frequency.setValueAtTime(start ? 55 : 950, t);
  o.frequency.exponentialRampToValueAtTime(start ? 110 : 300, t + 0.08);
  g.gain.setValueAtTime(0.055, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + (start ? 0.4 : 0.09));
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + (start ? 0.42 : 0.1));
}
