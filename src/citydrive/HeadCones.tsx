import {useFrame} from "@react-three/fiber";
import {useEffect,useMemo} from "react";
import * as T from "three";
import {vehicleSpecs,type Car,type Drive} from "./physics";
import type {Controls} from "./DriveScene";
import {outside} from "./Vehicles";
import {beamDip} from "./HeadBeam";

/** The light of your own headlamps in the air: faint on a clear night, thick in the rain. Seen from outside only. */
export function HeadCones({car,controls,sim}:{car:Car;controls:{current:Controls};sim:{current:Drive}}){
  const mesh=useMemo(()=>{
    const s=vehicleSpecs[car],long=15,turn=14,rows=6,at:number[]=[],way:number[]=[],down:number[]=[],index:number[]=[],high=s.height>1.6?.22:-.06;
    for(const side of [-1,1]){
      const first=at.length/3;
      for(let j=0;j<=rows;j++)for(let i=0;i<=turn;i++){
        const t=j/rows,a=i/turn*Math.PI*2,wide=.10+t*2.5,tall=.07+t*.95;
        at.push(side*s.halfWidth*.72+Math.cos(a)*wide+side*t*.35,high+Math.sin(a)*tall-t*long*beamDip*.7,-(s.halfLength-.16)-t*long);way.push(Math.cos(a)/wide,Math.sin(a)/tall,0);down.push(t);
      }
      for(let j=0;j<rows;j++)for(let i=0;i<turn;i++){const q=first+j*(turn+1)+i;index.push(q,q+1,q+turn+1,q+1,q+turn+2,q+turn+1)}
    }
    const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(at,3));g.setAttribute("normal",new T.Float32BufferAttribute(way,3));g.setAttribute("down",new T.Float32BufferAttribute(down,1));g.setIndex(index);
    const m=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,uniforms:{haze:{value:0},time:{value:0}},
      vertexShader:`attribute float down;varying float far_;varying vec3 way_,see_;void main(){far_=down;vec4 v=modelViewMatrix*vec4(position,1.);way_=normalMatrix*normalize(normal);see_=-v.xyz;gl_Position=projectionMatrix*v;}`,
      fragmentShader:`uniform float haze,time;varying float far_;varying vec3 way_,see_;void main(){
        float d=length(see_),thick=pow(abs(dot(normalize(way_),see_/d)),2.2),fall=pow(1.-far_,2.1)*smoothstep(0.,.03,far_);
        float grain=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
        gl_FragColor=vec4(vec3(1.,.95,.84)*max(0.,thick*fall*haze*smoothstep(.8,3.,d)*(1.+.2*grain)),1.);}`});m.name="Headlamp cones";
    const cone=new T.Mesh(g,m);cone.name="Headlamp cones";cone.frustumCulled=false;cone.renderOrder=906;cone.visible=false;return cone;
  },[car]);
  useEffect(()=>()=>{mesh.geometry.dispose();(mesh.material as T.Material).dispose()},[mesh]);
  useFrame(()=>{
    const c=controls.current,dark=c.time==="night"?1:c.time==="evening"?.30:0,wet=sim.current.wetness,haze=c.lights&&outside(c.mode)&&(c.strain??0)<3?dark*(.26+.40*wet+(c.weather==="clear"?0:.12)):0;
    mesh.visible=haze>.004;(mesh.material as T.ShaderMaterial).uniforms.haze.value=haze;
  });
  return <primitive object={mesh} dispose={null}/>;
}
