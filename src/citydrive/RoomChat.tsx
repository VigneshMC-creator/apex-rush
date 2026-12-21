import {useEffect,useRef,useState} from "react";
import type {Friends} from "./Friends";
import {chatLimit} from "./RoomMessages";

export function RoomAudio({net}:{net:Friends}){
  const ref=useRef<HTMLAudioElement>(null),[blocked,setBlocked]=useState(false);
  const stream=net.remoteAudio;
  useEffect(()=>{
    const audio=ref.current!;
    audio.srcObject=stream??null;
    setBlocked(false);
    if(stream)void audio.play().catch(()=>setBlocked(true));
    return ()=>{audio.srcObject=null};
  },[stream]);
  return <>
    <audio ref={ref} autoPlay playsInline hidden aria-label="Friend voice audio"/>
    {blocked&&stream&&<button className="voice-resume" onClick={()=>{
      void ref.current?.play().then(()=>setBlocked(false)).catch(()=>{});
    }}>Tap to hear voice</button>}
  </>;
}
export function RoomChat({net,close}:{net:Friends;close:()=>void}){
  const [text,setText]=useState("");
  const log=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    net.markChatRead();
    if(log.current)log.current.scrollTop=log.current.scrollHeight;
  },[net,net.messages]);
  const submit=()=>{
    if(net.sendChat(text))setText("");
  };
  return <div className="race-card room-chat" aria-label="Private room chat">
    <div className="chat-title"><b>ROOM CHAT</b><button onClick={close} aria-label="Close chat">×</button></div>
    <div className="voice-controls">
      <button onClick={()=>net.voiceEnabled||net.voicePending?net.disableVoice():void net.enableVoice()} aria-label={net.voiceEnabled||net.voicePending?"Turn voice off":"Enable voice"}>
        <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          <rect x="9" y="3" width="6" height="12" rx="3"/><path d="M6 11v1a6 6 0 0 0 12 0v-1m-6 7v3m-4 0h8"/>
        </svg>
        {net.voiceEnabled?"Voice on":net.voicePending?"Cancel":"Enable voice"}
      </button>
      {net.voiceEnabled&&<button aria-pressed={net.voiceMuted} onClick={()=>net.toggleMute()}>{net.voiceMuted?"Unmute mic":"Mute mic"}</button>}
    </div>
    <small role="status" className="voice-status">{net.voiceStatus}{net.friendVoice&&net.friendMuted?" · Friend muted":""}</small>
    <div ref={log} className="chat-log" role="log" aria-label="Chat messages" aria-live="polite">
      {!net.messages.length&&<small className="chat-empty">No messages yet</small>}
      {net.messages.map(message=><div className={"chat-message"+(message.mine?" mine":"")} key={message.id}>
        <small>{message.name}</small><span>{message.text}</span>
      </div>)}
    </div>
    <form onSubmit={e=>{e.preventDefault();submit()}}>
      <input aria-label="Chat message" placeholder="Type a message" value={text} maxLength={chatLimit}
        onChange={e=>setText(e.target.value)} onKeyDown={e=>{if(e.key==="Escape"){e.preventDefault();close()}}}/>
      <button type="submit" disabled={!text.trim()} aria-label="Send message">Send</button>
    </form>
  </div>;
}
