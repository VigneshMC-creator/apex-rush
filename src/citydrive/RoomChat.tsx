import {useEffect,useRef,useState} from "react";
import type {Friends} from "./Friends";
import {chatLimit,gifLabel,gifSource,reactionGifs,sanitizeGif,type RoomMessage} from "./RoomMessages";

export function RoomAudio({net,volume}:{net:Friends;volume:number}){
  const ref=useRef<HTMLAudioElement>(null),[blocked,setBlocked]=useState(false);
  const stream=net.remoteAudio;
  useEffect(()=>{if(ref.current)ref.current.volume=volume},[volume]);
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
const emojiGroups={
  Faces:["😀","😃","😂","🤣","😊","😍","😎","🤩","😏","😅","🥹","😭","😱","😤","😡","🤯","🤔","😴","🙃","😬","🤫","👀","💀","🤓"],
  Gestures:["👍","👎","👏","🙌","✌️","🤝","🤙","👌","✊","👊","🙏","💪","🫡","💯","❤️","💙","💚","💜","🔥","✨","🎉","🫶","🤟","🤘"],
  Racing:["🏎️","🚗","🚙","🚓","🏁","🚦","🏆","🥇","🥈","🥉","🛞","⛽","🔧","💨","⚡","🚀","🛣️","🗺️","🏔️","🌄","🌙","☀️","❄️","🌪️"],
} as const;
type EmojiGroup=keyof typeof emojiGroups;
type Picker="emoji"|"gif"|null;

export function RoomNotification({message,unread,open}:{message:RoomMessage;unread:number;open:()=>void}){
  const [visible,setVisible]=useState(true);
  useEffect(()=>{
    setVisible(true);
    const timer=window.setTimeout(()=>setVisible(false),8000);
    return ()=>clearTimeout(timer);
  },[message.id]);
  if(!visible)return null;
  return <button type="button" className="room-notification" onClick={open} aria-label="Open unread chat">
    <span className="notification-symbol" aria-hidden="true">✉</span>
    <span className="notification-copy" aria-live="polite">
      <strong>{message.name}</strong>
      <span>{message.gif?gifLabel(message.gif):message.text}</span>
    </span>
    <span className="notification-count">{unread>99?"99+":unread}</span>
  </button>;
}

function MessageGif({message}:{message:RoomMessage}){
  const [failed,setFailed]=useState(false);
  if(failed)return <span>GIF unavailable · {message.text}</span>;
  return <img className="chat-gif" src={gifSource(message.gif!)} alt={gifLabel(message.gif!)+(message.gif?.startsWith("https:")?"":" GIF")}
    loading="lazy" referrerPolicy="no-referrer" onError={()=>setFailed(true)}/>;
}

export function RoomChat({net,close,openVideo}:{net:Friends;close:()=>void;openVideo:()=>void}){
  const [text,setText]=useState(""),[picker,setPicker]=useState<Picker>(null);
  const [category,setCategory]=useState<EmojiGroup>("Faces"),[gifUrl,setGifUrl]=useState(""),[gifError,setGifError]=useState("");
  const input=useRef<HTMLInputElement>(null),log=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    net.markChatRead();
    if(log.current)log.current.scrollTop=log.current.scrollHeight;
  },[net,net.messages]);
  const submit=()=>{
    if(net.sendChat(text)){setText("");setPicker(null)}
  };
  const addEmoji=(emoji:string)=>{
    const field=input.current;
    const start=field?.selectionStart??text.length,end=field?.selectionEnd??start;
    const next=text.slice(0,start)+emoji+text.slice(end);
    if(Array.from(next).length>chatLimit)return;
    setText(next);
    requestAnimationFrame(()=>field?.setSelectionRange(start+emoji.length,start+emoji.length));
  };
  const sendGif=(value:string)=>{
    if(!sanitizeGif(value)){
      setGifError("Paste a direct HTTPS link ending in .gif.");
      return;
    }
    if(net.sendGif(value)){setPicker(null);setGifUrl("");setGifError("")}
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
      <button type="button" onClick={openVideo} aria-label="Video call">▣ {net.friendCamera?"Join video":"Video call"}</button>
      {net.voiceEnabled&&<button aria-pressed={net.voiceMuted} onClick={()=>net.toggleMute()}>{net.voiceMuted?"Unmute mic":"Mute mic"}</button>}
    </div>
    <small role="status" className="voice-status">{net.voiceStatus}{net.friendVoice&&net.friendMuted?" · Friend muted":""}</small>
    <div ref={log} className="chat-log" role="log" aria-label="Chat messages" aria-live="polite">
      {!net.messages.length&&<small className="chat-empty">No messages yet</small>}
      {net.messages.map(message=><div className={"chat-message"+(message.mine?" mine":"")} key={message.id}>
        <small>{message.name}</small>{message.gif?<MessageGif message={message}/>:<span>{message.text}</span>}
      </div>)}
    </div>
    <form className="chat-compose" onSubmit={e=>{e.preventDefault();submit()}}>
      <input ref={input} aria-label="Chat message" placeholder="Type a message" value={text}
        onChange={e=>setText(Array.from(e.target.value).slice(0,chatLimit).join(""))}
        onKeyDown={e=>{if(e.key==="Escape"){e.preventDefault();picker?setPicker(null):close()}}}/>
      <button type="submit" disabled={!text.trim()} aria-label="Send message">Send</button>
    </form>
    <div className="chat-tools">
      <button type="button" aria-label="Emoji keyboard" aria-expanded={picker==="emoji"} onClick={()=>setPicker(p=>p==="emoji"?null:"emoji")}>☺ <span>Emoji</span></button>
      <button type="button" aria-label="GIF picker" aria-expanded={picker==="gif"} onClick={()=>setPicker(p=>p==="gif"?null:"gif")}><strong>GIF</strong> <span>Reactions</span></button>
    </div>
    {picker==="emoji"&&<section className="chat-picker" aria-label="Emoji keyboard">
      <div className="emoji-categories">{(Object.keys(emojiGroups) as EmojiGroup[]).map(group=><button type="button" key={group}
        aria-pressed={category===group} onClick={()=>setCategory(group)}>{group}</button>)}</div>
      <div className="emoji-grid">{emojiGroups[category].map(emoji=><button type="button" key={emoji} onClick={()=>addEmoji(emoji)}>{emoji}</button>)}</div>
    </section>}
    {picker==="gif"&&<section className="chat-picker" aria-label="GIF picker">
      <div className="gif-grid">{reactionGifs.map(reaction=><button type="button" key={reaction.id} aria-label={"Send "+reaction.label+" GIF"} onClick={()=>sendGif(reaction.id)}>
        <img src={gifSource(reaction.id)} alt={reaction.label}/>
      </button>)}</div>
      <form className="gif-link" onSubmit={e=>{e.preventDefault();sendGif(gifUrl)}}>
        <input aria-label="GIF URL" placeholder="Paste HTTPS .gif link" type="url" value={gifUrl} maxLength={2048} onChange={e=>{setGifUrl(e.target.value);setGifError("")}}/>
        <button type="submit" disabled={!gifUrl.trim()}>Send GIF</button>
      </form>
      {gifError&&<small role="alert" className="gif-error">{gifError}</small>}
    </section>}
  </div>;
}