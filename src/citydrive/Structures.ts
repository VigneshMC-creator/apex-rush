import * as T from "three";
import {Cells,Merge} from "./OpenWorldBuild";
import {beside,cityArea,deckPiers,openPoles,fuelPumps,fuelStations,nearestRoad,openCrossings,openRoads,openTowers,padRise,pads,roadNamed,terrainAt,type OpenRoad} from "./OpenWorldMap";

type P=[number,number,number];
const concrete="#bdbab0",shaded="#a19e95",dark="#7e7c75",steel="#d8dcdd",grey="#8d9498";
/** A point across a road: metres to one side of its middle, and metres up. */
const spot=(road:OpenRoad,i:number,across:number,up:number):P=>{const p=beside(road,i,1,across-road.half);return [p.x,p.y+up,p.z]};
/** A thin round-looking rope or strut between two points. */
function strut(m:Merge,a:P,b:P,r:number,color:string){
  const dx=b[0]-a[0],dz=b[2]-a[2],l=Math.hypot(dx,dz)||1,sx=-dz/l*r,sz=dx/l*r;
  const q=(p:P,s:number,u:number):P=>[p[0]+sx*s,p[1]+r*u,p[2]+sz*s];
  m.quad(q(a,-1,0),q(b,-1,0),q(b,0,1),q(a,0,1),color);m.quad(q(a,0,1),q(b,0,1),q(b,1,0),q(a,1,0),color);
  m.quad(q(a,1,0),q(b,1,0),q(b,0,-1),q(a,0,-1),color);m.quad(q(a,0,-1),q(b,0,-1),q(b,-1,0),q(a,-1,0),color);
}
/** Lamps that stand on bridges, drawn with the other street lamps. */
export const deckLamps:{x:number;y:number;z:number;yaw:number}[]=[];
for(const road of openRoads)for(let i=2,next=0;i<road.x.length-2;i++){
  if(!road.deck[i]||!road.deck[i-1]||!road.deck[i+1]||road.s[i]<next)continue;
  // No mast may reach into a road above.
  const above=nearestRoad(road.x[i],road.z[i]);if(above&&above.y>road.y[i]+3)continue;
  next=road.s[i]+38;const side=Math.floor(road.s[i]/38)%2?1:-1,p=beside(road,i,side,1.15);
  if(openRoads.some(o=>o!==road&&o.deck.some((d,j)=>d&&o.y[j]>road.y[i]+3&&Math.hypot(o.x[j]-p.x,o.z[j]-p.z)<o.half+3)))continue;
  deckLamps.push({x:p.x,y:p.y,z:p.z,yaw:p.yaw+(side>0?0:Math.PI)});
}

