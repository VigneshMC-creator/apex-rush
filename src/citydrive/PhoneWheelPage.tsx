import {useEffect,useRef,useState} from "react";
import type {DataConnection} from "peerjs";
import type Peer from "peerjs";
import {WheelAngle,cleanWheelCode,wheelCodePattern,wheelRanges,wheelTurn} from "./PhoneWheel";

type Stage="ready"|"connecting"|"driving"|"lost";
const stored=()=>{try{const v=Number(localStorage.getItem("apex.wheel.range"));if((wheelRanges as readonly number[]).includes(v))return v}catch{}return 270};
/** What the phone shows while it is fixed to the steering wheel. */
export function PhoneWheelPage(){
  const [stage,setStage]=useState<Stage>("ready"),[note,setNote]=useState(""),[range,setRange]=useState(stored),[flip,setFlip]=useState(false);
  const [code,setCode]=useState(()=>cleanWheelCode(location.hash.replace(/^#wheel=/,"")));
  const dial=useRef<SVGGElement>(null),read=useRef<HTMLOutputElement>(null),live=useRef({range,flip}),held=useRef({gas:0,brake:0,drift:false,boost:false}),wheel=useRef(new WheelAngle()),peer=useRef<Peer|undefined>(undefined),link=useRef<DataConnection|undefined>(undefined),lock=useRef<{release():Promise<void>}|undefined>(undefined),seen=useRef(0);
  live.current={range,flip};
  useEffect(()=>{try{localStorage.setItem("apex.wheel.range",String(range))}catch{}},[range]);
  useEffect(()=>{
    let last=0;
    const turn=(e:DeviceOrientationEvent)=>{
      if(e.alpha===null||e.beta===null||e.gamma===null)return;
      const now=performance.now(),dt=last?Math.min(.1,(now-last)/1000):0;last=seen.current=now;
      wheel.current.update(e.alpha,e.beta,e.gamma,dt);
    };
    window.addEventListener("deviceorientation",turn);
    let frame=0,sent=0;const draw=(now:number)=>{
      frame=requestAnimationFrame(draw);
      const {range,flip}=live.current,angle=wheel.current.angle*(flip?-1:1),t=wheelTurn(angle,range),h=held.current;
      dial.current?.setAttribute("transform",`rotate(${(-angle*180/Math.PI).toFixed(1)} 100 100)`);
      if(read.current)read.current.textContent=Math.abs(Math.round(angle*180/Math.PI))+"°";
      if(now-sent>15&&link.current?.open){sent=now;link.current.send({k:"w",t:+t.toFixed(4),g:h.gas,b:h.brake,d:Number(h.drift),n:Number(h.boost)})}
    };frame=requestAnimationFrame(draw);
    // The screen may only be kept awake while the page is in view, so ask again.
    const awake=()=>{if(document.visibilityState==="visible"&&link.current?.open)void wake()};document.addEventListener("visibilitychange",awake);
    return ()=>{cancelAnimationFrame(frame);window.removeEventListener("deviceorientation",turn);document.removeEventListener("visibilitychange",awake);peer.current?.destroy();void lock.current?.release().catch(()=>{})};
  },[]);
  async function wake(){try{lock.current=await (navigator as Navigator&{wakeLock?:{request(kind:"screen"):Promise<{release():Promise<void>}>}}).wakeLock?.request("screen")}catch{/* The phone's own timeout applies. */}}
  async function start(){
    if(!wheelCodePattern.test(code)){setNote("Type the 6-character code shown on the computer.");return}
    // Phones only give motion to a page after a tap, so ask before anything else.
    const sensor=(window as unknown as {DeviceOrientationEvent?:{requestPermission?():Promise<string>}}).DeviceOrientationEvent;
    try{
      if(!sensor)throw new Error();
      if(sensor.requestPermission&&await sensor.requestPermission()!=="granted")throw new Error();
    }catch{setNote("This page needs the motion sensor. Allow motion access and try again.");return}
    setStage("connecting");setNote("");void wake();
    void document.documentElement.requestFullscreen?.().catch(()=>{});
    try{
      const PeerClient=(await import("peerjs")).default;peer.current?.destroy();
      const p=peer.current=new PeerClient({secure:true});
      const fail=(text:string)=>{if(peer.current===p){setStage("lost");setNote(text)}};
      const timer=setTimeout(()=>{if(!link.current?.open)fail("The computer did not answer. Check that the code is still on its screen.")},15000);
      p.on("open",()=>{
        // Old steering is worse than none: never wait for a lost packet.
        const c=link.current=p.connect("apex-wheel-"+code,{reliable:false,serialization:"json",metadata:{kind:"apex-wheel"}});
        c.on("open",()=>{clearTimeout(timer);wheel.current.centre();setStage("driving");setTimeout(()=>{if(performance.now()-seen.current>1500)setNote("No motion from this phone's sensor. Try Chrome or Safari, and turn rotation lock off.")},1800)});
        c.on("data",d=>{const m=d as {k?:string;ms?:number};if(m?.k==="v"&&typeof m.ms==="number")navigator.vibrate?.(Math.min(200,Math.max(0,m.ms)))});
        c.on("close",()=>fail("The game closed the connection."));
      });
      p.on("error",e=>{clearTimeout(timer);fail(e.type==="peer-unavailable"?"No game is waiting with this code.":"Could not connect. Check the internet on both devices.")});
    }catch{setStage("lost");setNote("Could not load the connection. Check your internet.")}
  }
  const hold=(on:()=>void,off:()=>void)=>({onPointerDown:(e:React.PointerEvent<HTMLButtonElement>)=>{e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);e.currentTarget.dataset.held="1";on()},
    onPointerUp:(e:React.PointerEvent<HTMLButtonElement>)=>{delete e.currentTarget.dataset.held;off()},onPointerCancel:(e:React.PointerEvent<HTMLButtonElement>)=>{delete e.currentTarget.dataset.held;off()},onContextMenu:(e:React.MouseEvent)=>e.preventDefault()});
  const h=held.current;
  return <main className="phone-wheel" data-stage={stage}>
    {stage==="driving"&&<button className="pedal brake" {...hold(()=>{h.brake=1},()=>{h.brake=0})}>Brake</button>}
    <section>
      <svg viewBox="0 0 200 200" role="img" aria-label="Steering angle"><circle className="rim" cx="100" cy="100" r="84"/><g ref={dial}><path className="top" d="M83 17.700A84 84 0 0 1 117 17.700"/><path className="spoke" d="M18 100H70M130 100H182M100 130V182"/><circle className="hub" cx="100" cy="100" r="32"/></g></svg>
      <output ref={read}>0°</output>
      {stage!=="driving"?<>
        <h1>Phone steering wheel</h1>
        <label>Code from the computer<input value={code} onChange={e=>setCode(cleanWheelCode(e.target.value))} inputMode="text" autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={6}/></label>
        <button className="go" disabled={stage==="connecting"} onClick={()=>void start()}>{stage==="connecting"?"Connecting…":stage==="lost"?"Connect again":"Connect"}</button>
        <p>Fix the phone flat to the wheel with its screen facing you. Any way up works. Keep the wheel straight when you connect.</p>
      </>:<div className="row">
        <button onClick={()=>wheel.current.centre()}>Set centre</button>
        <label>Turns<select value={range} onChange={e=>setRange(Number(e.target.value))}>{wheelRanges.map(r=><option key={r} value={r}>{r}°</option>)}</select></label>
        <button aria-pressed={flip} onClick={()=>setFlip(v=>!v)}>Reverse</button>
        <button {...hold(()=>{h.drift=true},()=>{h.drift=false})}>Handbrake</button><button {...hold(()=>{h.boost=true},()=>{h.boost=false})}>Nitro</button>
      </div>}
      {note&&<p className="note" role="status">{note}</p>}
    </section>
    {stage==="driving"&&<button className="pedal gas" {...hold(()=>{h.gas=1},()=>{h.gas=0})}>Gas</button>}
  </main>;
}
