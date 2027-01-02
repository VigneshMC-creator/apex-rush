import * as T from "three";
import {openBuildings,pavement} from "./OpenWorldMap";
import {nearestLamps} from "./Structures";
import {noiseGlsl} from "./Townscape";
import {noiseUniform} from "./SharedNoise";

type Shader={uniforms:Record<string,{value:unknown}>;vertexShader:string;fragmentShader:string};
const {abs,floor,hypot,max,min,PI,round,sin}=Math;
const hash=(a:number,b=0)=>{const v=sin(a*127.1+b*311.7)*43758.5453;return v-floor(v)};

/** What the signs of each town say. Trades only, never a brand. */
const german=["BÄCKEREI","KINO","HOTEL","APOTHEKE","SPÄTI","IMBISS","CAFÉ","BAR","REINIGUNG","FAHRSCHULE","BLUMEN","OPTIKER","24 H"];
const japanese=["喫茶店","らーめん","薬局","寿司","カラオケ","居酒屋","ホテル","本屋","カレー","銭湯","駐車場"];
const words=[...german,...japanese],columns=8,rows=3,cellWide=128,cellHigh=512;
/** Two thirds of the light is cream or warm yellow, the rest cool, with a rare coral. */
const warm=["#fff0cf","#ffe3a6","#ffd27a","#fff4df","#ffdc93"],cool=["#7fe6e0","#8fc4ff","#9be8b4","#6fb7ff"],coral="#ff8a73";

export type Sign={x:number;y:number;z:number;yaw:number;wide:number;high:number;word:number;tube:boolean;light:string;seed:number};
/** Every sign, at right angles to its house, above the heads of people on the pavement. */
export const townSigns:Sign[]=[];
openBuildings.forEach((b,id)=>{
  const seed=hash(id,41);if(seed<.12||b.height<12)return;
  // The side that looks at a street carries the sign: the one away from the middle of the block.
  for(const [nx,nz] of [[1,0],[-1,0],[0,1],[0,-1]] as const){
    const deep=nx?b.halfX:b.halfZ,half=nx?b.halfZ:b.halfX,x=b.x+nx*deep,z=b.z+nz*deep;
    if(openBuildings.some(o=>o!==b&&abs(o.x-(x+nx*3))<o.halfX+.5&&abs(o.z-(z+nz*3))<o.halfZ+.5))continue;
    const s=(hash(id,nx*3+nz*7+50)-.5)*1.5*(half-1.4),wide=.95+hash(id,52)*.35,high=min(b.height-8,3.1+hash(id,53)*3.2);if(high<2.6)continue;
    const px=x+nx*(wide/2+.28)+abs(nz)*s,pz=z+nz*(wide/2+.28)+abs(nx)*s;
    // Streets, not courtyards: some other sign rule would be needed to hang one over a yard.
    if(openBuildings.some(o=>o!==b&&abs(o.x-(x+nx*9))<o.halfX+1&&abs(o.z-(z+nz*9))<o.halfZ+1))continue;
    if(townSigns.some(o=>hypot(o.x-px,o.z-pz)<11))continue;
    const pick=hash(id,57),from=b.berlin?0:german.length,to=b.berlin?german.length:words.length;
    // The word whose nearest twin is farthest off, so that none is seen twice at once.
    let word=from,best=-1;for(let k=from;k<to;k++){let near=1e9;for(const o of townSigns)if(o.word===k)near=min(near,hypot(o.x-px,o.z-pz));near+=hash(id,k)*20;if(near>best){best=near;word=k}}
    townSigns.push({x:px,y:pavement+4.3+hash(id,58)*.9,z:pz,yaw:nx?0:PI/2,wide,high,word,tube:hash(id,59)>.62,light:pick<.68?warm[floor(hash(id,60)*warm.length)]:pick<.965?cool[floor(hash(id,61)*cool.length)]:coral,seed:hash(id,62)});
    break;
  }
});

