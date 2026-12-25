import {openRoads} from "./OpenWorldMap";
export type ClusterStyle="sport"|"twin"|"digital";
export type CentreStyle="bmw"|"star";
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
  if(style==="digital"){digital(x,w,h,r,tops);return}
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

const face="'Segoe UI', Arial, sans-serif";
/** The two-sided digital panel of a modern BMW M: speed on the left, revs on the right. */
function digital(x:CanvasRenderingContext2D,w:number,h:number,r:Readout,tops:number){
  const back=x.createLinearGradient(0,0,0,h);back.addColorStop(0,"#07090c");back.addColorStop(1,"#020304");x.fillStyle=back;x.fillRect(0,0,w,h);
  x.textAlign="center";x.textBaseline="middle";
  // Each side is a slanted band with its scale on the outer edge.
  const band=(side:number,value:number,most:number,red:number,step:number,label:(v:number)=>string,hot:string)=>{
    const X=(t:number)=>w/2+side*w*(.455-.075*Math.abs(t*2-1.05)**1.6),Y=(t:number)=>h*(.90-.80*t),at=Math.min(1,value/most);
    x.lineCap="butt";x.lineWidth=w*.020;x.strokeStyle="#1a1f25";x.beginPath();for(let i=0;i<=40;i++){const t=i/40;i?x.lineTo(X(t),Y(t)):x.moveTo(X(t),Y(t))}x.stroke();
    const lit=x.createLinearGradient(0,Y(0),0,Y(1));lit.addColorStop(0,"#2b5f9e");lit.addColorStop(.6,hot);lit.addColorStop(1,"#ff2a2a");x.strokeStyle=lit;x.beginPath();for(let i=0;i<=40;i++){const t=at*i/40;i?x.lineTo(X(t),Y(t)):x.moveTo(X(t),Y(t))}x.stroke();
    if(red<1){x.strokeStyle="#c01822";x.lineWidth=w*.007;x.beginPath();for(let i=0;i<=16;i++){const t=red+(1-red)*i/16,q=X(t)-side*w*.016;i?x.lineTo(q,Y(t)):x.moveTo(q,Y(t))}x.stroke()}
    x.strokeStyle="#fff";x.lineWidth=h*.014;x.beginPath();x.moveTo(X(at)+side*w*.014,Y(at));x.lineTo(X(at)-side*w*.030,Y(at));x.stroke();
    x.font=`600 ${h*.062}px ${face}`;for(let v=0;v<=most+.01;v+=step){const t=v/most;x.fillStyle=t>=red?"#ff6b62":"#c9d2da";x.fillText(label(v),X(t)-side*w*.043,Y(t))}
  };
  band(-1,r.speed,320,2,40,v=>String(v),"#4aa3ff");band(1,r.rpm,tops,r.top/tops,1000,v=>String(v/1000),"#ffb03a");
  x.fillStyle="#fff";x.font=`700 ${h*.27}px ${face}`;x.fillText(String(Math.round(r.speed)),w*.335,h*.45);x.fillStyle="#8d98a3";x.font=`600 ${h*.065}px ${face}`;x.fillText("km/h",w*.335,h*.635);
  x.fillStyle="#fff";x.font=`800 ${h*.27}px ${face}`;x.fillText(r.gear,w*.665,h*.45);x.fillStyle="#8d98a3";x.font=`600 ${h*.065}px ${face}`;x.fillText(Math.round(r.rpm).toLocaleString("en-GB")+" rpm",w*.665,h*.635);
  // The three stripes of the M division.
  for(const [i,c] of ["#5aa9e6","#1c3f94","#d8232a"].entries()){x.fillStyle=c;x.beginPath();x.moveTo(w*(.478+i*.016),h*.58);x.lineTo(w*(.490+i*.016),h*.58);x.lineTo(w*(.502+i*.016),h*.36);x.lineTo(w*(.490+i*.016),h*.36);x.fill()}
  x.fillStyle="#2a3138";x.fillRect(w*.42,h*.86,w*.16,h*.022);x.fillStyle=r.fuel<.12?"#ff5145":"#58d8a0";x.fillRect(w*.42,h*.86,w*.16*Math.max(0,Math.min(1,r.fuel)),h*.022);x.fillStyle="#8d98a3";x.font=`600 ${h*.052}px ${face}`;x.fillText("FUEL",w*.5,h*.80);
  for(const [on,side] of [[r.left,-1],[r.right,1]] as const)if(on){const ax=w/2+side*w*.075,ay=h*.13,q=h*.062;x.fillStyle="#37f07a";x.beginPath();x.moveTo(ax+side*q*1.2,ay);x.lineTo(ax,ay-q);x.lineTo(ax,ay-q*.45);x.lineTo(ax-side*q*1.2,ay-q*.45);x.lineTo(ax-side*q*1.2,ay+q*.45);x.lineTo(ax,ay+q*.45);x.lineTo(ax,ay+q);x.fill()}
  if(r.lights){x.strokeStyle="#43d17a";x.lineWidth=h*.012;const q=h*.035,ax=w/2,ay=h*.13;x.beginPath();x.arc(ax+q*.4,ay,q,-Math.PI/2,Math.PI/2);x.closePath();x.stroke();for(let i=-1;i<=1;i++){x.beginPath();x.moveTo(ax-q*.3,ay+i*q*.6);x.lineTo(ax-q*1.5,ay+i*q*.6+q*.25);x.stroke()}}
}
export type Surroundings={x:number;z:number;yaw:number;speed:number;temp:number;night:boolean;place:boolean};
/** The centre screen: the real roads around the car, with a column of information beside it. */
export function drawCentre(x:CanvasRenderingContext2D,style:CentreStyle,r:Surroundings){
  const w=x.canvas.width,h=x.canvas.height,side=style==="bmw"?w*.30:w*.0,cx=side+(w-side)/2,cy=h*.66,k=h/420,c=Math.cos(r.yaw),s=Math.sin(r.yaw);
  x.fillStyle=r.night?"#0b1118":"#101a24";x.fillRect(0,0,w,h);
  x.save();x.beginPath();x.rect(side,0,w-side,h);x.clip();
  if(r.place){
    const X=(i:number,z:number)=>{const dx=i-r.x,dz=z-r.z;return [cx+(dx*c-dz*s)*k,cy+(dx*s+dz*c)*k] as const};
    // Roads near enough to show, each as a dark edge with a light middle.
    const near:Path2D[]=[],wide:number[]=[];
    for(const road of openRoads){let p:Path2D|null=null,open=false;for(let i=0;i<road.x.length;i+=2){const dx=road.x[i]-r.x,dz=road.z[i]-r.z;if(dx*dx+dz*dz>5.5e5){open=false;continue}p??=new Path2D();const [a,b]=X(road.x[i],road.z[i]);if(open)p.lineTo(a,b);else p.moveTo(a,b);open=true}if(p){near.push(p);wide.push(Math.max(5,road.half*1.5))}}
    x.lineJoin=x.lineCap="round";near.forEach((p,i)=>{x.strokeStyle="#04080c";x.lineWidth=(wide[i]+5)*k*1.5;x.stroke(p)});near.forEach((p,i)=>{x.strokeStyle=wide[i]>13?"#d9a441":"#8fa3b5";x.lineWidth=wide[i]*k*1.1;x.stroke(p)});
  }
  // The car, always pointing up the screen.
  x.fillStyle="rgba(64,150,255,.22)";x.beginPath();x.arc(cx,cy,h*.13,0,turn);x.fill();x.fillStyle="#3f9bff";x.strokeStyle="#fff";x.lineWidth=h*.012;x.beginPath();x.moveTo(cx,cy-h*.085);x.lineTo(cx+h*.055,cy+h*.055);x.lineTo(cx,cy+h*.025);x.lineTo(cx-h*.055,cy+h*.055);x.closePath();x.fill();x.stroke();
  x.restore();
  const now=new Date(),clock=String(now.getHours()).padStart(2,"0")+":"+String(now.getMinutes()).padStart(2,"0");
  x.textBaseline="middle";
  if(style==="bmw"){
    x.fillStyle="#0a0d11";x.fillRect(0,0,side,h);x.fillStyle="#1f67c7";x.fillRect(side-w*.004,0,w*.004,h);
    x.textAlign="left";x.fillStyle="#fff";x.font=`600 ${h*.17}px ${face}`;x.fillText(clock,w*.03,h*.19);x.fillStyle="#8d98a3";x.font=`500 ${h*.075}px ${face}`;x.fillText(r.temp.toFixed(1)+" \u00b0C cabin",w*.03,h*.34);
    for(const [i,t] of ["Navigation","Media","Car","Climate"].entries()){const y=h*(.49+i*.125);if(!i){x.fillStyle="#173e74";x.fillRect(w*.015,y-h*.055,side-w*.035,h*.11)}x.fillStyle=i?"#c3ccd4":"#fff";x.font=`500 ${h*.078}px ${face}`;x.fillText(t,w*.035,y)}
  }else{
    x.fillStyle="rgba(4,7,10,.82)";x.fillRect(0,0,w,h*.15);x.fillRect(0,h*.87,w,h*.13);x.textAlign="left";x.fillStyle="#fff";x.font=`600 ${h*.085}px ${face}`;x.fillText("Navigation",w*.03,h*.078);x.textAlign="right";x.fillText(clock,w*.97,h*.078);x.fillStyle="#c9d2da";x.font=`500 ${h*.07}px ${face}`;x.fillText(Math.round(r.speed)+" km/h",w*.97,h*.937);x.textAlign="left";x.fillText(r.temp.toFixed(1)+" \u00b0C",w*.03,h*.937);
  }
  const heading=["N","NW","W","SW","S","SE","E","NE"][((Math.round(r.yaw/(Math.PI/4))%8)+8)%8];x.textAlign="center";x.fillStyle="rgba(4,7,10,.75)";x.beginPath();x.arc(w-h*.12,h*(style==="bmw"?.14:.30),h*.085,0,turn);x.fill();x.fillStyle="#fff";x.font=`700 ${h*.075}px ${face}`;x.fillText(heading,w-h*.12,h*(style==="bmw"?.142:.302));
}
