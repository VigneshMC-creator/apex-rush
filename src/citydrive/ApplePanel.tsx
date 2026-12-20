import {DashVideo} from "./DashVideo";
import {youtubeLink} from "./youtube";
import {useState} from "react";
import {libraryUrl} from "./apple";

const chart = "https://music.apple.com/in/playlist/top-100-india/pl.c0e98d2423e54c39b3df955c24df3cc5";

function musicLink(text:string) {
  try {
    const url = new URL(text.trim());
    if (url.protocol !== "https:" || url.hostname !== "music.apple.com" ||
      url.port || url.username || url.password ||
      !/^\/[a-z]{2}\/(album|playlist|song)\/.+\/(pl\.[\w.-]+|\d+)\/?$/i.test(url.pathname))
      return;
    const song=url.searchParams.get("i");
    return url.origin+url.pathname+(song && /^\d+$/.test(song) ? "?i="+song : "");
  } catch { return; }
}

export function ApplePanel({open,close,settings,change}:{change:(youtube:boolean)=>void;open:boolean;close:()=>void;settings:()=>void}){
  const [yt,setYT]=useState(false);
  const [video,setVideo]=useState<ReturnType<typeof youtubeLink>>();

  function select(next:boolean){
    if(next===yt)return;
    setYT(next);change(next);setError("");setText("");setStopped(false);
  }
  const [url,setUrl]=useState(chart);
  const [text,setText]=useState("");
  const [error,setError]=useState("");
  const [reload,setReload]=useState(0);
  const [stopped,setStopped]=useState(false);
  const compact=yt && !open && !!video && !stopped;
  function load(link:string) {
    if(yt){
      const next=youtubeLink(link);
      if(!next){setError("Paste a YouTube video or playlist share link.");return}
      setVideo(next);setError("");setStopped(false);setReload(n=>n+1);return;
    }
    const next=musicLink(link);
    if(!next){setError("Use a public song, album or playlist link from music.apple.com.");return}
    setUrl(next);setError("");setStopped(false);setReload(n=>n+1);
  }
  return <section aria-label="Media player" className={"apple-player"+(yt?" youtube":"")+(compact?" compact":"")} hidden={!open&&!compact}>
    <div className="apple-head">
      <button aria-pressed={!yt} onClick={()=>select(false)}>♫ Apple Music</button>
      <button aria-pressed={yt} onClick={()=>select(true)}>▶ YouTube</button>
      <button aria-label="Minimize player" onClick={close}>Minimize</button>
    </div>
    {yt && !video && <small>Paste a YouTube link below, then press Load and play the video.</small>}
    {yt && video && !stopped && <DashVideo key={reload} src={video.src}/>}
    {!yt && !stopped && <iframe key={reload} title="Apple Music playback"
      src={url.replace("https://music.apple.com/","https://embed.music.apple.com/")}
      allow="autoplay; encrypted-media; fullscreen; clipboard-write"
      referrerPolicy="strict-origin-when-cross-origin" />}
    {compact && <button onClick={()=>setStopped(true)}>Stop YouTube</button>}
    <form onSubmit={e=>{e.preventDefault();load(text)}}>
      <input aria-label={yt?"YouTube link":"Apple Music link"} type="url" required value={text} placeholder={yt?"Paste a YouTube link":"Paste an Apple Music share link"}
        onChange={e=>setText(e.target.value)} onKeyDown={e=>{if(e.key==="Escape")close()}}/>
      <button type="submit">Load</button>
    </form>
    {error && <small role="alert">{error}</small>}
    <div className="apple-links">
      {yt?<><a href="https://www.youtube.com/" target="_blank" rel="noopener noreferrer">Find on YouTube ↗</a>
        {video&&<a href={video.href} target="_blank" rel="noopener noreferrer">Open video ↗</a>}</>:<>
      <a href={libraryUrl} target="_blank" rel="noopener noreferrer">My library ↗</a>
      <a href={url} target="_blank" rel="noopener noreferrer">Open in Apple Music ↗</a></>}
    </div>
    {yt?<small>Press play on the dashboard. Minimize to drive. If embedding is disabled, open the video on YouTube.</small>:<small>Press play in the player. Sign in with an Apple Music subscription for full songs. Minimize to keep driving.</small>}
    <div className="apple-links">
      <button onClick={settings}>Local music & radio</button>
      <button disabled={yt&&!video} onClick={()=>load(yt?video!.href:url)}>{stopped?"Load player":"Retry"}</button>
      <button onClick={()=>{setStopped(true);close()}}>Stop</button>
    </div>
  </section>
}
