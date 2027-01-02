import {houseSteps,houseType,houseTypes} from "./Facades";
import * as T from "three";
import {Cells} from "./OpenWorldBuild";
import {cityArea,openBuildings,openHouses,pavement,type Building} from "./OpenWorldMap";
import {seededRandom} from "./LookoutCorridor";

type Shader=Parameters<T.Material["onBeforeCompile"]>[0];
export const noiseGlsl=`
  float landHash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  float landNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(landHash(i),landHash(i+vec2(1.,0.)),f.x),mix(landHash(i+vec2(0.,1.)),landHash(i+vec2(1.)),f.x),f.y);}`;

/** Scanned fronts: windows per picture, their real size and where a pier starts. */
const fronts=[
  {bays:6,floors:6,bay:3.7,floor:3.45,u:.0803,v:.084},
  {bays:6,floors:6,bay:4,floor:3.5,u:.0803,v:.084},
  {bays:16,floors:12,bay:2.3,floor:3.4,u:.034,v:.003},
  {bays:14,floors:8,bay:1.75,floor:3.7,u:0,v:.003},
];
/** Map a building's style to its front: 0 stone fins, 1 brick, 2 glass, 3 dark brick. */
const frontOf=[2,0,3,1];
const shopHeight=4.3;

/** A plot: `street` is its own pavement height, `plain` leaves out balconies. */
export type TownBuilding=Building&{street?:number;plain?:boolean};

class Skin{
  position:number[]=[];normal:number[]=[];uv:number[]=[];color:number[]=[];
  quad(p:number[][],n:number[],uv:number[][],c:T.Color){
    for(const i of [0,1,2,0,2,3]){this.position.push(...p[i]);this.normal.push(...n);this.uv.push(...uv[i]);this.color.push(c.r,c.g,c.b)}
  }
  geometry(){
    const g=new T.BufferGeometry();
    for(const [name,size] of [["position",3],["normal",3],["uv",2],["color",3]] as const)g.setAttribute(name,new T.Float32BufferAttribute(this[name],size));
    g.computeBoundingSphere();return g;
  }
}
const sides=[[0,1],[1,0],[0,-1],[-1,0]] as const;

