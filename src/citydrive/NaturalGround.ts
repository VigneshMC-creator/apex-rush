import {finer} from "./SafeShading";
import * as T from "three";
import {mergeVertices} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {seededRandom} from "./LookoutCorridor";
import {noiseGlsl} from "./Townscape";
import type {Scans} from "./Scans";

type Shader=Parameters<T.Material["onBeforeCompile"]>[0];
/** A scan divided by its own average adds detail without changing the tone. */
export const grainGlsl=`
  vec3 landGrain(sampler2D scan,vec2 uv,vec2 dx,vec2 dy){dx*=${finer.toFixed(2)};dy*=${finer.toFixed(2)};return mix(textureGrad(scan,uv,dx,dy).rgb,textureGrad(scan,uv*.27+.37,dx*.27,dy*.27).rgb,.4)/max(textureLod(scan,uv,11.).rgb,vec3(.004));}`;
export type GroundStyle="meadow"|"valley"|"dry"|"snow"|"sand";

const tones:Record<GroundStyle,string>={
  meadow:`
    vec3 ground=mix(vec3(.080,.124,.030),vec3(.160,.182,.054),broad*.75+patchy*.35);
    ground=mix(ground,mix(vec3(.045,.062,.02),vec3(.095,.082,.04),patchy),woods*.8);
    float stone=smoothstep(.80,.62,up+patchy*.14-.04)*.9;`,
  valley:`
    float height=groundPoint.y+14.*broad+7.*patchy;
    vec3 ground=mix(vec3(.080,.118,.030),vec3(.150,.166,.054),broad*.7+patchy*.35);
    ground=mix(ground,mix(vec3(.045,.060,.02),vec3(.090,.080,.04),patchy),woods*.75);
    ground=mix(ground,vec3(.19,.175,.10),smoothstep(30.,62.,height)*.7);
    float stone=max(smoothstep(.84,.66,up+patchy*.16-.04),smoothstep(58.,96.,height)*.85);
    stone=max(stone,smoothstep(-3.,-9.,groundPoint.y)*.7);`,
  dry:`
    vec3 ground=mix(vec3(.098,.126,.036),vec3(.225,.205,.088),broad*.8+patchy*.3);
    ground=mix(ground,vec3(.17,.125,.075),smoothstep(.62,.86,patchy)*.6);
    float stone=0.;`,
  snow:`
    vec3 ground=mix(vec3(.62,.70,.80),vec3(.84,.88,.93),broad*.55+patchy*.3+up*.2);
    float stone=smoothstep(.78,.60,up+patchy*.22-.08)*.92;`,
  sand:`
    vec3 ground=mix(vec3(.50,.285,.130),vec3(.66,.41,.205),broad*.6+patchy*.45);
    ground*=.93+.12*fine;
    float stone=0.;`,
};
const relief:Partial<Record<GroundStyle,string>>={
  // Wind ripples bend around the dunes and fade before they can shimmer.
  sand:`
    float bendAt=landNoise(groundPoint.xz*.05)*7.+landNoise(groundPoint.xz*.23)*2.2;
    vec2 across=normalize(vec2(.42,.91));float phase=dot(groundPoint.xz,across)*7.4+bendAt;
    float ripples=(1.-smoothstep(14.,70.,length(vViewPosition)))*smoothstep(.2,.55,landNoise(groundPoint.xz*.031+4.)+.25);
    vec2 tilt=across*cos(phase)*.30*ripples+(vec2(landNoise(groundPoint.xz*.31),landNoise(groundPoint.zx*.31+9.))-.5)*.34;
    normal=normalize(normal+(viewMatrix*vec4(-tilt.x,0.,-tilt.y,0.)).xyz);`,
  snow:`
    float flakes=1.-smoothstep(10.,55.,length(vViewPosition));
    vec2 tilt=(vec2(landNoise(groundPoint.xz*.37),landNoise(groundPoint.zx*.37+5.))-.5)*.42
      +(vec2(landNoise(groundPoint.xz*2.3),landNoise(groundPoint.zx*2.3+5.))-.5)*.30*flakes;
    normal=normalize(normal+(viewMatrix*vec4(tilt.x,0.,tilt.y,0.)).xyz);`,
};
const glints:Partial<Record<GroundStyle,string>>={
  snow:`
    float spark=step(.9965,landHash(floor(groundPoint.xz*34.)))*(1.-smoothstep(4.,26.,length(vViewPosition)));
    totalEmissiveRadiance+=vec3(.55,.62,.72)*spark;`,
};

