export const chatLimit=280;
export const reactionGifs=[
  {id:"race",label:"Let's race"},
  {id:"drift",label:"Nice drift"},
  {id:"win",label:"Apex win"},
  {id:"wait",label:"Wait up"},
  {id:"oops",label:"Oops"},
  {id:"go",label:"Let's go"}
] as const;

export type RoomMessage={id:string;name:string;text:string;mine:boolean;gif?:string};
export function sanitizeChat(value:unknown){
  if(typeof value!=="string")return "";
  // Keep joiners used by compound emoji, while removing invisible controls.
  return Array.from(value.replace(/[\p{Cc}\p{Cf}]/gu,c=>c==="\u200d"||c==="\u200c"?c:" ").trim()).slice(0,chatLimit).join("").trim();
}
export function sanitizeGif(value:unknown){
  if(typeof value!=="string"||value.length>2048)return "";
  const gif=value.trim();
  if(reactionGifs.some(reaction=>gif===reaction.id))return gif;
  try{
    const url=new URL(gif);
    if(url.protocol==="https:"&&!url.username&&!url.password&&/\.gif$/i.test(url.pathname))return url.href;
  }catch{}
  return "";
}
export function gifSource(gif:string){
  return reactionGifs.some(reaction=>reaction.id===gif)?"./chat-gifs/"+gif+".gif":gif;
}
export function gifLabel(gif:string){
  return reactionGifs.find(reaction=>reaction.id===gif)?.label??"Animated GIF";
}
