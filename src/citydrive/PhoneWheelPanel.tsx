import {useEffect,useMemo,useState} from "react";
import {wheelLink,type PhoneWheel} from "./PhoneWheel";
import {qrMatrix} from "./Qr";
import {Slider} from "./MenuControls";

/** Pairing, inside the settings on the computer. */
export function PhoneWheelPanel({wheel}:{wheel:PhoneWheel}){
  const [,redraw]=useState(0),[turn,setTurn]=useState(0),[gain,setGain]=useState(()=>Math.round(wheel.gain*100));
  useEffect(()=>{wheel.onChange=()=>redraw(n=>n+1);redraw(n=>n+1);const timer=setInterval(()=>setTurn(wheel.read()?.turn??0),60);return ()=>{wheel.onChange=undefined;clearInterval(timer)}},[wheel]);
  const link=wheel.code?wheelLink(wheel.code):"",path=useMemo(()=>{
    if(!link)return {d:"",size:0};const m=qrMatrix(link);
    return {size:m.length,d:m.map((row,y)=>row.map((on,x)=>on?`M${x+4} ${y+4}h1v1h-1z`:"").join("")).join("")};
  },[link]);
  const strength=<Slider label="Phone steering sensitivity" value={gain} min={40} max={300} step={10} onChange={v=>{setGain(v);wheel.setGain(v)}} note="Higher turns the car further for the same turn of the phone. The slider on the phone itself goes from a full turn down to 5 degrees each way."/>;
  if(wheel.status==="off"||wheel.status==="error")return <>
    <p className="menu-hint">Fix your phone to any steering wheel and it steers this game. Your keyboard, pedals or the phone's own buttons work the gas and brake.</p>
    <button className="action" onClick={()=>void wheel.open()}>Connect a phone</button>
    {strength}
    {wheel.message&&<p className="menu-hint" role="alert">{wheel.message}</p>}</>;
  if(wheel.status==="connected")return <>
    <p className="menu-hint" role="status">Phone connected. Turn the wheel to check it.{wheel.route==="relay"&&" It is using the internet relay. For the quickest steering, put the phone and this computer on the same Wi-Fi."}</p>
    <div className="wheel-meter" aria-hidden="true"><i style={{left:50-turn*50+"%"}}/></div>
    {strength}
    <button className="action" onClick={()=>wheel.close()}>Disconnect phone</button></>;
  return <div className="wheel-pair">
    <svg viewBox={`0 0 ${path.size+8} ${path.size+8}`} role="img" aria-label="Pairing code to scan" shapeRendering="crispEdges"><path fill="#fff" d={`M0 0h${path.size+8}v${path.size+8}H0z`}/><path fill="#000" d={path.d}/></svg>
    <div><p>{wheel.status==="opening"?"Getting ready…":"Scan this with your phone's camera, then tap Connect."}</p>
      <p className="menu-hint">Or open <b>{link.replace(/^https:\/\//,"").replace(/#.*/,"")}#wheel</b> on the phone and type</p><output>{wheel.code}</output>
      {wheel.message&&<p className="menu-hint" role="status">{wheel.message}</p>}
      <button className="action" onClick={()=>wheel.close()}>Cancel</button></div>
  </div>;
}
