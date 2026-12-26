import * as T from "three";

/** True for a number that is not one: the exact bits are tested, because a graphics
 * driver may assume such numbers never happen and remove an ordinary comparison. */
export const badGlsl=`bool bad_(vec3 c){uvec3 b=floatBitsToUint(c)&uvec3(0x7f800000u);return b.x==0x7f800000u||b.y==0x7f800000u||b.z==0x7f800000u;}`;
let done=false;
/** Makes every built-in material safe, once, before any shader is built. One
 * invalid pixel used to spread through a car's reflections and turn it black:
 * a surface without a direction no longer produces one, and none can leave a
 * material any more. */
export function safeShading(){
  if(done)return;done=true;const c=T.ShaderChunk as Record<string,string>;
  c.normal_fragment_begin=c.normal_fragment_begin.replace(/normalize\(\s*vNormal\s*\)/g,"(vNormal/max(length(vNormal),1e-5))");
  c.opaque_fragment=`{uvec3 bits_=floatBitsToUint(outgoingLight)&uvec3(0x7f800000u);if(bits_.x==0x7f800000u||bits_.y==0x7f800000u||bits_.z==0x7f800000u)outgoingLight=diffuseColor.rgb*.25;
    bits_=floatBitsToUint(outgoingLight)&uvec3(0x7f800000u);if(bits_.x==0x7f800000u||bits_.y==0x7f800000u||bits_.z==0x7f800000u)outgoingLight=vec3(.05);outgoingLight=clamp(outgoingLight,vec3(0.),vec3(512.));}\n`+c.opaque_fragment;
}
/** The world is drawn smaller than the screen and filled in over several frames. Textures
 * must then be read as finely as the screen shows them, or the picture stays soft for good.
 * Not in the shadow map: there it doubled the cost and showed nothing. */
export const finer=.70;
export function sharpTextures(){
  const c=T.ShaderChunk as Record<string,string>;if(c.map_pars_fragment.includes("fine2D_"))return;
  c.map_pars_fragment=`#if !defined(FINE_2D)&&!defined(DEPTH_PACKING)
    #define FINE_2D
    vec4 fine2D_(sampler2D s,vec2 uv){return texture(s,uv,-.5);}
    vec4 fine2D_(sampler2D s,vec2 uv,float more){return texture(s,uv,more-.5);}
    #undef texture2D
    #define texture2D fine2D_
  #endif\n`+c.map_pars_fragment;
}
safeShading();sharpTextures();
/** Changes with every picture that is gathered over time, so that a pattern of dots blends into a smooth fade. */
export const dither={value:0};
