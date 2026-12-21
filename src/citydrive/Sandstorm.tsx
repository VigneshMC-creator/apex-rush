import {tunnelAt} from "./physics";
import {useEffect,useMemo,useRef} from "react";
import {useFrame} from "@react-three/fiber";
import * as T from "three";
import type {Controls} from "./DriveScene";
import type {Drive} from "./physics";
import {duneY} from "./physics";

export function Sandstorm({controls,sim}:{controls:{current:Controls};sim:{current:Drive}}){
  const ref=useRef<T.Points>(null),layers=useRef<T.Group>(null);
  const art=useMemo(()=>{
    const canvas=document.createElement("canvas");canvas.width=canvas.height=128;
    const ctx=canvas.getContext("2d")!;
    const noise=ctx.createImageData(128,128);
    let seed=19;
    const random=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
    for(let y=0;y<128;y++)for(let x=0;x<128;x++){
      const i=(y*128+x)*4,r=Math.hypot((x-63.5)/64,(y-63.5)/42);
      const cloud=.48+.24*Math.sin(x*.17+y*.07)+.19*Math.cos(y*.12-x*.06)+.09*random();
      noise.data.set([255,255,255,255*Math.max(0,1-r)**1.8*cloud],i);
    }
    ctx.putImageData(noise,0,0);
    const texture=new T.CanvasTexture(canvas),n=2100;
    const xyz=new Float32Array(n*3),grit=new Float32Array(n);
    for(let i=0;i<n;i++){
      xyz.set([(random()-.5)*96,Math.pow(random(),1.8)*14,(random()-.5)*140],i*3);
      grit[i]=random();
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute("position",new T.BufferAttribute(xyz,3));
    geometry.setAttribute("grit",new T.BufferAttribute(grit,1));
    return {texture,geometry,uniforms:{time:{value:0},wind:{value:1},sand:{value:new T.Color("#bd925c")},dust:{value:texture}}};
  },[]);
  useEffect(()=>()=>{art.texture.dispose();art.geometry.dispose()},[art]);
  useFrame(({clock})=>{
    const c=controls.current,s=sim.current,p=ref.current!;
    p.visible=c.map==="dunes"&&c.weather==="sandstorm"&&!tunnelAt(c.map,s.x,s.z);
    layers.current!.visible=p.visible;
    if(!p.visible)return;
    p.position.set(s.x,duneY(s.z),s.z);layers.current!.position.copy(p.position);
    art.uniforms.time.value=clock.elapsedTime;
    art.uniforms.wind.value=1+s.windX*.25;
    art.uniforms.sand.value.set(c.time==="night"?"#654735":c.time==="evening"?"#c28a53":"#d1ab78");
    art.geometry.setDrawRange(0,c.quality==="low"?700:c.quality==="medium"?1250:2100);
  });
  return <><points ref={ref} visible={false} frustumCulled={false} geometry={art.geometry} dispose={null}>
    <shaderMaterial uniforms={art.uniforms} transparent depthWrite={false} vertexShader={`
      uniform float time,wind;attribute float grit;varying float shade;varying float haze;
      void main(){
        vec3 p=position;
        p.x=mod(p.x+48.+time*(8.+wind*4.),96.)-48.;
        p.z=mod(p.z+70.+time*(2.+grit),140.)-70.;
        p.y+=sin(time*1.4+grit*30.+p.x*.12)*.45;
        vec4 view=modelViewMatrix*vec4(p,1.);
        shade=grit;haze=smoothstep(1.5,5.,-view.z)*(1.-smoothstep(45.,90.,-view.z));
        gl_PointSize=clamp((grit>.72?1150.:75.+grit*180.)/max(1.,-view.z),1.,145.);
        gl_Position=projectionMatrix*view;
      }
    `} fragmentShader={`
      uniform sampler2D dust;uniform vec3 sand;varying float shade,haze;
      void main(){
        float alpha=texture2D(dust,gl_PointCoord).a*haze*(shade>.72?.91:.65);
        gl_FragColor=vec4(sand*(.82+shade*.36),alpha);
        #include <colorspace_fragment>
      }
    `}/>
  </points>
  <group ref={layers} visible={false}>
    {[.35,1.05,2.15].map((height,i)=><mesh key={height} position={[0,height,0]} rotation-x={-Math.PI/2}>
      <planeGeometry args={[115,145]}/>
      <shaderMaterial uniforms={{...art.uniforms,layer:{value:i}}} side={T.DoubleSide} transparent depthWrite={false}
        vertexShader={"varying vec2 sheetUv;void main(){sheetUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}"}
        fragmentShader={`
          varying vec2 sheetUv;uniform float time,wind,layer;uniform vec3 sand;
          void main(){
            vec2 q=(sheetUv-.5)*vec2(115.,145.);
            q.x-=time*(9.+wind*5.)+layer*22.;
            float n=sin(q.y*.19+sin(q.x*.07)*2.)*.38+
              sin(q.y*.42+q.x*.028+sin(q.x*.12)*1.6)*.32+
              cos(q.x*.16+q.y*.08)*.20;
            float streak=smoothstep(.08,.69,n);
            float edge=smoothstep(0.,.12,sheetUv.x)*smoothstep(0.,.12,1.-sheetUv.x)
                       *smoothstep(0.,.12,sheetUv.y)*smoothstep(0.,.12,1.-sheetUv.y);
            gl_FragColor=vec4(sand*(.85+streak*.17),edge*(.014+streak*.21)/(1.+layer*.35));
            #include <colorspace_fragment>
          }
        `}/>
    </mesh>)}
  </group></>;
}
