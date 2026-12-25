import {useEffect,useRef,useState} from "react";
import type {DataConnection} from "peerjs";
import type Peer from "peerjs";
import {Relay} from "./Relay";
import {WheelAngle,cleanWheelCode,iceServers,defaultSensitivity,steadyTurn,wheelCodePattern,wheelRanges,wheelTurn} from "./PhoneWheel";

type Stage="ready"|"connecting"|"driving"|"lost";
const stored=()=>{try{const v=Number(localStorage.getItem("apex.wheel.sensitivity"));if(v>=1&&v<=wheelRanges.length)return v}catch{/* Use the default. */}return defaultSensitivity};
/** What the phone shows while it is fixed to the steering wheel. */
export function PhoneWheelPage(){
  const [stage,setStage]=useState<Stage>("ready"),[note,setNote]=useState(""),[level,setLevel]=useState(stored),range=wheelRanges[level-1],[flip,setFlip]=useState(false);
  const [code,setCode]=useState(()=>cleanWheelCode(location.hash.replace(/^#wheel=/,"")));
  const dial=useRef<SVGGElement>(null),read=useRef<HTMLOutputElement>(null),live=useRef({range,flip}),relay=useRef<Relay|undefined>(undefined),relayed=useRef(false),told=useRef(""),eased=useRef(0),held=useRef({gas:0,brake:0,drift:false,boost:false}),wheel=useRef(new WheelAngle()),peer=useRef<Peer|undefined>(undefined),link=useRef<DataConnection|undefined>(undefined),lock=useRef<{release():Promise<void>}|undefined>(undefined),seen=useRef(0);
  live.current={range,flip};
  useEffect(()=>{try{localStorage.setItem("apex.wheel.sensitivity",String(level))}catch{/* Session only */}},[level]);
  useEffect(()=>{
    let last=0;
    const turn=(e:DeviceOrientationEvent)=>{
      if(e.alpha===null||e.beta===null||e.gamma===null)return;
      const now=performance.now(),dt=last?Math.min(.1,(now-last)/1000):0;last=seen.current=now;
      wheel.current.update(e.alpha,e.beta,e.gamma,dt);
    };
    window.addEventListener("deviceorientation",turn);
    let frame=0,sent=0,drawn=performance.now();const draw=(now:number)=>{
      frame=requestAnimationFrame(draw);
      const {range,flip}=live.current,angle=wheel.current.angle*(flip?-1:1),t=eased.current=steadyTurn(eased.current,wheelTurn(angle,range),range,(now-drawn)/1000),h=held.current;drawn=now;
      dial.current?.setAttribute("transform",`rotate(${(-angle*180/Math.PI).toFixed(1)} 100 100)`);
      if(read.current)read.current.textContent=Math.abs(Math.round(angle*180/Math.PI))+"°";
      const direct=link.current?.open;
      if(direct?now-sent>15:relayed.current&&now-sent>40){
        const message={k:"w",t:+t.toFixed(direct?4:3),g:h.gas,b:h.brake,d:Number(h.drift),n:Number(h.boost)},same=JSON.stringify(message);
        // Over the relay, a wheel held still only checks in now and then.
        if(direct||same!==told.current||now-sent>220){sent=now;told.current=same;(direct?link.current:relay.current)?.send(message)}
      }
    };frame=requestAnimationFrame(draw);
    // The screen may only be kept awake while the page is in view, so ask again.
    const awake=()=>{if(document.visibilityState==="visible"&&link.current?.open)void wake()};document.addEventListener("visibilitychange",awake);
    return ()=>{cancelAnimationFrame(frame);window.removeEventListener("deviceorientation",turn);document.removeEventListener("visibilitychange",awake);peer.current?.destroy();relay.current?.close();void lock.current?.release().catch(()=>{})};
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
    const turnOn=()=>{wheel.current.centre();setStage("driving");setTimeout(()=>{if(performance.now()-seen.current>1500)setNote("No motion from this phone's sensor. Try Chrome or Safari, and turn rotation lock off.")},1800)};
    // Ask over the relay at the same moment. Whichever route answers first starts the drive.
    relay.current?.close();relayed.current=false;const way=relay.current=new Relay("phone",code);let asked=0;
    const ask=setInterval(()=>{if(relay.current!==way||relayed.current||++asked>40)clearInterval(ask);else if(way.open)way.send({k:"hi"})},450);
    way.onMessage=data=>{const m=data as {k?:string;ms?:number};
      if(m?.k==="ok"&&!relayed.current){relayed.current=true;clearInterval(ask);if(!link.current?.open)turnOn()}
      else if(m?.k==="v"&&typeof m.ms==="number")navigator.vibrate?.(Math.min(200,Math.max(0,m.ms)));
      else if(m?.k==="bye"&&!link.current?.open){relayed.current=false;setStage("lost");setNote("The game closed the connection.")}};
    try{
      const PeerClient=(await import("peerjs")).default;peer.current?.destroy();link.current=undefined;
      const p=peer.current=new PeerClient({secure:true,config:{iceServers}});
      const fail=(text:string)=>{if(peer.current===p&&!relayed.current){setStage("lost");setNote(text)}};
      const timer=setTimeout(()=>{if(!link.current?.open)fail("The computer did not answer. Check that the code is still on its screen.")},20000);
      p.on("open",()=>{
        // Old steering is worse than none: never wait for a lost packet.
        const c=link.current=p.connect("apex-wheel-"+code,{reliable:false,serialization:"json",metadata:{kind:"apex-wheel"}});
        c.on("open",()=>{clearTimeout(timer);if(!relayed.current)turnOn()});
        c.on("data",d=>{const m=d as {k?:string;ms?:number};if(m?.k==="v"&&typeof m.ms==="number")navigator.vibrate?.(Math.min(200,Math.max(0,m.ms)))});
        c.on("close",()=>fail("The game closed the connection."));
      });
      p.on("error",e=>{if(e.type==="peer-unavailable"&&way.open)return;clearTimeout(timer);fail(e.type==="peer-unavailable"?"No game is waiting with this code.":"Could not connect. Check the internet on both devices.")});
    }catch{if(!relayed.current&&!way.open){setStage("lost");setNote("Could not load the connection. Check your internet.")}}
  }
  const shift=(s:1|-1)=>{(link.current?.open?link.current:relay.current)?.send({k:"s",s})};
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
        <label className="sense">Sensitivity {level}<input type="range" min={1} max={wheelRanges.length} step={1} value={level} onChange={e=>setLevel(e.currentTarget.valueAsNumber)}/><small>Full steering at {range/2}° each way</small></label>
        <p>Fix the phone flat to the wheel with its screen facing you. Any way up works. Keep the wheel straight when you connect.</p>
      </>:<div className="row">
        <button onClick={()=>wheel.current.centre()}>Set centre</button>
        <label className="sense">Sensitivity {level}<input type="range" min={1} max={wheelRanges.length} step={1} value={level} onChange={e=>setLevel(e.currentTarget.valueAsNumber)}/><small>Full steering at {range/2}° each way</small></label>
        <button aria-pressed={flip} onClick={()=>setFlip(v=>!v)}>Reverse</button>
        <button {...hold(()=>{h.drift=true},()=>{h.drift=false})}>Handbrake</button><button {...hold(()=>{h.boost=true},()=>{h.boost=false})}>Nitro</button>
        <button onPointerDown={()=>shift(-1)} aria-label="Gear down">Gear −</button><button onPointerDown={()=>shift(1)} aria-label="Gear up">Gear +</button>
      </div>}
      {note&&<p className="note" role="status">{note}</p>}
    </section>
    {stage==="driving"&&<button className="pedal gas" {...hold(()=>{h.gas=1},()=>{h.gas=0})}>Gas</button>}
  </main>;
}
