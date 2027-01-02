import {bootDone,bootFailed,lightness} from "./BootGuard";
import {clearLeftovers} from "./Leftovers";
import {knownTune,rememberTune} from "./Tuning";
import {graphicsLoad,renderDpr,screenDpr,scaleForBudget,sharpRange,startScale} from "./GraphicsResolution";
import * as T from "three";
import {grassKeep} from "./Grass";
import "./SteadyObjects";
import {frameBeat} from "./RearView";
import {createDisplay,heroLayer} from "./Display";
import {createLampWarmup,drawHiddenOnce,forgetViews,setPreparedMap,prepareParts,setShadersWarming,startShaders} from "./ShaderWarmup";
import {useFrame,useThree} from "@react-three/fiber";
import {useLayoutEffect,useMemo} from "react";
import type {Controls} from "./DriveScene";

/** Draws every frame, times it on the graphics chip and keeps it in budget. */
export function FrameBudget({controls}:{controls:{current:Controls}}){
  const {gl,setDpr,size,raycaster}=useThree();
  // The dashboard is on the car's own layer and must stay clickable.
  useLayoutEffect(()=>{raycaster.layers.enable(heroLayer)},[raycaster]);
  const display=useMemo(createDisplay,[]),lamps=useMemo(createLampWarmup,[]);
  const state=useMemo(()=>({
    boot:0,pending:0,dpr:0,signature:"",scale:.75,scaleHold:0,eased:false,lean:0,easy:0,strained:0,hard:0,rest:0,choice:"",
    start:0,elapsed:0,cpu:0,frames:0,gpu:0,samples:[] as number[],
    query:null as WebGLQuery|null,active:false,
    look:"",things:0,warm:null as ReturnType<typeof startShaders>|null,known:-1,calm:0,began:0,settled:0,lampless:false,
  }),[]);
  const ctx=gl.getContext() as WebGL2RenderingContext;
  const ext=useMemo(()=>ctx.getExtension("EXT_disjoint_timer_query_webgl2"),[ctx]);
  useLayoutEffect(()=>{
    const reset=gl.info.autoReset,shadows=gl.shadowMap.autoUpdate;
    gl.info.autoReset=false;
    // Reading compiler logs forces each shader to finish before the next starts,
    // so ask for them with ?shaders when working on one.
    gl.debug.checkShaderErrors=!!import.meta.env.VITE_QA||import.meta.env.DEV&&new URLSearchParams(location.search).has("shaders");
    // Also runs when the scene returns after loading a model, so start over.
    setShadersWarming(true);state.look="";
    gl.shadowMap.autoUpdate=false;
    // The renderer makes every picture fit this size by itself. Some cars bring pictures of 22 megabytes each.
    if(lightness())gl.capabilities.maxTextureSize=Math.min(gl.capabilities.maxTextureSize,lightness()>1?512:1024);
    // The world keeps no spare copy of itself, so a lost graphics card means a fresh start.
    // Without the guard, a phone short of memory went round in this circle for ever.
    const again=()=>bootFailed(),canvas=gl.domElement;canvas.addEventListener("webglcontextrestored",again);
    return ()=>{canvas.removeEventListener("webglcontextrestored",again);
      display.dispose();lamps.dispose();
      if(state.query)ctx.deleteQuery(state.query);
      state.query=null;state.active=false;
      gl.info.autoReset=reset;gl.shadowMap.autoUpdate=shadows;
    };
  },[gl]);
  useFrame(()=>{
    // Resizing clears the drawing buffer, so do it before anything is drawn.
    const c=controls.current,{width,height}=size,native=window.devicePixelRatio||1;
    const signature=[c.quality,c.twoK,c.priority,c.weather==="rain-4k",width,height,native].join("/");
    if(width>0&&height>0&&signature!==state.signature){
      state.signature=signature;state.strained=0;
      // The choice between 2K and sixty frames is made once, not at every change of window size.
      const choice=c.quality+c.twoK+c.priority;if(choice!==state.choice){state.choice=choice;state.eased=false;state.lean=state.hard=state.rest=0;c.strain=0;c.tight=false}
      const limit=Math.min(ctx.getParameter(ctx.MAX_TEXTURE_SIZE)||8192,ctx.getParameter(ctx.MAX_RENDERBUFFER_SIZE)||8192);
      state.pending=renderDpr(c.quality,width,height,native,limit,c.weather==="rain-4k",c.twoK,state.eased)*(1-.11*state.lean);
      state.scale=Math.max(c.quality==="high"?.82:c.quality==="medium"?.75:.60,startScale(c.quality,width*height*state.pending**2));state.scaleHold=0;
      // Start where this computer got to last time. What it can do better than that comes back by itself.
      const known=c.priority==="picture"?undefined:knownTune(signature);if(known){state.scale=Math.min(state.scale,known.scale);c.strain=known.strain;c.tight=known.tight}
      state.frames=state.elapsed=state.cpu=state.samples.length=0;state.gpu=0;
    }
    // Filming only, on a developer's computer: a fixed size, whatever the quality would allow.
    if(import.meta.env.DEV){const film=(window as {filmDpr?:number}).filmDpr;if(film&&state.dpr!==film)state.pending=film}
    if(state.pending){screenDpr.value=state.dpr=state.pending;state.pending=0}
    // The page hands the canvas its first size again whenever it redraws. Ours stands.
    if(state.dpr&&Math.abs(gl.getPixelRatio()-state.dpr)>.001)setDpr(state.dpr);
    state.start=performance.now();frameBeat.value++;
    gl.info.reset();
    // DriveScene requests a shadow update when the scenery around the car changes.
    gl.shadowMap.enabled=c.quality!=="low";
    if(ext&&state.query&&ctx.getQueryParameter(state.query,ctx.QUERY_RESULT_AVAILABLE)){
      // Asking whether the clock was disturbed makes the whole game wait for the graphics
      // chip to catch up. A disturbed reading is simply far off, so it is held back instead.
      const ms=ctx.getQueryParameter(state.query,ctx.QUERY_RESULT)/1e6;
      if(ms>0&&ms<400)state.gpu=state.gpu?state.gpu+(Math.min(ms,state.gpu*2.2)-state.gpu)*.3:ms;
      ctx.deleteQuery(state.query);state.query=null;
    }
    if(ext&&!state.query&&!state.active&&state.frames%8===0){
      state.query=ctx.createQuery();
      if(state.query){ctx.beginQuery(ext.TIME_ELAPSED_EXT,state.query);state.active=true}
    }
  },-10);
  const endQuery=()=>{if(state.active){ctx.endQuery(ext.TIME_ELAPSED_EXT);state.active=false}};
  useFrame(({scene,camera,clock},dt)=>{
    const c=controls.current,look=[c.map,c.time,c.weather,c.quality,c.car].join();
    if(look!==state.look){state.look=look;forgetViews();state.warm=null;state.known=-1;state.calm=0;state.began=performance.now();setShadersWarming(true)}
    // A new region's scenery mounts a little after the switch, so look again then.
    // Later additions, such as a cabin, are prepared without stopping the drive.
    if(scene.children.length!==state.things){
      state.things=scene.children.length;
      // Once under way, new road sections arrive all the time and need no wait.
      if(state.calm<24||performance.now()-state.settled<1500){state.warm=null;state.calm=0;state.began=performance.now()}
    }
    if(state.calm<24&&performance.now()-state.began<40000){
      // Models stream in, so look again until no new shader turns up.
      const rig=scene.getObjectByName("Rig");if(rig)display.assign(scene,rig);
      if(!state.warm){state.warm=startShaders(gl,scene,camera);if(state.warm.size!==state.known){state.known=state.warm.size;state.calm=0}}
      if(!state.warm.ready()){setShadersWarming(true);endQuery();state.query&&(ctx.deleteQuery(state.query),state.query=null);return}
      state.calm++;
      // Checking the whole scene again costs a frame, so do it now and then.
      if(state.calm%6===0)state.warm=null;
      if(state.calm===2||state.calm===23)drawHiddenOnce(gl,scene,camera,()=>display.rehearse(gl,scene,camera,state.scale,c));
      if(state.calm>=24){setShadersWarming(false);state.settled=performance.now();state.gpu=0;clearLeftovers();clearTimeout(state.boot);state.boot=window.setTimeout(bootDone,12000)}
    }
    if(state.calm>=24)setPreparedMap(c.map);
    else if(performance.now()-state.began>=40000){setShadersWarming(false);setPreparedMap(c.map)}
    prepareParts(gl,scene,camera);
    // Getting ready is a courtesy. Whatever goes wrong with it must never stop the picture.
    if(!state.lampless&&state.calm>=24&&performance.now()-state.settled>1200)try{lamps.step(gl,scene,camera,[c.map,c.quality,c.car,c.weather].join())}catch(e){state.lampless=true;console.warn(e)}
    if(import.meta.env.DEV){const held=(window as {holdScale?:number}).holdScale;if(held)state.scale=held;(window as {lookFrom?:(c:T.Camera)=>void}).lookFrom?.(camera)}
    const image=display.render(gl,scene,camera,state.scale,c);
    c.renderResolution={width:image.width,height:image.height};
    endQuery();
    // Do not treat startup shader compilation as sustained GPU pressure.
    if(clock.elapsedTime<1||document.hidden||state.calm<24)return;
    if(dt>0&&dt<.25){state.cpu+=performance.now()-state.start;state.elapsed+=dt;state.frames++;state.samples.push(dt*1000)}
    if(state.elapsed<1.2)return;
    const fps=state.frames/state.elapsed,cpu=state.cpu/state.frames;
    controls.current.renderFps=fps;
    if(c.priority!=="picture"&&state.signature)rememberTune(state.signature,{scale:state.scale,strain:c.strain??0,tight:!!c.tight});
    state.samples.sort((a,b)=>a-b);
    Object.assign(window,{stats:{
      fps,ms:1000/fps,p95:state.samples[Math.floor(.95*state.frames)],cpu,gpu:state.gpu||null,
      dpr:gl.getPixelRatio(),scale:state.scale,drawn:[image.width,image.height],...gl.info.render,...gl.info.memory,
    }});
    // Give up the finest edge smoothing before any sharpness, and take it back late.
    const base=sharpRange(c.quality,size.width*size.height*gl.getPixelRatio()**2),kept=c.priority==="picture",range:[number,number]=[Math.max(base[0],c.quality==="high"?(kept?.85:.70):c.quality==="medium"?(kept?.74:(c.strain??0)>2?.42:.58):.46),c.quality==="high"?1:base[1]],[least,most]=range,load=graphicsLoad(c.quality,state.gpu,fps);
    // Someone who asked for the picture keeps all of it, whatever the frame rate.
    const held=c.priority==="picture";
    if(held){c.tight=false;c.strain=state.hard=state.lean=state.strained=0}
    else if(load>1.06)c.tight=true;else if(load<.62&&state.scale>least+(most-least)*.7)c.tight=false;
    // Still too slow at the smallest size: leave out effects, one after the other, and take
    // them back only after a long calm, so that nothing flickers on and off.
    state.hard=load>1.05&&fps<53&&state.scale<least+.04?state.hard+1:Math.max(0,state.hard-1);
    state.rest=load<.80&&fps>=56?state.rest+1:0;
    if(!held&&state.hard>1&&(c.strain??0)<3){c.strain=(c.strain??0)+1;state.hard=0}
    if(state.rest>14&&(c.strain??0)>0){c.strain=(c.strain??0)-1;state.rest=0}
    grassKeep.value=(c.strain??0)>1?.62:1.12;
    // Twice in a row over budget at the smallest drawing size: first stop drawing more
    // pixels than the screen has, then give up a little output sharpness, step by step.
    // The filter that enlarges the picture hides most of it. A dropped frame it cannot hide.
    // Something else may only have borrowed the graphics chip. Take the sharpness back later.
    state.easy=state.lean>0&&load<.72&&state.scale>least+(most-least)*.6?state.easy+1:0;
    if(state.easy>5){state.easy=0;state.lean--;const {width,height}=size;state.pending=renderDpr(c.quality,width,height,window.devicePixelRatio||1,8192,c.weather==="rain-4k",c.twoK,state.eased)*(1-.11*state.lean)}
    state.strained=!held&&load>1.05&&state.scale<least+.04&&(c.twoK&&!state.eased?fps<56:(c.strain??0)>1&&(fps<54&&state.lean<2||fps<22&&state.lean<3))?state.strained+1:0;
    if(state.strained>2){
      if(c.twoK&&!state.eased)state.eased=true;else state.lean++;
      const {width,height}=size,native=window.devicePixelRatio||1,full=renderDpr(c.quality,width,height,native,8192,c.weather==="rain-4k",c.twoK,state.eased);
      state.pending=Math.max(Math.min(1,full),full*(1-.11*state.lean));state.strained=0;
      state.scale=Math.min(1,state.scale*(state.dpr||full)/state.pending);state.gpu=0;state.frames=state.elapsed=state.cpu=state.samples.length=0;return;
    }
    // Resolution changes are rare, quantised, and only after a persistent load.
    // This avoids sharpness pumping and framebuffer rebuilds on every small bend.
    const proposed=scaleForBudget(c.quality,state.scale,state.gpu,fps,range);
    if(Math.abs(proposed-state.scale)>.022){
      state.scaleHold++;
      // Slow frames are put right at once. Sharpness comes back in its own time.
      if(state.scaleHold>=(fps<52&&proposed<state.scale?1:4)){
        state.scale=Math.max(least,Math.min(most,Math.round(proposed*20)/20));
        state.scaleHold=0;
      }
    }else state.scaleHold=0;
    state.frames=state.elapsed=state.cpu=state.samples.length=0;
  },1);
  return null;
}
