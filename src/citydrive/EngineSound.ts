/** Engine and crash samples, generated from firing order and metal modes. No
 * recordings are used, so there is nothing to download and nothing to license. */
export type Voice={orders:[number,number][];cylinders:number;bank:number[];modes:[number,number,number][];rasp:number;level:number;
  /** How freely the exhaust passes high notes: above 1 for a race pipe. */
  bright?:number;natural?:boolean};
// bank: relative strength of each exhaust pulse over one four-stroke cycle.
// modes: exhaust resonances as [frequency, decay per second, gain].
// orders: the note itself, as [beats per engine cycle, strength]. A six fires six
// times a cycle and a V8 eight times, so these rise and fall with the revs.
export const voices:Record<string,Voice>={
  // A naturally aspirated 4.0 flat six on a short race exhaust. Two banks of three
  // growl a half order below the firing note, and the upper harmonics stay strong
  // to nine thousand, which turns the growl into a hard metallic howl.
  porsche:{orders:[[3,.56],[6,1],[9,.50],[12,.80],[15,.27],[18,.60],[21,.16],[24,.44],[30,.28],[36,.21],[42,.12],[48,.09]],cylinders:6,bank:[1,.78,.98,.74,.97,.82],modes:[[126,40,.72],[258,56,.80],[565,84,.80],[1180,140,.66],[2320,240,.44],[3650,400,.22]],rasp:.66,level:1.02,bright:1.5,natural:true},
  "bmw-e30":{orders:[[3,.24],[6,1],[9,.22],[12,.40],[18,.30],[24,.15],[30,.08]],cylinders:6,bank:[1,.95,.98,.93,1,.96],modes:[[132,40,1],[285,60,.65],[640,95,.42],[1380,190,.2]],rasp:.35,level:.85},
  // A cross-plane V8 fires twice in a row on each bank, which makes the burble.
  amg:{orders:[[2,.22],[4,.66],[6,.26],[8,1],[12,.52],[16,.46],[20,.15],[24,.25],[32,.12]],cylinders:8,bank:[1,.52,.93,.6,.5,1,.58,.9],modes:[[72,24,1.15],[152,36,1],[330,58,.62],[820,120,.34]],rasp:.62,level:1.05},
};
// The same engine families, tuned for each car's exhaust.
Object.assign(voices,{
  "bmw-x5m":{...voices.amg,bank:[1,.78,.9,.74,.86,1,.8,.92],rasp:.46,level:.98},
  // The V10s fire ten times a cycle: a hard, even scream with no burble.
  huracan:{orders:[[5,.62],[10,1],[15,.46],[20,.70],[25,.24],[30,.44],[40,.26],[50,.13]],cylinders:10,bank:[1,.86,.96,.84,1,.88,.95,.85,.98,.87],modes:[[134,42,.8],[286,58,.8],[640,90,.75],[1420,150,.5],[2700,260,.34]],rasp:.62,level:1.06,bright:1.55,natural:true},
  "audi-r8":{orders:[[5,.52],[10,1],[15,.40],[20,.60],[25,.20],[30,.34],[40,.19]],cylinders:10,bank:[1,.90,.97,.88,1,.91,.96,.89,.98,.90],modes:[[118,38,.9],[250,54,.8],[560,86,.6],[1240,150,.38]],rasp:.50,level:1,bright:1.3,natural:true},
  "bmw-m2":{...voices["bmw-e30"],bank:[1,.86,.97,.84,1,.88],rasp:.54,level:.98,bright:1.15},"mercedes-e":{...voices.amg,rasp:.30,level:.74},
  defender:{...voices["bmw-e30"],rasp:.24,level:.72},
  // A turbocharged straight six: smooth, hard-edged and full of torque.
  "bmw-m4":{...voices["bmw-e30"],bank:[1,.82,.97,.80,1,.86],modes:[[108,34,1.1],[236,54,.75],[590,92,.52],[1320,170,.28]],rasp:.62,level:1.02,bright:1.25},
  // Two litres, four cylinders and a big turbo: flat, gruff and urgent.
  "evo-ix":{orders:[[2,.34],[4,1],[6,.36],[8,.62],[12,.40],[16,.26],[20,.14],[24,.10]],cylinders:4,bank:[1,.86,.95,.82],modes:[[118,36,1.1],[268,56,.8],[720,104,.55],[1650,210,.28]],rasp:.70,level:.98,bright:1.2},
  // Twin-turbo V6 through two big truck pipes.
  raptor:{orders:[[3,.62],[6,1],[9,.42],[12,.44],[18,.22],[24,.10]],cylinders:6,bank:[1,.66,.92,.70,.98,.62],modes:[[74,24,1.25],[158,40,.9],[380,74,.5],[860,140,.24]],rasp:.52,level:.98},
  // The supercharged Hemi: deep, uneven and enormous, with the blower on top.
  challenger:{orders:[[2,.34],[4,.80],[6,.34],[8,1],[12,.48],[16,.42],[20,.12],[24,.22],[37,.30],[74,.10]],cylinders:8,bank:[1,.46,.92,.55,.44,1,.52,.90],modes:[[62,20,1.35],[136,32,1.05],[300,54,.6],[760,120,.32]],rasp:.70,level:1.12},
  // A small-block race V8 on open side pipes.
  mustang:{orders:[[2,.30],[4,.74],[6,.40],[8,1],[12,.60],[16,.58],[20,.24],[24,.34],[32,.20],[40,.10]],cylinders:8,bank:[1,.50,.95,.58,.48,1,.55,.92],modes:[[92,28,1.05],[198,42,1],[460,76,.75],[1080,140,.46],[2200,260,.22]],rasp:.84,level:1.1,bright:1.3,natural:true},
});
voices["huracan-lp"]=voices.huracan;
export const layerRpm=[900,1700,2700,3900,5300,6900,8700] as const;
const random=(seed:number)=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};