/** Turns a plain Lambert material into scanned lawn, woodland floor, rock,
 * snow or sand, chosen per pixel from the slope, the height and the place. */
export function naturalGround(style:GroundStyle,scans:Pick<Scans,"lawn"|"forest-floor"|"rock">){
  const material=new T.MeshLambertMaterial(),grassy=style!=="snow"&&style!=="sand";
  material.customProgramCacheKey=()=>"ground-"+style;
  material.onBeforeCompile=(s:Shader)=>{
    s.uniforms.scanLawn={value:scans.lawn};s.uniforms.scanForest={value:scans["forest-floor"]};s.uniforms.scanRock={value:scans.rock};
    s.vertexShader=s.vertexShader.replace("#include <common>","#include <common>\nvarying vec3 groundPoint,groundFace;")
      .replace("#include <begin_vertex>","#include <begin_vertex>\ngroundPoint=(modelMatrix*vec4(position,1.)).xyz;groundFace=mat3(modelMatrix)*normal;");
    s.fragmentShader=s.fragmentShader.replace("#include <common>","#include <common>\nvarying vec3 groundPoint,groundFace;uniform sampler2D scanLawn,scanForest,scanRock;"+noiseGlsl+grainGlsl)
      .replace("#include <color_fragment>",`{
        vec2 at=groundPoint.xz;float away=length(vViewPosition),up=normalize(groundFace).y;
        float broad=landNoise(at*.021),patchy=landNoise(at*.11+7.),fine=landNoise(at*.9);
        float woods=${grassy&&style!=="dry"?"smoothstep(.42,.72,landNoise(at*.037+3.)*.7+patchy*.3)":"0."};
        ${tones[style]}
        vec2 wall=mix(at,vec2(abs(groundFace.x)>abs(groundFace.z)?at.y:at.x,groundPoint.y),step(up,.86));
        // Slopes are taken outside the branches, where they are always defined.
        vec2 stepX=dFdx(at),stepY=dFdy(at),wallX=dFdx(wall),wallY=dFdy(wall);
        vec3 cliff=mix(vec3(.155,.145,.125),vec3(.31,.29,.255),landNoise(vec2(wall.x*.9,wall.y*1.7)*.23))*(.85+.4*patchy);
        ground=mix(ground,cliff,stone);
        if(away<460.){
          vec3 grain=vec3(1.);
          ${grassy?`grain=vec3(0.);
          if(woods<.99)grain+=(1.-woods)*landGrain(scanLawn,at*.42,stepX*.42,stepY*.42);
          if(woods>.01)grain+=woods*landGrain(scanForest,at*.29,stepX*.29,stepY*.29);`:""}
          if(stone>.01)grain=mix(grain,landGrain(scanRock,wall*.13,wallX*.13,wallY*.13),stone);
          ground*=mix(vec3(1.),clamp(pow(grain,vec3(1.4)),vec3(.10),vec3(2.8)),(1.-smoothstep(50.,260.,away)*.8)*(1.-smoothstep(330.,460.,away)));
        }
        ground*=mix(1.,.84+.32*landNoise(at*3.7),(1.-smoothstep(12.,70.,away))*${style==="snow"?".2":".5"});
        diffuseColor.rgb=ground;
      }`);
    if(relief[style])s.fragmentShader=s.fragmentShader.replace("#include <normal_fragment_maps>","#include <normal_fragment_maps>\n"+relief[style]);
    if(glints[style])s.fragmentShader=s.fragmentShader.replace("#include <emissivemap_fragment>","#include <emissivemap_fragment>\n"+glints[style]);
  };
  return material;
}

