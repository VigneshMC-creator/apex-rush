import * as T from "three";
import {grassKeep} from "./Grass";

type Shader=Parameters<T.Material["onBeforeCompile"]>[0];
/** What grows at a spot: ground height, height of the blades in metres, dryness and flowers, 0 to 1. */
export type Sward={y:number;tall:number;tone:number;bloom:number};
const n=9,size=6,per=78,blades=7,{floor,cos,sin,sqrt}=Math;
const random=(a:number,b:number)=>{let h=Math.imul(a,374761393)+Math.imul(b,668265263)|0;h=Math.imul(h^h>>>13,1274126177);return ((h^h>>>16)>>>0)/4294967296};

/** Real blades close to the car, in clumps of eleven, with flower heads on some. They grow on a
 * grid that wraps round with the car, so moving on only plants a single new edge. */
export function createMeadow(time:{value:number},car:{value:T.Vector4},place:(x:number,z:number,tone:number,out:Sward)=>void){
  const position:number[]=[],bend:number[]=[],petal:number[]=[],index:number[]=[];
  for(let k=0;k<blades;k++){
    const a=k*2.39996+random(k,3)*.8,r=.34*sqrt((k+.4)/blades),x=cos(a)*r,z=sin(a)*r,turn=random(k,7)*6.283,w=.013+.008*random(k,9),high=.62+.5*random(k,11),lean=.18+.5*random(k,13),c=cos(turn),s=sin(turn),base=position.length/3;
    // Each corner: root, side along the blade's width, height, and how far the blade arches over.
    for(const [side,up] of [[-1,0],[1,0],[-.72,.55],[.72,.55],[0,1]] as const){position.push(x,up*high,z);petal.push(0,0);bend.push(side*w*c,side*w*s,lean*up*up*cos(a+.6),lean*up*up*sin(a+.6))}
    index.push(base,base+1,base+2,base+2,base+1,base+3,base+2,base+3,base+4);
    // A flower on every third blade: a small cross that stays folded where nothing blooms.
    if(k%4===0)for(const q of [0,1]){
      const at=position.length/3;for(const [u,v] of [[-1,-.5],[1,-.5],[1,.5],[-1,.5]]){position.push(x,high,z);petal.push(1,v*.026);bend.push((q?0:u)*.015,(q?u:0)*.015,lean*cos(a+.6),lean*sin(a+.6))}
      index.push(at,at+1,at+2,at,at+2,at+3);
    }
  }
  const g=new T.InstancedBufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(position,3));g.setAttribute("normal",new T.Float32BufferAttribute(position.map((_,k)=>k%3===1?1:0),3));g.setAttribute("bend",new T.Float32BufferAttribute(bend,4));g.setAttribute("petal",new T.Float32BufferAttribute(petal,2));g.setIndex(index);
  const spots=new Float32Array(n*n*per*4),looks=new Float32Array(n*n*per*4),spot=new T.InstancedBufferAttribute(spots,4).setUsage(T.DynamicDrawUsage) as T.InstancedBufferAttribute,look=new T.InstancedBufferAttribute(looks,4).setUsage(T.DynamicDrawUsage) as T.InstancedBufferAttribute;
  g.setAttribute("spot",spot);g.setAttribute("look",look);g.instanceCount=n*n*per;
  const material=new T.MeshLambertMaterial({side:T.DoubleSide});
  material.onBeforeCompile=(s:Shader)=>{
    s.uniforms.grassTime=time;s.uniforms.carSpot=car;s.uniforms.grassKeep=grassKeep;
    s.vertexShader=s.vertexShader.replace("#include <common>","#include <common>\nattribute vec4 spot,look,bend;attribute vec2 petal;uniform float grassTime,grassKeep;uniform vec4 carSpot;varying vec3 bladeTone;")
      .replace("#include <begin_vertex>",`float away=distance(cameraPosition.xz,spot.xz),head=petal.x,up=position.y;
        float grown=(1.-smoothstep(17.,26.,away))*(1.-smoothstep(grassKeep-.12,grassKeep,fract(look.x*7.13)))*spot.w;
        float cs=cos(look.x*6.283),sn=sin(look.x*6.283);
        // Blades widen a little with distance, so they never thin out into shimmer.
        vec2 wide=bend.xy*(1.+away*mix(.085,.03,head))*mix(1.,.8+look.w*.7,head),at=position.xz*(.8+.7*look.w)+bend.zw*grown;
        float gust=sin(grassTime*1.35+spot.x*.17+spot.z*.12)+.45*sin(grassTime*3.1+spot.x*.71-spot.z*.43);
        at+=vec2(.10,.05)*gust*up*up*grown;
        at+=wide;
        vec2 push=spot.xz-carSpot.xy;float close=exp(-dot(push,push)*.15);
        vec3 transformed=vec3(at.x*cs+at.y*sn,up*grown*(1.-.78*close)+petal.y,at.y*cs-at.x*sn);
        if(head>.5&&look.z<.5||spot.w<.02||grown<.01)transformed=vec3(0.,-40.,0.);
        transformed+=spot.xyz;
        // Olive at the root, fresh in the middle, straw at the dry tips.
        vec3 root=vec3(.016,.021,.009),fresh=mix(vec3(.105,.150,.036),vec3(.060,.108,.030),look.w),dry=vec3(.300,.245,.110);
        bladeTone=mix(root,mix(fresh,dry,smoothstep(.45,1.,look.y)*(.35+.65*up)),smoothstep(-.05,.85,up))*(.82+.36*look.w);
        vec3 flower=look.x<.3?vec3(.78,.74,.66):look.x<.55?vec3(.80,.52,.045):look.x<.8?vec3(.56,.13,.36):vec3(.22,.20,.62);
        bladeTone=mix(bladeTone,flower,head);`);
    s.fragmentShader=s.fragmentShader.replace("#include <common>","#include <common>\nvarying vec3 bladeTone;")
      .replace("#include <color_fragment>","#include <color_fragment>\ndiffuseColor.rgb=bladeTone;")
      .replace("#include <normal_fragment_begin>","float faceDirection=1.;vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;")
      .replace("#include <opaque_fragment>",`#if NUM_DIR_LIGHTS>0
          vec3 sun_=directionalLights[0].direction;outgoingLight+=diffuseColor.rgb*vec3(1.,1.,.55)*directionalLights[0].color*.10*pow(max(0.,-dot(normalize(vViewPosition),sun_)),3.);
        #endif
        #include <opaque_fragment>`);
  };
  const mesh=new T.Mesh(g,material);mesh.frustumCulled=false;mesh.receiveShadow=true;mesh.name="Meadow";
  const held=new Int32Array(n*n*2).fill(1<<30),out:Sward={y:0,tall:0,tone:0,bloom:0};
  function plant(a:number,b:number){
    const slot=((b%n+n)%n)*n+(a%n+n)%n;if(held[slot*2]===a&&held[slot*2+1]===b)return false;
    held[slot*2]=a;held[slot*2+1]=b;
    for(let k=0;k<per;k++){
      const id=slot*per+k,x=(a+random(a*61+k,b*3+1))*size,z=(b+random(a*5+2,b*67+k))*size,own=random(a+k*7,b-k*3);
      out.y=0;out.tall=0;out.tone=own;out.bloom=0;place(x,z,own,out);
      spots[id*4]=x;spots[id*4+1]=out.y;spots[id*4+2]=z;spots[id*4+3]=out.tall;
      looks[id*4]=random(k*3+1,a+b*31);looks[id*4+1]=out.tone;looks[id*4+2]=random(k+5,a*11+b)<out.bloom?1:0;looks[id*4+3]=random(k+9,a-b*7);
    }
    spot.addUpdateRange(slot*per*4,per*4);look.addUpdateRange(slot*per*4,per*4);spot.needsUpdate=look.needsUpdate=true;return true;
  }
  let first=true;
  return {
    mesh,
    update(x:number,z:number){
      const a=floor(x/size),b=floor(z/size),h=(n-1)/2;let planted=0;
      // Nearest first, and only a few squares a frame, so planting never costs a visible hitch.
      for(let ring=0;ring<=h;ring++)for(let j=b-ring;j<=b+ring;j++)for(let i=a-ring;i<=a+ring;i++){
        if(Math.max(Math.abs(i-a),Math.abs(j-b))!==ring||!first&&planted>=7)continue;if(plant(i,j))planted++;
      }
      first=false;
    },
    dispose(){g.dispose();material.dispose()},
  };
}
