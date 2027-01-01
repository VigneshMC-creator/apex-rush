import {channelVolume,defaultSound,type SoundSettings} from "./SoundSettings";
import { starterSamples } from "./starter";
import {crashSample,engineLoop,layerRpm,scrapeSample,voices} from "./EngineSound";
let starter: AudioBuffer | undefined,
  crank: AudioBufferSourceNode | undefined,
  startTime = -Infinity;
export function ignition(on: boolean,silent=false) {
  if (!ctx || !rig) return;
  const now = ctx.currentTime;
  crank?.stop();
  crank = undefined;
  rig.out.gain.cancelScheduledValues(now);
  rig.out.gain.setTargetAtTime(0, now, 0.045);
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
let ctx: AudioContext | undefined;
/** Each car has two sets of rev layers, with and without load, on one exhaust. */
type Rig={out:GainNode;exhaust:BiquadFilterNode;body:BiquadFilterNode;drive:GainNode;intake:GainNode;intakeBand:BiquadFilterNode;turbo:GainNode;turboTone:OscillatorNode;
  road:GainNode;roadTone:BiquadFilterNode;wind:GainNode;windBand:BiquadFilterNode;squeal:GainNode;squealBand:BiquadFilterNode;gravel:GainNode;
  car:string;layers:({source:AudioBufferSourceNode;gain:GainNode}|undefined)[]};
let rig:Rig|undefined,master:DynamicsCompressorNode|undefined,boost=0,load=0,lastTime=0,lastGear=1,shiftUntil=0,lastPedal=0,pedalTime=0,nextCrackle=0;
/** The last pedal position fades over a fifth of a second, to notice a lift. */
const passedPedal=(t:number)=>{const d=Math.min(.2,Math.max(0,t-pedalTime));pedalTime=t;return d*5};
let engineBus:GainNode|undefined,effectsBus:GainNode|undefined,tunnelWet:GainNode|undefined,tunnelSend:GainNode|undefined,nitroWhoosh:GainNode|undefined;
let sound=defaultSound;
export function applySoundSettings(next:SoundSettings){
  sound=next;
  if(ctx){
    engineBus?.gain.setTargetAtTime(channelVolume(next,"engine"),ctx.currentTime,.04);
    effectsBus?.gain.setTargetAtTime(channelVolume(next,"effects"),ctx.currentTime,.04);
  }
}
/** The sound of a concrete bore, built from its size. First come the walls and the
 * crown, each smeared by rough concrete so that nothing clatters, then a dense
 * tail that loses its high notes first, as air and concrete take them. */
function tunnelImpulse(context:AudioContext){
  const rate=context.sampleRate,length=Math.floor(rate*2.6),buffer=context.createBuffer(2,length,rate);
  for(let channel=0;channel<2;channel++){
    const data=buffer.getChannelData(channel);let seed=341+channel*977,soft=0,dull=0;
    const noise=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2147483648-1};
    for(let i=0;i<length;i++){
      const t=i/rate,n=noise();soft+=(n-soft)*.42;dull+=(n-dull)*.09;
      const swell=1-Math.exp(-t*46);
      data[i]=swell*(soft*.62*Math.exp(-t*5.4)+dull*1.5*Math.exp(-t*2.3));
    }
    for(const [metres,gain] of [[7.6,.52],[11.8,.46],[19.4,.40],[27,.30],[38.5,.24],[57,.16]]){
      const at=Math.floor((metres*(1+channel*.043))/343*rate),spread=Math.floor(rate*(.0016+metres*.00006));
      for(let k=0;k<spread*3;k++)if(at+k<length)data[at+k]+=noise()*gain*Math.exp(-k/spread);
    }
    for(let i=0;i<rate*.04;i++)data[length-1-i]*=i/(rate*.04);
  }
  return buffer;
}
function crackle(context:AudioContext,r:Rig,strength:number,dark:number){
  // Unburnt fuel lights in the hot pipes when the throttle snaps shut.
  const count=2+Math.floor(Math.random()*4*strength);let at=context.currentTime+.05;
  for(let k=0;k<count;k++){
    at+=.035+Math.random()*.10;const length=.05+Math.random()*.05,buffer=context.createBuffer(1,Math.floor(context.sampleRate*length),context.sampleRate),d=buffer.getChannelData(0);
    for(let i=0;i<d.length;i++){const t=i/context.sampleRate;d[i]=((Math.random()*2-1)*.7*Math.exp(-t*95)+Math.sin(2*Math.PI*(130-t*500)*t)*Math.exp(-t*48))*Math.min(1,i/9)}
    const source=context.createBufferSource(),tone=context.createBiquadFilter(),gain=context.createGain();source.buffer=buffer;tone.type="lowpass";tone.frequency.value=(1500+Math.random()*2400)*dark;
    gain.gain.value=strength*(.10+Math.random()*.16);source.connect(tone).connect(gain).connect(engineBus!);source.start(at);source.onended=()=>{source.disconnect();tone.disconnect();gain.disconnect()};
  }
  void r;
}
export function unlockAudio() {
  try {
    if (!ctx) {
      ctx = new AudioContext();
      engineBus=ctx.createGain();effectsBus=ctx.createGain();
      engineBus.gain.value=channelVolume(sound,"engine");
      effectsBus.gain.value=channelVolume(sound,"effects");
      // One gentle compressor lets crashes hit hard without clipping the mix.
      master=ctx.createDynamicsCompressor();master.threshold.value=-14;master.ratio.value=5;master.attack.value=.004;master.release.value=.22;
      master.connect(ctx.destination);engineBus.connect(master);effectsBus.connect(master);
      const reverb=ctx.createConvolver();
      reverb.buffer=tunnelImpulse(ctx);
      // Engine, tyres, horn and passing cars all share the bore. Deep rumble is held
      // back, or it would build up into a drone.
      const cutoff=ctx.createBiquadFilter(),floor=ctx.createBiquadFilter(),send=ctx.createGain();cutoff.type="lowpass";cutoff.frequency.value=5200;floor.type="highpass";floor.frequency.value=135;floor.Q.value=.5;
      tunnelSend=ctx.createGain();tunnelSend.gain.value=0;tunnelWet=ctx.createGain();tunnelWet.gain.value=1;send.gain.value=.65;
      engineBus.connect(tunnelSend);effectsBus.connect(send).connect(tunnelSend);tunnelSend.connect(floor).connect(cutoff).connect(reverb).connect(tunnelWet).connect(master);
      rig=buildRig(ctx,engineBus,effectsBus);
      const context=ctx;
      // Prepare crash samples while idle so the first impact never stalls a frame.
      const queue=[()=>crash(context,0,0),()=>crash(context,1,0),()=>crash(context,2,0),()=>{scrapeBuffer??=toBuffer(context,scrapeSample(context.sampleRate))},()=>crash(context,1,1),()=>crash(context,2,1)];
      const later=()=>{queue.shift()?.();if(queue.length)setTimeout(later,60)};setTimeout(later,250);
    }
    void ctx.resume();
  } catch {}
}
function toBuffer(context:AudioContext,data:Float32Array){
  const buffer=context.createBuffer(1,data.length,context.sampleRate);buffer.getChannelData(0).set(data);return buffer;
}
function buildRig(context:AudioContext,engineOut:GainNode,effectsOut:GainNode):Rig{
  const gain=(v=0)=>{const g=context.createGain();g.gain.value=v;return g};
  const filter=(type:BiquadFilterType,frequency:number,q=.7)=>{const f=context.createBiquadFilter();f.type=type;f.frequency.value=frequency;f.Q.value=q;return f};
  const out=gain(),drive=gain(1),shaper=context.createWaveShaper(),exhaust=filter("lowpass",900,.5),body=filter("peaking",170,.6);body.gain.value=2.5;
  shaper.curve=Float32Array.from({length:513},(_,i)=>{const x=i/256-1;return Math.tanh(x*2.1+.16*x*x)*.72});
  drive.connect(shaper).connect(body).connect(exhaust).connect(out).connect(engineOut);
  // Short echoes off the road and the bodywork place the engine in real air.
  for(const [time,level,side] of [[.0071,.34,-.8],[.0113,.30,.8],[.0237,.17,-.5],[.0319,.13,.5]]){
    const echo=context.createDelay(.1),soft=filter("lowpass",2600,.4),amount=gain(level),pan=context.createStereoPanner();
    echo.delayTime.value=time;pan.pan.value=side;out.connect(echo).connect(soft).connect(amount).connect(pan).connect(engineOut);
  }
  const air=context.createBufferSource(),noise=context.createBuffer(1,context.sampleRate*3,context.sampleRate),data=noise.getChannelData(0);
  for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;air.buffer=noise;air.loop=true;
  const intake=gain(),intakeBand=filter("bandpass",900,.8);air.connect(intakeBand).connect(intake).connect(out);
  const turbo=gain(),turboTone=context.createOscillator();turboTone.type="sine";turboTone.frequency.value=4000;turboTone.connect(turbo).connect(engineOut);turboTone.start();
  const road=gain(),roadTone=filter("lowpass",240,.4),wind=gain(),windBand=filter("bandpass",620,.35),squeal=gain(),squealBand=filter("bandpass",930,11),second=filter("bandpass",1510,14),gravel=gain(),gravelBand=filter("bandpass",1900,.6);
  air.connect(roadTone).connect(road).connect(effectsOut);air.connect(windBand).connect(wind).connect(effectsOut);
  air.connect(squealBand).connect(squeal);air.connect(second).connect(squeal);squeal.connect(effectsOut);air.connect(gravelBand).connect(gravel).connect(effectsOut);
  nitroWhoosh=gain();const rush=filter("bandpass",1250,.65);air.connect(rush).connect(nitroWhoosh).connect(effectsOut);air.start();
  return {out,exhaust,body,drive,intake,intakeBand,turbo,turboTone,road,roadTone,wind,windBand,squeal,squealBand,gravel,car:"",layers:[]};
}
function chooseEngine(context:AudioContext,r:Rig,car:string){
  if(r.car===car)return;r.car=car;
  for(const layer of r.layers){layer?.source.stop();layer?.source.disconnect();layer?.gain.disconnect()}
  const voice=voices[car]??voices.porsche,layers:Rig["layers"]=r.layers=Array(layerRpm.length*2).fill(undefined);
  // One layer at a time, lowest revs first, so starting the car drops no frames.
  const make=(k:number)=>{
    if(r.layers!==layers||k>=layers.length)return;
    const i=k>>1,source=context.createBufferSource(),gain=context.createGain();gain.gain.value=0;
    source.buffer=toBuffer(context,engineLoop(voice,layerRpm[i],context.sampleRate,k%2===0));source.loop=true;
    source.connect(gain).connect(r.drive);source.start();layers[k]={source,gain};setTimeout(()=>make(k+1),12);
  };
  make(0);
}
function play(buffer:AudioBuffer,level:number,rate:number,out:AudioNode,pan=0,delay=0){
  if(!ctx)return;const source=ctx.createBufferSource(),gain=ctx.createGain(),side=ctx.createStereoPanner();
  source.buffer=buffer;source.playbackRate.value=rate;gain.gain.value=level;side.pan.value=pan;
  source.connect(gain).connect(side).connect(out);source.onended=()=>{source.disconnect();gain.disconnect();side.disconnect()};source.start(ctx.currentTime+delay);
}
export type EngineState={on:boolean;speed:number;gas:number;car:string;gear:number;inside:boolean;rpm:number;tunnel:number;nitro:boolean;slip:number;rough:number;wet:number;damage:number};
/** Called every frame. */
export function engineAudio(e:EngineState){
  if(!ctx||!rig||!engineBus)return;
  const t=ctx.currentTime,r=rig;chooseEngine(ctx,r,e.car);
  const {min,max,abs}=Math,voice=voices[e.car]??voices.porsche;
  const level=e.on?max(0,min(1,(t-startTime-.95)/.6)):0,throttle=max(0,e.gas*(e.gear<0?-1:1)),revs=min(1.12,e.rpm/7600),clear=voice.bright??1;
  if(throttle<.08&&lastPedal>.55&&e.rpm>4300&&level===1&&t>nextCrackle){nextCrackle=t+.7;crackle(ctx,r,min(1,(e.rpm-3300)/4200)*(voice.natural?1:.75),e.inside?.45:1)}
  lastPedal=max(throttle,lastPedal-passedPedal(t));
  // The engine takes up load a moment after the pedal moves, as a real one does.
  const passed=min(.1,max(0,t-lastTime));lastTime=t;load+=(throttle-load)*(1-Math.exp(-passed*(throttle>load?15:9)));
  // An upshift eases the drivefor a moment, so the revs are heard to fall.
  if(e.gear>lastGear&&lastGear>0&&throttle>0&&level===1)shiftUntil=t+.14;
  lastGear=e.gear;
  // Equal-power crossfades: between the two nearest rev layers, and between
  // the loaded and the closed-throttle voice.
  const rpm=max(700,e.rpm),pull=Math.sin(load*Math.PI/2),coast=Math.cos(load*Math.PI/2);
  layerRpm.forEach((base,i)=>{
    const low=layerRpm[i-1]??0,high=layerRpm[i+1]??99999,near=rpm<base?(i?max(0,(rpm-low)/(base-low)):1):(i<layerRpm.length-1?max(0,(high-rpm)/(high-base)):1);
    const wobble=e.damage>.4?1+Math.sin(t*23+i)*.012*e.damage:1;
    const share=Math.sin(near*Math.PI/2);
    for(const [layer,part] of [[r.layers[i*2],pull],[r.layers[i*2+1],coast]] as const)if(layer){
      layer.source.playbackRate.setTargetAtTime(rpm/base*wobble,t,.018);layer.gain.gain.setTargetAtTime(share*part,t,.025);
    }
  });
  const cut=t<shiftUntil?.55:1,mute=e.inside?.62:1;
  r.out.gain.setTargetAtTime(level*cut*mute*voice.level*(.13+.10*revs+load*(.13+.19*revs)+(e.nitro?.05:0)),t,cut<1?.02:.04);
  r.drive.gain.setTargetAtTime(.5+load*(.55+.55*revs),t,.04);
  r.exhaust.frequency.setTargetAtTime((e.inside?.45:1)*clear*(480+revs*1700+load*(1100+revs*4300)),t,.04);
  r.body.frequency.setTargetAtTime(max(90,rpm/120*voice.cylinders),t,.04);
  r.intakeBand.frequency.setTargetAtTime(500+rpm*.24,t,.08);r.intake.gain.setTargetAtTime(load*(.05+.1*revs*revs*(voice.natural?2.3:1))*(e.inside?1.3:.7),t,.08);
  if(e.car!=="bmw-e30"&&!voice.natural){
    const spool=throttle*Math.min(1,max(0,(rpm-1900)/3200));
    boost+=(spool-boost)*(1-Math.exp(-passed*(spool>boost?2.8:5)));
    r.turboTone.frequency.setTargetAtTime(3300+boost*5200,t,.09);r.turbo.gain.setTargetAtTime(level*boost*boost*.008*(e.inside?.8:1),t,.09);
  }else r.turbo.gain.setTargetAtTime(0,t,.05);
  const pace=min(1,abs(e.speed)/62),hush=e.inside?.6:1;
  r.road.gain.setTargetAtTime(pace*(.2+.12*e.wet)*hush*(1-e.rough*.4),t,.1);r.roadTone.frequency.setTargetAtTime(170+pace*430+e.wet*900,t,.15);
  const shelter=1-.48*e.tunnel;
  r.windBand.frequency.setTargetAtTime((350+700*pace)*(e.inside?.65:1)*shelter,t,.18);
  r.wind.gain.setTargetAtTime(pace*pace*.15*hush*shelter,t,.15);
  r.gravel.gain.setTargetAtTime(e.rough*min(1,abs(e.speed)/13)*.13*hush,t,.06);
  const slide=max(0,e.slip-.16)*(1-e.rough)*(1-e.wet*.75);
  r.squeal.gain.setTargetAtTime(min(1.5,slide*2.6)*hush,t,.05);r.squealBand.frequency.setTargetAtTime(820+min(1,e.slip)*320+Math.sin(t*31)*26,t,.03);
  nitroWhoosh?.gain.setTargetAtTime(e.on&&e.nitro?.16:0,t,.11);
  // Sound sent into the bore keeps ringing after the car has left it.
  tunnelSend?.gain.setTargetAtTime(e.tunnel*(e.inside?.34:.72),t,.22);
  tunnelWet?.gain.setTargetAtTime(e.inside?.7:1,t,.2);
}
const floorRandom=(n:number)=>Math.floor(Math.random()*n);
/** Air torn by a vehicle going the other way. Heavy ones push a deeper gust. */
export function passBy(pan:number,force:number,heavy:boolean){
  if(!ctx||!effectsBus||ctx.state!=="running"||force<.08)return;
  const t=ctx.currentTime,length=heavy?.75:.42,buffer=ctx.createBuffer(1,Math.floor(ctx.sampleRate*length),ctx.sampleRate),d=buffer.getChannelData(0);
  for(let i=0;i<d.length;i++){const q=i/d.length;d[i]=(Math.random()*2-1)*Math.pow(Math.sin(Math.PI*Math.pow(q,.62)),2)}
  const f=ctx.createBiquadFilter();f.type="bandpass";f.Q.value=.55;f.frequency.setValueAtTime(heavy?520:980,t);f.frequency.exponentialRampToValueAtTime(heavy?170:340,t+length);
  f.connect(effectsBus);play(buffer,Math.min(.75,force*(heavy?.85:.55)),1,f,Math.max(-.9,Math.min(.9,pan)));setTimeout(()=>f.disconnect(),1200);
}
/** Somebody would like you to move. */
export function hornBlast(pan:number,near:number,heavy:boolean){
  if(!ctx||!effectsBus||ctx.state!=="running")return;
  const t=ctx.currentTime,out=ctx.createGain(),tone=ctx.createBiquadFilter(),side=ctx.createStereoPanner();tone.type="lowpass";tone.frequency.value=heavy?900:2100;side.pan.value=Math.max(-.9,Math.min(.9,pan));
  const long=heavy?.8:.38;out.gain.setValueAtTime(0,t);out.gain.linearRampToValueAtTime(.10*near,t+.02);out.gain.setValueAtTime(.10*near,t+long);out.gain.linearRampToValueAtTime(0,t+long+.07);out.connect(tone).connect(side).connect(effectsBus);
  for(const hz of heavy?[185,233]:[415,522]){const o=ctx.createOscillator();o.type="sawtooth";o.frequency.value=hz;o.connect(out);o.start(t);o.stop(t+long+.1);o.onended=()=>o.disconnect()}
  setTimeout(()=>side.disconnect(),1600);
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

const crashes=new Map<number,AudioBuffer>();let scrapeBuffer:AudioBuffer|undefined;
function crash(context:AudioContext,size:number,variant:number){
  const key=size*4+variant;let buffer=crashes.get(key);
  if(!buffer)crashes.set(key,buffer=toBuffer(context,crashSample(context.sampleRate,[.18,.5,1][size],variant)));
  return buffer;
}
/** side is -1 for a hit on the left and 1 for the right. */
export function impactAudio(strength:number,scrape:boolean,side=0){
  if(!ctx||!effectsBus||ctx.state!=="running")return;
  const force=Math.max(.1,Math.min(1,strength)),pan=Math.max(-.7,Math.min(.7,side*.7));
  if(scrape){scrapeBuffer??=toBuffer(ctx,scrapeSample(ctx.sampleRate));play(scrapeBuffer,.85*Math.max(.3,force),.86+Math.random()*.3,effectsBus,pan);return}
  const size=force>.62?2:force>.3?1:0;
  play(crash(ctx,size,floorRandom(size?2:1)),.8+1.15*force,.92+Math.random()*.16,effectsBus,pan);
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
/** Thunder, built from noise. Near by it cracks first, and from far away only the
 * long low roll arrives, `delay` seconds after the flash. */
export function thunderAudio(distance:number,delay:number,level:number){
  if(!ctx||!effectsBus||ctx.state!=="running")return;
  const near=Math.max(0,1-distance/620),length=3.6+Math.min(4,distance/420),rate=ctx.sampleRate,buffer=ctx.createBuffer(2,Math.floor(rate*length),rate);
  // A handful of overlapping claps: sound from different parts of one long bolt.
  const claps=Array.from({length:7+floorRandom(5)},(_,i)=>({at:i?Math.random()*length*.55:0,size:i?.35+Math.random()*.65:1,fall:1.1+Math.random()*2.2}));
  for(let ch=0;ch<2;ch++){
    const d=buffer.getChannelData(ch);let low=0,deep=0,brown=0;
    for(let i=0;i<d.length;i++){
      const t=i/rate,n=Math.random()*2-1;brown=brown*.997+n*.055;low+=(brown-low)*.09;deep+=(low-deep)*.03;
      let e=0;for(const c of claps)if(t>c.at)e+=c.size*Math.min(1,(t-c.at)*14)*Math.exp(-(t-c.at)*c.fall);
      const crack=near*Math.exp(-t*7.5)*(n*.75+brown*.6)*(1+.9*Math.sin(t*173)*Math.sin(t*61)),end=Math.min(1,(length-t)*1.4);
      d[i]=Math.tanh((low*1.7+deep*5.2)*e*1.5+crack)*end;
    }
  }
  const s=ctx.createBufferSource(),g=ctx.createGain(),f=ctx.createBiquadFilter();f.type="lowpass";f.frequency.value=300+near*5200;s.buffer=buffer;g.gain.value=level*(.42+.75*near);
  s.connect(f).connect(g).connect(effectsBus);s.start(ctx.currentTime+Math.min(7,delay));s.onended=()=>{s.disconnect();f.disconnect();g.disconnect()};
}
let rainBed:{gain:GainNode;tone:BiquadFilterNode;drum:GainNode}|undefined;
/** Falling rain: open and hissing outside, a soft drumming on the roof inside. */
export function rainAudio(level:number,inside:boolean){
  if(!ctx||!effectsBus||ctx.state!=="running")return;
  if(!rainBed){
    if(level<=0)return;
    const rate=ctx.sampleRate,b=ctx.createBuffer(2,rate*4,rate);
    for(let ch=0;ch<2;ch++){const d=b.getChannelData(ch);for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*.32;
      for(let k=0;k<1500;k++){const at=floorRandom(d.length-500),v=.2+Math.random()*.7,q=70+Math.random()*190;for(let i=0;i<500;i++)d[at+i]+=v*(Math.random()*2-1)*Math.exp(-i/q)}}
    const s=ctx.createBufferSource(),tone=ctx.createBiquadFilter(),gain=ctx.createGain(),drum=ctx.createGain(),roof=ctx.createBiquadFilter();s.buffer=b;s.loop=true;tone.type="bandpass";tone.Q.value=.35;tone.frequency.value=3600;roof.type="lowpass";roof.frequency.value=420;gain.gain.value=drum.gain.value=0;
    s.connect(tone).connect(gain).connect(effectsBus);s.connect(roof).connect(drum).connect(effectsBus);s.start();rainBed={gain,tone,drum};
  }
  const t=ctx.currentTime;rainBed.gain.gain.setTargetAtTime(level*(inside?.045:.13),t,.4);rainBed.tone.frequency.setTargetAtTime(inside?1500:3600,t,.3);rainBed.drum.gain.setTargetAtTime(level*(inside?.42:.05),t,.4);
}
let wiperBed:{gain:GainNode;tone:BiquadFilterNode}|undefined,wiperSide=0;
/** Rubber on wet glass, loudest in the middle of its swing, with a soft knock where it turns round. */
export function wiperAudio(phase:number,period:number,wet:number,inside:boolean){
  if(!ctx||!effectsBus||ctx.state!=="running")return;
  if(!wiperBed){
    if(phase<=0)return;
    const rate=ctx.sampleRate,b=ctx.createBuffer(1,rate*2,rate),d=b.getChannelData(0);let slow=0;
    for(let i=0;i<d.length;i++){slow+=((Math.random()*2-1)-slow)*.22;d[i]=slow*1.9}
    const s=ctx.createBufferSource(),tone=ctx.createBiquadFilter(),gain=ctx.createGain();s.buffer=b;s.loop=true;tone.type="bandpass";tone.Q.value=1.1;tone.frequency.value=620;gain.gain.value=0;
    s.connect(tone).connect(gain).connect(effectsBus);s.start();wiperBed={gain,tone};
  }
  const t=ctx.currentTime,pace=phase>0?Math.abs(Math.sin(Math.PI*2*phase)):0,near=inside?1:0;
  wiperBed.gain.gain.setTargetAtTime(near*pace*(.045+.035*(1-wet))*(1.45/period),t,.02);
  wiperBed.tone.frequency.setTargetAtTime((phase<.5?560:690)+pace*260+(1-wet)*380,t,.03);
  const side=phase<=0?0:phase<.5?1:2;
  if(side!==wiperSide){if(near&&wiperSide){const o=ctx.createOscillator(),g=ctx.createGain();o.type="sine";o.frequency.setValueAtTime(92,t);o.frequency.exponentialRampToValueAtTime(48,t+.07);g.gain.setValueAtTime(.05,t);g.gain.exponentialRampToValueAtTime(.0008,t+.11);o.connect(g).connect(effectsBus);o.start(t);o.stop(t+.12);o.onended=()=>{o.disconnect();g.disconnect()}}wiperSide=side}
}
