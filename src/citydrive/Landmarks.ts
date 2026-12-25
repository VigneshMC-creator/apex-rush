import * as T from "three";
import {Cells} from "./OpenWorldBuild";
import {desertMask,landmarks,nearestRoad,openRoads,snowMask,terrainAt,type OpenRoad} from "./OpenWorldMap";
import {seededRandom} from "./LookoutCorridor";

type P=[number,number,number];
/** A round, tapering column. */
const column=(m:ReturnType<Cells["at"]>,x:number,y:number,z:number,r0:number,r1:number,h:number,n:number,color:string|((k:number)=>string))=>{
  for(let k=0;k<n;k++){const a=k/n*6.2832,b=(k+1)/n*6.2832,p=(t:number,r:number,u:number):P=>[x+Math.cos(t)*r,y+u,z+Math.sin(t)*r];m.quad(p(b,r0,0),p(a,r0,0),p(a,r1,h),p(b,r1,h),typeof color==="string"?color:color(k))}
};
const cone=(m:ReturnType<Cells["at"]>,x:number,y:number,z:number,r:number,h:number,n:number,color:string)=>{for(let k=0;k<n;k++){const a=k/n*6.2832,b=(k+1)/n*6.2832;m.quad([x+Math.cos(b)*r,y,z+Math.sin(b)*r],[x+Math.cos(a)*r,y,z+Math.sin(a)*r],[x,y+h,z],[x,y+h,z],color)}};

