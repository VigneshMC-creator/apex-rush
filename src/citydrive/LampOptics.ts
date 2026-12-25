import type * as T from "three";

/** What a part of a lamp does with light.
 * guide: a light tube with a row of diodes behind it. bowl: a faceted reflector.
 * lens: the clear cover, which mirrors the sky but never glows by itself.
 * print: a lamp that is a picture, of which only the bright parts shine. */
export type LampPart="guide"|"bowl"|"lens"|"print";
export function lampOptics<M extends T.MeshStandardMaterial>(material:M,part:LampPart,rear:boolean,units=8192):M{
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>key+"/optics-"+part+rear;
  material.onBeforeCompile=(s,gl)=>{
    compile.call(material,s,gl);
    s.vertexShader=s.vertexShader.replace("#include <common>","#include <common>\nvarying vec3 opticAt;").replace("#include <begin_vertex>",`#include <begin_vertex>\nopticAt=position*${(1/units).toFixed(9)};`);
    s.fragmentShader=s.fragmentShader.replace("#include <common>","#include <common>\nvarying vec3 opticAt;");
    if(part==="bowl")s.fragmentShader=s.fragmentShader.replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>
      {vec2 f_=opticAt.xy/vec2(.0085,.0065);float wide_=max(length(dFdx(f_)),length(dFdy(f_)));vec2 g_=fract(f_)-.5;normal=normalize(normal+vec3(g_*.62,0.)*(1.-smoothstep(.35,1.1,wide_)));}`);
    if(part==="print")s.fragmentShader=s.fragmentShader.replace("#include <emissivemap_fragment>",`
      #ifdef USE_EMISSIVEMAP
        {vec3 e_=texture2D(emissiveMap,vEmissiveMapUv).rgb;float lit_=max(e_.r,max(e_.g,e_.b)),low_=min(e_.r,min(e_.g,e_.b)),face_=abs(dot(normalize(vViewPosition),normal));
        ${rear?"float red_=smoothstep(.05,.45,lit_-low_);totalEmissiveRadiance*=mix(vec3(.05),e_*vec3(1.35,.42,.36),red_)*mix(.08,2.3,smoothstep(.42,.95,lit_))*(.45+.75*face_);totalEmissiveRadiance+=vec3(.10,.028,.0)*totalEmissiveRadiance.r*totalEmissiveRadiance.r;":"totalEmissiveRadiance*=e_*mix(.03,2.6,smoothstep(.55,.97,lit_))*(.4+.8*face_);"}}
      #endif`);
    else s.fragmentShader=s.fragmentShader.replace("#include <emissivemap_fragment>",`#include <emissivemap_fragment>
      {float face_=abs(dot(normalize(vViewPosition),normal));
      ${part==="lens"?"totalEmissiveRadiance*=.035;":part==="bowl"?"totalEmissiveRadiance*=.05+2.6*pow(face_,7.);":`
        vec2 d_=opticAt.xy/.0115;float wide_=max(length(dFdx(d_)),length(dFdy(d_)));vec2 q_=fract(d_)-.5;
        float dot_=mix(.42,exp(-10.*dot(q_,q_)),1.-smoothstep(.30,.95,wide_)),core_=dot_*(.35+.65*face_);
        vec3 base_=totalEmissiveRadiance;totalEmissiveRadiance=base_*(.30+1.55*core_)*(.35+.80*face_*face_);
        totalEmissiveRadiance+=${rear?"vec3(.22,.07,.01)":"vec3(.22,.24,.26)"}*max(base_.r,base_.b)*core_*core_;`}}`);
    // Glass shows what is behind it, but what it mirrors is never thinned out.
    if(part==="lens")s.fragmentShader=s.fragmentShader.replace("#include <opaque_fragment>",`{vec3 shine_=reflectedLight.directSpecular+reflectedLight.indirectSpecular;float a_=diffuseColor.a,over_=clamp(a_+max(shine_.r,max(shine_.g,shine_.b)),0.,1.);
      outgoingLight=((outgoingLight-shine_)*a_+shine_)/max(over_,.01);diffuseColor.a=over_;}
      #include <opaque_fragment>`);
  };
  return material;
}
