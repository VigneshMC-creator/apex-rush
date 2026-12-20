import {useEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import * as T from "three";

type Player={setVolume:(n:number)=>void;mute:()=>void;unMute:()=>void;destroy:()=>void};
type API={Player:new (frame:HTMLIFrameElement,options:{events:{onReady:()=>void;onError:()=>void}})=>Player};
let loading:Promise<API>|undefined;
function api(){
  const win=window as Window & {YT?:API;onYouTubeIframeAPIReady?:()=>void};
  if(win.YT?.Player)return Promise.resolve(win.YT);
  return loading??=new Promise<API>((resolve,reject)=>{
    const script=document.createElement("script");
    script.src="https://www.youtube.com/iframe_api";
    win.onYouTubeIframeAPIReady=()=>resolve(win.YT!);
    script.onerror=()=>{loading=undefined;reject()};
    document.head.append(script);
  });
}

export function DashVideo({src}:{src:string}){
  const host=useRef<HTMLDivElement>(null);
  const [player,setPlayer]=useState<Player>();
  const [volume,setVolume]=useState(65),[muted,setMuted]=useState(false);
  const [error,setError]=useState(false);
  useEffect(()=>{
    const node=host.current!;
    const frame=document.createElement("iframe");
    frame.title="YouTube playback";frame.allow="autoplay; encrypted-media; fullscreen; picture-in-picture";
    frame.referrerPolicy="strict-origin-when-cross-origin";
    frame.src=src+"&enablejsapi=1&origin="+encodeURIComponent(location.origin);
    node.append(frame);
    let active=true,instance:Player|undefined;
    api().then(yt=>{
      if(!active)return;
      instance=new yt.Player(frame,{events:{
        onReady:()=>{if(active)setPlayer(instance)},
        onError:()=>{if(active)setError(true)}
      }});
    }).catch(()=>{if(active)setError(true)});
    return ()=>{active=false;instance?.destroy();node.replaceChildren()};
  },[src]);
  useEffect(()=>{
    if(!player)return;
    player.setVolume(volume);
    if(muted)player.mute();else player.unMute();
  },[volume,muted,player]);
  return <>
    {createPortal(<div id="dash-video" ref={host}/>,document.body)}
    <div className="apple-links">
      <button aria-pressed={muted} disabled={!player} onClick={()=>setMuted(!muted)}>{muted?"Unmute":"Mute"}</button>
      <input type="range" aria-label="YouTube volume" min="0" max="100" value={volume} disabled={!player}
        onChange={e=>{setVolume(+e.target.value);setMuted(false)}}/>
      <output>{muted?0:volume}%</output>
    </div>
    {error&&<small role="alert">YouTube could not embed this video. Try another link or open it on YouTube.</small>}
  </>;
}

// Project the display plane in homogeneous coordinates so the browser's
// native video controls retain perspective and remain clickable.
const clip=new T.Matrix4(),a=new T.Vector4(),b=new T.Vector4(),d=new T.Vector4();
export function projectVideo(camera:T.Camera,rig:T.Object3D,amg:boolean,inside:boolean){
  const el=document.getElementById("dash-video");
  if(!el)return;
  if(!inside){el.style.transform="";el.style.visibility="";el.removeAttribute("data-panel");return}
  const panel=amg?"amg":"wide";
  if(el.dataset.panel!==panel)el.dataset.panel=panel;
  // Measured from the Comand and monitors_seconds mesh boundaries in rig space.
  // Size the iframe itself to the panel aspect so YouTube preserves the video ratio.
  camera.updateMatrixWorld();
  clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(rig.matrixWorld);
  if(amg){
    a.set(-.1038,.2964,-.5223,1);b.set(.1374,.2964,-.5223,1);d.set(-.1038,.1605,-.5123,1);
  }else{
    // The padded dash lip covers the upper 11 mm of this panel.
    a.set(-.118,.134,-.4586,1);b.set(.203,.134,-.4586,1);d.set(-.118,.039,-.4518,1);
  }
  for(const v of [a,b,d]){
    v.applyMatrix4(clip);
    v.x=(v.x+v.w)*innerWidth*.5;v.y=(v.w-v.y)*innerHeight*.5;
  }
  el.style.visibility=Math.min(a.w,b.w,d.w)<.03?"hidden":"";
  b.sub(a).multiplyScalar(1/(amg?640:1216));d.sub(a).multiplyScalar(1/360);
  el.style.transform="matrix3d("+[b.x,b.y,0,b.w,d.x,d.y,0,d.w,0,0,1,0,a.x,a.y,0,a.w].join(",")+")";
}