const standing=[...deckLamps.map(l=>({x:l.x+Math.cos(l.yaw)*2.1,y:l.y,z:l.z-Math.sin(l.yaw)*2.1})),...openPoles.filter(p=>p.kind==="lamp"&&!(p.x>cityArea.west-8&&p.x<cityArea.east+8&&p.z>cityArea.north-8&&p.z<cityArea.south+8)).map(p=>({x:p.x+Math.cos(p.yaw)*2.1,y:p.y,z:p.z-Math.sin(p.yaw)*2.1}))];
const lampCells=new Map<string,typeof standing>(),lampCell=40;
for(const l of standing){const k=Math.floor(l.x/lampCell)+","+Math.floor(l.z/lampCell),list=lampCells.get(k);if(list)list.push(l);else lampCells.set(k,[l])}
/** Every lit lamp head in the world, where its light leaves it. */
const heads=[...deckLamps.map(l=>({x:l.x+Math.cos(l.yaw)*2.1,y:l.y+7.7,z:l.z-Math.sin(l.yaw)*2.1})),...openPoles.filter(p=>p.kind==="lamp").map(p=>({x:p.x+Math.cos(p.yaw)*2.1,y:p.y+7.7,z:p.z-Math.sin(p.yaw)*2.1}))];
const headCells=new Map<string,typeof heads>();
for(const l of heads){const k=Math.floor(l.x/lampCell)+","+Math.floor(l.z/lampCell),list=headCells.get(k);if(list)list.push(l);else headCells.set(k,[l])}
/** The lamps closest to a point, nearest first. */
export function nearestLamps(x:number,z:number,count:number){
  const a=Math.floor(x/lampCell),b=Math.floor(z/lampCell),near:typeof heads=[];
  for(let i=a-2;i<=a+2;i++)for(let j=b-2;j<=b+2;j++)near.push(...(headCells.get(i+","+j)??[]));
  const far=(l:{x:number;z:number})=>(l.x-x)**2+(l.z-z)**2;return near.sort((p,q)=>far(p)-far(q)).slice(0,count);
}
const lampsOf={a:NaN,b:NaN,list:[] as typeof standing};
/** How brightly lamps light the ground at a point, 0 to about 1. */
export function lampLight(x:number,y:number,z:number){
  const a=Math.floor(x/lampCell),b=Math.floor(z/lampCell);
  // Corners of one road lie next to each other, so the lamps of the last place mostly still hold.
  if(a!==lampsOf.a||b!==lampsOf.b){lampsOf.a=a;lampsOf.b=b;lampsOf.list=[];for(let i=a-1;i<=a+1;i++)for(let j=b-1;j<=b+1;j++){const more=lampCells.get(i+","+j);if(more)lampsOf.list.push(...more)}}
  let sum=0;for(const l of lampsOf.list)if(Math.abs(l.y-y)<4)sum+=Math.exp(-((l.x-x)**2+(l.z-z)**2)/95);
  return Math.min(1.2,sum);
}
/** Gives road and yard meshes their share of lamplight. */
export function lightRibbon(g:T.BufferGeometry){
  const p=g.attributes.position,out=new Float32Array(p.count);for(let i=0;i<p.count;i++)out[i]=lampLight(p.getX(i),p.getY(i),p.getZ(i));
  g.setAttribute("lampLit",new T.BufferAttribute(out,1));return g;
}
export const bayBridge={road:roadNamed("Shiokaze Bay Bridge"),towers:[700,1040],height:58};

