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
safeShading();sharpTextures();softShadows();
/** Changes with every picture that is gathered over time, so that a pattern of dots blends into a smooth fade. */
export const dither={value:0};

/** Sun shadows with a real half-shade: sharp where a thing touches the ground and wider
 * the further it is from what it falls on (PCSS). A few reads find what blocks the sun;
 * where all or none of them do, which is most of the picture, the rest are skipped. */
export function softShadows(){
  const c=T.ShaderChunk as Record<string,string>,from=c.shadowmap_pars_fragment.indexOf("#if defined( SHADOWMAP_TYPE_PCF )"),to=c.shadowmap_pars_fragment.indexOf("#elif defined( SHADOWMAP_TYPE_PCF_SOFT )");
  if(from<0||to<0||c.shadowmap_pars_fragment.includes("blocker_"))return;
  c.shadowmap_pars_fragment=c.shadowmap_pars_fragment.slice(0,from)+`#if defined( SHADOWMAP_TYPE_PCF )
      // A finer map carries a larger radius, so both measure the same width on the ground.
      float grain_=shadowRadius/3.;vec2 unit_=grain_/shadowMapSize;float blocker_=0.,blocked_=0.,turn_=6.28319*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
      // Smooth lacquer shows the dots that go unseen on tarmac. It gets many steady reads instead.
      #ifdef FINE_SHADE
        #define LOOKS_ 10
        #define READS_ 24
        turn_=.7;
      #else
        #define LOOKS_ 5
        #define READS_ 20
      #endif
      for(int i=0;i<LOOKS_;i++){
        float a=float(i)*2.39996+turn_,r=1.+.9*float(i)*5./float(LOOKS_);float d=unpackRGBAToDepth(textureLod(shadowMap,shadowCoord.xy+vec2(cos(a),sin(a))*r*unit_,0.));
        if(d<shadowCoord.z){blocker_+=d;blocked_+=1.;}
      }
      float here_=step(shadowCoord.z,unpackRGBAToDepth(textureLod(shadowMap,shadowCoord.xy,0.)));
      if(blocked_<.5&&here_>.5)shadow=1.;
      else{
        // The sun is half a degree wide, drawn a little wider here. 231 turns depth into texels.
        float gap_=blocked_>.5?shadowCoord.z-blocker_/blocked_:0.,wide_=clamp(gap_*231.,1.5/grain_,5.6),sum_=here_,all_=1.,reads_=grain_>1.2?20.:9.;
        #ifdef FINE_SHADE
          reads_=24.;wide_=max(wide_,2.6);
        #endif
        for(int i=0;i<READS_;i++){if(float(i)>=reads_)break;float r=sqrt((float(i)+.5)/reads_)*wide_,a=float(i)*2.39996+turn_;sum_+=step(shadowCoord.z,unpackRGBAToDepth(textureLod(shadowMap,shadowCoord.xy+vec2(cos(a),sin(a))*r*unit_,0.)));all_+=1.;}
        shadow=sum_/all_;
      }
    `+c.shadowmap_pars_fragment.slice(to);
}
