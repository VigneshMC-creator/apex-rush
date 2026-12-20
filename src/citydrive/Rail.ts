import * as T from "three";

// Brushed zinc and bolted splice plates. A shared texture avoids per-post meshes.
export function galvanizedSteel() {
  const canvas=document.createElement("canvas");
  canvas.width=1024;canvas.height=128;
  const ctx=canvas.getContext("2d")!;
  const band=ctx.createLinearGradient(0,0,0,128);
  ["#8a8f93","#eef2f4","#bfc5ca","#7b8289","#c6c9cd","#edf2f5","#959ba1","#797e82","#bcc7cb"].forEach((c,i)=>band.addColorStop(i/8,c));
  ctx.fillStyle=band;ctx.fillRect(0,0,1024,128);
  let seed=73;
  const random=()=> (seed=seed*16807%2147483647)/2147483647;
  for(let i=0;i<6200;i++){
    ctx.fillStyle=i%2?"#fff1":"#1018200f";
    ctx.fillRect(random()*1024,random()*128,random()*74+1,1);
  }
  for(const x of [3,80]){
    ctx.fillStyle="#303742aa";ctx.fillRect(x,0,3,128);
    ctx.fillStyle="#f6ffffaa";ctx.fillRect(x+3,0,2,128);
  }
  for(const x of [21,62,512])for(const y of [24,65,104]){
    const bolt=ctx.createRadialGradient(x-2,y-3,0,x,y,8);
    bolt.addColorStop(0,"white");bolt.addColorStop(.64,"#a3acb1");bolt.addColorStop(1,"#424852");
    ctx.fillStyle=bolt;ctx.beginPath();ctx.arc(x,y,7,0,Math.PI*2);ctx.fill();
  }
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=8;
  return texture;
}

export function railSection(){
  // Local +Z runs along the road. Keep both raised ribs visible at grazing angles.
  const points:number[]=[],uv:number[]=[];
  const profile=[0,.042,.042,0,0,.042,.042,0];
  for(let j=0;j<profile.length-1;j++){
    for(const k of [0,1,2,2,1,3]){
      const row=j+(k>>1), v=row/(profile.length-1);
      points.push(profile[row],(v-.5)*.34,(k%2)-.5);
      uv.push(k%2,v);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.Float32BufferAttribute(points,3));
  g.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
  g.computeVertexNormals();
  return g;
}