/** Every building: scanned walls, see-into shops, balconies and rooftop plant. */
/** With `shopsOnly` the walls, roofs' fittings and balconies are left to cityFacades(). */
export function townGeometry(list:readonly TownBuilding[]=openBuildings,shopsOnly=false){
  const walls=fronts.map(()=>new Skin()),hoshinaShops=new Skin(),berlinFronts=new Skin(),roofs=new Skin(),trim=new Cells(),glass=new Cells(),random=seededRandom(8123),c=new T.Color();
  const stone=["#a39d90","#8d5f4b","#c9ccca","#4c4a49"];
  list.forEach((b,id)=>{
    const street=b.street??pavement,which=frontOf[b.style],f=fronts[which],m=trim.at(b.x,b.z),base=street+shopHeight,edge=stone[b.style];
    const shops=b.berlin?berlinFronts:hoshinaShops,total=Math.max(1,Math.round((b.y+b.height-base)/f.floor)),step=total>9?Math.round(total*(.45+.25*b.tint)):total;
    const shift=(b.tint*7|0)/f.bays;
    // Shops wrap the ground floor. Their fronts are drawn by a room shader.
    c.setHSL(b.tint,.5,.5);
    for(const [nx,nz] of sides){
      const wide=nx?b.halfZ:b.halfX,deep=(nx?b.halfX:b.halfZ)+.06,units=Math.max(2,Math.round(wide*2/5)),p=(s:number,y:number)=>[b.x+nx*deep+nz*s*wide,y,b.z+nz*deep-nx*s*wide];
      shops.quad([p(-1,street),p(1,street),p(1,base),p(-1,base)],[nx,0,nz],[[id*4,0],[id*4+units,0],[id*4+units,1],[id*4,1]],c);
    }
    for(const [sx,sz] of [[-1,-1],[1,-1],[1,1],[-1,1]])m.box(b.x+sx*b.halfX,street,b.z+sz*b.halfZ,.62,shopHeight,.62,edge);
    m.box(b.x,base-.2,b.z,b.halfX*2+.5,.34,b.halfZ*2+.5,edge);
    if(shopsOnly){
      for(const {to,hx,hz} of houseSteps(b,id)){const top=base+to*houseTypes[houseType(b,id)].storey;c.set("#77756f");roofs.quad([[b.x-hx,top,b.z+hz],[b.x+hx,top,b.z+hz],[b.x+hx,top,b.z-hz],[b.x-hx,top,b.z-hz]],[0,1,0],[[0,0],[1,0],[1,1],[0,1]],c)}
      return;
    }
    let y=base;
    for(const [from,to,scale] of step<total?[[0,step,1],[step,total,.78]] as const:[[0,total,1]] as const){
      const hx=b.halfX*scale,hz=b.halfZ*scale,top=base+to*f.floor;y=base+from*f.floor;
      for(const [nx,nz] of sides){
        const wide=nx?hz:hx,deep=nx?hx:hz,bays=Math.max(2,Math.round(wide*2/f.bay)),p=(s:number,h:number)=>[b.x+nx*deep+nz*s*wide,h,b.z+nz*deep-nx*s*wide];
        const u0=f.u+shift,u1=u0+bays/f.bays,v0=f.v+from/f.floors,v1=v0+(to-from)/f.floors,tone=.86+b.tint*.24;
        c.setRGB(tone,tone*(1-.03*(id%3)),tone*(1-.05*(id%3)));
        walls[which].quad([p(-1,y),p(1,y),p(1,top),p(-1,top)],[nx,0,nz],[[u0,v0],[u1,v0],[u1,v1],[u0,v1]],c);
      }
      // Parapet, coping and a gravel roof.
      for(const [w,d,x,z] of [[hx*2+.3,.3,0,hz],[hx*2+.3,.3,0,-hz],[.3,hz*2+.3,hx,0],[.3,hz*2+.3,-hx,0]])m.box(b.x+x,top-.15,b.z+z,w,1.15,d,edge);
      c.set("#77756f");roofs.quad([[b.x-hx,top,b.z+hz],[b.x+hx,top,b.z+hz],[b.x+hx,top,b.z-hz],[b.x-hx,top,b.z-hz]],[0,1,0],[[0,0],[1,0],[1,1],[0,1]],c);
      y=top;
    }
    const scale=step<total?.78:1,hx=b.halfX*scale,hz=b.halfZ*scale;
    // Stair house, chillers, a water tank and masts.
    m.box(b.x-hx*.35,y,b.z+hz*.3,hx*.6,3,hz*.55,"#aaa79e");m.box(b.x-hx*.35,y+3,b.z+hz*.3,hx*.6+.4,.2,hz*.55+.4,"#7f7d77");
    for(let k=0;k<2+id%3;k++){const x=b.x+hx*(.05+.24*k),z=b.z-hz*(.35+.2*(k%2));m.box(x,y+.25,z,1.7,1.3,1.2,"#c8cbc9");m.box(x,y+1.55,z,1.1,.12,.9,"#3c4042");m.box(x,y,z,1.5,.25,1,"#55585a")}
    if(id%2){const x=b.x+hx*.55,z=b.z+hz*.5;for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]])m.box(x+i*.8,y,z+j*.8,.12,1.7,.12,"#70757a");for(let k=0;k<3;k++)m.box(x,y+1.7,z,2,1.9,2,"#d9dcd8",k*Math.PI/6)}
    if(total>9){m.box(b.x-hx*.35,y+3,b.z+hz*.3,.2,8,.2,"#c23a2b");m.box(b.x-hx*.35,y+11,b.z+hz*.3,.35,.3,.35,"#ff5a40")}
    // Homes over shops get balconies, washing poles and wall units.
    if((which===0||which===1)&&total<=9&&id%5!==0&&!b.plain)for(const [nx,nz] of sides){
      if((nx+nz)*(id%2?1:-1)<0)continue;
      const wide=nx?b.halfZ:b.halfX,deep=nx?b.halfX:b.halfZ,span=f.bay*(b.tint>.5?2:3),off=wide*.36*(id%3-1);
      for(let k=0;k<total;k++){
        const h=base+k*f.floor+.12,at=(s:number,o:number)=>[b.x+nx*(deep+o)+nz*s,b.z+nz*(deep+o)-nx*s],q=at(off,.62),r=at(off,1.2),w=(a:number,d:number)=>nx?[d,a]:[a,d];
        const [w1,d1]=w(Math.min(span,wide*1.2),1.3),[w2,d2]=w(Math.min(span,wide*1.2),.07);
        m.box(q[0],h,q[1],w1,.17,d1,"#b5b1a6");m.box(r[0],h+1.05,r[1],w2,.07,d2,"#4b5052");
        glass.at(b.x,b.z).box(r[0],h+.2,r[1],w2,.82,d2*.5,"#8fa7ad");
        if((k+id)%3===0){const a=at(off+span*.28,.45);m.box(a[0],h+.17,a[1],...((nx?[.36,.62,.85]:[.85,.62,.36]) as [number,number,number]),"#dfe1dc")}
      }
    }
    // Upright shop signs on brackets.
    if(id%3===1&&!b.plain){const s=id%2?1:-1,h=Math.min(8,total*f.floor*.6);m.box(b.x+b.halfX+.62,base+.7,b.z+s*b.halfZ*.62,1.05,h,.26,["#b82f26","#1f4f93","#e9e6db","#1c6a47"][id%4]);m.box(b.x+b.halfX+.1,base+1.2,b.z+s*b.halfZ*.62,.3,.12,.12,"#555b5e");m.box(b.x+b.halfX+.62,base+.62,b.z+s*b.halfZ*.62,1.15,.1,.34,"#2f3335")}
    void random;
  });
  return {walls:walls.map(w=>w.geometry()),shops:hoshinaShops.geometry(),berlinShops:berlinFronts.geometry(),roofs:roofs.geometry(),trim:trim.geometries(),glass:glass.geometries()};
}

