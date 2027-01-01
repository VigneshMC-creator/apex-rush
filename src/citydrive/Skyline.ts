import * as T from "three";
import {Cells} from "./OpenWorldBuild";
import {openTowers,type Tower} from "./OpenWorldMap";
import {noiseGlsl} from "./Townscape";

type Shader=Parameters<T.Material["onBeforeCompile"]>[0];
type Ring=[number,number][];
const {cos,sin,hypot,PI,max}=Math;
/** Outline of a floor, as points round the middle. */
function outline(t:Tower,at:number):Ring{
  const {halfX:a,halfZ:b}=t;
  if(t.shape===2){
    const n=24,k=1-.10*at*at,p=(v:number)=>Math.sign(v)*Math.abs(v)**.62;
    return Array.from({length:n},(_,i)=>{const u=i/n*2*PI;return [p(cos(u))*a*k,p(sin(u))*b*k] as [number,number]});
  }
  // Tapering with cut corners, a slow twist, or a plain slab.
  const k=t.shape===1?1-.34*at:1,cut=t.shape===1?.16+.5*at:t.shape===3?.22:.07,turn=t.shape===3?at*.9:0,x=a*k,z=b*k,cx=x*cut,cz=z*cut;
  const ring:Ring=[[x-cx,z],[x,z-cz],[x,-z+cz],[x-cx,-z],[-x+cx,-z],[-x,-z+cz],[-x,z-cz],[-x+cx,z]];
  return ring.map(([p,q])=>[p*cos(turn)-q*sin(turn),p*sin(turn)+q*cos(turn)]);
}

/** One mesh for all the glass. `facade` holds metres along the wall, metres up, tone and seed. */
export function skylineGeometry(){
  const position:number[]=[],normal:number[]=[],facade:number[]=[],solid=new Cells();
  for(const t of openTowers){
    const base=t.y+1,lobby=7.5,steps=t.shape===3?14:t.shape===1?8:t.shape===2?5:2;
    const wall=(low:Ring,high:Ring,y0:number,y1:number)=>{
      let along=0;
      for(let i=0;i<low.length;i++){
        const j=(i+1)%low.length,a=low[i],b=low[j],c=high[j],d=high[i],wide=hypot(b[0]-a[0],b[1]-a[1]);
        const nx=-(b[1]-a[1]),nz=b[0]-a[0],l=hypot(nx,nz)||1,out=nx*(a[0]+b[0])+nz*(a[1]+b[1])<0?-1:1;
        const lean=(hypot(a[0],a[1])-hypot(d[0],d[1]))/(y1-y0),u=nx*out/l,w=nz*out/l,size=hypot(u,lean,w);
        const v=[[a,y0,along],[b,y0,along+wide],[c,y1,along+wide],[a,y0,along],[c,y1,along+wide],[d,y1,along]] as const;
        for(const k of out>0?[0,1,2,3,4,5]:[0,2,1,3,5,4]){
          const [p,y,s]=v[k];position.push(t.x+p[0],y,t.z+p[1]);normal.push(u/size,lean/size,w/size);facade.push(s,y-base-lobby,t.tone,t.seed);
        }
        along+=wide;
      }
    };
    const y=(u:number)=>base+lobby+u*(t.height-lobby);
    for(let k=0;k<steps;k++)wall(outline(t,k/steps),outline(t,(k+1)/steps),y(k/steps),y((k+1)/steps));
    // Lobby, canopy, a paved plaza with planting, then roof plant and crown.
    const m=solid.at(t.x,t.z),top=y(1),roof=outline(t,1),r=max(...roof.map(p=>hypot(p[0],p[1])))*.62,a=t.halfX,b=t.halfZ,stone=t.tone>.5?"#b9b6ae":"#8f9294";
    m.box(t.x,t.y-4,t.z,a*2+9,4.96,b*2+9,"#a9a69d");m.box(t.x,base-.04,t.z,a*2+8.4,.06,b*2+8.4,"#918e87");
    m.box(t.x,base,t.z,a*1.72,lobby,b*1.72,"#2c3a42");
    for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1],[0,-1],[0,1],[-1,0],[1,0]])m.box(t.x+u*a*.92,base,t.z+v*b*.92,1.1,lobby,1.1,stone);
    m.box(t.x,base+lobby-.5,t.z,a*2+1.6,.9,b*2+1.6,stone);
    for(const s of [-1,1]){
      m.box(t.x+s*(a+2.9),base,t.z,1.6,.55,b*1.5,"#8d8a82");for(let e=-b*.68;e<b*.7;e+=1.5)m.bush(t.x+s*(a+2.9),base+.45,t.z+e,1.5,.75,1.7,"#4d7839",0,s>0?"#e0719c":"#e8c04a",e);
    }
    m.box(t.x,top-.5,t.z,r*1.6,.7,r*1.6,"#55585a");m.box(t.x,top,t.z,r*1.05,t.shape===0?6:3.4,r*.9,"#8f9497");
    for(let i=0;i<roof.length;i++){
      const p=roof[i],q=roof[(i+1)%roof.length];
      m.box(t.x+(p[0]+q[0])/2,top-.2,t.z+(p[1]+q[1])/2,.4,1.5,hypot(q[0]-p[0],q[1]-p[1])+.2,stone,Math.atan2(q[0]-p[0],q[1]-p[1]));
    }
    if(t.shape===1)for(let k=0;k<4;k++)m.box(t.x,top+3.4+k*2.7,t.z,1.5-k*.34,2.8,1.5-k*.34,k%2?"#c9362a":"#eceeec");
    if(t.shape===3)m.box(t.x,top+3.2,t.z,.5,5.4,.5,"#d9dcdb");
  }
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.Float32BufferAttribute(position,3));g.setAttribute("normal",new T.Float32BufferAttribute(normal,3));g.setAttribute("facade",new T.Float32BufferAttribute(facade,4));
  g.computeBoundingSphere();return {glass:g,solids:solid.geometries()};
}

