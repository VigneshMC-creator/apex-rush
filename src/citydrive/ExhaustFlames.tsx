import {useEffect,useMemo} from "react";
import {useFrame} from "@react-three/fiber";
import * as T from "three";
import type {Controls} from "./DriveScene";
import {vehicleSpecs,type Drive} from "./physics";
import {outlets} from "./TireEffects";

/** A steady blue jet while the nitro burns. */
export function ExhaustFlames({sim,controls}:{sim:{current:Drive};controls:{current:Controls}}){
  const fx=useMemo(()=>{
    const flat=new T.PlaneGeometry(1,1).translate(0,.5,0).rotateX(Math.PI/2),cross=flat.clone().rotateZ(Math.PI/2);
    const position=[...flat.attributes.position.array,...cross.attributes.position.array],uv=[...flat.attributes.uv.array,...cross.attributes.uv.array],index=[...flat.index!.array,...[...cross.index!.array].map(i=>i+4)];
    const geometry=new T.BufferGeometry();geometry.setAttribute("position",new T.Float32BufferAttribute(position,3));geometry.setAttribute("uv",new T.Float32BufferAttribute(uv,2));geometry.setIndex(index);
    flat.dispose();cross.dispose();
    const uniforms={power:{value:0},blue:{value:0},time:{value:0}};
    const material=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
      vertexShader:"varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader:`varying vec2 v;uniform float power,blue,time;void main(){
        float along=v.y,x=(v.x-.5)*2.+.16*sin(along*13.-time*61.)*along;
        float width=mix(.55,.12,along)*(.82+.18*sin(time*83.+along*8.));
        float body=smoothstep(width,0.,abs(x))*(1.-smoothstep(.55,1.,along))*smoothstep(0.,.05,along);
        vec3 warm=mix(vec3(5.,2.7,1.),vec3(3.2,.5,.04),smoothstep(.05,.6,along)),cold=mix(vec3(1.6,2.4,4.5),vec3(.2,.5,3.2),along);
        gl_FragColor=vec4(mix(warm,cold,blue)*body*power,1.);
        #include <colorspace_fragment>
      }`});
    const group=new T.Group(),jets=[new T.Mesh(geometry,material),new T.Mesh(geometry,material)];group.add(...jets);group.visible=false;
    return {group,jets,uniforms,geometry,material,level:0};
  },[]);
  useEffect(()=>()=>{fx.geometry.dispose();fx.material.dispose()},[fx]);
  useFrame(({clock},dt)=>{
    const c=controls.current,s=sim.current,nitro=c.engine&&s.nitroActive;
    fx.level+=((nitro?.72:0)-fx.level)*(1-Math.exp(-dt*17));const power=fx.level;
    fx.group.visible=power>.03;if(!fx.group.visible)return;
    fx.uniforms.power.value=power;fx.uniforms.blue.value=1;fx.uniforms.time.value=clock.elapsedTime;
    const pipes:readonly number[]=outlets[c.car],length=.62*(.6+.4*power);
    fx.jets.forEach((jet,i)=>{jet.visible=i<pipes.length;if(jet.visible){jet.position.set(pipes[i],c.car==="porsche"?-.49:-.43,vehicleSpecs[c.car].halfLength-.03);jet.scale.set(.15,.15,length)}});
  });
  return <primitive object={fx.group}/>;
}
