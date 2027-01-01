import * as T from "three";

/** Fine leather, drawn once: small pebbles with creases between them. Red and green
 * hold the slope, blue the height. It repeats without a seam. */
let trimNormal:T.Texture|undefined;
export function leatherNormal(){
  if(!trimNormal){
    trimNormal=new T.TextureLoader().load("./surfaces/leather-normal.jpg");
    trimNormal.wrapS=trimNormal.wrapT=T.RepeatWrapping;
    trimNormal.anisotropy=8;
  }
  return trimNormal;
}

let hide:T.DataTexture|undefined;
function leather(){
  if(hide)return hide;
  const n=512,cells=46,px=new Float32Array(cells*cells),py=new Float32Array(cells*cells),lift=new Float32Array(cells*cells);let seed=7;
  const random=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};
  for(let i=0;i<cells*cells;i++){px[i]=random();py[i]=random();lift[i]=random()}
  const h=new Float32Array(n*n);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const u=x/n*cells,v=y/n*cells,cx=Math.floor(u),cy=Math.floor(v);let a=9,b=9,own=0;
    for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
      const k=((cy+j+cells)%cells)*cells+(cx+i+cells)%cells,dx=cx+i+px[k]-u,dy=cy+j+py[k]-v,d=Math.sqrt(dx*dx+dy*dy);
      if(d<a){b=a;a=d;own=lift[k]}else if(d<b)b=d;
    }
    const rim=Math.min(1,(b-a)/.34);h[y*n+x]=(1-(1-rim)*(1-rim))*(.78+.22*own);
  }
  const data=new Uint8Array(n*n*4),at=(x:number,y:number)=>h[((y+n)%n)*n+(x+n)%n];
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){const k=(y*n+x)*4;data[k]=128+127*Math.max(-1,Math.min(1,(at(x+1,y)-at(x-1,y))*1.6));data[k+1]=128+127*Math.max(-1,Math.min(1,(at(x,y+1)-at(x,y-1))*1.6));data[k+2]=255*at(x,y);data[k+3]=255}
  hide=new T.DataTexture(data,n,n);hide.wrapS=hide.wrapT=T.RepeatWrapping;hide.minFilter=T.LinearMipmapLinearFilter;hide.magFilter=T.LinearFilter;hide.generateMipmaps=true;hide.anisotropy=8;hide.needsUpdate=true;
  return hide;
}
/** Gives a plain surface the grain of leather or soft plastic, by its place in the
 * car, so it needs no texture layout and stays sharp however close the eye is.
 * size is the width of the whole pattern in metres; strength how deep it is. */
export function grained(material:T.MeshStandardMaterial,size:number,strength:number,units=8192){
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>key+"/grain"+size+"/"+strength;
  material.onBeforeCompile=(s,gl)=>{
    compile.call(material,s,gl);s.uniforms.hideMap={value:leather()};
    s.uniforms.trimNormal={value:leatherNormal()};
    s.vertexShader=s.vertexShader.replace("#include <common>","#include <common>\nvarying vec3 grainAt,grainOut;").replace("#include <begin_vertex>",`#include <begin_vertex>\ngrainAt=position*${(1/units/size).toFixed(9)};grainOut=normal;`);
    s.fragmentShader=s.fragmentShader.replace("#include <common>",`#include <common>
      varying vec3 grainAt,grainOut;uniform sampler2D hideMap,trimNormal;
      vec4 trimGrain(vec2 uv){
        vec4 g=texture2D(hideMap,uv);
        vec2 leatherSlope=texture2D(trimNormal,uv*.31).rg;
        g.rg=mix(g.rg,leatherSlope,${strength>=.5?".66":".20"});
        return g;
      }
      #ifndef USE_NORMALMAP_OBJECTSPACE
        uniform mat3 normalMatrix;
      #endif
      vec4 grain_(out vec3 lean){vec3 n=abs(grainOut);vec4 g;
        if(n.x>n.y&&n.x>n.z){g=trimGrain(grainAt.zy);lean=vec3(0.,g.y-.502,g.x-.502);}
        else if(n.y>n.z){g=trimGrain(grainAt.xz);lean=vec3(g.x-.502,0.,g.y-.502);}
        else{g=trimGrain(grainAt.xy);lean=vec3(g.x-.502,g.y-.502,0.);}
        return g;}
      vec3 lean_;float height_;`).replace("#include <roughnessmap_fragment>",`#include <roughnessmap_fragment>
      height_=grain_(lean_).b;diffuseColor.rgb*=mix(1.,.80+.26*height_,${Math.min(1,strength).toFixed(2)});roughnessFactor=clamp(roughnessFactor+(.5-height_)*${(strength*.22).toFixed(3)},.08,1.);`)
      .replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>\n{vec3 way_=normalMatrix*lean_;normal=normalize(normal-way_*(length(lean_)/max(length(way_),1e-6))*${(strength*.62).toFixed(3)});}`);
  };
  return material;
}
export type Finish={color?:string;roughness?:number;metalness?:number;env?:number;/** Leather: 1 is deep. */hide?:number;/** Soft plastic. */soft?:number;screen?:boolean;keep?:boolean};
/** The faint light inside a car at night: sky through the glass, the glow of the screens, or the cabin lamp. */
export const cabinGlow={value:new T.Color(0,0,0)};
const nights={night:new T.Color(.52,.59,.76),evening:new T.Color(.20,.19,.24),day:new T.Color(0,0,0)},lamp=new T.Color(3.6,2.9,2.0);
export const setCabinGlow=(time:"day"|"evening"|"night",lit:boolean)=>{cabinGlow.value.copy(nights[time]);if(lit)cabinGlow.value.add(time==="day"?lamp.clone().multiplyScalar(.25):lamp)};
/** Lets a cabin surface be seen by that light. Surfaces that face up or towards the eye catch
 * more of it, so that the dashboard keeps its shape instead of glowing flatly. */
export function seenAtNight(material:T.MeshStandardMaterial){
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>key+"/cabin-glow";
  material.onBeforeCompile=(s,gl)=>{
    compile.call(material,s,gl);s.uniforms.cabinGlow=cabinGlow;
    s.fragmentShader=s.fragmentShader.replace("#include <common>","#include <common>\nuniform vec3 cabinGlow;").replace("#include <emissivemap_fragment>",`#include <emissivemap_fragment>
      totalEmissiveRadiance+=(diffuseColor.rgb*(1.-.72*metalnessFactor)/(1.+dot(diffuseColor.rgb,vec3(.8)))+.026)*cabinGlow*(.30+.70*pow(clamp(dot(normal,normalize(viewMatrix[1].xyz*.75+vec3(0.,0.,.55))),0.,1.),1.4));`);
  };
  return material;
}