/** A weathered boulder: a ball cut by broken faces, then worn at the edges. */
export function boulderGeometry(seed:number,detail:number){
  const g=mergeVertices(new T.IcosahedronGeometry(1,detail).deleteAttribute("uv").deleteAttribute("normal"),1e-4),p=g.attributes.position,random=seededRandom(seed),v=new T.Vector3();
  const cuts=Array.from({length:11},()=>({n:new T.Vector3(random()*2-1,random()*1.7-.7,random()*2-1).normalize(),d:.62+random()*.26}));
  for(let i=0;i<p.count;i++){
    v.fromBufferAttribute(p,i);const o=v.clone();
    for(const {n,d} of cuts){const over=v.dot(n)-d;if(over>0)v.addScaledVector(n,-over*.92)}
    v.multiplyScalar(1+.055*Math.sin(o.x*9+o.y*5)*Math.cos(o.z*8-o.y*6)+.03*Math.sin(o.x*21+o.z*17+o.y*13));
    p.setXYZ(i,v.x*1.18,v.y*1.18,v.z*1.18);
  }
  g.computeVertexNormals();return g;
}

/** Scanned rock from three sides. The tops gather moss, snow or blown sand. */
export function rockMaterial(scan:T.Texture,top:T.Color,cover:number){
  const material=new T.MeshLambertMaterial();
  material.customProgramCacheKey=()=>"scanned-rock";
  material.onBeforeCompile=(s:Shader)=>{
    s.uniforms.scanRock={value:scan};s.uniforms.rockTop={value:new T.Vector4(top.r,top.g,top.b,cover)};
    s.vertexShader=s.vertexShader.replace("#include <common>","#include <common>\nvarying vec3 rockPoint,rockFace;")
      .replace("#include <begin_vertex>",`#include <begin_vertex>
        #ifdef USE_INSTANCING
          mat4 rockAt=modelMatrix*instanceMatrix;
        #else
          mat4 rockAt=modelMatrix;
        #endif
        rockPoint=(rockAt*vec4(position,1.)).xyz;
        vec3 rockScale=vec3(dot(rockAt[0].xyz,rockAt[0].xyz),dot(rockAt[1].xyz,rockAt[1].xyz),dot(rockAt[2].xyz,rockAt[2].xyz));
        rockFace=normalize(mat3(rockAt)*(normal/rockScale));`);
    s.fragmentShader=s.fragmentShader.replace("#include <common>",`#include <common>
      varying vec3 rockPoint,rockFace;uniform sampler2D scanRock;uniform vec4 rockTop;${noiseGlsl}
      vec3 rockScan(float scale){
        vec3 w=pow(abs(normalize(rockFace)),vec3(5.));w/=w.x+w.y+w.z;
        return texture2D(scanRock,rockPoint.zy*scale).rgb*w.x+texture2D(scanRock,rockPoint.xz*scale).rgb*w.y+texture2D(scanRock,rockPoint.xy*scale).rgb*w.z;
      }`)
      .replace("#include <color_fragment>",`#include <color_fragment>
        vec3 rockMean=max(textureLod(scanRock,vec2(.5),11.).rgb,vec3(.004)),rockGrain=mix(rockScan(.42),rockScan(.13),.45)/rockMean;
        float rockHigh=dot(rockGrain,vec3(.333));
        diffuseColor.rgb*=clamp(pow(rockGrain,vec3(1.3)),vec3(.16),vec3(2.2))*(.80+.34*landNoise(rockPoint.xz*.8+rockPoint.y*1.3));
        float capped=smoothstep(.35,.80,normalize(rockFace).y+(landNoise(rockPoint.xz*2.1)-.5)*.5)*rockTop.w;
        diffuseColor.rgb=mix(diffuseColor.rgb,rockTop.rgb*(.8+.3*rockHigh),capped);`)
      .replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>
        {
          // Cracks in the scan tilt the surface, as a bump map would.
          vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx);
          float det=dot(sx,r1),strength=.075*(1.-smoothstep(25.,90.,length(vViewPosition)))*(1.-capped*.7);
          vec3 slope=sign(det)*(dFdx(rockHigh)*r1+dFdy(rockHigh)*r2)*strength;
          normal=normalize(abs(det)*normal-clamp(slope,-abs(det)*.9,abs(det)*.9));
        }`);
  };
  return material;
}