/** Farmhouses: plaster and cedar boards under deep tiled roofs. */
export function houseGeometry(){
  const solid=new Cells(),glass=new Cells(),tiles=new Skin(),c=new T.Color();
  for(const h of openHouses){
    const m=solid.at(h.x,h.z),panes=glass.at(h.x,h.z),yaw=h.turn?Math.PI/2:0,s=Math.sin(yaw),k=Math.cos(yaw),{w,d,y}=h,two=h.style===1;
    const plaster=["#cfc5b0","#ded8ca","#b9ab93"][h.style],board=["#4a3626","#5b4632","#3b3029"][h.style],storey=2.9,tall=two?5.7:3.1;
    const at=(a:number,b:number,e:number)=>[h.x+a*k+e*s,y+b,h.z-a*s+e*k];
    const box=(a:number,b:number,e:number,ww:number,hh:number,dd:number,color:string,into=m)=>{const p=at(a,b,e);into.box(p[0],p[1],p[2],ww,hh,dd,color,yaw)};
    box(0,-1.5,0,w+.2,1.9,d+.2,"#86837a");box(0,.4,0,w-.5,tall,d-.5,plaster);
    // Dark cedar wainscot with battens, corner posts and beams.
    box(0,.4,0,w-.42,1,d-.42,board);
    for(let i=0;i<=Math.round(w/.6);i++)for(const e of [-1,1])box(-w/2+.27+i*(w-.54)/Math.round(w/.6),.4,e*(d/2-.2),.05,1,.03,"#2c2119");
    for(const a of [-1,1])for(const e of [-1,1])box(a*(w/2-.25),.4,e*(d/2-.25),.2,tall,.2,"#33251a");
    for(const e of [-1,1]){box(0,.4+tall-.24,e*(d/2-.24),w-.5,.2,.1,"#33251a");if(two)box(0,.4+storey-.1,e*(d/2-.24),w-.5,.2,.1,"#33251a")}
    for(let floor=0;floor<(two?2:1);floor++)for(const e of [-1,1])for(let i=-1;i<=1;i++){
      if((i+floor+(e>0?0:1))%3===0&&floor===0)continue;
      const a=i*w*.29,v=.4+floor*storey+(floor?.75:.55),hh=floor?1.25:1.85,ww=w*.2;
      box(a,v,e*(d/2-.23),ww,hh,.04,"#75898f",panes);
      for(const o of [-1,0,1])box(a+o*ww/2,v,e*(d/2-.2),.07,hh,.07,"#2f3436");
      for(const o of [0,1])box(a,v+o*hh-.04,e*(d/2-.2),ww+.1,.08,.1,"#2f3436");
      box(a+ww*.68,v,e*(d/2-.19),ww*.3,hh,.06,board);
    }
    for(const e of [-1,1]){box(e*(w/2-.23),1.15,-d*.05,.04,1.2,d*.34,"#75898f",panes);for(const o of [-1,0,1])box(e*(w/2-.2),1.15,-d*.05+o*d*.17,.08,1.2,.07,"#2f3436");box(e*(w/2-.2),1.08,-d*.05,.12,.08,d*.36,"#2f3436");box(e*(w/2-.2),2.33,-d*.05,.12,.08,d*.36,"#2f3436")}
    // Veranda deck, step stone, air conditioner and gas bottles.
    box(0,.05,d/2+.45,w*.7,.32,1.1,"#76583c");box(0,-.3,d/2+1.35,1.3,.42,.6,"#8b887f");
    box(w/2+.12,.5,-d*.2,.36,.62,.85,"#e0e1db");for(const o of [0,.38])box(w/2+.1,.35,d*.22+o,.3,1.1,.3,"#b9bdbd");
    const roof=(eaveW:number,eaveD:number,low:number,high:number,innerW:number,innerD:number,tone:number[])=>{
      c.setRGB(tone[0],tone[1],tone[2]);
      // Four tiled slopes with a slight upward sweep at the corners.
      for(const [nx,nz] of sides){
        const ew=nx?eaveD:eaveW,ed=nx?eaveW:eaveD,iw=nx?innerD:innerW,id=nx?innerW:innerD,slope=Math.hypot(ed-id,high-low);
        const p=(a:number,b:number,out:number)=>nx?at(nx*out,b,-nx*a):at(nz*a,b,nz*out),parts=4;
        for(let i=0;i<parts;i++){
          const a=i/parts*2-1,b=(i+1)/parts*2-1,lift=(q:number)=>low+.22*q**4,o=[p(a*ew,lift(a),ed),p(b*ew,lift(b),ed),p(b*iw,high,id),p(a*iw,high,id)];
          const n=nx?[nx*(high-low),ed-id,0]:[0,ed-id,nz*(high-low)],l=Math.hypot(...n),t=[n[0]*k/l+n[2]*s/l,n[1]/l,-n[0]*s/l+n[2]*k/l];
          tiles.quad(o,t,[[a*ew/3,0],[b*ew/3,0],[b*iw/3,slope/3],[a*iw/3,slope/3]],c);
          const under=[p(b*ew,lift(b)-.16,ed),p(a*ew,lift(a)-.16,ed),p(a*iw,low+.05,id-.2),p(b*iw,low+.05,id-.2)];m.quad(under[0],under[1],under[2],under[3],"#4a392a");
          m.quad(p(a*ew,lift(a)-.16,ed),p(b*ew,lift(b)-.16,ed),p(b*ew,lift(b),ed),p(a*ew,lift(a),ed),"#3a3d40");
        }
      }
    };
    const tone=[[.62,.66,.72],[.5,.52,.55],[.7,.6,.54]][h.style],eave=.4+tall;
    if(two)roof(w/2+.8,d/2+.8,.4+storey-.25,.4+storey+.35,w/2-.3,d/2-.3,tone);
    // Hipped lower roof under a gabled top, the classic farmhouse shape.
    const ridge=eave+d*.4;roof(w/2+.95,d/2+1.05,eave-.12,eave+d*.17,w/2-1.3,d*.24,tone);
    c.setRGB(tone[0],tone[1],tone[2]);const gw=w/2-.9,slope=Math.hypot(d*.24,ridge-eave-d*.17),ny=d*.24/slope,no=(ridge-eave-d*.17)/slope;
    for(const e of [-1,1]){
      tiles.quad([at(-e*gw,eave+d*.17,e*d*.24),at(e*gw,eave+d*.17,e*d*.24),at(e*gw,ridge,0),at(-e*gw,ridge,0)],[no*e*s,ny,no*e*k],[[0,0],[gw*2/3,0],[gw*2/3,slope/3],[0,slope/3]],c);
      const g=[at(e*(gw-.35),eave+d*.17,d*.22),at(e*(gw-.35),eave+d*.17,-d*.22),at(e*(gw-.35),ridge-.1,0)];
      m.quad(g[0],e>0?g[1]:g[2],e>0?g[2]:g[1],e>0?g[2]:g[1],plaster);
      box(e*gw,ridge-.05,0,.3,.42,.34,"#2c3033");
    }
    box(0,ridge-.06,0,gw*2+.1,.26,.32,"#34383b");box(0,ridge+.2,0,gw*2,.1,.2,"#24282a");
  }
  return {solid:solid.geometries(),glass:glass.geometries(),tiles:tiles.geometry()};
}

