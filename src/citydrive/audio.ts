import { starterSamples } from "./starter";
let starter: AudioBuffer | undefined,
  crank: AudioBufferSourceNode | undefined,
  startTime = -Infinity;
export function ignition(on: boolean) {
  if (!ctx || !volume) return;
  const now = ctx.currentTime;
  exhaust?.mute(now);
  crank?.stop();
  crank = undefined;
  volume.gain.cancelScheduledValues(now);
  volume.gain.setTargetAtTime(0, now, 0.045);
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
    }
    void ctx.resume();
  } catch {}
}
function makeExhaust(context:AudioContext,buffers:AudioBuffer[]){
  const tone=context.createBiquadFilter();
  tone.type="lowpass";tone.Q.value=.42;
  const master=context.createGain();master.gain.value=0;
  tone.connect(master).connect(context.destination);
  const voices=buffers.map(buffer=>{
    const gain=context.createGain();
    gain.gain.value=0;
    gain.connect(tone);
    return {buffer,source:null as AudioBufferSourceNode|null,gain};
  });
  let playing=false,previousGear=1;
  function mute(t:number){
    if(!playing)return;
    master.gain.cancelScheduledValues(t);master.gain.setTargetAtTime(0,t,.035);
    for(const voice of voices)voice.source?.stop(t+.18);
    playing=false;
  }
  function update(t:number,speed:number,gas:number,gear:number,inside:boolean){
    if(!playing){
      for(const voice of voices){
        const src=context.createBufferSource();
        src.buffer=voice.buffer;src.loop=true;
        src.connect(voice.gain);src.start();voice.source=src;
      }
      playing=true;previousGear=gear;
    }
    const throttle=Number(gear<0?gas<0:gas>0);
    const rpm=Math.min(6700,Math.max(760,speed*3.6*([0,160,88,61,46,37,29][Math.abs(gear)]??160))+throttle*490);
    const mix=(x:number)=>Math.min(1,Math.max(0,x));
    const low=mix((rpm-800)/1150),high=mix((rpm-2200)/1850)*(.52+.48*throttle);
    const levels=[Math.sqrt(1-low),Math.sqrt(low*(1-high)),Math.sqrt(high)];
    const rates=[rpm/760,rpm/1950,rpm/4450];
    voices.forEach(({source,gain},i)=>{
      source!.playbackRate.setTargetAtTime(Math.max(.62,Math.min(2.25,rates[i])),t,.09);
      gain.gain.setTargetAtTime(levels[i],t,.065);
    });
    tone.frequency.setTargetAtTime((inside?490:1300)+throttle*(inside?380:1750),t,.09);
    const shift=gear>previousGear&&previousGear>0&&throttle;
    previousGear=gear;
    const level=(inside?.65:1)*(.22+.23*throttle+.08*low)*mix((t-startTime-.66)/.57);
    master.gain.setTargetAtTime(shift?level*.32:level,t,shift?.025:.064);
  }
  return {update,mute};
}
let exhaust:ReturnType<typeof makeExhaust>|undefined;
let loadingExhaust=false;
async function prepareExhaust(context:AudioContext){
  loadingExhaust=true;
  try{
    const samples=await Promise.all(["idle","cruise","load"].map(async name=>{
      const response=await fetch(import.meta.env.BASE_URL+"c63-"+name+".wav");
      if(!response.ok)throw Error("Missing exhaust audio");
      return context.decodeAudioData(await response.arrayBuffer());
    }));
    exhaust=makeExhaust(context,samples);
  }catch{
    // Keep the base engine audible if a sample cannot be retrieved.
    setTimeout(()=>{loadingExhaust=false},30000);
  }
}
export function engineAudio(on: boolean, speed: number, gas: number,amg=false,gear=1,inside=false) {
  if (!ctx || !engine || !volume || !filter) return;
  const t = ctx.currentTime;
  if(amg&&on&&!exhaust&&!loadingExhaust)void prepareExhaust(ctx);
  if(amg&&on&&exhaust){
    volume.gain.setTargetAtTime(0,t,.05);
    exhaust.update(t,speed,gas,gear,inside);
    return;
  }
  exhaust?.mute(t);
  engine.frequency.setTargetAtTime(
    42 + Math.min(245, speed * 4.1 + Math.abs(gas) * 24),
    t,
    0.12,
  );
  filter.frequency.setTargetAtTime(
    245 + speed * 12 + Math.abs(gas) * 195,
    t,
    0.15,
  );
  volume.gain.setTargetAtTime(
    on
      ? (0.075 + Math.abs(gas) * 0.06) *
          Math.max(0, Math.min(1, (t - startTime - 1.27) / 0.68))
      : 0,
    t,
    0.12,
  );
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
