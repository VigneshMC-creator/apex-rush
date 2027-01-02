import {useEffect,useState,type ReactNode} from "react";
import type {startupSnapshot} from "./AssetProgress";
import {filmFor,type Link} from "./IntroFilm";
import {lightness} from "./BootGuard";

/** Set while building: a film on this computer only, which is never part of the repository. */
declare const __OWN_INTRO__:string;
const own=typeof __OWN_INTRO__==="string"?__OWN_INTRO__:"";
/** A film is a treat. It is left out where data is short, and for people who want less movement. */
export function mayPlayFilm(link?:Link,calm=false){return !calm&&!link?.saveData&&!/2g|3g/.test(link?.effectiveType??"")}
/** What is going on, in words rather than file names. */
export function stageFor(percent:number,complete:boolean,label:string){
  if(complete)return "Ready";
  if(/scenery|textures/i.test(label))return "Lighting the city";
  if(/\.glb|garage/i.test(label))return "Rolling out the car";
  if(/engine/i.test(label)||percent<6)return "Starting up";
  return percent<45?"Laying the roads":percent<80?"Growing the trees":"Lighting the city";
}
const tips=[["C","changes the camera. Cockpit and Dash put you behind the wheel"],["J","starts the wipers. In rain they start by themselves"],["L","switches the headlights"],["Space","pulls the handbrake"],["R","puts the car back on the road"],["K","fills the tank at any of the seven fuel stations"],["Esc","opens the map, the garage and the settings"]] as const;

function Film(){
  const [film]=useState(()=>mayPlayFilm((navigator as {connection?:Link}).connection,matchMedia("(prefers-reduced-motion: reduce)").matches));
  const [source]=useState(()=>own||filmFor(Math.max(innerWidth,innerHeight)*(devicePixelRatio||1),(navigator as {connection?:Link}).connection));
  const [playing,setPlaying]=useState(false);
  return <div className="intro-film" aria-hidden="true">
    {film&&lightness()<2&&<video className={playing?"on":""} src={source} muted autoPlay loop playsInline disablePictureInPicture preload="auto" onPlaying={()=>setPlaying(true)}/>}
  </div>;
}
function Frame({children,leaving}:{children:ReactNode;leaving?:boolean}){
  return <div className={"loading-drive intro"+(leaving?" leaving":"")} role={leaving?undefined:"status"}><Film/><div className="intro-shade"/>{children}</div>;
}
export function Travelling({to}:{to:string}){
  return <Frame><div className="intro-foot"><strong>APEX <em>RUSH</em></strong><p className="intro-stage">Travelling to {to}</p><div className="intro-line busy"><span/></div></div></Frame>;
}
export function LoadingScreen({progress,ready,car,place}:{progress:ReturnType<typeof startupSnapshot>;ready:boolean;car:string;place:string}){
  const [gone,setGone]=useState(false),[tip,setTip]=useState(()=>Math.floor(Math.random()*tips.length));
  useEffect(()=>{if(!ready){const t=setInterval(()=>setTip(n=>(n+1)%tips.length),4200);return ()=>clearInterval(t)}const t=setTimeout(()=>setGone(true),620);return ()=>clearTimeout(t)},[ready]);
  if(gone)return null;
  const [key,text]=tips[tip],percent=ready?100:progress.percent;
  return <Frame leaving={ready}>
    <div className="intro-top"><strong>APEX <em>RUSH</em></strong></div>
    <div className="intro-foot">
      <div className="intro-car"><small>{place}</small><b>{car}</b></div>
      <p className="intro-tip" key={tip}><kbd>{key}</kbd> {text}</p>
      <div className="intro-row"><span className="intro-stage">{stageFor(percent,ready,progress.label)}</span><span className="intro-size">{progress.total>0?(progress.loaded/1e6).toFixed(0)+" of "+(progress.total/1e6).toFixed(0)+" MB":""}</span><output>{percent}<i>%</i></output></div>
      <div className={"intro-line"+(progress.waiting&&!ready?" busy":"")} role="progressbar" aria-label="Loading game" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.waiting&&!ready?undefined:percent}><span style={{transform:`scaleX(${percent/100})`}}/></div>
    </div>
  </Frame>;
}
