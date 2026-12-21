export type SoundSettings={master:number;engine:number;effects:number;music:number;voice:number;background:boolean};
const key="apex.sound.v1";
export const defaultSound:SoundSettings={master:80,engine:85,effects:80,music:30,voice:90,background:true};
export function restoreSound():SoundSettings{
  const settings={...defaultSound};
  try{
    const stored=JSON.parse(localStorage.getItem(key)??"{}");
    for(const name of ["master","engine","effects","music","voice"] as const){
      const value=stored[name];
      if(typeof value==="number"&&Number.isFinite(value))settings[name]=Math.round(Math.max(0,Math.min(100,value)));
    }
    if(typeof stored.background==="boolean")settings.background=stored.background;
  }catch{}
  return settings;
}
export function saveSound(settings:SoundSettings){
  try{localStorage.setItem(key,JSON.stringify(settings))}catch{}
}
export function channelVolume(settings:SoundSettings,channel:"engine"|"effects"|"music"|"voice"){
  return settings.master*settings[channel]/10000;
}
