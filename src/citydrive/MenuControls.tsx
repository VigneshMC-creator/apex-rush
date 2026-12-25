import {useId,type ReactNode} from "react";

export function Segment<V extends string>({label,value,options,onChange,disabled}:{label:string;value:V;options:readonly (readonly [V,string])[];onChange:(v:V)=>void;disabled?:boolean}){
  const name=useId();
  return <fieldset className="segment" disabled={disabled}><legend>{label}</legend>
    <div role="radiogroup" aria-label={label}>{options.map(([id,text])=><label key={id} data-on={id===value||undefined}>
      <input type="radio" name={name} value={id} checked={id===value} onChange={()=>onChange(id)}/>{text}</label>)}</div>
  </fieldset>;
}
export function Slider({label,value,min,max,step=1,format,onChange,note}:{label:string;value:number;min:number;max:number;step?:number;format?:(v:number)=>string;onChange:(v:number)=>void;note?:string}){
  const id=useId();
  return <div className="slider"><label htmlFor={id}>{label}<output>{format?format(value):value+"%"}</output></label>
    <input id={id} aria-label={label} type="range" min={min} max={max} step={step} value={value} style={{"--fill":(value-min)/(max-min)*100+"%"} as React.CSSProperties} onChange={e=>onChange(e.currentTarget.valueAsNumber)}/>
    {note&&<small>{note}</small>}</div>;
}
export function Toggle({label,on,onChange,hint}:{label:string;on:boolean;onChange:()=>void;hint?:string}){
  return <button type="button" className="toggle" role="switch" aria-checked={on} onClick={onChange}><span>{label}{hint&&<kbd>{hint}</kbd>}</span><i/></button>;
}
export function Group({title,children,wide}:{title:string;children:ReactNode;wide?:boolean}){
  return <section className={"menu-group"+(wide?" wide":"")}><h3>{title}</h3>{children}</section>;
}
export const menuTabs=[
  ["map","Map","M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15"],
  ["car","Car","M3 14l2-6h14l2 6v5h-3v-2H6v2H3zM6 14h.1M18 14h.1"],
  ["world","World","M12 7a5 5 0 100 10 5 5 0 000-10zM12 1v3M12 20v3M1 12h3M20 12h3M4 4l2 2M18 18l2 2M20 4l-2 2M6 18l-2 2"],
  ["graphics","Graphics","M3 4h18v12H3zM8 21h8M12 16v5"],
  ["controls","Controls","M12 3a9 9 0 100 18 9 9 0 000-18zM12 10a2 2 0 100 4 2 2 0 000-4zM3.5 10l6.6 1.5M20.500 10l-6.600 1.500M12 14v7"],
  ["sound","Sound","M4 9v6h4l5 5V4L8 9zM16.500 8.500a5 5 0 010 7M19.500 5.500a9 9 0 010 13"],
  ["cabin","Cabin","M7 3h6l1 9h4v4h-9zM9 16v5M17 16v5"],
  ["credits","Credits","M12 3l2.600 5.600 6.100.700-4.500 4.200 1.200 6L12 16.500 6.600 19.500l1.200-6L3.300 9.300l6.100-.700z"],
] as const;
export type MenuTab=(typeof menuTabs)[number][0];
export const paints=[
  ["#080a10","Gloss black"],["#34383e","Graphite metallic"],["#b4bec9","Silver"],["#e8e9e5","Pearl white"],
  ["#ffffff","Alpine white"],["#cfcabd","Chalk"],["#6b7075","Nardo grey"],["#1b2a3a","Midnight blue"],
  ["#134da4","Metallic blue"],["#1263ea","Cobalt blue"],["#0fa3c4","Miami blue"],["#0b5a5e","Deep teal"],
  ["#0e3b26","Racing green"],["#2f8f1d","Hell green"],["#8cc21a","Acid lime"],["#f2b400","Speed yellow"],
  ["#e8590c","Lava orange"],["#d0101c","Guards red"],["#a41228","Ruby red"],["#4a0d18","Burgundy"],
  ["#4b1f7a","Ultra violet"],["#d97aa0","Rose metallic"],["#8a5a2b","Copper bronze"],["#b69a63","Champagne gold"],["#5a5a42","Army olive"],
] as const;
export const keyHelp=[
  ["W A S D","Drive and steer"],["Space","Handbrake"],["Shift","Nitro"],["B","Start / stop engine"],["C","Change camera"],["R","Back to road"],["T","Automatic / manual"],[". / ,","Gear up / down"],
  ["L","Headlights"],["Q / E","Indicators"],["J","Wipers"],["H","Horn"],["M","Music"],["Esc","Menu"],
] as const;
