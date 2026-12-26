import * as T from "three";

/** How far the beam points down from level, as a slope. DriveScene aims the lamp by it. */
export const beamDip=.0786;
let done=false;
/** Gives the one spot light in the game, the player's headlamps, the light of a real low
 * beam. It reaches furthest just below the horizon and fades softly above it, spreads
 * wide close to the car, and has no edge anywhere. A bare cone of light burnt everything
 * near the lamp white and drew a hard line on the road. */
export function softBeam(){
  if(done)return;done=true;const c=T.ShaderChunk as Record<string,string>;
  const from=c.lights_pars_begin.indexOf("void getSpotLightInfo("),to=c.lights_pars_begin.indexOf("#endif",from);
  c.lights_pars_begin=c.lights_pars_begin.slice(0,from)+`void getSpotLightInfo(const in SpotLight spotLight,const in vec3 geometryPosition,out IncidentLight light){
      vec3 toLamp=spotLight.position-geometryPosition,ahead_=-spotLight.direction;float far_=max(length(toLamp),.01),along_=-dot(toLamp,ahead_);
      light.direction=toLamp/far_;light.color=vec3(0.);light.visible=false;if(along_<=.2||far_>=spotLight.distance)return;
      vec3 side_=normalize(cross(ahead_,viewMatrix[1].xyz)),up_=cross(side_,ahead_);
      float x_=-dot(toLamp,side_)/along_,below_=${beamDip.toFixed(4)}+dot(toLamp,up_)/along_,low_=max(below_,0.),apart_=.62/along_;
      // Two lamps, wide at the bumper and narrow far ahead.
      vec2 off_=vec2(x_-apart_,x_+apart_)/(.14+3.4*low_);float spread_=.5*(exp(-off_.x*off_.x*1.05)+exp(-off_.y*off_.y*1.05));
      // The nearer the road, the less light it needs. Above the horizon only a little spills over.
      float beam_=spread_*smoothstep(-.020,.014,below_)/(1.+pow(low_/.028,1.5))+.022*exp(-x_*x_*3.5)*exp(-max(-below_,0.)*6.);
      light.color=spotLight.color*beam_*smoothstep(.2,2.,along_)*getDistanceAttenuation(far_,spotLight.distance,spotLight.decay);light.visible=true;
    }
  `+c.lights_pars_begin.slice(to);
  // White posts and signs close by take in many times the light of the road. The eye gets
  // used to that. Here the strongest light is held back, so that nothing burns out.
  const call="getSpotLightInfo( spotLight, geometryPosition, directLight );";
  if(!c.lights_fragment_begin.includes(call))throw new Error("The headlamp shader no longer fits this version of three.js");
  c.lights_fragment_begin=c.lights_fragment_begin.replace(call,call+`
    {float got_=max(0.,dot(geometryNormal,directLight.direction))*max(directLight.color.r,max(directLight.color.g,directLight.color.b));directLight.color/=1.+got_/3.4;}`);
}
softBeam();
