import {renderDpr,resolutionStep} from "./GraphicsResolution";
import * as T from "three";
import {FullScreenQuad} from "three/examples/jsm/postprocessing/Pass.js";
import type {Drive} from "./physics";
import { useFrame, useThree } from "@react-three/fiber";
import { useLayoutEffect, useMemo } from "react";
import type { Controls } from "./DriveScene";

// Sample the actual frame at the periphery. Preserve the road, car and DOM HUD.
function motionPass(){
  const strength={value:0},turn={value:0};
  const glow={value:0},pixel={value:new T.Vector2()};
  const source={value:null as T.FramebufferTexture|null};
  const material=new T.ShaderMaterial({
    uniforms:{source,strength,turn,glow,pixel},depthWrite:false,depthTest:false,toneMapped:false,
    vertexShader:`varying vec2 v;
      void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`varying vec2 v;uniform sampler2D source;uniform float strength,turn,glow;uniform vec2 pixel;
      vec3 highlight(vec2 point){
        vec3 c=texture2D(source,clamp(point,0.,1.)).rgb;
        return c*smoothstep(.62,.94,max(c.r,max(c.g,c.b)));
      }
      void main(){
        vec2 p=v-vec2(.5,.53);
        float edge=smoothstep(.235,.51,abs(p.x));
        if(edge*strength<.0001 && glow<.001)discard;
        vec3 col=texture2D(source,v).rgb;
        if(edge*strength>.0001){
          vec2 travel=(p+vec2(turn,0.))*strength*edge;
          col*=.28;
          for(int i=1;i<=6;i++)col+=texture2D(source,v-travel*float(i)/6.).rgb*.12;
        }
        if(glow>.001){
          vec2 radius=pixel*6.;
          vec3 halo=highlight(v+vec2(radius.x,0.))+highlight(v-vec2(radius.x,0.))
            +highlight(v+vec2(0.,radius.y))+highlight(v-vec2(0.,radius.y));
          col+=halo*(.25*glow)*(1.-col);
        }
        gl_FragColor=vec4(col,1.);
      }`
  });
  const quad=new FullScreenQuad(material),size=new T.Vector2();
  return {
    render(gl:T.WebGLRenderer,c:Controls){
      const s=c.here as Drive|undefined;
      if(!s||c.quality==="low")return;
      const fps=c.renderFps??0;
      const moving=s.speed>=56&&["chase","drone","fpv","wide","cockpit"].includes(c.mode)&&(c.renderFps??60)>=42;
      const cinematic=c.quality==="high"&&fps>=46&&c.time!=="day";
      if(!moving&&!cinematic)return;
      gl.getDrawingBufferSize(size);
      if(source.value?.image.width!==size.x||source.value.image.height!==size.y){
        source.value?.dispose();source.value=new T.FramebufferTexture(size.x,size.y);
        source.value.minFilter=source.value.magFilter=T.LinearFilter;
      }
      strength.value=moving?(c.mode==="cockpit"||c.mode==="wide"?.014:.042)*T.MathUtils.smoothstep(s.speed,55,170)*(s.nitroActive?1.75:1):0;
      turn.value=T.MathUtils.clamp(s.yawRate*.23,-.21,.21);
      glow.value=cinematic?(c.time==="night"?.27:.12):0;
      pixel.value.set(1/size.x,1/size.y);
      gl.copyFramebufferToTexture(source.value);
      const clear=gl.autoClear;gl.autoClear=false;
      try{quad.render(gl)}finally{gl.autoClear=clear}
    },
    dispose(){quad.dispose();material.dispose();source.value?.dispose()}
  };
}

// Include the mirror passes in both the timer and renderer counters.
export function FrameBudget({ controls }: { controls: { current: Controls } }) {
  const { gl, setDpr, size } = useThree();
  const motion=useMemo(motionPass,[]);
  const state = useMemo(
    () => ({
      pending: 0,
      stable: 0,poor:0,signature:"",target:1,
      start: 0,
      elapsed: 0,
      cpu: 0,
      frames: 0,
      gpu: 0,
      samples: [] as number[],
      query: null as WebGLQuery | null,
      active: false,
    }),
    [],
  );
  const ctx = gl.getContext() as WebGL2RenderingContext;
  const ext = useMemo(
    () => ctx.getExtension("EXT_disjoint_timer_query_webgl2"),
    [ctx],
  );
  useLayoutEffect(() => {
    const prev = gl.info.autoReset;
    const previousShadowUpdates = gl.shadowMap.autoUpdate;
    gl.info.autoReset = false;
    gl.shadowMap.autoUpdate = false;
    return () => {
      motion.dispose();
      if (state.query) ctx.deleteQuery(state.query);
      gl.info.autoReset = prev;
      gl.shadowMap.autoUpdate = previousShadowUpdates;
    };
  }, [gl]);
  useFrame(() => {
    // Resizing clears the drawing buffer. Apply changes before any passes,
    // so the compositor always receives a complete frame.
    const c=controls.current;
    const nativeDpr=window.devicePixelRatio||1;

    const {width,height}=size;
    const signature=[c.quality,c.weather==="rain-4k",width,height,nativeDpr].join("/");
    if(width>0&&height>0&&signature!==state.signature){
      state.signature=signature;
      const bufferLimit=Math.min(gl.capabilities.maxTextureSize,ctx.getParameter(ctx.MAX_RENDERBUFFER_SIZE)||8192);
      state.target=renderDpr(c.quality,width,height,nativeDpr,bufferLimit,c.weather==="rain-4k");
      state.pending=state.target;
      state.frames=state.elapsed=state.cpu=state.samples.length=state.stable=state.poor=0;
    }
    if (state.pending) {
      setDpr(state.pending);
      state.pending = 0;
      const buffer=gl.getDrawingBufferSize(new T.Vector2());
      c.renderResolution={width:Math.round(buffer.x),height:Math.round(buffer.y)};
    }
    state.start = performance.now();
    gl.info.reset();
    gl.shadowMap.enabled = false;
    if (
      ext &&
      state.query &&
      ctx.getQueryParameter(state.query, ctx.QUERY_RESULT_AVAILABLE)
    ) {
      if (!ctx.getParameter(ext.GPU_DISJOINT_EXT))
        state.gpu = ctx.getQueryParameter(state.query, ctx.QUERY_RESULT) / 1e6;
      ctx.deleteQuery(state.query);
      state.query = null;
    }
    if (ext && !state.query && state.frames % 12 === 0) {
      state.query = ctx.createQuery();
      if (state.query) {
        ctx.beginQuery(ext.TIME_ELAPSED_EXT, state.query);
        state.active = true;
      }
    }
  }, -10);
  useFrame(({ scene, camera, clock }, dt) => {
    const c=controls.current;
    gl.render(scene, camera);
    motion.render(gl,c);
    if (state.active) {
      ctx.endQuery(ext.TIME_ELAPSED_EXT);
      state.active = false;
    }
    // Do not treat startup shader compilation as sustained GPU pressure.
    if (clock.elapsedTime < 1 || document.hidden) return;
    if (dt > 0 && dt < 0.25) {
      state.cpu += performance.now() - state.start;
      state.elapsed += dt;
      state.frames++;
      state.samples.push(dt * 1000);
    }
    if (state.elapsed < 2) return;
    const fps = state.frames / state.elapsed,
      dpr = gl.getPixelRatio(),
      quality = controls.current.quality;
    const max=state.target;
    const buffer=gl.getDrawingBufferSize(new T.Vector2());
    c.renderResolution={width:Math.round(buffer.x),height:Math.round(buffer.y)};
    controls.current.renderFps = fps;
    state.samples.sort((a, b) => a - b);
    Object.assign(window, {
      stats: {
        fps,
        ms: 1000 / fps,
        p95: state.samples[Math.floor(0.95 * state.frames)],
        cpu: state.cpu / state.frames,
        gpu: state.gpu || null,
        dpr,
        ...gl.info.render,
        ...gl.info.memory,
      },
    });
    const threshold=quality==="high"?25:quality==="medium"?27:28;
    state.poor=fps<threshold?state.poor+1:0;
    state.stable=fps>=29&&state.cpu/state.frames<25&&(state.gpu===0||state.gpu<25)?state.stable+1:0;
    const next=resolutionStep(quality,dpr,max,window.devicePixelRatio||1,fps,state.poor,state.stable);
    if (Math.abs(next - dpr) > 0.01) {
      state.pending = next;
      state.stable = state.poor = 0;
    }
    state.frames = state.elapsed = state.cpu = state.samples.length = 0;
  }, 1);
  return null;
}
