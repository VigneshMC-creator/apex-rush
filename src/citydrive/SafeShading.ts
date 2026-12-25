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
safeShading();
