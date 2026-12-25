import {useEffect,useState} from "react";
import {Group} from "./MenuControls";

type Entry={title:string;notes:string[];links:string[]};
const cars=/BMW|Porsche|Mercedes|Defender|Huracan|Lamborghini|Audi|Mustang|Lancer|Raptor|Challenger/i;
/** The plain credits file, one entry per paragraph, so there is only one list to keep right. */
export function readCredits(text:string):Entry[]{
  return text.replace(/\r/g,"").split(/\n\s*\n/).map(block=>{
    const lines=block.split("\n").map(l=>l.trim()).filter(Boolean),links=lines.flatMap(l=>l.match(/https?:\/\/[^\s)]+/g)??[]),words=lines.map(l=>l.replace(/\s*\(?https?:\/\/[^\s)]+\)?/g,"").trim()).filter(Boolean);
    return {title:words[0]??"",notes:words.slice(1),links:[...new Set(links)]};
  }).filter(e=>e.title);
}
const label=(url:string)=>{const u=new URL(url);return u.hostname.includes("creativecommons")?"Licence "+u.pathname.split("/").filter(Boolean).slice(1).join(" ").toUpperCase():u.pathname.includes("3d-models")?"View model":u.hostname.replace("www.","")+u.pathname.replace(/^\/a/,"")};
export function Credits(){
  const [entries,setEntries]=useState<Entry[]|null>(null),[failed,setFailed]=useState(false);
  useEffect(()=>{let on=true;fetch("./credits.txt").then(r=>{if(!r.ok)throw new Error();return r.text()}).then(t=>{if(on)setEntries(readCredits(t))}).catch(()=>{if(on)setFailed(true)});return ()=>{on=false}},[]);
  const list=(title:string,all:Entry[])=><Group title={title} wide><ul className="credits">{all.map((e,i)=><li key={i}><strong>{e.title}</strong>{e.notes.map((n,k)=><p key={k}>{n}</p>)}
    {e.links.length>0&&<p className="credit-links">{e.links.map(url=><a key={url} href={url} target="_blank" rel="noreferrer">{label(url)}</a>)}</p>}</li>)}</ul></Group>;
  return <>
    <Group title="Apex Rush" wide><p className="menu-hint">Made with React and three.js. The cars, buildings and surfaces come from the artists below. Names and badges of car makers belong to their owners, who have no part in this game and do not endorse it.</p></Group>
    {failed&&<p className="menu-hint" role="alert">The credits could not be loaded. <a href="./credits.txt" target="_blank" rel="noreferrer">Open them as a page</a></p>}
    {!entries&&!failed&&<p className="menu-hint" role="status">Loading credits…</p>}
    {entries&&list("Cars",entries.filter(e=>cars.test(e.title)))}
    {entries&&list("World and surfaces",entries.filter(e=>!cars.test(e.title)))}
  </>;
}
