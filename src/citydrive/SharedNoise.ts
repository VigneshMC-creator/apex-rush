import * as T from "three";

/** Value noise for every shader in the world, drawn once as a small picture. Reading it costs one look-up where
 * working it out took four hashes, and the road alone needs a dozen of them for every pixel. */
const size=256,data=new Uint8Array(size*size);
{let s=0x2f6e2b1;for(let i=0;i<data.length;i++){s=s+0x6d2b79f5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;data[i]=(t^t>>>14)>>>24}}
export const noiseTexture=new T.DataTexture(data,size,size,T.RedFormat);
noiseTexture.name="Shared noise";noiseTexture.wrapS=noiseTexture.wrapT=T.RepeatWrapping;noiseTexture.minFilter=noiseTexture.magFilter=T.LinearFilter;noiseTexture.generateMipmaps=false;noiseTexture.needsUpdate=true;
// The library copies the textures of its stock materials for every one of them. This one is the same for all.
noiseTexture.clone=function(){return this};
for(const kind of ["standard","physical","lambert","basic","phong"] as const)(T.ShaderLib[kind].uniforms as Record<string,T.IUniform>).sharedNoise={value:noiseTexture};
/** For shaders that are not built on a stock material. */
export const noiseUniform={sharedNoise:{value:noiseTexture}};
export const sharedNoiseGlsl=`
  #ifndef SHARED_NOISE
  #define SHARED_NOISE
  uniform sampler2D sharedNoise;
  float sharedNoiseAt(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return textureLod(sharedNoise,(mod(i,256.)+f+.5)/256.,0.).r;}
  #endif`;