/** Curtain walls worked out per pixel: floors, mullions, blinds and lit offices. */
export function towerMaterial(night:{value:number}){
  const material=new T.MeshStandardMaterial({color:"#ffffff",roughness:.1,metalness:.3,envMapIntensity:.95});
  material.onBeforeCompile=(s:Shader)=>{
    s.uniforms.night=night;
    s.vertexShader=s.vertexShader.replace("#include <common>","#include <common>\nattribute vec4 facade;varying vec4 vFacade;").replace("#include <begin_vertex>","#include <begin_vertex>\nvFacade=facade;");
    s.fragmentShader=s.fragmentShader.replace("#include <common>","#include <common>\nvarying vec4 vFacade;uniform float night;"+noiseGlsl)
      .replace("#include <color_fragment>",`
        float storey=vFacade.w<.5?3.9:4.3,bay=vFacade.w<.33?1.5:vFacade.w<.66?3.:1.9;
        vec2 cell_=vec2(vFacade.x/bay,vFacade.y/storey),in_=fract(cell_),w_=fwidth(cell_)+.0005,id_=floor(cell_);
        float ribbon=step(.45,fract(vFacade.w*7.3)),far_=clamp(max(w_.x,w_.y)*1.6-.25,0.,1.),sill=mix(.16,.34,ribbon);
        // Each line is as wide as it is, or a pixel, and fades into the average far away.
        float slab=smoothstep(0.,w_.y,in_.y)*(1.-smoothstep(sill,sill+w_.y,in_.y));
        float post=(1.-smoothstep(.035,.035+w_.x,min(in_.x,1.-in_.x)))*mix(1.,.35,ribbon);
        slab=mix(slab,sill,far_);post=mix(post,.07,far_);
        float frame=max(slab,post),pane=1.-frame,own=landHash(id_+floor(vFacade.w*91.)),blind=step(.80,own)*(1.-far_);
        vec3 tint=vFacade.z<.25?vec3(.030,.060,.085):vFacade.z<.5?vec3(.022,.054,.052):vFacade.z<.75?vec3(.034,.040,.052):vec3(.062,.047,.030);
        vec3 metal=vFacade.z<.4?vec3(.17,.195,.215):vFacade.z<.7?vec3(.050,.058,.066):vec3(.235,.215,.180);
        diffuseColor.rgb=mix(mix(tint*(.75+.5*own),vec3(.22,.215,.20),blind*.7),metal,frame);`)
      .replace("#include <roughnessmap_fragment>","float roughnessFactor=mix(.07+.05*own,.48,frame);")
      .replace("#include <metalnessmap_fragment>","float metalnessFactor=mix(.10,.30,frame);")
      // No two panes hang quite true, so the sky breaks up in them.
      .replace("#include <normal_fragment_maps>","normal=normalize(normal+(vec3(landHash(id_+3.),landHash(id_+5.),.5)-.5)*.034*pane*(1.-far_));")
      // Clear glass: a faint mirror face on, a full one at a slant, as Fresnel has it.
      .replace("#include <lights_physical_fragment>",`#include <lights_physical_fragment>
        material.specularColor=mix(vec3(.085),material.specularColor,frame);material.specularF90=1.;`)
      .replace("#include <emissivemap_fragment>",`float office=step(.50,landHash(vec2(floor(id_.x/3.),id_.y)+vFacade.w*53.)),lit_=mix(office*(.45+.55*own),.20+.16*landHash(vec2(floor(id_.y/2.),vFacade.w*31.)),far_);
        totalEmissiveRadiance+=pane*night*lit_*mix(vec3(1.,.72,.42),vec3(.74,.86,1.),step(.62,landHash(vec2(id_.y,vFacade.w*17.))))*.85;
        totalEmissiveRadiance+=vec3(.25,.55,1.)*night*step(.72,vFacade.w)*post*.5*(1.-far_);`);
  };
  return material;
}