function signPictures(){
  const canvas=document.createElement("canvas");canvas.width=columns*cellWide;canvas.height=rows*cellHigh;const x=canvas.getContext("2d")!;
  x.fillStyle="#000";x.fillRect(0,0,canvas.width,canvas.height);x.textAlign="center";x.textBaseline="middle";
  words.forEach((word,i)=>{
    const ox=(i%columns)*cellWide,oy=floor(i/columns)*cellHigh,letters=word==="24 H"?["24","H"]:[...word],room=(cellHigh-56)/letters.length,size=min(92,room*1.06);
    // Red is the letter, green its edge for the tubes, blue the frame.
    x.globalCompositeOperation="lighter";x.font=`700 ${round(size)}px 'Arial Narrow','Yu Gothic','Hiragino Sans','Noto Sans JP',Arial,sans-serif`;
    letters.forEach((l,k)=>{const at=oy+28+room*(k+.5),y=at+size*.04;x.fillStyle="#f00";x.fillText(l==="ー"?"｜":l,ox+cellWide/2,y,cellWide-26);x.strokeStyle="#0f0";x.lineWidth=5;x.strokeText(l==="ー"?"｜":l,ox+cellWide/2,y,cellWide-26)});
    x.strokeStyle="#00f";x.lineWidth=6;x.strokeRect(ox+9,oy+9,cellWide-18,cellHigh-18);x.globalCompositeOperation="source-over";
  });
  const map=new T.CanvasTexture(canvas);map.anisotropy=8;map.colorSpace=T.NoColorSpace;return map;
}

/** All signs in one drawing: flat light boxes and open tubes, bright enough at night to glow. */
export function createSigns(night:{value:number},time:{value:number}){
  const box=new T.BoxGeometry(1,1,1),geometry=new T.InstancedBufferGeometry();geometry.index=box.index;for(const k of ["position","normal","uv"])geometry.setAttribute(k,box.attributes[k]);
  const n=townSigns.length,at=new Float32Array(n*4),size=new Float32Array(n*4),light=new Float32Array(n*4),c=new T.Color();
  townSigns.forEach((s,i)=>{at.set([s.x,s.y+s.high/2,s.z,s.yaw],i*4);size.set([s.wide,s.high,s.word,s.tube?1:0],i*4);c.set(s.light);light.set([c.r,c.g,c.b,s.seed],i*4)});
  geometry.setAttribute("signAt",new T.InstancedBufferAttribute(at,4));geometry.setAttribute("signSize",new T.InstancedBufferAttribute(size,4));geometry.setAttribute("signLight",new T.InstancedBufferAttribute(light,4));geometry.instanceCount=n;
  const pictures=signPictures(),material=new T.MeshBasicMaterial({color:"#ffffff"});material.name="Night signs";
  material.onBeforeCompile=(s:Shader)=>{
    s.uniforms.signWords={value:pictures};s.uniforms.signNight=night;s.uniforms.signTime=time;
    s.vertexShader=s.vertexShader.replace("#include <common>","#include <common>\nattribute vec4 signAt,signSize,signLight;varying vec2 signUv;varying vec4 signTone;varying vec3 signFace;")
      .replace("#include <begin_vertex>",`float sc=cos(signAt.w),ss=sin(signAt.w);vec3 local=position*vec3(signSize.x,signSize.y,.24);
        // The two broad faces carry the word. Along x the sign stands out from its wall.
        vec3 transformed=signAt.xyz+vec3(local.x*sc+local.z*ss,local.y,-local.x*ss+local.z*sc);
        float cell=signSize.z;signUv=(vec2(mod(cell,${columns}.),${rows-1}.-floor(cell/${columns}.))+uv)/vec2(${columns}.,${rows}.);signTone=signLight;signFace=vec3(abs(normal.z),signSize.w,max(0.,normal.y));`);
    s.fragmentShader=s.fragmentShader.replace("#include <common>",`#include <common>\nuniform sampler2D signWords;uniform float signNight,signTime;varying vec2 signUv;varying vec4 signTone;varying vec3 signFace;
      float signHash(float v){return fract(sin(v*91.7)*47453.5);}`)
      .replace("#include <color_fragment>",`{
        vec3 mark=texture2D(signWords,signUv).rgb;float broad=step(.5,signFace.x),step_=floor(signTime*11.);
        // A few tubes are near their end and stutter.
        float alive=signTone.w>.94&&signHash(step_+signTone.w*50.)>.80&&signHash(floor(signTime*.5)+signTone.w*9.)>.45?.35:1.;
        vec3 tone=signTone.rgb,ink=vec3(.035,.028,.024);
        vec3 plate=mix(tone*mix(.62,1.55,signNight),ink,mark.r);plate=mix(plate,tone*mix(.35,.9,signNight),mark.b*(1.-mark.r));
        float tube_=max(mark.g*.9+mark.r*.35,mark.b);vec3 tubes=mix(vec3(.045,.048,.055),mix(tone,vec3(1.),.35)*mix(.75,2.9,signNight),min(1.,tube_));
        vec3 face_=mix(plate,tubes,signFace.y);
        diffuseColor.rgb=mix(mix(vec3(.10,.105,.11),tone*.30,signNight*(1.-signFace.y)),face_,broad)*alive;
      }`);
  };
  const mesh=new T.Mesh(geometry,material);mesh.name="Night signs";geometry.boundingSphere=new T.Sphere(new T.Vector3(2500,30,900),2400);
  return {mesh,dispose(){geometry.dispose();box.dispose();material.dispose();pictures.dispose()}};
}

