import {use} from "react";
import {lightness} from "./BootGuard";
import * as T from "three";

const base=()=>import.meta.env.BASE_URL;
const paths={
  foliage:"scans/foliage",grass:"scans/grass","forest-floor":"scans/forest-floor",rock:"scans/rock",lawn:"surfaces/grass-color",
  "facade-0":"scans/facade-0","facade-0-relief":"scans/facade-0-relief","facade-1":"scans/facade-1","facade-1-relief":"scans/facade-1-relief",
  "facade-2":"scans/facade-2","facade-2-relief":"scans/facade-2-relief","facade-3":"scans/facade-3","facade-3-relief":"scans/facade-3-relief",
  roof:"scans/roof","roof-normal":"scans/roof-normal",concrete:"surfaces/concrete-color","concrete-normal":"surfaces/concrete-normal",
} as const;
export type Scan=keyof typeof paths;
export type Scans<N extends Scan=Scan>=Record<N,T.Texture>;

/** Half the width and height is a quarter of the memory, and a phone's screen shows no more than that. */
function smaller(t:T.Texture,by:number){
  const image=t.image as HTMLImageElement,c=document.createElement("canvas");c.width=Math.max(4,image.width/by|0);c.height=Math.max(4,image.height/by|0);
  const x=c.getContext("2d")!;x.imageSmoothingQuality="high";x.drawImage(image,0,0,c.width,c.height);t.dispose();const small=new T.CanvasTexture(c);small.flipY=t.flipY;return small;
}
const loaded=new Map<Scan,Promise<T.Texture>>();
const loader=new T.TextureLoader();
function load(name:Scan){
  let file=loaded.get(name);
  if(!file){
    file=loader.loadAsync(base()+paths[name]+".webp").then(full=>{
      const t=lightness()?smaller(full,lightness()>1?4:2):full;
      t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;
      t.colorSpace=/relief|normal/.test(name)?T.NoColorSpace:T.SRGBColorSpace;
      return t;
    });
    file.catch(()=>loaded.delete(name));loaded.set(name,file);
  }
  return file;
}
const groups=new Map<string,Promise<Scans>>();
/** Photo scans, shared by every region and kept for the whole visit, so moving
 * on to the next region never waits for them again. */
export function useScans<const N extends Scan>(names:readonly N[]):Scans<N>{
  const key=names.join();let group=groups.get(key);
  if(!group){
    group=Promise.all(names.map(load)).then(list=>{
      const value=Object.fromEntries(names.map((n,i)=>[n,list[i]])) as Scans;
      // React reads these fields, and then a loaded group never suspends.
      Object.assign(group!,{status:"fulfilled",value});return value;
    });
    group.catch(()=>groups.delete(key));groups.set(key,group);
  }
  return use(group) as Scans<N>;
}
export const natureScans=["foliage","grass","forest-floor","rock","lawn"] as const;
export const townScans=["facade-0","facade-0-relief","facade-1","facade-1-relief","facade-2","facade-2-relief","facade-3","facade-3-relief"] as const;