/** Everything that gives each region its own face, in vertex colours. */
export function landmarkGeometry(){
  const cells=new Cells(),random=seededRandom(4127);
  for(const l of landmarks){
    const {x,z}=l,y=terrainAt(x,z),m=cells.at(x,z),yaw=l.turn??0,c=Math.cos(yaw),s=Math.sin(yaw),at=(a:number,e:number):[number,number]=>[x+a*c+e*s,z-a*s+e*c];
    if(l.kind==="turbine"){column(m,x,y-1,z,1.9,1.05,58,14,"#e9ecec");m.box(x-s*-1.6,y+56,z-c*-1.6,3,3,7,"#dfe3e4",yaw)}
    else if(l.kind==="lighthouse"){
      m.box(x,y-1,z,11,2.2,11,"#b9b4a8");for(let k=0;k<6;k++)column(m,x,y+1+k*4.2,z,3.1-k*.24,2.86-k*.24,4.2,18,k%2?"#c8352c":"#f3f0e8");
      column(m,x,y+26.2,z,2.5,2.5,.4,18,"#2b3034");column(m,x,y+26.6,z,1.5,1.5,2.4,12,"#cfe3ea");cone(m,x,y+29,z,1.9,1.7,14,"#c8352c");m.box(x+9,y-.6,z+4,7,4.2,6,"#efeae0");m.box(x+9,y+3.5,z+4,7.6,.5,6.6,"#b5493a");
    }else if(l.kind==="observatory"){
      m.box(x,y-2,z,16,6.5,12,"#d9dbd8",yaw);m.box(x,y+4.4,z,17,.5,13,"#9aa0a2",yaw);column(m,x,y+4.8,z,5.4,5.4,3,22,"#eceeec");
      for(let j=0;j<5;j++)for(let k=0;k<22;k++){const u=j/5*1.5708,v=(j+1)/5*1.5708,a=k/22*6.2832,b=(k+1)/22*6.2832,p=(t:number,e:number):P=>[x+Math.cos(t)*5.4*Math.cos(e),y+7.8+5.4*Math.sin(e),z+Math.sin(t)*5.4*Math.cos(e)];m.quad(p(b,u),p(a,u),p(a,v),p(b,v),k===5?"#2e3438":"#f4f5f3")}
      for(const e of [-5,-1.7,1.7,5]){const [wx,wz]=at(e,-6.05);m.box(wx,y+.8,wz,2,1.6,.1,"#33505f",yaw)}
    }else if(l.kind==="fuel"){
      m.box(x,y-.8,z,24,.92,15,"#8f8f8a",yaw);for(const a of [-7,7])for(const e of [-3.2,3.2]){const [px,pz]=at(a,e);m.box(px,y+.1,pz,.42,5.1,.42,"#e8eaea",yaw)}
      m.box(x,y+5.1,z,18.5,.95,10.5,"#f2f3f1",yaw);m.box(x,y+5.25,z,18.8,.36,10.8,l.tone??"#d8302a",yaw);
      for(const a of [-4.5,4.5]){const [px,pz]=at(a,0);m.box(px,y+.1,pz,1.1,.2,4.4,"#d6d3c8",yaw);for(const e of [-1.2,1.2]){const [qx,qz]=at(a,e);m.box(qx,y+.3,qz,.62,1.75,.95,l.tone??"#d8302a",yaw);m.box(qx,y+1.3,qz,.66,.45,.7,"#1d2428",yaw)}}
      const [sx,sz]=at(0,13);m.box(sx,y-.5,sz,15,4.3,6.5,"#e4e0d6",yaw);m.box(sx,y+3.7,sz,15.6,.4,7.1,"#6b6f70",yaw);const [gx,gz]=at(0,9.7);m.box(gx,y+.6,gz,12,2.3,.12,"#3d5a68",yaw);
      const [tx,tz]=at(-14,-6);m.box(tx,y-.5,tz,.5,9.6,.5,"#dfe2e2",yaw);m.box(tx,y+6.4,tz,3.6,2.7,.4,l.tone??"#d8302a",yaw);
    }else if(l.kind==="barn"){
      m.box(x,y-.8,z,11,5.4,17,"#9c3b2c",yaw);const p=(a:number,h:number,e:number):P=>{const [px,pz]=at(a,e);return [px,y+h,pz]};
      m.quad(p(-6.1,4.4,9.2),p(0,8.4,9.2),p(0,8.4,-9.2),p(-6.1,4.4,-9.2),"#5c6468");m.quad(p(0,8.4,9.2),p(6.1,4.4,9.2),p(6.1,4.4,-9.2),p(0,8.4,-9.2),"#6b7478");for(const e of [-8.5,8.5]){m.quad(p(-5.5,4.5,e),p(5.5,4.5,e),p(0,8.2,e),p(0,8.2,e),"#9c3b2c");m.quad(p(5.5,4.5,e),p(-5.5,4.5,e),p(0,8.2,e),p(0,8.2,e),"#9c3b2c")}
      const [dx,dz]=at(0,-8.56);m.box(dx,y,dz,4,3.6,.14,"#f0ebe0",yaw);{const [ux,uz]=at(9.5,-3);column(m,ux,y-1,uz,2.4,2.4,11,16,"#c9cdcd");cone(m,ux,y+10,uz,2.6,1.6,16,"#8d9698")}
      for(let k=0;k<16;k++){const a=random()*6.28,d=16+random()*34,hx=x+Math.cos(a)*d,hz=z+Math.sin(a)*d;if((nearestRoad(hx,hz)?.edge??9)<4)continue;const hy=terrainAt(hx,hz);cells.at(hx,hz).box(hx,hy-.05,hz,1.35,1.25,1.5,k%2?"#c9a548":"#b8953c",random()*3)}
    }else if(l.kind==="lodge"){
      m.box(x,y-1,z,13,5,9,"#6f4a2f",yaw);const p=(a:number,h:number,e:number):P=>{const [px,pz]=at(a,e);return [px,y+h,pz]};
      m.quad(p(-7.4,3,6),p(7.4,3,6),p(7.4,8.4,0),p(-7.4,8.4,0),"#e9eef2");m.quad(p(7.4,3,-6),p(-7.4,3,-6),p(-7.4,8.4,0),p(7.4,8.4,0),"#e9eef2");for(const a of [-6.4,6.4]){m.quad(p(a,3.9,4.4),p(a,3.9,-4.4),p(a,8.1,0),p(a,8.1,0),"#7d553a");m.quad(p(a,3.9,-4.4),p(a,3.9,4.4),p(a,8.1,0),p(a,8.1,0),"#7d553a")}
      for(const a of [-4,0,4]){const [wx,wz]=at(a,-4.56);m.box(wx,y+1,wz,1.7,1.5,.1,"#f3c777",yaw)}const [kx,kz]=at(3.6,1.6);m.box(kx,y+5,kz,1.3,4.6,1.3,"#8d867c",yaw);
    }else if(l.kind==="lift"){
      m.box(x,y-1,z,.7,13,.7,"#5d666b",yaw);m.box(x,y+11.6,z,6.4,.5,.6,"#5d666b",yaw);for(const a of [-2.9,2.9]){const [px,pz]=at(a,0);m.box(px,y+12.1,pz,.25,.5,1.6,"#2b3034",yaw)}
      if(l.to){const y2=terrainAt(l.to[0],l.to[1])+12.3,n=9;for(const a of [-2.9,2.9]){const [px,pz]=at(a,0),qx=l.to[0]+a*c,qz=l.to[1]-a*s;let last:P=[px,y+12.3,pz];for(let k=1;k<=n;k++){const t=k/n,sag=5*4*t*(1-t)*.5,q:P=[px+(qx-px)*t,y+12.3+(y2-y-12.3)*t-sag,pz+(qz-pz)*t];for(const o of [.05,-.05])m.quad([last[0]-c*o,last[1],last[2]+s*o],[last[0]+c*o,last[1],last[2]-s*o],[q[0]+c*o,q[1],q[2]-s*o],[q[0]-c*o,q[1],q[2]+s*o],"#23282b");
        if(k%2){m.box(q[0],q[1]-2.6,q[2],.08,2.6,.08,"#23282b");m.box(q[0],q[1]-3.1,q[2],1.7,.12,.6,"#c8402e",yaw);m.box(q[0],q[1]-2.98,q[2],1.7,.7,.08,"#c8402e",yaw)}last=q}}}
    }else if(l.kind==="arch"){
      for(let k=0;k<11;k++){const u=k/10*Math.PI,px=-Math.cos(u)*13,h=Math.sin(u)*14,[qx,qz]=at(px,0),w=4.6-1.7*Math.sin(u);m.box(qx,y-2+h,qz,w,4.8,w*1.1,k%2?"#a5502c":"#b8643a",yaw+k*.3,(u-1.57)*.35)}
    }
  }
  // Cacti, dry bushes and split rock across the desert.
  for(let i=0;i<1500;i++){
    const x=2200+random()*1780,z=-2500+random()*2700;if(desertMask(x,z)<.6)continue;const edge=nearestRoad(x,z)?.edge??40;if(edge<4.5)continue;const y=terrainAt(x,z),m=cells.at(x,z),pick=random();
    if(Math.abs(terrainAt(x+2,z)-y)>1.4)continue;
    if(pick<.42){const h=2.2+random()*3,g=i%2?"#4d6b3a":"#577743",a=random()*3;m.box(x,y-.3,z,.46,h,.46,g,a);for(const k of [-1,1])if(random()<.72){const u=.35+random()*.3;m.box(x+Math.cos(a)*k*.55,y+h*u,z-Math.sin(a)*k*.55,.9,.34,.34,g,a);m.box(x+Math.cos(a)*k*.92,y+h*u,z-Math.sin(a)*k*.92,.34,1+random()*1.2,.34,g,a)}}
    else if(pick<.74)for(let k=0;k<4;k++)m.box(x+(random()-.5)*.8,y-.1,z+(random()-.5)*.8,.07,.6+random()*.5,.07,"#8a7a45",random()*3,(random()-.5)*1.1);
    else{const r=.5+random()*1.6;m.box(x,y-r*.35,z,r*1.5,r,r*1.1,i%2?"#8f4a2b":"#a45c37",random()*3,(random()-.5)*.35)}
  }
  // Snow-capped boulders up north.
  for(let i=0;i<420;i++){const x=-1000+random()*2900,z=-3700+random()*1500;if(snowMask(x,z)<.7||(nearestRoad(x,z)?.edge??40)<5)continue;const y=terrainAt(x,z),r=.7+random()*2.2,a=random()*3,m=cells.at(x,z);m.box(x,y-r*.4,z,r*1.6,r,r*1.2,"#6d7076",a,.1);m.box(x,y+r*.55,z,r*1.5,r*.18,r*1.1,"#e6edf4",a,.1)}
  return cells.geometries();
}