/** Shop fascia artwork, one row per trade. */
const openShops:[string,string,string,string][]=[["#f4f1e8","#1d2a24","喫茶 ひかり","COFFEE & CAKE"],["#a8261d","#fff4dc","らーめん 龍","RAMEN RYU"],["#17406f","#ffffff","星名薬局","PHARMACY"],["#20231f","#e8c77a","寿司 まさ","SUSHI MASA"],["#e9e3d3","#7a2f1c","パン工房","BAKERY"],["#0f6a4a","#ffffff","ほしなマート","HOSHINA MART"],["#2b2b2f","#f2f2f2","BOOKS 青空","AOZORA BOOKS"],["#efb233","#2a1d0c","カレー太陽","CURRY SUN"]];
/** Trades of the second town. */
export const berlinShops:typeof openShops=[["#f0e6d2","#5a2f1c","BÄCKEREI","BROT & KUCHEN"],["#7d1f28","#ffe9b8","KINO","PROGRAMM HEUTE"],["#1f5a3c","#ffffff","APOTHEKE","TAG & NACHT"],["#1c2e57","#ffd98a","HOTEL","ZIMMER FREI"],["#e7b53a","#1f1a12","SPÄTI","24 H OFFEN"],["#f2efe6","#1d4a63","OPTIKER","BRILLEN"],["#2d3f2c","#f3e7c8","CAFÉ","FRÜHSTÜCK"],["#efe9dd","#8c2f4a","BLUMEN","STRÄUSSE"]];
export function shopSigns(rows=openShops){
  const canvas=document.createElement("canvas");canvas.width=1024;canvas.height=1024;const x=canvas.getContext("2d")!;
  rows.forEach(([bg,fg,a,b],i)=>{
    const y=i*128;x.fillStyle=bg;x.fillRect(0,y,1024,128);x.fillStyle="rgba(0,0,0,.18)";x.fillRect(0,y+116,1024,12);
    x.fillStyle=fg;x.textAlign="left";x.textBaseline="middle";x.font="700 70px 'Yu Gothic','Hiragino Sans','Noto Sans JP',sans-serif";x.fillText(a,70,y+62,520);
    x.font="600 34px Arial,sans-serif";x.fillText(b,630,y+64,340);
  });
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;return map;
}

