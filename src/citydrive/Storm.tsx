import {wipers} from "./Wipers";
import {useEffect,useMemo,useRef} from "react";
import {useFrame} from "@react-three/fiber";
import * as T from "three";
import type {Controls} from "./DriveScene";
import type {Drive} from "./physics";
import {tunnelBlend} from "./physics";
import {rainAudio,wiperAudio,thunderAudio} from "./audio";
import {lightning} from "./Scenery";

const {random,sin,cos,max,min,exp}=Math;
/** Splits a line again and again, pushing each middle aside: the shape of a bolt. */
function jagged(a:T.Vector3,b:T.Vector3,rough:number,depth:number,out:number[],width:number){
  if(!depth){out.push(a.x,a.y,a.z,width,b.x,b.y,b.z,width);return}
  const m=a.clone().lerp(b,.42+random()*.16),l=a.distanceTo(b)*rough;m.x+=(random()-.5)*l;m.z+=(random()-.5)*l;m.y+=(random()-.5)*l*.35;
  jagged(a,m,rough,depth-1,out,width);jagged(m,b,rough,depth-1,out,width);
  // Side branches lean outwards and die away before they reach the ground.
  if(depth>2&&random()<.34){const end=m.clone().add(b.clone().sub(a).multiplyScalar(.32+random()*.3));end.x+=(random()-.5)*l*2.6;end.z+=(random()-.5)*l*2.6;jagged(m,end,rough,depth-2,out,width*.42)}
}
/** Lightning over the land in the rain: the sky and the road light up, a bolt stands
 * for a moment and the thunder follows as late as its distance says. */
export function Storm({controls,sim}:{controls:{current:Controls};sim:{current:Drive}}){
  const mesh=useRef<T.Mesh>(null);
  const bolt=useMemo(()=>{
    const geometry=new T.BufferGeometry(),material=new T.ShaderMaterial({uniforms:{power:{value:0}},transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
      vertexShader:"attribute float across;varying float v;void main(){v=across;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}",
      fragmentShader:"varying float v;uniform float power;void main(){float core=1.-smoothstep(.0,.16,abs(v)),halo=exp(-abs(v)*4.2);gl_FragColor=vec4((vec3(3.2,3.4,4.)*core+vec3(.34,.42,.95)*halo)*power,1.);\n#include <tonemapping_fragment>\n}"});
    return {geometry,material};
  },[]);
  // Gentler for people who ask their device for less movement and flashing.
  const calm=useMemo(()=>typeof matchMedia!=="undefined"&&matchMedia("(prefers-reduced-motion: reduce)").matches,[]);
  const s=useRef({next:4,began:-1,strokes:[] as number[],power:1,far:900});
  useEffect(()=>()=>{lightning.value=0;rainAudio(0,false);bolt.geometry.dispose();bolt.material.dispose()},[bolt]);
  useFrame(({camera,clock},dt)=>{
    const c=controls.current,q=s.current,now=clock.elapsedTime,wet=c.weather==="rain"||c.weather==="rain-4k",shelter=tunnelBlend(c.map,sim.current.x,sim.current.z);
    const within=c.mode==="cockpit"||c.mode==="wide";rainAudio(wet?1-shelter*.92:0,within);wiperAudio(wipers.phase,wipers.period,wet?1-shelter:0,within);
    if(!wet){lightning.value=0;if(mesh.current)mesh.current.visible=false;q.next=now+3+random()*4;return}
    if(now>q.next){
      const near=random()<.24;q.far=near?260+random()*330:800+random()*1700;q.power=near?1:.45+random()*.3;q.began=now;q.next=now+(near?9:5)+random()*13;
      // One to three strokes, never quicker than three a second.
      q.strokes=[0];if(random()<.62)q.strokes.push(.36+random()*.12);if(random()<.28)q.strokes.push(.80+random()*.15);
      const ahead=Math.atan2(-camera.matrixWorld.elements[8],-camera.matrixWorld.elements[10]),a=ahead+(random()-.5)*(random()<.75?1.1:5),x=camera.position.x+sin(a)*q.far,z=camera.position.z+cos(a)*q.far,line:number[]=[];
      jagged(new T.Vector3(x+(random()-.5)*q.far*.25,330+random()*140,z+(random()-.5)*60),new T.Vector3(x,camera.position.y-20,z),.17,6,line,max(1.1,q.far*.0032));
      const p:number[]=[],v:number[]=[],side=new T.Vector3(cos(a),0,-sin(a));
      for(let i=0;i<line.length;i+=8){const w=line[i+3],k=5*w,A=[line[i],line[i+1],line[i+2]],B=[line[i+4],line[i+5],line[i+6]],o=[side.x*k,0,side.z*k];
        for(const [e,t] of [[A,-1],[A,1],[B,1],[A,-1],[B,1],[B,-1]] as const){p.push(e[0]+o[0]*t,e[1],e[2]+o[2]*t);v.push(t)}}
      bolt.geometry.setAttribute("position",new T.Float32BufferAttribute(p,3));bolt.geometry.setAttribute("across",new T.Float32BufferAttribute(v,1));
      thunderAudio(q.far,q.far/343,(1-shelter*.8)*(c.mode==="cockpit"?.7:1));
    }
    const age=now-q.began;let glow=0;for(const at of q.strokes)if(age>=at)glow=max(glow,exp(-(age-at)*(calm?4:9)));
    glow*=q.power*(1-shelter);lightning.value=min(1,glow)*(calm?.35:1);
    if(mesh.current){mesh.current.visible=q.began>=0&&age<1.4&&glow>.03;bolt.material.uniforms.power.value=glow*(calm?.5:1)}
    void dt;
  });
  return <mesh ref={mesh} args={[bolt.geometry,bolt.material]} frustumCulled={false} visible={false} renderOrder={905}/>;
}