/** One seamless loop of several engine cycles at a fixed rpm. Under load the
 * pulses are hard and bright. With the throttle shut they are soft and hollow. */
export function engineLoop(voice:Voice,rpm:number,rate:number,load=true){
  const cycle=120/rpm,cycles=Math.max(6,Math.round(1.3/cycle)),length=Math.round(cycle*cycles*rate),next=random(rpm*7+voice.cylinders);
  const excite=new Float32Array(length),out=new Float32Array(length),high=Math.min(1.25,rpm/7000),clear=1500*(voice.bright??1);
  for(let c=0;c<cycles;c++)for(let k=0;k<voice.cylinders;k++){
    const uneven=1+(next()-.5)*(load?.20-.12*high:.34-.12*high),start=((c+k/voice.cylinders)*cycle+(next()-.5)*cycle*.006)*rate;
    const strength=voice.bank[k]*uneven,width=rate*(.0021-.0011*high)*(load?1:1.55);
    // Blow-down: a sharp pressure front, then turbulent gas.
    for(let i=0;i<width*6;i++){
      const at=(Math.floor(start)+i+length)%length,t=i/width;
      excite[at]+=strength*(t*Math.exp(1-t)*(t<1?1:.7)+voice.rasp*(load?.38:.13)*(next()*2-1)*Math.exp(-t*.9));
    }
  }
  let mean=0;for(const v of excite)mean+=v;mean/=length;
  for(const [frequency,decay,full] of voice.modes){
    const gain=full*(load?1:frequency>700?.3:frequency>350?.6:1);
    const r=Math.exp(-decay*Math.PI/rate),a=2*r*Math.cos(2*Math.PI*frequency/rate),b=-r*r;let y1=0,y2=0;
    // The first pass settles the resonator so the loop joins without a click.
    for(let pass=0;pass<2;pass++)for(let i=0;i<length;i++){
      const y=(excite[i]-mean)*(1-r)*2.6+a*y1+b*y2;y2=y1;y1=y;if(pass)out[i]+=y*gain;
    }
  }
  let loud=0;for(let i=0;i<length;i++){out[i]+=(excite[i]-mean)*(load?.16:.07);loud+=out[i]*out[i]}
  // The firing note leads. Each harmonic drifts a little, as combustion does.
  const base=.40/Math.sqrt(loud/length+1e-9);let peak=.001;
  for(let i=0;i<length;i++)out[i]*=base;
  for(const [order,strength] of voice.orders){
    const step=2*Math.PI*order*cycles/length,phase=next()*6.283,beat=1+Math.floor(next()*4),drift=next()*6.283;
    const amount=strength*(load?1:Math.pow(.86,order*.5))*Math.pow(order*rpm/120>clear?clear/(order*rpm/120):1,1.2)*1.15;
    for(let i=0;i<length;i++)out[i]+=amount*Math.sin(step*i+phase)*(1+.16*Math.sin(2*Math.PI*beat*i/length+drift));
  }
  for(let i=0;i<length;i++)peak=Math.max(peak,Math.abs(out[i]));
  for(let i=0;i<length;i++)out[i]=Math.tanh(out[i]/peak*(load?1.7:1.2))*(load?.8:.86);
  return out;
}

