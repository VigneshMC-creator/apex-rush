import {channelVolume,defaultSound,type SoundSettings} from "./SoundSettings";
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
  source.connect(engineBus??ctx.destination);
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
let engineBus:GainNode|undefined,effectsBus:GainNode|undefined,tunnelWet:GainNode|undefined,nitroWhoosh:GainNode|undefined;
let sound=defaultSound;
export function applySoundSettings(next:SoundSettings){
  sound=next;
  if(ctx){
    engineBus?.gain.setTargetAtTime(channelVolume(next,"engine"),ctx.currentTime,.04);
    effectsBus?.gain.setTargetAtTime(channelVolume(next,"effects"),ctx.currentTime,.04);
  }
}
function tunnelImpulse(context:AudioContext){
  const buffer=context.createBuffer(2,Math.floor(context.sampleRate*1.85),context.sampleRate);
  let seed=341;
  for(let channel=0;channel<2;channel++){
    const data=buffer.getChannelData(channel);
    for(let i=0;i<data.length;i++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const t=i/context.sampleRate;
      data[i]=(seed/4294967296*2-1)*Math.exp(-t*4.1)*Math.min(1,t/.012)*.28;
    }
    for(const [time,gain] of [[.038,.85],[.074,.52],[.14,.34],[.23,.18]]){
      data[Math.floor((time+channel*.004)*context.sampleRate)]+=gain;
    }
  }
  return buffer;
}
export function unlockAudio() {
  try {
    if (!ctx) {
      ctx = new AudioContext();
      engineBus=ctx.createGain();effectsBus=ctx.createGain();
      engineBus.gain.value=channelVolume(sound,"engine");
      effectsBus.gain.value=channelVolume(sound,"effects");
      engineBus.connect(ctx.destination);effectsBus.connect(ctx.destination);
      const reverb=ctx.createConvolver();
      reverb.buffer=tunnelImpulse(ctx);
      const cutoff=ctx.createBiquadFilter();cutoff.type="lowpass";cutoff.frequency.value=2250;
      tunnelWet=ctx.createGain();tunnelWet.gain.value=0;
      engineBus.connect(cutoff).connect(reverb).connect(tunnelWet).connect(ctx.destination);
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
      engine.connect(filter).connect(volume).connect(engineBus);
      engine.start();
      pulse=ctx.createOscillator();
      pulse.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(9),new Float32Array([0,.54,.1,.37,.08,.19,.03,.09,.05])));
      rumble=ctx.createGain();rumble.gain.value=0;
      const air=ctx.createBufferSource(),noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
      const data=noise.getChannelData(0);
      for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
      air.buffer=noise;air.loop=true;
      nitroWhoosh=ctx.createGain();nitroWhoosh.gain.value=0;
      const rush=ctx.createBiquadFilter();rush.type="bandpass";rush.frequency.value=1250;rush.Q.value=.65;
      air.connect(rush).connect(nitroWhoosh).connect(effectsBus);
      breath=ctx.createGain();breath.gain.value=0;
      const pipe=ctx.createBiquadFilter();pipe.type="lowpass";pipe.frequency.value=740;
      pulse.connect(rumble).connect(pipe);air.connect(breath).connect(pipe);
      pipe.connect(engineBus);pulse.start();air.start();
    }
    void ctx.resume();
  } catch {}
}
export function engineAudio(on:boolean,speed:number,gas:number,car:string,gear:number,inside:boolean,rpm:number,tunnel=0,nitro=false){
  if(!ctx||!engine||!filter||!volume||!rumble||!pulse||!breath)return;
  const t=ctx.currentTime;
  nitroWhoosh?.gain.setTargetAtTime(on&&nitro?.15:0,t,.11);
  tunnelWet?.gain.setTargetAtTime(tunnel*(inside?.45:.8),t,.14);
  const porsche=car==="porsche";
  const level=on && car!=="amg" ? Math.max(0,Math.min(1,(t-startTime-.95)/.72)):0;
  const load=Number(gas*(gear<0?-1:1)>0);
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
  o.connect(g).connect(effectsBus??ctx.destination);
  o.start(t);
  o.stop(t + (start ? 0.42 : 0.1));
}

let crashBuffer:AudioBuffer|undefined,scrapeBuffer:AudioBuffer|undefined;
function contactSample(context:AudioContext,scrape:boolean){
  const rate=context.sampleRate,duration=scrape?.55:.7;
  const buffer=context.createBuffer(1,Math.floor(rate*duration),rate),data=buffer.getChannelData(0);
  let seed=1974,previous=0,body=0;
  for(let i=0;i<data.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const noise=seed/4294967296*2-1,t=i/rate;
    body+=.085*(noise-body);
    const grit=noise-previous;previous=noise;
    const ring=Math.sin(t*2*Math.PI*721)+.42*Math.sin(t*2*Math.PI*1181)+.24*Math.sin(t*2*Math.PI*1753);
    const pulse=scrape?Math.min(1,t/.035)*Math.min(1,(duration-t)/.17):Math.exp(-t*14);
    const sit=scrape?(grit*.22+ring*.09*Math.sin(t*36)):body*.65+grit*.30+ring*.11*Math.exp(-t*4);
    const thud=scrape?0:.52*Math.sin(2*Math.PI*(64*t+4*(1-Math.exp(-t*45))))*Math.exp(-t*22);
    data[i]=Math.tanh((sit*pulse+thud)*1.55)*.9;
  }
  return buffer;
}
export function impactAudio(strength:number,scrape:boolean){
  if(!ctx||!effectsBus||ctx.state!=="running")return;
  const source=ctx.createBufferSource(),gain=ctx.createGain();
  if(scrape)scrapeBuffer??=contactSample(ctx,true);
  else crashBuffer??=contactSample(ctx,false);
  source.buffer=scrape?scrapeBuffer!:crashBuffer!;
  source.playbackRate.value=.94+Math.random()*.15;
  gain.gain.value=(scrape?.22:.62)*Math.max(.12,Math.min(1, strength));
  source.connect(gain).connect(effectsBus);
  source.onended=()=>{source.disconnect();gain.disconnect()};
  source.start();
}
export function railwayBell(){
  if(!ctx||!effectsBus||ctx.state!=="running")return;
  const t=ctx.currentTime;
  for(const frequency of [720,1130]){
    const oscillator=ctx.createOscillator(),gain=ctx.createGain();
    oscillator.type="sine";oscillator.frequency.value=frequency;
    gain.gain.setValueAtTime(.001,t);gain.gain.exponentialRampToValueAtTime(.035,t+.014);
    gain.gain.exponentialRampToValueAtTime(.001,t+.32);
    oscillator.connect(gain).connect(effectsBus);oscillator.start(t);oscillator.stop(t+.34);
  }
}