/** Bridges, flyovers, underpasses, filling stations and the yard of the car meet. */
export function structureGeometry(){
  const cells=new Cells(),glow=new Merge(),warning=new Merge(),edges=(road:OpenRoad,i:number)=>cells.at(road.x[i],road.z[i]);
  // ---- Decks ----
  for(const road of openRoads)for(let i=0;i<road.x.length-1;i++){
    if(!road.deck[i]||!road.deck[i+1])continue;
    const m=edges(road,i),h=road.half,at=(k:0|1,a:number,u:number)=>spot(road,i+k,a,u);
    const strip=(a0:number,u0:number,a1:number,u1:number,color:string)=>m.quad(at(0,a0,u0),at(0,a1,u1),at(1,a1,u1),at(1,a0,u0),color);
    for(const s of [-1,1]){
      const line=(a0:number,u0:number,a1:number,u1:number,color:string)=>s>0?strip(a0,u0,a1,u1,color):strip(-a1,u1,-a0,u0,color);
      // Parapet: inner face, coping, outer face, then the slab edge and the sloping girder.
      line(h+.78,-.02,h+.92,.34,i%6===0?shaded:concrete);line(h+.92,.34,h+1,.86,i%6===0?shaded:concrete);line(h+1,.86,h+1.26,.86,"#cbc8bd");
      line(h+1.26,.86,h+1.32,-.5,concrete);line(h+1.32,-.5,h-.2,-.62,shaded);line(h-.2,-.62,h-2.6,-1.5,dark);
      // A steel rail on short posts.
      line(h+1.07,1.18,h+1.19,1.18,steel);line(h+1.19,1.18,h+1.19,1.08,grey);line(h+1.07,1.08,h+1.07,1.18,steel);
      if(i%2===0){const p=spot(road,i,s*(h+1.13),.86);m.box(p[0],p[1],p[2],.07,.26,.1,grey,beside(road,i,1,0).yaw)}
      if(i%5===0){const p=spot(road,i,s*(h+.905),.5);m.box(p[0],p[1],p[2],.05,.1,.16,s>0?"#f08a1c":"#e8ecee",beside(road,i,1,0).yaw)}
    }
    strip(h-2.6,-1.5,-h+2.6,-1.5,dark);
  }
  for(const l of deckLamps){
    const m=cells.at(l.x,l.z),c=Math.cos(l.yaw),s=Math.sin(l.yaw);
    m.box(l.x,l.y,l.z,.16,8,.16,"#7b858a",l.yaw);m.box(l.x+c*1.1,l.y+7.9,l.z-s*1.1,2.4,.1,.14,"#7b858a",l.yaw);m.box(l.x+c*2.1,l.y+7.78,l.z-s*2.1,.75,.12,.3,"#f6f3e2",l.yaw);
  }
  // ---- Columns ----
  deckPiers.forEach((p,k)=>{
    const m=cells.at(p.x,p.z),tall=p.top-p.y;
    for(let q=0;q<2;q++)m.box(p.x,p.y,p.z,p.width*.94,tall,p.width*.94,concrete,p.yaw+q*Math.PI/4);
    m.box(p.x,p.y,p.z,p.width*1.5,1.55,p.width*1.5,shaded,p.yaw);
    if(!p.twin){for(let q=0;q<4;q++)m.box(p.x,p.top-1.9+q*.48,p.z,p.width+2.2+q*3.2,.5,p.width*.9,q%2?shaded:concrete,p.yaw)}
    else{const mate=deckPiers[k+1];if(mate&&mate.twin&&Math.abs(mate.top-p.top)<.01&&Math.hypot(mate.x-p.x,mate.z-p.z)<36&&k%2===deckPiers.indexOf(mate)%2-0||mate&&mate.twin&&Math.abs(mate.top-p.top)<1e-6){
      const d=Math.hypot(mate.x-p.x,mate.z-p.z);m.box((p.x+mate.x)/2,p.top-1.3,(p.z+mate.z)/2,d+p.width,1.34,p.width*1.1,shaded,p.yaw)}}
    // Yellow and black bands where traffic passes close by.
    if(k%2===0&&(nearestRoad(p.x,p.z,-1e6)?.edge??40)<6)for(let q=0;q<4;q++)m.box(p.x,p.y+1.6+q*.36,p.z,p.width*1.01+.34,.18,p.width*1.01+.34,q%2?"#1b1d1f":"#e9b716",p.yaw);
  });
  // ---- The suspension bridge ----
  {
    const {road,towers,height}=bayBridge,white="#e9eded",h=road.half+2.5,find=(x:number)=>{let i=0;while(i<road.x.length-2&&road.x[i]<x)i++;return i};
    const [a,b]=towers.map(find),ends=[find(552),find(1188)],legs=(i:number,m:Merge)=>{
      const yaw=beside(road,i,1,0).yaw,base=road.y[i];
      for(const s of [-1,1]){
        const p=spot(road,i,s*h,0);
        for(let k=0;k<6;k++){const from=-16+(k?base+k*height/5-height/5:0),to=k?from+height/5:base;if(k===0)m.box(p[0],-16,p[2],5.4,base+15.4,6.6,concrete,yaw);else m.box(p[0],from+16-.6,p[2],2.9-k*.17,to-from+.05,3.9-k*.24,white,yaw)}
        m.box(p[0],base+height-.6,p[2],3,1.3,4,"#c3322a",yaw);warning.box(p[0],base+height+.8,p[2],.7,.7,.7,"#ff2a1e",yaw);
      }
      // A wide footing that a ship would see, and braces high above the road.
      const c=spot(road,i,0,0);m.box(c[0],-15,c[2],h*2+13,17.2,15,shaded,yaw);m.box(c[0],2.2,c[2],h*2+14,.5,16,concrete,yaw);
      for(const u of [-4,15,31,height-4])m.box(c[0],base+u,c[2],h*2-1.6,u>20?2.2:2.8,2.6,white,yaw);
    };
    for(const i of [a,b])legs(i,cells.at(road.x[i],road.z[i]));
    for(const s of [-1,1]){
      // The main cable hangs in a parabola. Outside the towers it runs down to the deck.
      const top=(i:number)=>{
        const u=road.s[i];if(u>=road.s[a]&&u<=road.s[b]){const t=(u-road.s[a])/(road.s[b]-road.s[a])*2-1;return 5+(height-4.6-5)*t*t+(road.y[a]+(road.y[b]-road.y[a])*(t+1)/2-road.y[i])}
        const t=u<road.s[a]?(u-road.s[ends[0]])/(road.s[a]-road.s[ends[0]]):(road.s[ends[1]]-u)/(road.s[ends[1]]-road.s[b]);return 1+(height-4.6-1)*Math.max(0,t)**1.45;
      };
      for(let i=ends[0];i<ends[1];i++){
        const m=edges(road,i),p=spot(road,i,s*h,top(i)),q=spot(road,i+1,s*h,top(i+1));strut(m,p,q,.24,white);
        if(i%3===0&&top(i)>2){strut(m,spot(road,i,s*(road.half+1.3),.3),p,.055,"#cfd5d6");m.box(...spot(road,i,s*(road.half+1.9),-.9),1.5,.5,.5,grey,beside(road,i,1,0).yaw)}
        if(i%9===0&&top(i)>3)glow.box(p[0],p[1]+.2,p[2],.3,.3,.3,"#ffe9c4");
      }
    }
  }
  // ---- Underpasses: walls close the cutting below the upper road ----
  for(const c of openCrossings){
    if(c.rise>8.4||c.over.name==="Hoshina Skyway")continue;
    const yaw=beside(c.under,c.j,1,0).yaw,cross=beside(c.over,c.i,1,0).yaw,slant=Math.max(.4,Math.abs(Math.sin(cross-yaw))),long=(c.over.half*2+3.2)/slant,m=cells.at(c.x,c.z),base=c.under.y[c.j];
    for(const s of [-1,1]){
      const off=(c.under.half+2.35)*s,nx=Math.cos(yaw),nz=-Math.sin(yaw),x=c.x+nx*off,z=c.z+nz*off;
      m.box(x+nx*s*.5,base-1,z+nz*s*.5,1,c.rise+.2,long,concrete,yaw);
      // Tiled lower half, a band of light and wings that hold back the slope.
      m.box(x-nx*s*.05,base-.3,z-nz*s*.05,.08,2.3,long,"#dfe3e0",yaw);m.box(x-nx*s*.06,base+2,z-nz*s*.06,.1,.16,long,"#2c6fb7",yaw);
      for(let k=0;k<Math.floor(long/5);k++){const e=(k+.5)*5-Math.floor(long/5)*2.5;glow.box(x-nx*s*.35+Math.sin(yaw)*e,base+c.rise-2,z-nz*s*.35+Math.cos(yaw)*e,.22,.14,2.6,"#fff3da",yaw)}
      for(const e of [-1,1])for(let k=0;k<5;k++){
        const d=long/2+1.6+k*3.2,wx=x+Math.sin(yaw)*d*e+nx*s*(.5+k*.25),wz=z+Math.cos(yaw)*d*e+nz*s*(.5+k*.25),ground=terrainAt(wx+nx*s*4.5,wz+nz*s*4.5),up=Math.max(.5,Math.min(c.rise-.6,ground-base+.5));
        m.box(wx,base-1,wz,.7,up+1,3.3,k%2?concrete:"#b3b0a6",yaw);m.box(wx,base+up,wz,.9,.16,3.3,"#cbc8bd",yaw);
      }
    }
    // Height gauge on the approach, as every low bridge has one.
    for(const e of [-1,1]){const x=c.x+Math.sin(yaw)*(long/2+.1)*e,z=c.z+Math.cos(yaw)*(long/2+.1)*e;for(let k=-6;k<6;k++)m.box(x+Math.cos(yaw)*(k+.5)*1.2,base+c.rise-1.62,z-Math.sin(yaw)*(k+.5)*1.2,1.2,.42,.12,k%2?"#f2c21a":"#191b1d",yaw)}
  }
  // ---- Yards ----
  const stations=new Merge();
  for(const pad of pads){
    const m=cells.at(pad.x,pad.z),at=(out:number,along:number)=>beside(pad.road,pad.mid,pad.side,out,along),half=(pad.to-pad.from)/2,box=(out:number,along:number,up:number,w:number,h:number,d:number,color:string,into=m)=>{const p=at(out,along);into.box(p.x,p.y+padRise+up,p.z,w,h,d,color,p.yaw)};
    // Kerb and a planted bed at the back and the ends.
    for(let e=-half+1;e<half;e+=2){box(pad.depth+.1,e,-.3,.3,.46,2.02,"#c9c6bc");box(pad.depth+1,e,-.3,1.5,.7,2.02,"#5c4a33");const b=at(pad.depth+1,e);m.bush(b.x,b.y+.36,b.z,1.5,.62+.16*Math.abs((e*7|0)%3),2.15,["#4a7038","#557d3c","#41662f"][Math.abs(e*3|0)%3],b.yaw,Math.abs(e|0)%3?"":["#e46a9a","#f3f0ea","#e9b93a"][Math.abs(e|0)%9/3|0],e)}
    for(const s of [-1,1])for(let o=3.5;o<pad.depth;o+=2)box(o,s*(half+.1),-.3,2.02,.46,.3,"#c9c6bc");
    if(pad.kind==="meet"){
      for(const o of [9.5,24.6])for(let k=-7;k<7;k++)box(o,k*4+2,0,5.2,.012,.12,"#e9e9e4");
      // String lights, banners and a stage for the night.
      for(const s of [-1,1]){box(16.8,s*(half-1),0,.16,6.4,.16,"#33383b");box(4.2,s*(half-1),0,.16,6.4,.16,"#33383b");box(3.6,s*(half-3),.1,.07,4.4,1.1,pad.tone);box(3.6,s*(half-3),0,.12,4.8,.12,"#dfe2e2")}
      for(let k=-27;k<=27;k+=1.5){const p=at(16.8,k),sag=1.1*(1-(k/28)**2);glow.box(p.x,p.y+6.3-sag,p.z,.14,.14,.14,["#ffd9a0","#ff8f7a","#9fd4ff"][Math.abs(k/1.5|0)%3])}
      continue;
    }
    // Filling station: canopy on four columns, two islands, a shop and a price board.
    const tone=pad.tone;
    for(const along of [-11.5,11.5])for(const out of [5,20.2]){box(out,along,0,.5,5.4,.5,"#e9ebea");box(out,along,0,.9,.5,.9,"#8b8f90")}
    box(12.6,0,5.4,20.4,.95,30,"#f3f4f2");box(12.6,0,5.62,20.7,.42,30.3,tone);box(12.6,0,5.36,20.2,.05,29.8,"#dfe3e2");
    for(const out of [7.2,12.6,18])for(const along of [-10,-3.4,3.4,10])box(out,along,5.3,1.3,.06,1.3,"#fff6e2",glow);
    for(const out of [8.6,16.6]){
      box(out,0,0,1.5,.2,20,"#d3d0c5");for(const along of [-9.6,9.6]){box(out,along,.2,.16,.9,.16,"#f2c21a");box(out,along,.9,.2,.14,.2,"#1b1d1f")}
    }
    const shop=(out:number,along:number,up:number,w:number,h:number,d:number,color:string)=>box(out,along,up,w,h,d,color);
    shop(25.4,0,-.3,5.2,4.5,19,"#e8e5dc");shop(25.4,0,4.1,5.8,.5,19.6,tone);shop(25.4,0,4.6,5,.25,18.8,"#5c6062");
    for(let k=-3;k<=3;k++){shop(22.72,k*2.45,.45,.1,2.7,2.2,"#35505c");shop(22.68,k*2.45+1.22,.3,.12,3,.12,"#d9dcdb")}
    for(let k=-3;k<=3;k++)box(22.9,k*2.45,2.95,.12,.16,1.8,"#fff1d2",glow);
    shop(22.5,6.6,0,.5,.45,1.6,"#a9ada9");shop(22.55,-7.4,0,.7,1.8,1.1,"#c8202a");shop(22.3,-7.4,.5,.05,1,.8,"#dfeaf0");
    shop(26.5,-5,4.85,1.6,1.1,1.6,"#c8cbc9");shop(26.5,2,4.85,1.4,.9,1.4,"#c8cbc9");
    // Air and water point, and bays by the shop.
    box(21,13.4,0,.5,1.3,.5,tone);box(21,13.4,1.3,.3,.3,.3,"#2b2f31");for(let k=0;k<4;k++)box(21.2,-11.4+k*3,0,4.4,.012,.1,"#eeeeea");
    void stations;
  }
  for(const p of fuelPumps){
    const m=cells.at(p.x,p.z),c=Math.cos(p.yaw),s=Math.sin(p.yaw),box=(a:number,e:number,u:number,w:number,h:number,d:number,color:string,into=m)=>into.box(p.x+a*c+e*s,p.y+u,p.z-a*s+e*c,w,h,d,color,p.yaw);
    box(0,0,.2,.62,1.95,1.1,"#eceeec");box(0,0,2.15,.7,.34,1.2,p.pad.tone);box(0,0,.2,.68,.4,1.16,p.pad.tone);
    for(const q of [-1,1]){box(q*.32,0,1.42,.03,.44,.74,"#10202a");box(q*.335,0,1.56,.02,.14,.5,"#7df0c8",glow);for(const e of [-.34,0,.34]){box(q*.35,e,.78,.1,.4,.13,["#1d8a4c","#20262a","#d8302a"][Math.round(e*3)+1]);box(q*.39,e,.62,.05,.26,.05,"#15181a")}box(q*.2,.62,.5,.07,1.5,.07,"#15181a")}
  }
  // Red lamps that warn aircraft.
  for(const t of openTowers)if(t.height>95)warning.box(t.x,t.y+t.height+(t.shape===1?14.4:t.shape===3?8.4:1.2),t.z,.9,.9,.9,"#ff2a1e");
  return {solids:cells.geometries(),glow:glow.geometry(),warning:warning.geometry()};
}