/** Rotor and envelope shapes for the parts that move. */
export const turbines=()=>landmarks.filter(l=>l.kind==="turbine").map(l=>({x:l.x,y:terrainAt(l.x,l.z)+57.5,z:l.z,yaw:l.turn??0}));
export function rotorGeometry(){
  const p:number[]=[],n:number[]=[];for(let b=0;b<3;b++){const a=b/3*6.2832,c=Math.cos(a),s=Math.sin(a),q=(r:number,w:number,d:number)=>[c*r-s*w,s*r+c*w,d];
    for(const [r0,w0,r1,w1] of [[1,.7,7,1.5],[7,1.5,27,.35]] as const)for(const d of [-.12,.12]){const A=q(r0,-w0*.4,d),B=q(r0,w0*.6,d),C=q(r1,w1*.6,d*.4),D=q(r1,-w1*.4,d*.4);for(const v of d>0?[A,B,C,A,C,D]:[A,C,B,A,D,C]){p.push(...v);n.push(0,0,Math.sign(d))}}}
  const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(p,3));g.setAttribute("normal",new T.Float32BufferAttribute(n,3));return g;
}
export function balloonGeometry(){
  const profile=[[0,10.5],[2.6,10.1],[4.6,8.8],[5.6,6.8],[5.4,4.7],[4.2,2.6],[2.4,.7],[1.1,-.5]],p:number[]=[],n:number[]=[],col:number[]=[],tones=["#d9382e","#f3efe4","#2a6fb0","#f0b52e"].map(c=>new T.Color(c)),seg=24;
  const put=(q:P,m:P,c:T.Color)=>{p.push(...q);n.push(...m);col.push(c.r,c.g,c.b)};
  for(let i=0;i<profile.length-1;i++)for(let k=0;k<seg;k++){const a=k/seg*6.2832,b=(k+1)/seg*6.2832,c=tones[(k>>1)%4],v=(t:number,j:number):[P,P]=>{const [r,h]=profile[j],u=(h-5)/7;return [[Math.cos(t)*r,h,Math.sin(t)*r],[Math.cos(t)*.9,u,Math.sin(t)*.9]]};
    for(const [t,j] of [[b,i],[a,i+1],[a,i],[b,i],[b,i+1],[a,i+1]] as const)put(...v(t,j),c)}
  const basket=new T.BoxGeometry(1.5,1.2,1.5).toNonIndexed().translate(0,-3.4,0),bp=basket.attributes.position,bn=basket.attributes.normal,w=new T.Color("#7a5230");for(let i=0;i<bp.count;i++)put([bp.getX(i),bp.getY(i),bp.getZ(i)],[bn.getX(i),bn.getY(i),bn.getZ(i)],w);
  const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(p,3));g.setAttribute("normal",new T.Float32BufferAttribute(n,3));g.setAttribute("color",new T.Float32BufferAttribute(col,3));return g;
}

