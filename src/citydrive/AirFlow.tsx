import {useFrame,useThree} from "@react-three/fiber";
import {useEffect,useMemo,useRef} from "react";
import * as T from "three";
import {heroLayer} from "./Display";
import {vehicleSpecs,type Drive} from "./physics";
import type {Controls} from "./DriveScene";

const lines=11,steps=40,across=23,along=64,{abs,max,min,sin}=Math;
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;

/** The outline of whichever car is driven, seen from above: how high the bodywork is at each place. */
function bodyHeights(gl:T.WebGLRenderer,scene:T.Scene,rig:T.Object3D,half:number,long:number){
  const target=new T.WebGLRenderTarget(across,along,{type:T.FloatType,minFilter:T.NearestFilter,magFilter:T.NearestFilter,generateMipmaps:false});
  const toRig={value:new T.Matrix4()},material=new T.ShaderMaterial({side:T.DoubleSide,uniforms:{toRig},vertexShader:"uniform mat4 toRig;varying float high;void main(){vec4 p=toRig*modelMatrix*vec4(position,1.);high=p.y;gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.);}",fragmentShader:"varying float high;void main(){gl_FragColor=vec4(high,0.,0.,1.);}"});
  const camera=new T.OrthographicCamera(-half,half,long,-long,.1,8);rig.updateWorldMatrix(true,false);toRig.value.copy(rig.matrixWorld).invert();
  // Looking straight down with the nose of the car at the top of the picture.
  camera.matrixAutoUpdate=false;camera.matrixWorldAutoUpdate=false;camera.matrixWorld.copy(rig.matrixWorld).multiply(new T.Matrix4().makeTranslation(0,4,0)).multiply(new T.Matrix4().makeRotationX(-Math.PI/2));camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
  camera.layers.set(heroLayer);
  const old=gl.getRenderTarget(),over=scene.overrideMaterial,back=scene.background,shadows=gl.shadowMap.autoUpdate,clear=new T.Color(),alpha=gl.getClearAlpha();gl.getClearColor(clear);
  const out=new Float32Array(across*along*4);
  try{scene.overrideMaterial=material;scene.background=null;gl.shadowMap.autoUpdate=false;gl.setRenderTarget(target);gl.setClearColor(0,0);gl.clear();gl.render(scene,camera);gl.readRenderTargetPixels(target,0,0,across,along,out)}
  finally{scene.overrideMaterial=over;scene.background=back;gl.shadowMap.autoUpdate=shadows;gl.setRenderTarget(old);gl.setClearColor(clear,alpha);target.dispose();material.dispose()}
  const heights=new Float32Array(across*along);for(let k=0;k<heights.length;k++)heights[k]=out[k*4+3]>.5?out[k*4]:0;return heights;
}

/** Air made visible at speed: fine threads that rise over the bonnet, follow the glass and the roof
 * and tear off behind the tail. They lie on the real shape of every car. */