/** Scanned wall with glass that mirrors the sky by day and glows by night. */
export function frontMaterial(which:number,color:T.Texture,relief:T.Texture,night:{value:number}){
  const f=fronts[which],material=new T.MeshStandardMaterial({map:color,normalMap:relief,vertexColors:true,roughness:1,metalness:1,envMapIntensity:1.15});
  const bays={value:new T.Vector4(f.bays,f.floors,f.u,f.v)};
  material.onBeforeCompile=s=>{
    s.uniforms.bays=bays;s.uniforms.night=night;
    s.vertexShader=s.vertexShader.replace("#include <common>","#include <common>\nvarying vec3 wallPoint;").replace("#include <begin_vertex>","#include <begin_vertex>\nwallPoint=position;");
    s.fragmentShader=s.fragmentShader.replace("#include <common>","#include <common>\nuniform vec4 bays;uniform float night;varying vec3 wallPoint;"+noiseGlsl)
      .replace("#include <map_fragment>",`vec4 wall=texture2D(map,vMapUv);vec3 packed_=texture2D(normalMap,vMapUv).xyz;
        float pane=1.-smoothstep(.10,.19,packed_.z);
        vec2 room=floor((vMapUv-bays.zw)*bays.xy)+floor(wallPoint.xz*.07);float lived=landHash(room),shadeDown=landHash(room+7.);
        // Curtains and blinds differ from room to room.
        vec3 inside=mix(wall.rgb*1.1+vec3(.015,.025,.035),vec3(.34,.33,.30),step(.72,shadeDown)*.75);
        // Rain marks and soot below sills keep walls from looking new.
        float grime=landNoise(vec2((wallPoint.x+wallPoint.z)*1.7,wallPoint.y*.16))*.6+landNoise(wallPoint.xz*.3+wallPoint.y*.21)*.4;
        diffuseColor.rgb*=mix(wall.rgb*(.50+.28*grime),inside,pane);`)
      .replace("#include <color_fragment>","diffuseColor.rgb*=mix(vColor,vec3(1.),pane);")
      .replace("#include <roughnessmap_fragment>","float roughnessFactor=mix(max(.6,packed_.z*.4+.6),.045+.05*lived,pane);")
      .replace("#include <metalnessmap_fragment>","float metalnessFactor=pane*.30*(1.-.6*step(.72,shadeDown));")
      .replace("#include <normal_fragment_maps>",`vec2 bump=packed_.xy*2.-1.;normal=normalize(tbn*vec3(bump*mix(1.25,.25,pane)+pane*(vec2(lived,shadeDown)-.5)*.018,1.));`)
      .replace("#include <emissivemap_fragment>",`totalEmissiveRadiance+=pane*night*step(.46,lived)*mix(vec3(1.,.67,.34),vec3(.72,.86,1.),step(.86,lived))*(.35+.65*shadeDown);`);
  };
  return material;
}

