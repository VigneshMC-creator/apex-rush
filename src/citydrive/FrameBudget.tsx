import * as T from "three";
import {FullScreenQuad} from "three/examples/jsm/postprocessing/Pass.js";
import type {Drive} from "./physics";
import { useFrame, useThree } from "@react-three/fiber";
import { useLayoutEffect, useMemo } from "react";
import type { Controls } from "./DriveScene";

// Sample the actual frame at the periphery. Preserve the road, car and DOM HUD.
function motionPass(){
  const strength={value:0},turn={value:0};
  const source={value:null as T.FramebufferTexture|null};
  const material=new T.ShaderMaterial({
    uniforms:{source,strength,turn},depthWrite:false,depthTest:false,toneMapped:false,
    vertexShader:`varying vec2 v;
      void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`varying vec2 v;uniform sampler2D source;uniform float strength,turn;
      void main(){
        vec2 p=v-vec2(.5,.53);
        float edge=smoothstep(.235,.51,abs(p.x));
        if(edge<.001)discard;
        vec2 travel=(p+vec2(turn,0.))*strength*edge;
        vec3 col=texture2D(source,v).rgb*.28;
        for(int i=1;i<=6;i++)col+=texture2D(source,v-travel*float(i)/6.).rgb*.12;
        gl_FragColor=vec4(col,1.);
      }`
  });
  const quad=new FullScreenQuad(material),size=new T.Vector2();
  return {
    render(gl:T.WebGLRenderer,c:Controls){
      const s=c.here as Drive|undefined;
      if(!s||s.speed<56||c.quality==="low"||!["chase","drone","fpv","wide","cockpit"].includes(c.mode)||(c.renderFps??60)<42)return;
      gl.getDrawingBufferSize(size);
      if(source.value?.image.width!==size.x||source.value.image.height!==size.y){
        source.value?.dispose();source.value=new T.FramebufferTexture(size.x,size.y);
        source.value.minFilter=source.value.magFilter=T.LinearFilter;
      }
      strength.value=(c.mode==="cockpit"||c.mode==="wide"?.014:.042)*T.MathUtils.smoothstep(s.speed,55,170);
      turn.value=T.MathUtils.clamp(s.yawRate*.23,-.21,.21);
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
      stable: 0,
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
    if (state.pending) {
      setDpr(state.pending);
      state.pending = 0;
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
    const { width, height } = size;
    const max = controls.current.weather === "rain-4k"
      ? Math.min(2, 3840 / width, 2160 / height)
      : Math.min(
      devicePixelRatio, Math.sqrt((quality === "high" ? 3900000 : 2100000) / (width * height)),
      quality === "high" ? 2 : quality === "medium" ? 1.25 : 1,
    );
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
    state.stable = fps > 56 ? state.stable + 1 : 0;
    const next = Math.min(
      max,
      Math.max(
        quality === "high" ? 0.83 : quality === "medium" ? 0.67 : 0.52,
        dpr + (fps < 25 ? -0.18 : fps < 40 ? -0.085 : state.stable >= 3 ? 0.05 : 0),
      ),
    );
    if (Math.abs(next - dpr) > 0.01) {
      state.pending = next;
      state.stable = 0;
    }
    state.frames = state.elapsed = state.cpu = state.samples.length = 0;
  }, 1);
  return null;
}
