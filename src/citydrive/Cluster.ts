export type ClusterStyle="sport"|"twin";
export type Readout={speed:number;rpm:number;top:number;gear:string;lights:boolean;left:boolean;right:boolean;fuel:number};
const turn=Math.PI*2;
/** One round dial with ticks, numbers and a needle. */
function dial(x:CanvasRenderingContext2D,cx:number,cy:number,r:number,value:number,most:number,step:number,label:(v:number)=>string,red:number|null,hot:string,name:string){
  const from=turn*.375,span=turn*.75,at=(v:number)=>from+span*Math.min(1,v/most);
  const face=x.createRadialGradient(cx,cy,r*.1,cx,cy,r);face.addColorStop(0,"#14181d");face.addColorStop(1,"#05070a");
  x.fillStyle=face;x.beginPath();x.arc(cx,cy,r,0,turn);x.fill();x.lineWidth=r*.045;x.strokeStyle="#7c858d";x.stroke();
  if(red!==null){x.strokeStyle="#d3202c";x.lineWidth=r*.07;x.beginPath();x.arc(cx,cy,r*.88,at(red),at(most));x.stroke()}
  x.textAlign="center";x.textBaseline="middle";x.font=`600 ${r*.17}px Arial, sans-serif`;
  for(let v=0;v<=most+.001;v+=step/2){
    const a=at(v),major=Math.abs(v/step-Math.round(v/step))<.01,c=Math.cos(a),s=Math.sin(a);
    x.strokeStyle=red!==null&&v>=red?"#ff4a4a":"#eef3f6";x.lineWidth=r*(major?.03:.014);x.beginPath();x.moveTo(cx+c*r*.92,cy+s*r*.92);x.lineTo(cx+c*r*(major?.78:.84),cy+s*r*(major?.78:.84));x.stroke();
    if(major){x.fillStyle=red!==null&&v>=red?"#ff6a60":"#eef3f6";x.fillText(label(v),cx+c*r*.61,cy+s*r*.61)}
  }
  x.fillStyle="#8d979f";x.font=`600 ${r*.12}px Arial, sans-serif`;x.fillText(name,cx,cy+r*.36);
  const a=at(value);x.strokeStyle=hot;x.lineCap="round";x.lineWidth=r*.045;x.beginPath();x.moveTo(cx-Math.cos(a)*r*.14,cy-Math.sin(a)*r*.14);x.lineTo(cx+Math.cos(a)*r*.82,cy+Math.sin(a)*r*.82);x.stroke();
  x.fillStyle="#1b2026";x.beginPath();x.arc(cx,cy,r*.11,0,turn);x.fill();x.lineCap="butt";
}
/** Live instruments, drawn to suit the car they sit in. */
export function drawCluster(x:CanvasRenderingContext2D,style:ClusterStyle,r:Readout){
  const w=x.canvas.width,h=x.canvas.height,tops=Math.ceil(r.top/1000+.4)*1000;
  x.fillStyle="#020304";x.fillRect(0,0,w,h);
  if(style==="twin"){
    const q=h*.47;
    dial(x,h*.52,h*.5,q,r.rpm/1000,tops/1000,1,v=>String(v),r.top/1000,"#ff5a2e","RPM x1000");
    dial(x,w-h*.52,h*.5,q,r.speed,280,40,v=>String(v),null,"#ff5a2e","km/h");
  }else{
    // One big rev counter with the speed inside, as in the real car.
    const cx=w/2,cy=h*.52,q=h*.47;dial(x,cx,cy,q,r.rpm/1000,tops/1000,1,v=>String(v),r.top/1000,"#ffb020","");
    x.fillStyle="#06090c";x.beginPath();x.arc(cx,cy,q*.44,0,turn);x.fill();x.strokeStyle="#59626a";x.lineWidth=2;x.stroke();
    x.fillStyle="#fff";x.font=`700 ${q*.42}px Arial, sans-serif`;x.textAlign="center";x.fillText(String(Math.round(r.speed)),cx,cy-q*.04);x.font=`600 ${q*.13}px Arial, sans-serif`;x.fillStyle="#9aa6af";x.fillText("km/h",cx,cy+q*.24);
  }
  x.textAlign="center";x.textBaseline="middle";
  const mid=style==="twin"?w/2:w*.13;
  x.fillStyle="#fff";x.font=`800 ${h*.30}px Arial, sans-serif`;x.fillText(r.gear,mid,h*.42);
  if(style==="twin"){x.font=`700 ${h*.15}px Arial, sans-serif`;x.fillText(Math.round(r.speed)+" km/h",mid,h*.68)}
  const bar=style==="twin"?mid:w*.87;x.fillStyle="#2a3138";x.fillRect(bar-w*.055,h*.84,w*.11,h*.035);x.fillStyle=r.fuel<.12?"#ff5145":"#58d8a0";x.fillRect(bar-w*.055,h*.84,w*.11*Math.max(0,Math.min(1,r.fuel)),h*.035);
  if(style!=="twin"){x.fillStyle="#9aa6af";x.font=`600 ${h*.09}px Arial, sans-serif`;x.fillText("FUEL",bar,h*.74);x.fillText("GEAR",mid,h*.68)}
  for(const [on,side] of [[r.left,-1],[r.right,1]] as const)if(on){const ax=w/2+side*(style==="twin"?w*.085:w*.24),ay=h*.14,s=h*.07;x.fillStyle="#37f07a";x.beginPath();x.moveTo(ax+side*s,ay);x.lineTo(ax-side*s*.2,ay-s*.8);x.lineTo(ax-side*s*.2,ay+s*.8);x.fill()}
  if(r.lights){x.fillStyle="#43c6ff";x.font=`700 ${h*.08}px Arial, sans-serif`;x.fillText("LIGHTS",style==="twin"?w/2:w*.87,h*(style==="twin"?.16:.40))}
}
