import * as T from "three";

/** A photographic grade in place of three's default ACES curve. AgX keeps sunlit
 * greens and brick from turning neon, then a little contrast and colour return. */
T.ShaderChunk.tonemapping_pars_fragment=T.ShaderChunk.tonemapping_pars_fragment.replace(
  "vec3 CustomToneMapping( vec3 color ) { return color; }",
  `vec3 CustomToneMapping( vec3 color ) {
    vec3 c = AgXToneMapping( color );
    c = pow( c, vec3( 1.34 ) ) * 1.16;
    float grey = dot( c, vec3( .2126, .7152, .0722 ) );
    return saturate( mix( vec3( grey ), c, 1.2 ) );
  }`);
export const filmGrade=T.CustomToneMapping,filmExposure=1.42;