/** Light made visible: soft cones under the nearest lamps, in haze that drifts and thins with height. */
export function createBeams(night:{value:number},time:{value:number},count=18){
  const shape=new T.CylinderGeometry(.18,3.9,7.4,14,5,true).translate(0,-3.7,0),geometry=new T.InstancedBufferGeometry();geometry.index=shape.index;for(const k of ["position","normal"])geometry.setAttribute(k,shape.attributes[k]);
  const at=new T.InstancedBufferAttribute(new Float32Array(count*4),4);at.setUsage(T.DynamicDrawUsage);geometry.setAttribute("beamAt",at);geometry.instanceCount=0;
  const haze={value:0},material=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.FrontSide,uniforms:{night,time,haze,...noiseUniform},
    vertexShader:`attribute vec4 beamAt;varying vec3 world_,turned;varying float down,own;void main(){world_=beamAt.xyz+position;turned=normal;down=clamp(-position.y/7.4,0.,1.);own=beamAt.w;gl_Position=projectionMatrix*viewMatrix*vec4(world_,1.);}`,
    fragmentShader:`uniform float night,time,haze;varying vec3 world_,turned;varying float down,own;${noiseGlsl}
      void main(){
        vec3 way=cameraPosition-world_;float far=length(way);way/=far;
        // A cone is thickest where it is looked through the middle, and has no edge.
        float thick=pow(clamp(abs(dot(normalize(vec3(turned.x,0.,turned.z)),normalize(vec3(way.x,0.001,way.z)))),0.,1.),1.7);
        float drift=.55+.9*landNoise(world_.xz*.38+vec2(time*.22,world_.y*.5-time*.10))*landNoise(world_.zx*.16-time*.07+4.);
        float fall=mix(1.,.16,smoothstep(0.,.95,down))*(1.-smoothstep(.86,1.,down)),low=1.+.35*(1.-smoothstep(0.,2.6,(1.-down)*7.4));
        float grain=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
        float amount=thick*fall*low*drift*own*night*haze*smoothstep(2.,9.,far);
        gl_FragColor=vec4(vec3(1.,.80,.52)*max(0.,amount*(1.+.18*grain)),1.);
      }`});material.name="Light beams";
  const mesh=new T.Mesh(geometry,material);mesh.frustumCulled=false;mesh.renderOrder=905;mesh.name="Light beams";let due=0;
  return {mesh,
    /** `wet` thickens the air. The farthest lamp fades out before another takes its place. */
    update(camera:T.Camera,now:number,wet:number,strain:number){
      mesh.visible=night.value>.05&&strain<3;if(!mesh.visible)return;haze.value=.17+.13*wet;if(now<due&&due-now<1)return;due=now+.12;
      const {x,z}=camera.position,take=strain>1?count>>1:count,near=nearestLamps(x,z,take+1),edge=near.length>take?hypot(near[take].x-x,near[take].z-z):110;
      let n=0;for(const l of near.slice(0,take)){const d=hypot(l.x-x,l.z-z);at.setXYZW(n++,l.x,l.y,l.z,max(0,min(1,(edge-d)/max(6,edge*.28))))}
      geometry.instanceCount=n;at.needsUpdate=true;
    },
    dispose(){geometry.dispose();shape.dispose();material.dispose()}};
}
