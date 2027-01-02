import * as T from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {approaches,lightGlsl} from "./TrafficLights";
import {handOver} from "./OpenWorldBuild";
import {berlin,crossings,pavement} from "./OpenWorldMap";

type Shader={uniforms:Record<string,{value:unknown}>;vertexShader:string;fragmentShader:string};
/** 0 steel, 1 black housing, 2 white line on the road, 3 green, 4 yellow, 5 red. */
const of={steel:0,black:1,line:2,green:3,yellow:4,red:5} as const;
/** All posts, heads and stop lines in one drawing. */
export function createSignalPosts(time:{value:number},night:{value:number}){
  let parts:T.BufferGeometry[]=[];
  const add=(g:T.BufferGeometry,kind:number,across:number,offset:number)=>{
    const plain=g.index?g.toNonIndexed():g;if(plain!==g)g.dispose();plain.deleteAttribute("uv");const n=plain.attributes.position.count,a=new Float32Array(n*3);
    for(let i=0;i<n;i++)a.set([kind,across,offset],i*3);plain.setAttribute("signal",new T.BufferAttribute(a,3));parts.push(plain);
  };
  const post=(a:typeof approaches[number])=>{
    const yaw=Math.atan2(-a.fx,-a.fz),turn=new T.Matrix4().makeRotationY(yaw),foot=pavement,rx=-a.fz,rz=a.fx;
    // In the frame of a head, +z looks at the driver and +x is the driver's right.
    const place=(g:T.BufferGeometry,x:number,y:number,z:number)=>{g.applyMatrix4(turn);g.translate(x,y,z);return g},put=(g:T.BufferGeometry,kind:number)=>add(g,kind,a.across,a.offset);
    // On the wide avenue of Berlin the lamps hang from the gantry, one over each lane.
    const c=crossings[a.crossing],gantry=!!a.across&&c.z===berlin.zs[berlin.wideZ]&&berlin.xs.slice(1,4).includes(c.x),arm=gantry?0:a.reach*1.15+.9;
    put(place(new T.CylinderGeometry(.062,.085,5.75,10),a.postX,foot+2.87,a.postZ),of.steel);put(place(new T.CylinderGeometry(.16,.18,.34,10),a.postX,foot+.17,a.postZ),of.steel);
    if(!gantry){const mast=new T.CylinderGeometry(.045,.055,arm,8);mast.rotateZ(Math.PI/2);put(place(mast,a.postX+rx*arm/2,foot+5.62,a.postZ+rz*arm/2),of.steel)}
    const heads:[number,number,number,boolean][]=[[a.postX-a.fx*.19,foot+2.75,a.postZ-a.fz*.19,false]];
    if(gantry)for(const o of [3,7])heads.push([c.x-a.fx*12.68,foot+5.62,c.z-rz*o,true]);else heads.push([a.postX+rx*(arm-.15),foot+5.05,a.postZ+rz*(arm-.15),true]);
    for(const [x,y,z,out] of heads){
      put(place(new T.BoxGeometry(.34,.98,.22),x,y,z),of.black);
      // The pale edge round the overhead head makes it stand out against the sky.
      if(out){put(place(new T.BoxGeometry(.60,1.24,.02),x+a.fx*.12,y,z+a.fz*.12),of.black)}
      for(const [k,up] of [[of.red,.30],[of.yellow,0],[of.green,-.30]] as const){
        const lens=new T.CircleGeometry(.115,16);put(place(lens,x-a.fx*.115,y+up,z-a.fz*.115),k);
        const hood=new T.CylinderGeometry(.13,.13,.17,12,1,true,Math.PI*.5,Math.PI);hood.rotateX(Math.PI/2);hood.rotateZ(Math.PI/2);put(place(hood,x-a.fx*.19,y+up,z-a.fz*.19),of.black);
      }
    }
    const line=new T.PlaneGeometry(a.reach*2,.38);line.rotateX(-Math.PI/2);put(place(line,a.x,a.y+.035,a.z),of.line);
  };
  const material=new T.MeshStandardMaterial({color:"#ffffff",roughness:.6,metalness:0,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});material.name="Traffic lights";
  material.onBeforeCompile=(s:Shader)=>{
    s.uniforms.signalTime=time;s.uniforms.signalNight=night;
    s.vertexShader=s.vertexShader.replace("#include <common>","#include <common>\nattribute vec3 signal;varying vec3 vSignal;").replace("#include <begin_vertex>","#include <begin_vertex>\nvSignal=signal;");
    s.fragmentShader=s.fragmentShader.replace("#include <common>",`#include <common>\nvarying vec3 vSignal;uniform float signalTime,signalNight;float signalOn=0.;vec3 signalTone=vec3(0.);${lightGlsl}`)
      .replace("#include <color_fragment>",`{
        float k=floor(vSignal.x+.5);diffuseColor.rgb=k<.5?vec3(.17,.18,.18):k<1.5?vec3(.018,.019,.020):k<2.5?vec3(.62):vec3(.02);
        if(k>2.5){vec3 on_=lightPhase(signalTime,floor(vSignal.y+.5),vSignal.z);signalTone=k<3.5?vec3(.02,1.,.42):k<4.5?vec3(1.,.50,.02):vec3(1.,.035,.015);signalOn=k<3.5?on_.x:k<4.5?on_.y:on_.z;diffuseColor.rgb=signalTone*.035;}
      }`)
      .replace("#include <emissivemap_fragment>","#include <emissivemap_fragment>\ntotalEmissiveRadiance+=signalTone*signalOn*mix(1.15,1.7,signalNight);");
  };
  // One drawing for each crossing. Nothing of them is drawn from further off than a lamp can be made out.
  const mesh=new T.Group();mesh.name="Traffic lights";const all=[...new Set(approaches.map(a=>a.crossing))].map(id=>{
    parts=[];for(const a of approaches)if(a.crossing===id)post(a);const geometry=mergeGeometries(parts)!;parts.forEach(p=>p.dispose());geometry.computeBoundingSphere();
    const one=new T.Mesh(handOver(geometry),material);one.receiveShadow=true;one.matrixAutoUpdate=false;mesh.add(one);return {one,x:crossings[id].x,z:crossings[id].z};
  });
  return {mesh,update(x:number,z:number){for(const q of all)q.one.visible=Math.hypot(q.x-x,q.z-z)<430},dispose(){for(const q of all)q.one.geometry.dispose();material.dispose()}};
}