/** Ground floors: a ray cast into a furnished room behind each shop window. */
export function shopMaterial(signs:T.Texture,night:{value:number}){
  const material=new T.MeshStandardMaterial({map:signs,vertexColors:true,roughness:.5,metalness:0,envMapIntensity:1.2});
  material.onBeforeCompile=s=>{
    s.uniforms.night=night;
    s.vertexShader=s.vertexShader.replace("#include <common>","#include <common>\nvarying vec3 shopPoint,shopOut;").replace("#include <begin_vertex>","#include <begin_vertex>\nshopPoint=position;shopOut=normal;");
    s.fragmentShader=s.fragmentShader.replace("#include <common>","#include <common>\nuniform float night;varying vec3 shopPoint,shopOut;"+noiseGlsl)
      .replace("#include <map_fragment>",`
        float unit=floor(vMapUv.x),along=fract(vMapUv.x)*5.,up=vMapUv.y*${shopHeight.toFixed(1)},trade=floor(landHash(vec2(unit,3.))*8.),pick=landHash(vec2(unit,9.));
        float soft=fwidth(vMapUv.x)*5.+.004,softY=fwidth(vMapUv.y)*4.3+.004;
        vec2 signUv=vec2(along/5.,(7.-trade+clamp((up-3.15)/.95,.02,.98))/8.);
        vec3 fascia=textureGrad(map,signUv,dFdx(vMapUv)*vec2(1.,.55),dFdy(vMapUv)*vec2(1.,.55)).rgb;
        float isSign=smoothstep(3.12,3.12+softY,up)*(1.-smoothstep(4.08,4.08+softY,up));
        // Frames: outer posts, a door leaf and a stone plinth.
        float bar=min(min(along,5.-along)-.11,min(abs(along-1.75),abs(along-3.35))-.035);
        bar=min(bar,min(up-.32-.28*step(1.75,along)*step(along,3.35)*-1.,3.05-up));bar=min(bar,abs(up-2.42)-.03);
        float pane=smoothstep(0.,soft,bar)*(1.-isSign)*step(up,3.12);
        vec3 look=normalize(shopPoint-cameraPosition),side=vec3(shopOut.z,0.,-shopOut.x);
        vec3 ray=vec3(dot(look,side),look.y,max(.02,-dot(look,shopOut)));vec3 room=vec3(5.,3.05,4.6);
        vec3 at=vec3(along,up,0.),reachTo=(step(vec3(0.),ray)*room-at)/(ray+vec3(1e-4)*(step(vec3(0.),ray)*2.-1.));float hitAt=min(reachTo.x,min(reachTo.y,reachTo.z));vec3 hit=at+ray*hitAt;
        vec3 wallTone=mix(vec3(.55,.46,.36),mix(vec3(.62,.60,.56),vec3(.30,.36,.33),step(.7,pick)),step(.35,pick)),inside;
        if(hitAt==reachTo.y)inside=ray.y>0.?vec3(.62)+vec3(1.1,1.,.82)*step(abs(fract(hit.x/1.25)-.5),.09)*step(abs(fract(hit.z/1.5)-.5),.36):mix(vec3(.23,.16,.10),vec3(.34,.33,.31),step(.5,pick))*(.85+.15*step(.04,fract(hit.x*2.)));
        else{vec2 shelf=hitAt==reachTo.z?hit.xy:vec2(hit.z,hit.y);float rack=step(.25,shelf.y)*step(shelf.y,2.3),line=step(.1,fract(shelf.y/.42));
          vec2 item=floor(shelf/vec2(.09,.42));float tint=landHash(item);
          vec3 goods=mix(mix(vec3(.46,.40,.32),vec3(.20,.17,.15),tint),mix(vec3(.42,.13,.09),vec3(.13,.21,.27),landHash(item+3.)),step(.72,landHash(item+8.))*.7)*(.7+.5*landHash(item+4.));
          inside=mix(wallTone,mix(vec3(.16,.11,.07),goods,line*step(fract(shelf.y/.42),.62+.3*tint)),rack*step(.62,landHash(vec2(unit,hitAt==reachTo.z?1.:2.))));}
        // A counter or table stands part way in.
        vec3 mid=at+ray*(1.5/ray.z);float counter=step(mid.y,1.02)*step(.5,mid.x)*step(mid.x,3.9)*step(1.5/ray.z,hitAt);
        inside=mix(inside,vec3(.27,.18,.11)*(mid.y>.96?1.7:.9+.1*sin(mid.x*40.)),counter);
        inside*=exp(-.16*min(hitAt,1.5/ray.z*counter+hitAt*(1.-counter)))*(.62+.38*hit.y/3.);
        vec3 frame=mix(vec3(.05,.055,.06),vec3(.24,.17,.11),step(.55,pick));if(up<.32)frame=vec3(.22,.21,.20);
        diffuseColor.rgb=mix(mix(frame,fascia*.62,isSign),vec3(.012,.016,.018),pane);`)
      .replace("#include <color_fragment>","")
      .replace("#include <roughnessmap_fragment>","float roughnessFactor=mix(.55,.05,pane);")
      .replace("#include <emissivemap_fragment>","totalEmissiveRadiance+=pane*inside*(.30+.75*night)*step(.08,pick)+isSign*fascia*night*.75;");
  };
  return material;
}

/** Adds dust, rain streaks and paving joints to plain vertex-coloured solids. */
/** Street lamps stand every 31 m on the two avenues that cross mid town. Their
 * light is worked out per pixel, so forty lamps cost no more than none. */
export const lampPools=`
  float lampPool(float side,float along){float a=mod(along-24.+15.5,31.)-15.5,b=(side-9.6)/6.6;return exp(-(b*b+a*a/68.));}
  float townLight(vec2 at){
    vec2 town=at-${cityArea.west.toFixed(1)},side=abs(at-${(cityArea.west+2*cityArea.block).toFixed(1)});
    vec2 inside=smoothstep(vec2(-8.),vec2(8.),town)*(1.-smoothstep(vec2(${(cityArea.east-cityArea.west-8).toFixed(1)}),vec2(${(cityArea.east-cityArea.west+8).toFixed(1)}),town));
    return (lampPool(side.x,town.y)+lampPool(side.y,town.x)+.05*(exp(-side.x*side.x/300.)+exp(-side.y*side.y/300.)))*inside.x*inside.y;
  }`;