/** Signs every road needs: speed limits, bend warnings and chevrons round the outside of tight bends. */
export function roadSignGeometry(){
  const canvas=document.createElement("canvas");canvas.width=2048;canvas.height=256;const x=canvas.getContext("2d")!,cell=256;
  const disc=(i:number,text:string)=>{const cx=i*cell+128;x.fillStyle="#fff";x.beginPath();x.arc(cx,128,120,0,7);x.fill();x.lineWidth=26;x.strokeStyle="#cf1f27";x.beginPath();x.arc(cx,128,104,0,7);x.stroke();x.fillStyle="#1a3b8f";x.font="800 118px Arial, sans-serif";x.textAlign="center";x.textBaseline="middle";x.fillText(text,cx,136)};
  disc(0,"40");disc(1,"60");disc(2,"100");
  const diamond=(i:number,draw:()=>void)=>{x.save();x.translate(i*cell+128,128);x.save();x.rotate(Math.PI/4);x.fillStyle="#f5c21b";x.beginPath();x.roundRect(-84,-84,168,168,14);x.fill();x.lineWidth=8;x.strokeStyle="#151515";x.beginPath();x.roundRect(-76,-76,152,152,10);x.stroke();x.restore();x.strokeStyle=x.fillStyle="#151515";x.lineWidth=15;x.lineCap=x.lineJoin="round";draw();x.restore()};
  diamond(3,()=>{x.beginPath();x.moveTo(-20,56);x.lineTo(-20,20);x.quadraticCurveTo(-20,-4,6,-10);x.quadraticCurveTo(24,-14,24,-40);x.stroke();x.beginPath();x.moveTo(24,-66);x.lineTo(4,-36);x.lineTo(44,-36);x.fill()});
  diamond(4,()=>{x.beginPath();x.moveTo(-58,46);x.lineTo(-10,-50);x.lineTo(-2,46);x.fill();for(const [a,b,r] of [[18,-14,11],[36,14,14],[20,38,12]]){x.beginPath();x.arc(a,b,r,0,7);x.fill()}});
  diamond(5,()=>{for(let k=0;k<3;k++){x.save();x.rotate(k*Math.PI/3);x.lineWidth=11;x.beginPath();x.moveTo(0,-58);x.lineTo(0,58);x.moveTo(-16,-46);x.lineTo(0,-32);x.lineTo(16,-46);x.moveTo(-16,46);x.lineTo(0,32);x.lineTo(16,46);x.stroke();x.restore()}});
  diamond(6,()=>{x.beginPath();x.moveTo(-60,34);x.lineTo(54,-34);x.lineTo(54,34);x.fill();x.fillStyle="#f5c21b";x.font="800 34px Arial";x.fillText("10%",26,22)});
  x.fillStyle="#f5c21b";x.fillRect(7*cell,0,cell,cell);x.fillStyle="#151515";x.beginPath();x.moveTo(7*cell+60,18);x.lineTo(7*cell+130,18);x.lineTo(7*cell+206,128);x.lineTo(7*cell+130,238);x.lineTo(7*cell+60,238);x.lineTo(7*cell+136,128);x.fill();
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  const position:number[]=[],normal:number[]=[],uv:number[]=[],posts=new Cells();
  /** `way` 1 faces drivers going up the road's samples. `side` is seen from them. */
  const put=(road:OpenRoad,i:number,way:1|-1,side:1|-1,sign:number,size:number,high:number,out=1.9,mirror=false)=>{
    const a=Math.max(0,i-1),b=Math.min(road.x.length-1,i+1),dx=road.x[b]-road.x[a],dz=road.z[b]-road.z[a],l=Math.hypot(dx,dz)||1,fx=dx/l*way,fz=dz/l*way,rx=-fz,rz=fx;
    const off=(road.half+out)*side,px=road.x[i]+rx*off,pz=road.z[i]+rz*off,hit=nearestRoad(px,pz);if(!hit||hit.edge<out-.35||road.tunnel[i])return false;
    const y=terrainAt(px,pz),nx=-fx,nz=-fz,tx=-nz,tz=nx,h=size/2;
    for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]){position.push(px-tx*u*h+nx*.09,y+high+v*h,pz-tz*u*h+nz*.09);normal.push(nx,0,nz);uv.push((sign+(mirror?1-(u+1)/2:(u+1)/2))/8,(v+1)/2)}
    const m=posts.at(px,pz);m.box(px,y-.4,pz,.09,high+.4+h*.6,.09,"#9aa2a6");if(sign===7)m.box(px,y+high-h,pz,size+.06,size,.07,"#7d8488",Math.atan2(nx,nz));return true;
  };
  for(const road of openRoads){
    if(road.kind==="street"||road.kind==="avenue")continue;const n=road.x.length,limit=road.kind==="expressway"?2:road.kind==="main"?1:0;
    for(let i=22,k=0;i<n-22;i+=88,k++)for(const way of [1,-1] as const){put(road,i,way,1,limit,road.kind==="expressway"?1.5:1,2.5);
      const j=i+44;if(j<n-20){const cold=snowMask(road.x[j],road.z[j])>.4,rise=Math.abs(road.y[Math.min(n-1,j+14)]-road.y[j-14])/112;const sign=cold&&k%2===0?5:rise>.07?6:road.rail[j]&&k%2?4:0;if(sign)put(road,j,way,1,sign,1.15,2.4)}}
    // How far the road turns within thirty metres says where a bend is tight.
    let quiet=0;for(let i=9;i<n-9;i++){
      const h=(a:number)=>Math.atan2(road.x[a+1]-road.x[a],road.z[a+1]-road.z[a]),d=h(i+4)-h(i-5),bend=Math.atan2(Math.sin(d),Math.cos(d));quiet--;
      if(Math.abs(bend)<.36||road.kind==="expressway")continue;const outer=bend>0?1:-1;
      if(quiet<0){put(road,Math.max(8,i-16),1,1,3,1.15,2.4,1.9,outer>0);put(road,Math.min(n-8,i+30),-1,1,3,1.15,2.4,1.9,outer<0);quiet=34}
      if(i%2===0){put(road,i,1,outer as 1|-1,7,.72,1.25,1.5,outer>0);put(road,i,-1,(-outer) as 1|-1,7,.72,1.25,1.5,outer<0)}
    }
  }
  const signs=new T.BufferGeometry();signs.setAttribute("position",new T.Float32BufferAttribute(position,3));signs.setAttribute("normal",new T.Float32BufferAttribute(normal,3));signs.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
  return {signs,map,posts:posts.geometries(),count:position.length/18};
}