/** Asphalt of every yard, in the same form as the road ribbons, so it is laid and shines alike. */
export function yardRibbons(){
  return pads.map(pad=>{
    const {road,side}=pad,position:number[]=[],normal:number[]=[],lane:number[]=[],uv:number[]=[],index:number[]=[],cols=6,rows=Math.ceil((pad.to-pad.from)/4);
    for(let r=0;r<=rows;r++)for(let c=0;c<=cols;c++){
      const along=-(pad.to-pad.from)/2+(pad.to-pad.from)*r/rows,out=c===0?-.06:pad.depth*c/cols,p=beside(road,pad.mid,side,out,along);
      position.push(p.x,p.y+(c===0?.004:padRise),p.z);normal.push(0,1,0);lane.push(out,along,400,0);uv.push(p.x/5.5,p.z/5.5);
      if(r<rows&&c<cols){const k=r*(cols+1)+c,n=k+cols+1;if(side>0)index.push(k,n,k+1,k+1,n,n+1);else index.push(k,k+1,n,k+1,n+1,n)}
    }
    const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(position,3));g.setAttribute("normal",new T.Float32BufferAttribute(normal,3));g.setAttribute("uv",new T.Float32BufferAttribute(uv,2));g.setAttribute("lane",new T.Float32BufferAttribute(lane,4));g.setIndex(index);
    // Whichever way the road runs, the paving faces up.
    const a=new T.Vector3().fromBufferAttribute(g.attributes.position,index[0]),b=new T.Vector3().fromBufferAttribute(g.attributes.position,index[1]),c=new T.Vector3().fromBufferAttribute(g.attributes.position,index[2]);
    if(b.sub(a).cross(c.sub(a)).y<0){for(let i=0;i<index.length;i+=3){const t=index[i+1];index[i+1]=index[i+2];index[i+2]=t}g.setIndex(index)}
    g.computeBoundingSphere();
    // White light from the canopy, warm light from the strings over the meet.
    const at=g.attributes.position,lit=new Float32Array(at.count),middle=beside(road,pad.mid,side,pad.kind==="fuel"?12.6:16.8);
    for(let i=0;i<at.count;i++){const dx=at.getX(i)-middle.x,dz=at.getZ(i)-middle.z,along=dx*Math.sin(pad.yaw)+dz*Math.cos(pad.yaw),out=dx*Math.cos(pad.yaw)-dz*Math.sin(pad.yaw);lit[i]=pad.kind==="fuel"?1.5*Math.exp(-((along/15)**4)-((out/11)**4)):.8*Math.exp(-((along/27)**4)-((out/10)**2))}
    g.setAttribute("lampLit",new T.BufferAttribute(lit,1));return g;
  });
}