/** Metal, glass and body thump for one severity between 0 and 1. */
export function crashSample(rate:number,severity:number,variant:number){
  const duration=.55+severity*1.75,length=Math.floor(rate*duration),out=new Float32Array(length),next=random(977+variant*131+Math.round(severity*50));
  // Structure-borne thump from the shell and the tyres.
  for(let i=0;i<length;i++){const t=i/rate;out[i]+=(.55+.5*severity)*Math.sin(2*Math.PI*(38*t+(3.2+severity)*(1-Math.exp(-t*26))))*Math.exp(-t*(17-7*severity))}
  const burst=(at:number,gain:number,decay:number,low:number,high:number)=>{
    let a=0,b=0;const start=Math.floor(at*rate),count=Math.min(length-start,Math.floor(rate*5/decay));
    for(let i=0;i<count;i++){const n=next()*2-1;a+=high*(n-a);b+=low*(a-b);out[start+i]+=(a-b)*gain*Math.exp(-i/rate*decay)*Math.min(1,i/24)}
  };
  burst(0,1.25+severity,30-12*severity,.03,.62);
  // Panels fold in a run of smaller cracks rather than one hit.
  const folds=2+Math.round(severity*17);
  for(let k=0;k<folds;k++){const at=Math.pow(next(),1.7)*(.08+severity*.42);burst(at,(.3+.75*next())*(.45+severity*.6),46+next()*90,.05+next()*.12,.4+next()*.5)}
  // Struck sheet metal rings on inharmonic modes.
  for(let k=0;k<7+Math.round(severity*8);k++){
    const f=190*Math.pow(1.34,k)*(.92+next()*.17),g=.13*(.4+severity)/(1+k*.13),d=9+k*2.2+next()*8,at=Math.floor(next()*next()*.13*rate),phase=next()*6;
    for(let i=at;i<length;i++){const t=(i-at)/rate;if(t*d>7)break;out[i]+=g*Math.sin(2*Math.PI*f*t+phase)*Math.exp(-t*d)}
  }
  if(severity>.42)for(let k=0;k<26+severity*70;k++){
    // Glass: many tiny high pings that thin out over the tail.
    const at=Math.floor((.05+Math.pow(next(),1.5)*(duration-.25))*rate),f=2600+next()*6400,g=.045*(1-at/length)*(.4+next())*severity,d=50+next()*110;
    for(let i=at;i<length;i++){const t=(i-at)/rate;if(t*d>6)break;out[i]+=g*Math.sin(2*Math.PI*f*t)*Math.exp(-t*d)}
  }
  for(let i=0;i<length;i++)out[i]=Math.tanh(out[i]*1.35)*.92*Math.min(1,(length-i)/(rate*.08));
  return out;
}
/** Bodywork dragging along steel. */
export function scrapeSample(rate:number){
  const length=Math.floor(rate*.6),out=new Float32Array(length),next=random(1974);let a=0,b=0,catching=0;
  for(let i=0;i<length;i++){
    const t=i/rate;if(i%Math.floor(rate*.013)===0)catching=.35+next()*.65;
    const n=next()*2-1;a+=.55*(n-a);b+=.09*(a-b);
    const ring=.32*Math.sin(2*Math.PI*1870*t+3*Math.sin(t*91))+.24*Math.sin(2*Math.PI*2730*t+2*Math.sin(t*57));
    out[i]=Math.tanh(((a-b)*1.5+ring*.34*(a+.4))*catching*1.5)*.7*Math.min(1,t/.03)*Math.min(1,(.6-t)/.2);
  }
  return out;
}
