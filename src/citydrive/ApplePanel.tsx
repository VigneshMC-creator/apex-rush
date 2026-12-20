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

export function ApplePanel({open,close,settings}:{open:boolean;close:()=>void;settings:()=>void}){
  const [url,setUrl]=useState(chart);
  const [text,setText]=useState("");
  const [error,setError]=useState("");
  const [reload,setReload]=useState(0);
  const [stopped,setStopped]=useState(false);
  function load(link:string) {
    const next=musicLink(link);
    if(!next){setError("Use a public song, album or playlist link from music.apple.com.");return}
    setUrl(next);setError("");setStopped(false);setReload(n=>n+1);
  }
  return <section aria-label="Apple Music player" className="apple-player" hidden={!open}>
    <div className="apple-head">
      <strong>♫ Apple Music</strong>
      <button aria-label="Minimize player" onClick={close}>Minimize</button>
    </div>
    {!stopped && <iframe key={reload} title="Apple Music playback"
      src={url.replace("https://music.apple.com/","https://embed.music.apple.com/")}
      allow="autoplay; encrypted-media; fullscreen; clipboard-write"
      referrerPolicy="strict-origin-when-cross-origin" />}
    {stopped && <button onClick={()=>load(url)}>Load player</button>}
    <form onSubmit={e=>{e.preventDefault();load(text)}}>
      <input aria-label="Apple Music link" type="url" value={text} placeholder="Paste an Apple Music share link"
        onChange={e=>setText(e.target.value)} onKeyDown={e=>{if(e.key==="Escape")close()}}/>
      <button type="submit">Load</button>
    </form>
    {error && <small role="alert">{error}</small>}
    <div className="apple-links">
      <a href={libraryUrl} target="_blank" rel="noopener noreferrer">My library ↗</a>
      <a href={url} target="_blank" rel="noopener noreferrer">Open in Apple Music ↗</a>
    </div>
    <small>Press play in the player. Sign in with an Apple Music subscription for full songs. Minimize to keep driving.</small>
    <div className="apple-links">
      <button onClick={settings}>Local music & radio</button>
      <button onClick={()=>load(url)}>Retry</button>
      <button onClick={()=>{setStopped(true);close()}}>Stop</button>
    </div>
  </section>
}
