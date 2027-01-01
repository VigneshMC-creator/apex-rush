import {useEffect,useMemo} from "react";
import {createPortal,useFrame,useThree} from "@react-three/fiber";
import * as T from "three";
import type {Controls} from "./DriveScene";
import {groundHeight,type Drive} from "./physics";
import {tailpipes} from "./TireEffects";

/** Nitro at the tailpipes: a hard white-blue core with shock diamonds, a violet
 * sheath and a torn orange tip, plus the light it throws on the car and road. */
// Adds light without blacking out what lies behind the flame: the car is drawn
// as a picture of its own, and only its opacity decides how much shows through.
const light={blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneFactor} as const;
export function ExhaustFlames({sim,controls}:{sim:{current:Drive};controls:{current:Controls}}){
  const world=useThree(state=>state.scene);
  const fx=useMemo(()=>{
    const uniforms={power:{value:0},time:{value:0},pop:{value:0}};
    // Turned to face the camera about its own axis, so it is round from anywhere.
    const plane=new T.PlaneGeometry(2,1,1,12).translate(0,.5,0);
    const material=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,...light,
      vertexShader:`varying vec2 v;varying float vSeed;void main(){v=vec2(position.x,position.y);vSeed=modelMatrix[3].x*3.1;
        vec3 from=(modelViewMatrix*vec4(0.,0.,0.,1.)).xyz,axis=(modelViewMatrix*vec4(0.,0.,1.,0.)).xyz;float wide=length((modelViewMatrix*vec4(1.,0.,0.,0.)).xyz);
        vec3 at=from+axis*position.y,side=normalize(cross(axis,at));
        gl_Position=projectionMatrix*vec4(at+side*position.x*wide,1.);}`,
      fragmentShader:`varying vec2 v;varying float vSeed;uniform float power,time,pop;
        float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
        float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
        void main(){
          float t=v.y,flow=time*19.+vSeed,torn=noise(vec2(v.x*2.4+vSeed,t*5.-flow))*.65+noise(vec2(v.x*5.,t*11.-flow*1.7))*.35;
          float x=abs(v.x+(torn-.5)*.55*t*t),end=.74+.26*noise(vec2(flow*.8,vSeed));
          float sheath=smoothstep(mix(.50,.30,t),0.,x)*(1.-smoothstep(end*.55,end,t+(torn-.5)*.25));
          float core=smoothstep(mix(.24,.04,t/.6),0.,x)*(1.-smoothstep(.42,.62,t));
          // Shock diamonds: the jet pinches and flares at even steps.
          float beat=abs(fract(t*6.2-.12)-.5)*2.,diamond=smoothstep(.62,1.,beat)*smoothstep(.17*(1.-t),0.,x)*(1.-smoothstep(.45,.66,t));
          vec3 col=vec3(.10,.24,1.5)*sheath*(1.-.55*t)+vec3(.42,.13,1.05)*sheath*smoothstep(.2,.6,t)*.7+vec3(1.9,.55,.10)*sheath*smoothstep(.52,.9,t)*(.6+pop*2.);
          col+=vec3(1.5,2.4,4.6)*core*(.75+.25*noise(vec2(flow*2.,3.)))+vec3(3.6,3.8,4.4)*diamond;
          col=mix(col,vec3(4.4,1.7,.35)*sheath+vec3(5.,3.6,1.6)*core,pop*.8);
          col*=power*smoothstep(0.,.03,t);gl_FragColor=vec4(col,min(.9,dot(col,vec3(.12))));
        }`});
    const canvas=document.createElement("canvas");canvas.width=canvas.height=64;const x=canvas.getContext("2d")!,g=x.createRadialGradient(32,32,0,32,32,32);
    g.addColorStop(0,"#ffffff");g.addColorStop(.15,"#ffffff80");g.addColorStop(.35,"#ffffff30");g.addColorStop(.65,"#ffffff0a");g.addColorStop(1,"#ffffff00");x.fillStyle=g;x.fillRect(0,0,64,64);
    const spot=new T.CanvasTexture(canvas),glow=new T.SpriteMaterial({map:spot,transparent:true,depthWrite:false,...light,blendSrc:T.SrcAlphaFactor,blendSrcAlpha:T.SrcAlphaFactor,color:"#3f6dff"});
    const floor=new T.MeshBasicMaterial({map:spot,transparent:true,depthWrite:false,blending:T.AdditiveBlending,color:"#2c50ff",polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}),sheet=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);
    const group=new T.Group(),jets=Array.from({length:4},()=>{const m=new T.Mesh(plane,material);m.frustumCulled=false;m.renderOrder=6;return m}),halos=jets.map(()=>{const s=new T.Sprite(glow);s.renderOrder=5;return s}),ground=new T.Mesh(sheet,floor);
    ground.renderOrder=2;group.add(...jets,...halos);group.visible=ground.visible=false;ground.name="Nitro light";
    return {group,jets,halos,ground,uniforms,glow,floor,trash:[plane,material,spot,glow,floor,sheet],level:0,pop:0,was:false};
  },[]);
  useEffect(()=>()=>{for(const d of fx.trash)d.dispose()},[fx]);
  useFrame(({clock},dt)=>{
    const c=controls.current,s=sim.current,nitro=c.engine&&s.nitroActive,step=Math.min(dt,.05),now=clock.elapsedTime;
    // It lights with a bang of unburnt fuel, then settles into a steady jet.
    if(nitro!==fx.was){fx.pop=nitro?1:.6;fx.was=nitro}
    fx.pop*=Math.exp(-step*(nitro?9:7));
    fx.level+=((nitro?1:0)-fx.level)*(1-Math.exp(-step*(nitro?26:11)));
    const power=Math.max(fx.level,nitro?0:fx.pop*.5);fx.group.visible=fx.ground.visible=power>.03;c.nitroGlow=power>.03;if(!fx.group.visible)return;
    const flicker=.86+.14*Math.sin(now*71)*Math.sin(now*43+1),pipes=tailpipes[c.car],long=(.50+.42*fx.level+.35*fx.pop)*flicker;
    fx.uniforms.power.value=power*1.15;fx.uniforms.time.value=now;fx.uniforms.pop.value=fx.pop;
    fx.jets.forEach((jet,i)=>{const on=i<pipes.x.length,h=fx.halos[i];jet.visible=h.visible=on;if(!on)return;
      jet.position.set(pipes.x[i],pipes.y-.72,pipes.z);jet.scale.set(.105,.105,long);
      h.position.set(pipes.x[i],pipes.y-.72,pipes.z+.10);h.scale.setScalar((.46+.4*fx.pop)*flicker)});
    fx.glow.opacity=Math.min(1,power*.55);fx.glow.color.setRGB(.25+fx.pop*1.4,.42+fx.pop*.35,1.5-fx.pop*.8);
    // The road is part of the world, so its light is placed there.
    const yaw=s.previousYaw+(s.yaw-s.previousYaw)*s.alpha,back=pipes.z+.7,gx=s.previousX+(s.x-s.previousX)*s.alpha+Math.sin(yaw)*back,gz=s.previousZ+(s.z-s.previousZ)*s.alpha+Math.cos(yaw)*back;
    fx.ground.position.set(gx,groundHeight(s.map,gx,gz,true,s.rideHeight)+.05,gz);fx.ground.rotation.set(s.pitch,yaw,0,"YXZ");fx.ground.scale.set(3.6,1,3.8);fx.floor.color.copy(fx.glow.color);fx.floor.opacity=power*(c.time==="day"&&c.weather==="clear"?.05:.17)*flicker;
  });
  return <><primitive object={fx.group}/>{createPortal(<primitive object={fx.ground}/>,world)}</>;
}
