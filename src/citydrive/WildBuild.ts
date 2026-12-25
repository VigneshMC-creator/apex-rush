import * as T from "three";
import {Cells,Merge} from "./OpenWorldBuild";
import {fbm,smoothstep} from "./OpenWorldMap";
import {seededRandom} from "./LookoutCorridor";
import {wild,wildCamp,wildCell,wildCoast,wildGrid,wildGround,wildHalf,wildLakes,wildRiver,wildScenery,wildSolids,wildTrails} from "./WildMap";

/** Height, slopes and water level for the vertex shader; trail, mud, sand and offset for the fragment shader. */
export function wildTextures(){
  const {height:h,cover,water}=wild(),n=wildGrid,data=new Float32Array(n*n*4);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const k=j*n+i,l=i?h[k-1]:h[k],r=i<n-1?h[k+1]:h[k],u=j?h[k-n]:h[k],d=j<n-1?h[k+n]:h[k];
    data[k*4]=h[k];data[k*4+1]=(l-r)/(2*wildCell);data[k*4+2]=(u-d)/(2*wildCell);data[k*4+3]=water[k];
  }
  const height=new T.DataTexture(data,n,n,T.RGBAFormat,T.FloatType);height.needsUpdate=true;
  const covers=new T.DataTexture(cover,n,n);covers.minFilter=covers.magFilter=T.LinearFilter;covers.needsUpdate=true;
  return {height,covers};
}
/** The river's surface: a ribbon a little wider than its bed. */
export function riverGeometry(){
  const {x,z,level,width}=wildRiver,p:number[]=[],index:number[]=[],m=x.length;
  for(let i=0;i<m;i++){const a=Math.max(0,i-1),b=Math.min(m-1,i+1),dx=x[b]-x[a],dz=z[b]-z[a],l=Math.hypot(dx,dz)||1,w=width[i]+4.5;
    for(const s of [-1,1])p.push(x[i]-dz/l*w*s,level[i],z[i]+dx/l*w*s);if(i<m-1){const k=i*2;index.push(k,k+2,k+1,k+1,k+2,k+3)}}
  const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(p,3));g.setAttribute("normal",new T.Float32BufferAttribute(p.map((_,i)=>i%3===1?1:0),3));g.setIndex(index);return g;
}
/** Boulders: three weathered shapes, instanced. */
export function boulderShapes(){
  return [0,1,2].map(kind=>{
    const g=new T.IcosahedronGeometry(1,3),p=g.attributes.position,v=new T.Vector3();
    for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).normalize();
      const n=fbm(v.x*1.7+kind*9+5,v.z*1.7+v.y*1.3,3),flat=fbm(v.x*4+kind,v.y*4+v.z*3,2);let r=.72+.62*(n-.3)+.16*(flat-.5);
      // Broad faces, as if split along old cracks.
      const a=v.x*.8+v.y*.5*(kind-1),b=v.z*.9-v.y*.3;r=Math.min(r,.92/Math.max(.55,Math.abs(a)*1.25+.2),.95/Math.max(.55,Math.abs(b)*1.25+.2));
      p.setXYZ(i,v.x*r,v.y*r*.86,v.z*r)}
    g.computeVertexNormals();return g;
  });
}
/** Ridges beyond the drivable land. On the sea side the ring lies under water. */
export function wildBackdrop(){
  const position:number[]=[],index:number[]=[],arms=220,rings=[1024,1180,1420,1800,2400,3200,4300,5600];
  rings.forEach((r,j)=>{for(let i=0;i<=arms;i++){
    const a=i/arms*Math.PI*2,q=j===0?wildHalf/Math.max(Math.abs(Math.cos(a)),Math.abs(Math.sin(a))):r*1.18,x=Math.cos(a)*q,z=Math.sin(a)*q,land=smoothstep(z-wildCoast(Math.max(-1024,Math.min(1024,x))),-40,520);
    const ridge=1-Math.abs(2*fbm(x/900+3,z/900-8,4)-1),far=smoothstep(j,0,5),h=j===0?wildGround(Math.max(-1022,Math.min(1022,x)),Math.max(-1022,Math.min(1022,z)))-1:(95+ridge*ridge*(240+520*far))*(.55+.8*fbm(x/2100+4,z/2100,2));
    position.push(x,j===0?h:h*land-46*(1-land),z);
  }});
  for(let j=0;j<rings.length-1;j++)for(let i=0;i<arms;i++){const k=j*(arms+1)+i;index.push(k,k+1,k+arms+1,k+1,k+arms+2,k+arms+1)}
  const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(position,3));g.setIndex(index);g.computeVertexNormals();
  // Outward faces must look inwards.
  const n=g.attributes.normal;for(let i=0;i<n.count;i++)if(n.getY(i)<0)n.setXYZ(i,-n.getX(i),-n.getY(i),-n.getZ(i));return g;
}
const wood="#7a5636",dark="#4c3725",pale="#a98a63";
/** Camp, beach, jetty, lookout and trail signs, in vertex colours. */
export function wildProps(){
  const cells=new Cells(),random=seededRandom(77),ground=wildGround;
  const log=(m:Merge,x:number,y:number,z:number,len:number,r:number,yaw:number,tone=wood)=>m.box(x,y,z,len,r*2,r*2,tone,yaw);
  const gable=(m:Merge,x:number,y:number,z:number,w:number,d:number,rise:number,color:string,yaw=0)=>{
    const s=Math.sin(yaw),c=Math.cos(yaw),p=(a:number,h:number,e:number)=>[x+a*c+e*s,y+h,z-a*s+e*c],o=.55;
    m.quad(p(-w/2-o,-.1,d/2+o),p(w/2+o,-.1,d/2+o),p(w/2+o,rise,0),p(-w/2-o,rise,0),color);m.quad(p(w/2+o,-.1,-d/2-o),p(-w/2-o,-.1,-d/2-o),p(-w/2-o,rise,0),p(w/2+o,rise,0),color);
    for(const k of [-1,1]){const a=p(k*w/2,0,d/2),b=p(k*w/2,0,-d/2),t=p(k*w/2,rise-.15,0);if(k>0)m.quad(a,b,t,t,pale);else m.quad(b,a,t,t,pale)}
  };
  { // Base camp: a log lodge, tents, a fire ring and stacked timber.
    const [lodge]=wildSolids,y=ground(lodge.x,lodge.z)-.3,m=cells.at(lodge.x,lodge.z);
    m.box(lodge.x,y-.9,lodge.z,10.8,1.3,8.4,"#6f6a62");
    for(let k=0;k<9;k++){const h=y+.4+k*.30;for(const s of [-1,1]){log(m,lodge.x,h,lodge.z+s*3.9,10.4,.15,0,k%2?wood:"#84603d");log(m,lodge.x+s*4.9,h,lodge.z,8.2,.15,Math.PI/2,k%2?"#84603d":wood)}}
    gable(m,lodge.x,y+3.1,lodge.z,10.4,8.2,2.6,"#3d4a3a");
    for(const x of [-3,3]){m.box(lodge.x+x,y+1.2,lodge.z-4.08,1.5,1.2,.08,"#2a3a44");m.box(lodge.x+x,y+1.12,lodge.z-4.10,1.7,.08,.16,pale)}m.box(lodge.x,y+.4,lodge.z-4.08,1.1,2.1,.1,dark);
    m.box(lodge.x,y+.15,lodge.z-5.6,10.4,.16,3,"#8a6844");for(const x of [-5,-1.8,1.8,5])m.box(lodge.x+x,y+.2,lodge.z-6.9,.18,2.8,.18,wood);m.box(lodge.x,y+2.95,lodge.z-5.7,11,.12,3.2,"#3d4a3a",0,0);
    for(const [dx,dz,tone,turn] of [[-26,10,"#c2592a",.4],[-33,2,"#2f6f8c",-.3],[-20,20,"#c9b34a",1.1]] as const){
      const x=wildCamp.x+dx,z=wildCamp.z+dz,h=ground(x,z),t=cells.at(x,z),s=Math.sin(turn),c=Math.cos(turn),p=(a:number,u:number,e:number)=>[x+a*c+e*s,h+u,z-a*s+e*c];
      t.quad(p(-1.5,0,1.9),p(-1.5,0,-1.9),p(0,1.75,-1.7),p(0,1.75,1.7),tone);t.quad(p(1.5,0,-1.9),p(1.5,0,1.9),p(0,1.75,1.7),p(0,1.75,-1.7),tone);t.quad(p(1.5,0,-1.9),p(0,1.75,-1.7),p(0,1.75,-1.7),p(-1.5,0,-1.9),"#efe6d2");t.quad(p(-1.5,0,1.9),p(0,1.75,1.7),p(0,1.75,1.7),p(1.5,0,1.9),"#3a332b");
    }
    const fx=wildCamp.x-24,fz=wildCamp.z+4,fy=ground(fx,fz);for(let k=0;k<10;k++){const a=k/10*6.28;cells.at(fx,fz).box(fx+Math.cos(a)*.8,fy-.05,fz+Math.sin(a)*.8,.34,.28,.3,k%2?"#77736b":"#625e57",a)}
    for(const a of [.4,1.5,2.7])cells.at(fx,fz).box(fx,fy+.08,fz,1.2,.14,.14,"#2a211a",a,.18);for(const a of [0,2.1,4.2])cells.at(fx,fz).box(fx+Math.cos(a)*2.4,fy,fz+Math.sin(a)*2.4,1.7,.42,.42,wood,-a+Math.PI/2);
    const [,pile]=wildSolids,py=ground(pile.x,pile.z);for(let r=0;r<4;r++)for(let k=0;k<5-r;k++)cells.at(pile.x,pile.z).box(pile.x,py+r*.42,pile.z+(k-(4-r)/2)*.52,4,.44,.46,(k+r)%2?wood:"#8b6743");
  }
  { // The gate every drive passes under.
    const t=wildTrails[0],i=22,x=t.x[i],z=t.z[i],yaw=Math.atan2(t.x[i+1]-t.x[i],t.z[i+1]-t.z[i]),c=Math.cos(yaw),s=Math.sin(yaw),m=cells.at(x,z);
    for(const k of [-1,1])for(const e of [0,.55])m.box(x+c*k*(6.2+e),ground(x+c*k*(6.2+e),z-s*k*(6.2+e))-.5,z-s*k*(6.2+e),.5,6.6,.5,e?dark:wood,yaw);
    const y=ground(x,z);m.box(x,y+5.4,z,14.6,.5,.5,wood,yaw);m.box(x,y+6.2,z,15.4,.42,.42,dark,yaw);m.box(x,y+4.35,z,7.2,1.05,.16,"#33261b",yaw);
  }
  { // Beach: a thatched hut, a lifeguard tower, parasols, boards, driftwood and boats.
    const [, ,hut,tower]=wildSolids,m=cells.at(hut.x,hut.z),y=ground(hut.x,hut.z);
    for(const a of [-3.6,0,3.6])for(const b of [-2.7,2.7])m.box(hut.x+a,y-.6,hut.z+b,.24,3.5,.24,wood);m.box(hut.x,y+.12,hut.z,8.4,.14,6.4,"#a88356");m.box(hut.x,y+.26,hut.z+2.4,7.2,1.05,.6,"#8d6a42");m.box(hut.x,y+1.3,hut.z+2.4,7.6,.1,.95,pale);
    gable(m,hut.x,y+2.8,hut.z,8.4,6.6,2.3,"#b08d4f");gable(m,hut.x,y+3.2,hut.z,7.4,5.2,2.2,"#9c7a41");
    const ty=ground(tower.x,tower.z),q=cells.at(tower.x,tower.z);for(const a of [-1.2,1.2])for(const b of [-1.2,1.2])q.box(tower.x+a,ty-.5,tower.z+b,.16,3.2,.16,"#e9e4d6");q.box(tower.x,ty+2.6,tower.z,3.2,.14,3.2,"#e9e4d6");q.box(tower.x,ty+2.7,tower.z+.4,2.4,1.9,2,"#d2452f");q.box(tower.x,ty+4.6,tower.z+.2,3.2,.14,3.1,"#e9e4d6");
    for(let k=0;k<24;k++){
      const x=-300+k*25+random()*12,z=wildCoast(x)+44+random()*12,h=ground(x,z),g=cells.at(x,z),tone=["#e2574c","#f1c04b","#2f8f9d","#f3efe3"][k%4],n=10;if(Math.abs(x-hut.x)<12||Math.abs(x-tower.x)<8)continue;
      if(k%3===2){g.box(x,h-.4,z,.62,2.4,.09,tone,random()*3,.12);g.box(x+.9,h-.4,z+.2,.6,2.2,.09,"#f3efe3",random()*3,-.1);continue}
      g.box(x,h-.4,z,.07,2.9,.07,"#efe9da");for(let i=0;i<n;i++){const a=i/n*6.283,b=(i+1)/n*6.283,p=(t:number,r:number,u:number)=>[x+Math.cos(t)*r,h+u,z+Math.sin(t)*r];g.quad(p(a,1.6,2.05),p(a,.02,2.62),p(b,.02,2.62),p(b,1.6,2.05),i%2?tone:"#f6f1e6");g.quad(p(b,1.6,2.05),p(b,.02,2.62),p(a,.02,2.62),p(a,1.6,2.05),"#b9b2a4")}
      for(const o of [-1.1,1.1]){const yaw=.08*o;g.box(x+o,h+.22,z+.5,.62,.09,1.9,"#e6dcc6",yaw);g.box(x+o,h+.28,z+1.55,.62,.09,.7,"#e6dcc6",yaw)}
    }
    for(let k=0;k<26;k++){const x=-420+k*30+random()*16,z=wildCoast(x)+14+random()*20,h=ground(x,z);if(h<.25||cellsBusy(x,z))continue;cells.at(x,z).box(x,h-.08,z,1+random()*2.4,.2+random()*.14,.22,k%2?"#a59a86":"#8c806d",random()*3,(random()-.5)*.2)}
    const boat=(x:number,z:number,y0:number,yaw:number,hull:string)=>{const b=cells.at(x,z),c=Math.cos(yaw),s=Math.sin(yaw),at=(a:number,h:number,e:number)=>[x+a*c+e*s,y0+h,z-a*s+e*c],line=[[0,2.6],[.6,1.5],[.82,.2],[.78,-1.4],[.56,-2.3]];
      for(let i=0;i<4;i++)for(const k of [-1,1]){const [w,l]=line[i],[v,n]=line[i+1],q=[at(k*w,.56,l),at(k*v,.50,n),at(k*v*.55,-.16,n*.94),at(k*w*.55,-.16,l*.9)];b.quad(q[0],q[1],q[2],q[3],hull);b.quad(q[1],q[0],q[3],q[2],"#6c5136")}
      for(const e of [.6,-.9])b.box(at(0,.28,e)[0],at(0,.28,e)[1],at(0,.28,e)[2],1.4,.05,.3,"#a07b52",yaw)};
    boat(60,wildCoast(60)+13,ground(60,wildCoast(60)+13)+.12,.6,"#2f6a86");boat(-210,wildCoast(-210)+12,ground(-210,wildCoast(-210)+12)+.12,-.4,"#e9e6dc");boat(-20,wildCoast(-20)-46,0,1.9,"#b5442f");boat(140,wildCoast(140)-70,0,2.6,"#e9e6dc");
    // Jetty and boats on the lake.
    const l=wildLakes[0],jx=l.x+30,from=l.z-l.halfZ*1.12,to=l.z-l.halfZ*.62,deck=l.level+.7,j=cells.at(jx,from);
    for(let z=from;z<to;z+=.46)j.box(jx,deck,z,2.4,.07,.40,Math.round(z*2)%3?"#8a6b4a":"#7b5d3f");for(let z=from;z<=to;z+=4)for(const s of [-1.1,1.1])j.box(jx+s,l.level-4.5,z,.2,6,.2,"#5b4733");
    boat(jx+3,to-5,l.level,.1,"#e9e6dc");boat(jx-3.2,to-11,l.level,-.06,"#2f7a5a");
  }
  { // Lookout tower on the ridge.
    const s=wildSolids[4],y=ground(s.x,s.z),m=cells.at(s.x,s.z);for(const a of [-1.8,1.8])for(const b of [-1.8,1.8])m.box(s.x+a,y-.6,s.z+b,.26,7.4,.26,wood);
    for(const h of [2,4.2]){m.box(s.x,y+h,s.z-1.8,3.8,.16,.16,dark);m.box(s.x,y+h,s.z+1.8,3.8,.16,.16,dark);m.box(s.x-1.8,y+h,s.z,.16,.16,3.8,dark);m.box(s.x+1.8,y+h,s.z,.16,.16,3.8,dark)}
    m.box(s.x,y+5.6,s.z,5,.18,5,"#8a6844");for(const k of [-1,1]){m.box(s.x,y+6.6,s.z+k*2.4,5,.1,.1,wood);m.box(s.x+k*2.4,y+6.6,s.z,.1,.1,5,wood)}for(const a of [-2.2,2.2])for(const b of [-2.2,2.2])m.box(s.x+a,y+5.6,s.z+b,.16,2.9,.16,wood);gable(m,s.x,y+8.4,s.z,4.8,4.8,1.5,"#3d4a3a");
  }
  // Marker posts beside every trail, with a red and white band.
  for(const t of wildTrails)for(let i=14;i<t.x.length-8;i+=17){
    const side=i%2?1:-1,dx=t.x[i+1]-t.x[i],dz=t.z[i+1]-t.z[i],l=Math.hypot(dx,dz)||1,x=t.x[i]-dz/l*side*5.1,z=t.z[i]+dx/l*side*5.1,h=ground(x,z);if(wildTrails.some(o=>o!==t&&o.x.some((q,k)=>k%3===0&&Math.hypot(q-x,o.z[k]-z)<4.6)))continue;
    const m=cells.at(x,z);m.box(x,h-.4,z,.13,1.5,.13,pale);m.box(x,h+.72,z,.15,.16,.15,"#c8402e");m.box(x,h+.88,z,.15,.10,.15,"#f2eee2");
  }
  function cellsBusy(x:number,z:number){return wildSolids.some(s=>Math.abs(x-s.x)<s.halfX+3&&Math.abs(z-s.z)<s.halfZ+3)}
  return cells.geometries();
}
export const boulderList=()=>wildScenery().rocks;