export function AirFlow({sim,controls}:{sim:React.RefObject<Drive>;controls:React.RefObject<Controls>}){
  const gl=useThree(s=>s.gl),scene=useThree(s=>s.scene),known=useRef<{car:string;after:number}>({car:"",after:0}),body=useRef<T.Object3D|undefined>(undefined);
  const {mesh,material,position}=useMemo(()=>{
    const count=lines*(steps+1)*2,position=new T.BufferAttribute(new Float32Array(count*3),3),thread=new Float32Array(count*3),index:number[]=[];position.setUsage(T.DynamicDrawUsage);
    for(let l=0;l<lines;l++)for(let i=0;i<=steps;i++)for(let s=0;s<2;s++){const k=(l*(steps+1)+i)*2+s;thread.set([i/steps,s*2-1,l],k*3);if(i<steps&&s===0)index.push(k,k+1,k+2,k+1,k+3,k+2)}
    const geometry=new T.BufferGeometry();geometry.setAttribute("position",position);geometry.setAttribute("thread",new T.BufferAttribute(thread,3));geometry.setIndex(index);
    const material=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{now:{value:0},force:{value:0},wet:{value:0},tone:{value:new T.Color()}},
      vertexShader:`attribute vec3 thread;uniform float now,wet;varying vec3 at;void main(){at=thread;vec3 p=position;
        // Behind the tail the threads swirl.
        float loose=smoothstep(.72,1.,thread.x);p.x+=loose*.05*sin(now*7.+thread.x*9.+thread.z*2.1);p.y+=loose*.05*sin(now*8.+thread.x*8.+thread.z*3.7);
        vec4 v=modelViewMatrix*vec4(p,1.);v.y+=thread.y*(.0045+.006*loose+.004*wet)*(1.+.06*max(0.,-v.z));gl_Position=projectionMatrix*v;}`,
      fragmentShader:`uniform float now,force,wet;uniform vec3 tone;varying vec3 at;
        float h(float n){return fract(sin(n*12.9898)*43758.5453);}
        void main(){
          float along=at.x*2.6-now*(2.1+.5*h(at.z)),cell=floor(along),f=fract(along),seen=h(cell*3.1+at.z*7.7);
          float streak=smoothstep(0.,.25,f)*(1.-smoothstep(.45,1.,f))*step(.34,seen);
          float a=streak*(1.-at.y*at.y)*smoothstep(0.,.08,at.x)*(1.-smoothstep(.62,.90,at.x))*force*(.16+.20*wet);
          if(a<.004)discard;gl_FragColor=vec4(tone,a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`});material.name="Air flow";
    const mesh=new T.Mesh(geometry,material);mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=930;mesh.name="Air flow";return {mesh,material,position};
  },[]);
  useEffect(()=>()=>{mesh.geometry.dispose();material.dispose()},[mesh,material]);
  useFrame(({clock})=>{
    const d=sim.current,c=controls.current;let rig=body.current;if(!rig?.parent)rig=body.current=scene.getObjectByName("Rig");if(!d||!c||!rig)return;
    const outside=c.mode!=="cockpit"&&c.mode!=="wide"&&c.mode!=="fpv",pace=min(1,max(0,(abs(d.speed)-95)/130));
    const u=material.uniforms,wanted=outside&&!d.crashed&&(c.strain??0)<3?pace:0;u.force.value+=(wanted-u.force.value)*.06;
    mesh.visible=u.force.value>.02;if(!mesh.visible){known.current.after=clock.elapsedTime;return}
    if(mesh.parent!==rig)rig.add(mesh);
    u.now.value=clock.elapsedTime;u.wet.value=c.weather==="clear"?0:1;u.tone.value.setRGB(...(c.time==="night"?[.30,.34,.40]:c.time==="evening"?[.80,.66,.54]:[.90,.94,1]) as [number,number,number]);
    if(known.current.car===c.car)return;known.current.car=c.car;
    // Once per car: lay the threads on its bodywork.
    const spec=vehicleSpecs[c.car],half=spec.halfWidth,long=spec.halfLength,high=bodyHeights(gl,scene,rig,half,long);
    const at=(x:number,z:number)=>{const i=min(across-1,max(0,Math.round((x/half*.5+.5)*(across-1)))),j=min(along-1,max(0,Math.round((-z/long*.5+.5)*(along-1))));return high[j*across+i]};
    for(let l=0;l<lines;l++){
      const x=(l/(lines-1)*2-1)*half*.72,path:number[]=[];
      for(let i=0;i<=steps;i++){const t=i/steps,z=mix(-long-.5,long+2.6,t),on=z>-long&&z<long;path.push(on?at(x,z)+.035:z<0?at(x,-long+.06)*.9:mix(at(x,long-.12)+.03,at(x,long-.12)*.72,min(1,(z-long)/2.6)**1.4))}
      // Air does not follow every seam: it may leave the skin, never pass under it.
      for(let pass=0;pass<5;pass++)for(let i=1;i<steps;i++)path[i]=max(path[i],(path[i-1]+path[i+1])/2);
      for(let i=0;i<=steps;i++){const t=i/steps,z=mix(-long-.5,long+2.6,t),k=(l*(steps+1)+i)*2,wide=x*(z>long?1-.16*(z-long)/2.6:1);position.setXYZ(k,wide,path[i],z);position.setXYZ(k+1,wide,path[i],z)}
    }
    position.needsUpdate=true;
  });
  return null;
}