export function weathered(material:T.MeshStandardMaterial,night:{value:number},scan?:{concrete:T.Texture;relief:T.Texture}){
  if(scan)material.customProgramCacheKey=()=>"weathered-scanned";
  material.onBeforeCompile=s=>{
    s.uniforms.townNight=night;if(scan){s.uniforms.propStone={value:scan.concrete};s.uniforms.propRelief={value:scan.relief}}
    s.vertexShader=s.vertexShader.replace("#include <common>","#include <common>\nvarying vec3 propPoint,propFace;varying float propUp;").replace("#include <begin_vertex>","#include <begin_vertex>\n#ifdef USE_INSTANCING\npropPoint=(instanceMatrix*vec4(position,1.)).xyz;propFace=normalize(mat3(instanceMatrix)*(normal/vec3(dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz),dot(instanceMatrix[1].xyz,instanceMatrix[1].xyz),dot(instanceMatrix[2].xyz,instanceMatrix[2].xyz))));propUp=normal.y;\n#else\npropPoint=position;propUp=normal.y;propFace=normal;\n#endif");
    s.fragmentShader=s.fragmentShader.replace("#include <common>","#include <common>\nvarying vec3 propPoint,propFace;varying float propUp;uniform float townNight;"+(scan?"uniform sampler2D propStone,propRelief;":"")+noiseGlsl+lampPools)
      .replace("#include <emissivemap_fragment>",`#include <emissivemap_fragment>
        if(townNight>.01){
          float lit=townLight(propPoint.xz)*step(propPoint.y,${(cityArea.height+7.6).toFixed(1)});
          totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.74,.46)*townNight*lit*mix(.4,1.5,propFlat);
        }`)
      .replace("#include <color_fragment>",`#include <color_fragment>
        float propFlat=smoothstep(.6,.9,abs(propUp)),propNear=1.-smoothstep(25.,120.,length(vViewPosition));
        float streak=landNoise(vec2((propPoint.x+propPoint.z)*4.3,propPoint.y*.55)),mottle=landNoise(propPoint.xz*1.3+propPoint.y*.7);
        float grit=landNoise((propPoint.xz+propPoint.y)*23.)*propNear;
        float broad=landNoise(propPoint.xz*.19+propPoint.y*.15);
        ${scan?`
        // What a thing is made of follows from its colour: grey is concrete, brown is wood,
        // green is leaf, and near-white is painted steel. Each gets a surface of its own.
        float hi_=max(vColor.r,max(vColor.g,vColor.b)),lo_=min(vColor.r,min(vColor.g,vColor.b)),vivid=(hi_-lo_)/max(hi_,.01);
        float leafy=smoothstep(1.10,1.32,vColor.g/max(vColor.r,.002))*smoothstep(1.15,1.5,vColor.g/max(vColor.b,.002));
        float woody=smoothstep(1.35,1.75,vColor.r/max(vColor.b,.002))*smoothstep(.42,.55,vColor.g/max(vColor.r,.002))*(1.-smoothstep(.30,.42,hi_))*(1.-leafy);
        float stony=(1.-smoothstep(.14,.30,vivid))*smoothstep(.075,.15,hi_)*(1.-smoothstep(.70,.84,hi_)),steely=(1.-smoothstep(.10,.25,vivid))*smoothstep(.70,.84,hi_);
        // Unrolled along the face, whichever way it is turned.
        vec3 face_=normalize(propFace);vec2 run_=length(face_.xz)>.01?normalize(vec2(-face_.z,face_.x)):vec2(1.,0.);
        vec2 skin=propFlat>.5?propPoint.xz:vec2(dot(propPoint.xz,run_),propPoint.y);vec2 skinX=dFdx(skin),skinY=dFdy(skin);
        float propStep=max(length(skinX),length(skinY));vec3 relief_=vec3(0.,0.,1.);
        diffuseColor.rgb*=mix(1.,mix(.84+.24*streak,.90+.17*mottle,propFlat)*(.88+.22*broad),1.-.55*steely);
        if(stony>.02&&propStep<.30){
          // Two sizes of the same scan, blended by noise, so that no tile repeats.
          float blend_=smoothstep(.35,.65,landNoise(skin*.21));
          vec3 a_=textureGrad(propStone,skin*.36,skinX*.36,skinY*.36).rgb,b_=textureGrad(propStone,skin.yx*.17+.37,skinX.yx*.17,skinY.yx*.17).rgb,mean_=textureLod(propStone,skin,11.).rgb;
          diffuseColor.rgb*=mix(vec3(1.),clamp(mix(a_,b_,blend_)/max(mean_,vec3(.01)),vec3(.35),vec3(1.9)),stony*.92);
          relief_=mix(relief_,textureGrad(propRelief,skin*.36,skinX*.36,skinY*.36).xyz*2.-1.,stony*propNear);
          // Rain runs down from every edge, and formwork leaves its joints.
          float drip=smoothstep(.52,.80,landNoise(vec2(skin.x*2.3,skin.y*.10)))*(1.-propFlat);diffuseColor.rgb*=1.-.26*drip*stony;
          vec2 joint=abs(fract(skin/vec2(3.6,2.4)+.5)-.5)*vec2(3.6,2.4);float seam=(1.-smoothstep(.012,.022+propStep,min(joint.x,joint.y)))*min(1.,.03/max(propStep,.001));
          diffuseColor.rgb*=1.-.34*seam*stony*(1.-propFlat);
        }
        if(woody>.02&&propStep<.16){
          float along_=landNoise(vec2(skin.x*2.1,skin.y*36.))*.6+landNoise(vec2(skin.x*5.,skin.y*95.))*.4,knot=smoothstep(.80,.95,landNoise(skin*vec2(1.3,4.6)+9.));
          diffuseColor.rgb*=mix(1.,(.62+.66*along_)*(1.-.45*knot),woody*propNear);relief_.xy+=vec2(0.,(along_-.5)*.7)*woody*propNear;
        }
        // Round shrubs turn with every pixel, so their leaves are laid out from the nearest of three sides.
        vec3 ab_=abs(face_);vec2 leafSkin=ab_.y>max(ab_.x,ab_.z)?propPoint.xz:ab_.x>ab_.z?propPoint.zy:propPoint.xy;float leafStep=max(length(dFdx(propPoint)),length(dFdy(propPoint)));
        if(leafy>.02&&leafStep<.12){
          // Overlapping leaves, each lying its own way. The uppermost is drawn, the gaps between are dark.
          vec2 twig=(leafSkin+.06*vec2(landNoise(leafSkin*5.),landNoise(leafSkin*5.+9.)))*24.,cell_=floor(twig);float gone=1.-smoothstep(.12,.70,leafStep*24.),top_=0.,tone_=.5;vec2 lie_=vec2(0.);
          for(int ly=-1;ly<=1;ly++)for(int lx=-1;lx<=1;lx++){
            vec2 c_=cell_+vec2(float(lx),float(ly));float a_=landHash(c_)*6.2832,h_=landHash(c_+17.3);vec2 d_=twig-c_-vec2(landHash(c_+3.1),landHash(c_+7.7)),l_=vec2(d_.x*cos(a_)+d_.y*sin(a_),-d_.x*sin(a_)+d_.y*cos(a_));
            float leaf_=(1.-smoothstep(.40,.54,length(l_*vec2(.66,1.45+.8*l_.x))))*(.35+.65*h_);if(leaf_>top_){top_=leaf_;tone_=h_;lie_=vec2(cos(a_),sin(a_))*(.35+.5*h_)+d_*.6;tone_-=.16*(1.-smoothstep(.0,.05,abs(l_.y)));}
          }
          diffuseColor.rgb*=mix(1.,mix(.20,.62+.85*tone_,smoothstep(.0,.22,top_)),leafy*gone);diffuseColor.rgb*=mix(vec3(1.),mix(vec3(.86,1.,.80),vec3(1.16,1.05,.72),tone_),leafy*gone);relief_.xy+=lie_*.95*leafy*gone*step(.01,top_);
          diffuseColor.rgb*=mix(1.,.66+.62*landNoise(leafSkin*2.7),leafy);
        }
        if(steely>.02&&propStep<.3)diffuseColor.rgb*=1.-.13*steely*smoothstep(.55,.85,landNoise(vec2(skin.x*1.4,skin.y*.16)))*(1.-propFlat);`:`
        diffuseColor.rgb*=mix(.78+.34*streak,.86+.24*mottle,propFlat)*(.80+.20*grit)*(.86+.24*broad);`}
        if(propUp>.95&&vColor.g>vColor.r*1.1){
          // A mown park lawn, not paving.
          diffuseColor.rgb*=(.72+.36*landNoise(propPoint.xz*.21))*(.70+.60*landNoise(propPoint.xz*9.)*propNear+.30*(1.-propNear));
        }else if(propUp>.95&&abs(propPoint.y-${pavement.toFixed(3)})<.09){
          vec2 slab=fract(propPoint.xz/.6),w=fwidth(propPoint.xz/.6)+.001;vec2 gap=smoothstep(vec2(.0),w+.025,min(slab,1.-slab));
          float shade=.88+.22*landHash(floor(propPoint.xz/.6));diffuseColor.rgb*=mix(1.,mix(.62,1.,min(gap.x,gap.y))*shade,propNear)*(.46+.3*landNoise(propPoint.xz*.35));
        }`)
      .replace("#include <roughnessmap_fragment>",scan?"float roughnessFactor=clamp(roughness*(.88+.24*mottle)+.14*stony-.42*steely*(.7+.3*mottle),.12,1.);":"float roughnessFactor=roughness*(.88+.24*mottle);")
      .replace("#include <metalnessmap_fragment>",scan?"float metalnessFactor=metalness+.16*steely;":"#include <metalnessmap_fragment>")
      .replace("#include <normal_fragment_maps>", scan?`#include <normal_fragment_maps>
      {vec3 side_=propFlat>.5?vec3(1.,0.,0.):vec3(run_.x,0.,run_.y),up_=propFlat>.5?vec3(0.,0.,1.):vec3(0.,1.,0.);
      normal=normalize(normal+((viewMatrix*vec4(side_,0.)).xyz*relief_.x+(viewMatrix*vec4(up_,0.)).xyz*relief_.y)*.62);}`:"#include <normal_fragment_maps>\nnormal=normalize(normal+vec3(dFdx(grit),dFdy(grit),0.)*.30*propNear);");
  };
  return material;
}
