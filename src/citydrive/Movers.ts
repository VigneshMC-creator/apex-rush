import * as T from "three";

/** Cars that move by themselves. The picture is gathered over several frames, and what
 * stands still is found again from the camera's movement alone. These have to say how
 * far they have come since the last picture, or they would blend with the road behind. */
export const mostMovers=12;
type Mover={x:number;y:number;z:number;yaw:number;half:number;away:number;dx:number;dy:number;dz:number};
const last=new Map<number,{x:number;y:number;z:number;seen:number}>(),list:Mover[]=[];let beat=0;
/** Where each one is and which way it points, then how far it moved and how long it is. */
export const movers={count:{value:0},at:{value:Array.from({length:mostMovers},()=>new T.Vector4())},way:{value:Array.from({length:mostMovers},()=>new T.Vector4())},
  /** The part of the last picture each one covered, and from how far away on. */
  box:{value:Array.from({length:mostMovers},()=>new T.Vector4())},from:{value:new Float32Array(mostMovers)}};
const corner=new T.Vector4();
export function addMover(key:number,x:number,y:number,z:number,yaw:number,half:number,away:number){
  const was=last.get(key);let dx=0,dy=0,dz=0;
  // Not drawn a moment ago, or set down somewhere new: nothing to follow.
  if(was&&was.seen===beat-1&&Math.abs(x-was.x)+Math.abs(z-was.z)<8){dx=x-was.x;dy=y-was.y;dz=z-was.z}
  if(was){was.x=x;was.y=y;was.z=z;was.seen=beat}else last.set(key,{x,y,z,seen:beat});
  if(away<110)list.push({x,y,z,yaw,half,away,dx,dy,dz});
}
/** Hands the nearest ones to the picture, seen through the lens of the last one, and starts counting anew. */
export function settleMovers(lens:T.Matrix4){
  if(list.length>mostMovers){list.sort((a,b)=>a.away-b.away);list.length=mostMovers}
  list.forEach((m,i)=>{movers.at.value[i].set(m.x,m.y,m.z,m.yaw);movers.way.value[i].set(m.dx,m.dy,m.dz,m.half);
    let x0=2,y0=2,x1=-1,y1=-1,near=1e9;const s=Math.sin(m.yaw),c=Math.cos(m.yaw);
    for(const a of [-1,1])for(const b of [-1,1])for(const h of [0,m.half>3.4?3.7:2.15]){
      corner.set(m.x-m.dx+s*m.half*a+c*1.1*b,m.y-m.dy+h,m.z-m.dz+c*m.half*a-s*1.1*b,1).applyMatrix4(lens);if(corner.w<.1){near=1e9;x0=y0=0;x1=y1=1;continue}
      const u=corner.x/corner.w*.5+.5,v=corner.y/corner.w*.5+.5;x0=Math.min(x0,u);x1=Math.max(x1,u);y0=Math.min(y0,v);y1=Math.max(y1,v);near=Math.min(near,corner.w);
    }
    movers.box.value[i].set(x0,y0,x1,y1);movers.from.value[i]=near;
  });
  movers.count.value=list.length;list.length=0;beat++;
  if(beat%600===0)for(const [key,v] of last)if(v.seen<beat-600)last.delete(key);
}
