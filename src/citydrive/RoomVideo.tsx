import {useEffect,useRef} from "react";
import type {Friends} from "./Friends";

function VideoTile({stream,name,local=false}:{stream?:MediaStream;name:string;local?:boolean}){
  const video=useRef<HTMLVideoElement>(null);
  useEffect(()=>{
    const element=video.current;
    if(!element)return;
    element.srcObject=stream??null;
    if(stream)void element.play().catch(()=>{});
    return ()=>{element.srcObject=null};
  },[stream]);
  return <div className="call-tile">
    <video ref={video} muted autoPlay playsInline hidden={!stream} aria-label={local?"Your camera":"Friend camera"}/>
    {!stream&&<div className="call-avatar" aria-label={name+" camera off"}>{Array.from(name)[0]?.toUpperCase()??"D"}</div>}
    <span>{name}{local?" · You":""}</span>
  </div>;
}

export function RoomVideo({net,minimize,end}:{net:Friends;minimize:()=>void;end:()=>void}){
  const friend=net.remote?.nickname??"Friend";
  return <div className="race-card video-call" aria-label="Private video call">
    <div className="call-heading"><b>PRIVATE CALL</b><button onClick={minimize} aria-label="Minimize video call">−</button></div>
    <div className="call-tiles">
      <VideoTile stream={net.remoteVideo} name={friend}/>
      <VideoTile stream={net.localVideo} name={net.nickname} local/>
    </div>
    <div className="call-buttons">
      <button type="button" aria-label={net.cameraEnabled||net.cameraPending?"Turn camera off":"Turn camera on"}
        aria-pressed={net.cameraEnabled} onClick={()=>net.cameraEnabled||net.cameraPending?net.disableCamera():void net.enableCamera()}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3"/>{!net.cameraEnabled&&<path d="m2 2 20 20" strokeWidth="2"/>}</svg>
        {net.cameraPending?"Cancel":net.cameraEnabled?"Camera off":"Camera on"}
      </button>
      <button type="button" aria-label={net.voiceEnabled?"Turn voice off":"Enable voice"} aria-pressed={net.voiceEnabled}
        onClick={()=>net.voiceEnabled||net.voicePending?net.disableVoice():void net.enableVoice()}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><rect x="9" y="3" width="6" height="12" rx="3"/><path d="M6 11v1a6 6 0 0 0 12 0v-1m-6 7v3m-4 0h8"/>{!net.voiceEnabled&&<path d="m2 2 20 20" strokeWidth="2"/>}</svg>
        {net.voiceEnabled?"Voice off":net.voicePending?"Cancel":"Voice on"}
      </button>
      {net.voiceEnabled&&<button aria-pressed={net.voiceMuted} onClick={()=>net.toggleMute()}>{net.voiceMuted?"Unmute mic":"Mute mic"}</button>}
      <button className="call-end" aria-label="End call" onClick={end}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M2 14c1-6 19-6 20 0l-3 4-5-2v-3h-4v3l-5 2z"/></svg>End
      </button>
    </div>
    <small role="status">{net.cameraStatus} · {net.voiceStatus}{net.friendMuted?" · Friend muted":""}</small>
  </div>;
}