/** Price boards at the roadside and the name over every canopy. */
export function stationSigns(){
  const canvas=document.createElement("canvas");canvas.width=1024;canvas.height=1024;const x=canvas.getContext("2d")!;
  const rows=fuelStations.length+1;
  fuelStations.forEach((s,i)=>{
    const y=i*128;x.fillStyle=s.tone;x.fillRect(0,y,1024,128);x.fillStyle="rgba(0,0,0,.25)";x.fillRect(0,y+118,1024,10);x.fillStyle="#fff";x.textBaseline="middle";x.textAlign="left";x.font="italic 800 78px Arial, sans-serif";x.fillText("APEX FUEL",40,y+62);
    x.font="600 34px Arial, sans-serif";x.textAlign="right";x.fillText(s.name.toUpperCase(),984,y+46,380);x.font="500 26px Arial, sans-serif";x.fillText("OPEN 24 H",984,y+86);
  });
  {const y=(rows-1)*128;x.fillStyle="#11181c";x.fillRect(0,y,1024,128);x.textBaseline="middle";[["REGULAR","168"],["PREMIUM","179"],["DIESEL","147"]].forEach(([n,p],k)=>{const u=k*341;x.textAlign="left";x.fillStyle="#cfd8dc";x.font="700 34px Arial, sans-serif";x.fillText(n,u+20,y+30);x.fillStyle=["#ffd34a","#ff7a5c","#7ee3a3"][k];x.font="800 78px Arial, sans-serif";x.fillText(p,u+20,y+84)})}
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  const position:number[]=[],normal:number[]=[],uv:number[]=[],posts=new Cells();
  const board=(px:number,py:number,pz:number,yaw:number,w:number,h:number,row:number,u0=0,u1=1)=>{
    // Readable from `yaw`: its face looks along (sin, cos).
    const rx=Math.cos(yaw),rz=-Math.sin(yaw),v1=1-row*128/1024,v0=v1-128/1024;
    for(const [a,b,u,v] of [[-1,0,u0,v0],[1,0,u1,v0],[1,1,u1,v1],[-1,0,u0,v0],[1,1,u1,v1],[-1,1,u0,v1]]){position.push(px+rx*a*w/2,py+b*h,pz+rz*a*w/2);normal.push(Math.sin(yaw),0,Math.cos(yaw));uv.push(u,v)}
  };
  fuelStations.forEach((s,i)=>{
    const face=s.yaw+(s.side>0?1:-1)*Math.PI/2,front=beside(s.road,s.mid,s.side,2.2),fx=Math.sin(face),fz=Math.cos(face);
    for(const e of [-9.5,9.5]){const p=beside(s.road,s.mid,s.side,2.2,e);void p;}
    board(front.x+fx*.05,front.y+5.5,front.z+fz*.05,face,11,.78,i);
    const shop=beside(s.road,s.mid,s.side,22.62);board(shop.x,shop.y+3.52,shop.z,face,9,.62,i);
    for(const along of [-25.5]){
      const p=beside(s.road,s.mid,s.side,3.1,along),m=posts.at(p.x,p.z);
      m.box(p.x,p.y-.4,p.z,2.5,.7,.9,"#9a978d",p.yaw);m.box(p.x,p.y,p.z,2.2,7.6,.34,"#e9ebea",p.yaw);m.box(p.x,p.y+7.6,p.z,2.4,.16,.5,s.tone,p.yaw);
      for(const way of [0,Math.PI]){const a=p.yaw+way,ox=Math.sin(a)*.18,oz=Math.cos(a)*.18;board(p.x+ox,p.y+6.3,p.z+oz,a,2.1,1.1,i,.02,.56);for(let k=0;k<3;k++)board(p.x+ox,p.y+4.9-k*1.3,p.z+oz,a,2.1,1.1,rows-1,k/3+.01,(k+1)/3-.01)}
    }
  });
  const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(position,3));g.setAttribute("normal",new T.Float32BufferAttribute(normal,3));g.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
  return {signs:g,map,posts:posts.geometries()};
}
