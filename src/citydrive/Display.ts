import * as T from "three";
import {FullScreenQuad} from "three/examples/jsm/postprocessing/Pass.js";
import type {Controls} from "./DriveScene";
import type {Drive} from "./physics";

/** The player's car is drawn on its own layer, at full size, so it always stays
 * as sharp as the screen however small the world behind it is drawn. */
export const heroLayer=3;
/** How many times taller the whole view is than the part now being drawn. */
let crop=1;
const port=new T.Vector4();
/** Lets smoke and sparks drift in front of the car. They are drawn into the car's
 * picture as well, but only where the car already is. Shaders give colours that
 * are already multiplied by their opacity. */
export function overCar(points:T.Points<T.BufferGeometry,T.ShaderMaterial>){
  const m=points.material;points.layers.enable(heroLayer);
  m.blending=T.CustomBlending;m.blendSrc=T.DstAlphaFactor;m.blendDst=T.OneMinusSrcAlphaFactor;m.blendSrcAlpha=T.ZeroFactor;m.blendDstAlpha=T.OneFactor;
  points.onBeforeRender=gl=>{m.uniforms.viewport.value=gl.getCurrentViewport(port).w*crop};
}
/** Edge samples per pixel. Leaves and wires need some, or they crawl. */
const samples={low:0,medium:2,high:4} as const;
/**
 * The world is drawn at a size the graphics chip can keep up with, in light
 * rather than in screen colours. One last pass then rebuilds a full-size, sharp
 * picture, adds motion blur and applies the film look once for the whole frame.
 */
export function createDisplay(){
  const size=new T.Vector2(),u={
    source:{value:null as T.Texture|null},texels:{value:new T.Vector2()},sharp:{value:.5},strength:{value:0},turn:{value:0},glow:{value:0},shade:{value:.16},
    depth:{value:null as T.Texture|null},hero:{value:null as T.Texture|null},heroDepth:{value:null as T.Texture|null},
    // Where the car's picture sits on the screen, and how much of its image is used.
    heroAt:{value:new T.Vector4()},heroUse:{value:new T.Vector2(1,1)},range:{value:new T.Vector2(.1,100)},
    // Nothing comes between the driver and the cabin; a cabin drawn small is sharpened.
    within:{value:0},crisp:{value:0},heroTexel:{value:new T.Vector2()},
  };
  let target:T.WebGLRenderTarget|undefined,hero:T.WebGLRenderTarget|undefined,beat=0;
  const corner=new T.Vector3(),clear=new T.Color(),box=new T.Vector4(),lens0=new T.Matrix4(),inverse0=new T.Matrix4(),cut=new T.Matrix4();
  // The car is drawn from a small scene of its own, which borrows the car, the
  // lights and the smoke. A second look at the whole world would cost time, and
  // switching lights within one scene makes every shader check itself again.
  const stage=new T.Scene();stage.matrixWorldAutoUpdate=false;
  let lamps:T.Object3D[]=[],haze:T.Object3D[]=[];
  const shown=(o:T.Object3D|null):boolean=>!o||o.visible&&shown(o.parent);
  const material=new T.ShaderMaterial({
    uniforms:u,depthWrite:false,depthTest:false,
    vertexShader:"varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}",
    fragmentShader:`varying vec2 v;uniform sampler2D source;uniform vec2 texels;uniform float sharp,strength,turn,glow,shade;
      uniform sampler2D depth,hero,heroDepth;uniform vec4 heroAt;uniform vec2 heroUse,range,heroTexel;uniform float within,crisp;
      float metres(float d){return range.x*range.y/(range.y-d*(range.y-range.x));}
      // Bright lamps are held back while filtering, so they never ring.
      vec3 tap(vec2 p){vec3 c=texture2D(source,p).rgb;return c/(1.+.5*max(c.r,max(c.g,c.b)));}
      vec3 open_(vec3 c){return c/max(.02,1.-.5*max(c.r,max(c.g,c.b)));}
      vec3 highlight(vec2 p){vec3 c=texture2D(source,clamp(p,0.,1.)).rgb;return c*smoothstep(1.4,5.,max(c.r,max(c.g,c.b)));}
      vec3 rebuild(vec2 uv){
        // Catmull-Rom in five reads: the smallest filter that keeps edges crisp.
        vec2 at=uv*texels,mid=floor(at-.5)+.5,f=at-mid,step_=1./texels;
        vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w12=w1+w2;
        vec2 p0=(mid-1.)*step_,p3=(mid+2.)*step_,p12=(mid+w2/w12)*step_;
        vec3 up=tap(vec2(p12.x,p0.y)),left=tap(vec2(p0.x,p12.y)),centre=tap(p12),right=tap(vec2(p3.x,p12.y)),down=tap(vec2(p12.x,p3.y));
        float a=w12.x*w0.y,b=w0.x*w12.y,c=w12.x*w12.y,d=w3.x*w12.y,e=w12.x*w3.y;
        vec3 col=(up*a+left*b+centre*c+right*d+down*e)/(a+b+c+d+e);
        // Contrast lost by drawing small comes back, most where there is little.
        vec3 low=min(centre,min(min(up,down),min(left,right))),high=max(centre,max(max(up,down),max(left,right)));
        vec3 room=sqrt(clamp(min(low,.82-high)/max(high,.001),0.,1.));
        col+=(col-(up+down+left+right)*.25)*room*sharp;
        col=clamp(col,low*.92,min(high*1.05,vec3(1.96)));
        // Slanted edges would show the small image's steps. Find which way an edge
        // runs and smooth along it, which removes the steps and keeps it crisp.
        vec3 g=vec3(.30,.59,.11);vec2 s=.5*step_;
        float a0=dot(tap(uv+vec2(-s.x,s.y)),g),b0=dot(tap(uv+s),g),c0=dot(tap(uv-s),g),d0=dot(tap(uv+vec2(s.x,-s.y)),g);
        float most=max(max(a0,b0),max(c0,d0)),least=min(min(a0,b0),min(c0,d0)),edge=smoothstep(.10,.32,(most-least)/max(most,.04));
        if(edge>0.){
          vec2 run=vec2((c0+d0)-(a0+b0),(b0+d0)-(a0+c0));run/=max(min(abs(run.x),abs(run.y)),.04*max(abs(run.x),abs(run.y)))+1e-5;
          run=clamp(run,-3.,3.)*step_;
          vec3 close=.5*(tap(uv+run*.167)+tap(uv-run*.167)),wide=close*.5+.25*(tap(uv+run*.5)+tap(uv-run*.5));
          float w=dot(wide,g);col=mix(col,w<least||w>most?close:wide,edge*.85);
        }
        return open_(col);
      }
      void main(){
        vec2 p=v-vec2(.5,.53);float edge=smoothstep(.235,.51,abs(p.x));vec3 col=rebuild(v);
        if(edge*strength>.0004){
          vec2 travel=(p+vec2(turn,0.))*strength*edge;vec3 blur=col*.16;
          for(int i=1;i<=7;i++)blur+=texture2D(source,v-travel*float(i)/7.).rgb*.12;
          col=blur;
        }
        if(glow>.001){
          vec2 r=vec2(7.)/texels;
          col+=(highlight(v+vec2(r.x,0.))+highlight(v-vec2(r.x,0.))+highlight(v+vec2(0.,r.y))+highlight(v-vec2(0.,r.y))+highlight(v+r*2.)+highlight(v-r*2.)+highlight(v+vec2(r.x,-r.y)*2.)+highlight(v-vec2(r.x,-r.y)*2.))*.05*glow;
        }
        if(heroAt.z>0.){
          vec2 h=(v-heroAt.xy)/heroAt.zw;
          if(h.x>0.&&h.y>0.&&h.x<1.&&h.y<1.){
            vec4 car=texture2D(hero,h*heroUse);
            if(car.a>.002){
              // Anything clearly nearer than the car, like a lamp post, hides it.
              // Flames and the car's outline have no depth of their own.
              float at=texture2D(heroDepth,h*heroUse).r;
              float seen=within>.5||at>.99999?1.:1.-smoothstep(.25,.6,metres(at)-metres(texture2D(depth,v).r));
              if(crisp>0.){
                vec2 q=h*heroUse;vec3 near=(texture2D(hero,q+vec2(heroTexel.x,0.)).rgb+texture2D(hero,q-vec2(heroTexel.x,0.)).rgb+texture2D(hero,q+vec2(0.,heroTexel.y)).rgb+texture2D(hero,q-vec2(0.,heroTexel.y)).rgb)*.25;
                car.rgb=max(vec3(0.),car.rgb+clamp((car.rgb-near)*crisp,-.22*car.rgb,.22*car.rgb));
              }
              col=mix(col,col*(1.-car.a)+car.rgb,seen);
            }
          }
        }
        // A lens passes a little less light towards its corners.
        col*=1.-shade*smoothstep(.35,.95,length(p*vec2(1.,.82))*1.35);
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const quad=new FullScreenQuad(material);
  // Marks where the car already covers the view, at its real distance, so that only
  // things in front of it are drawn there. The mark stops a little short of the
  // car's outline, because filters and blur look past it.
  const cover=new T.ShaderMaterial({
    uniforms:{hero:u.hero,heroDepth:u.heroDepth,heroAt:u.heroAt,heroUse:u.heroUse,texels:u.texels},colorWrite:false,depthFunc:T.AlwaysDepth,
    vertexShader:"varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,-1.,1.);}",
    fragmentShader:`varying vec2 v;uniform sampler2D hero,heroDepth;uniform vec4 heroAt;uniform vec2 heroUse,texels;
      vec2 at(vec2 p){return (p-heroAt.xy)/heroAt.zw;}
      float solid(float x,float y){vec2 h=at(clamp(v+vec2(x,y)/texels,.001,.999));return h.x<0.||h.y<0.||h.x>1.||h.y>1.?0.:texture2D(hero,h*heroUse).a;}
      void main(){
        float a=min(min(solid(0.,0.),min(solid(8.,0.),solid(-8.,0.))),min(min(solid(16.,0.),solid(-16.,0.)),min(solid(0.,8.),solid(0.,-8.))));
        a=min(a,min(min(solid(3.,3.),solid(-3.,-3.)),min(solid(3.,-3.),solid(-3.,3.))));
        if(a<.998)discard;
        gl_FragDepth=min(.9999999,texture2D(heroDepth,at(v)*heroUse).r+2e-7);gl_FragColor=vec4(0.);
      }`,
  }),mask=new FullScreenQuad(cover);
  /** The off-screen image for this frame, resized when the scale has changed. */
  function prepare(gl:T.WebGLRenderer,scale:number,quality:Controls["quality"]){
    gl.getDrawingBufferSize(size);
    const width=Math.max(320,Math.round(size.x*scale/8)*8),height=Math.max(180,Math.round(size.y*scale/8)*8),wanted=Math.min(samples[quality],gl.capabilities.maxSamples);
    if(!target||target.width!==width||target.height!==height||target.samples!==wanted){
      // Eleven bits a colour and no alpha: half the memory traffic of the usual
      // format, which is what an integrated graphics chip runs out of first.
      target?.depthTexture?.dispose();target?.dispose();target=new T.WebGLRenderTarget(width,height,{samples:wanted,type:T.HalfFloatType,format:gl.extensions.has("EXT_color_buffer_float")?T.RGBFormat:T.RGBAFormat,minFilter:T.LinearFilter,magFilter:T.LinearFilter});
      target.depthTexture=new T.DepthTexture(width,height,T.UnsignedIntType);u.depth.value=target.depthTexture;
      if(target.texture.format===T.RGBFormat)target.texture.internalFormat="R11F_G11F_B10F";
      u.source.value=target.texture;u.texels.value.set(width,height);
    }
    return target;
  }
  /** Puts the car on its own layer. Lamps on the car still light the road, while
   * the cabin's small lights only reach the cabin. */
  function assign(scene:T.Scene,rig:T.Object3D){
    const cabin=rig.getObjectByName("Cabin");
    scene.traverse(o=>{if((o as T.Light).isLight)o.layers.enable(heroLayer)});
    rig.traverse(o=>{if((o as T.Light).isLight)o.layers.enable(heroLayer);else o.layers.set(heroLayer)});
    cabin?.traverse(o=>{if((o as T.Light).isLight)o.layers.set(heroLayer)});
    const own=new Set<T.Object3D>();rig.traverse(o=>{own.add(o)});lamps=[];haze=[];
    scene.traverse(o=>{if(own.has(o))return;if((o as T.Light).isLight)lamps.push(o);else if(o.layers.isEnabled(heroLayer))haze.push(o)});
  }
  /** The part of the screen the car can cover, in pixels from the bottom left. */
  function frame(rig:T.Object3D,camera:T.PerspectiveCamera,inside:boolean){
    if(inside)return box.set(0,0,size.x,size.y);
    let x0=1,y0=1,x1=-1,y1=-1;
    for(const x of [-1.35,1.35])for(const y of [-.95,1.15])for(const z of [-2.75,3.1]){
      corner.set(x,y,z).applyMatrix4(rig.matrixWorld);const near=corner.clone().applyMatrix4(camera.matrixWorldInverse).z>-camera.near*1.5;
      if(near)return box.set(0,0,size.x,size.y);
      corner.project(camera);x0=Math.min(x0,corner.x);x1=Math.max(x1,corner.x);y0=Math.min(y0,corner.y);y1=Math.max(y1,corner.y);
    }
    const left=Math.max(0,Math.floor((x0*.5+.5)*size.x)-4),low=Math.max(0,Math.floor((y0*.5+.5)*size.y)-4);
    return box.set(left,low,Math.min(size.x,Math.ceil((x1*.5+.5)*size.x)+4)-left,Math.min(size.y,Math.ceil((y1*.5+.5)*size.y)+4)-low);
  }
  function drawHero(gl:T.WebGLRenderer,scene:T.Scene,camera:T.PerspectiveCamera,rig:T.Object3D,inside:boolean,scale:number,quality:Controls["quality"]){
    const {x,y,z:w,w:h}=frame(rig,camera,inside);u.heroAt.value.set(0,0,0,0);if(w<8||h<8)return;
    // Full size as long as the car takes up part of the view. A cabin or a very
    // close car fills all of it, so its pixels are counted, and rise with the world's.
    const room=(quality==="low"?.55e6:inside?.95e6:1.3e6)*T.MathUtils.clamp((scale/.6)**2,1,2.4),k=Math.min(1,Math.sqrt(room/(w*h))),pw=Math.round(w*k),ph=Math.round(h*k);
    // Sizes go up in blocks, so a moving camera does not keep making new images.
    const W=Math.ceil(pw/192)*192,H=Math.ceil(ph/192)*192,wanted=Math.min(quality==="low"||inside?2:4,gl.capabilities.maxSamples);
    if(!hero||hero.width<W||hero.height<H||hero.width>W+576||hero.height>H+576||hero.samples!==wanted){
      hero?.depthTexture?.dispose();hero?.dispose();hero=new T.WebGLRenderTarget(W,H,{samples:wanted,type:T.HalfFloatType,minFilter:T.LinearFilter,magFilter:T.LinearFilter});
      hero.depthTexture=new T.DepthTexture(W,H,T.UnsignedIntType);u.hero.value=hero.texture;u.heroDepth.value=hero.depthTexture;
    }
    stage.children=[rig,...lamps.filter(shown),...haze.filter(shown)];
    stage.environment=scene.environment;stage.environmentIntensity=scene.environmentIntensity;stage.environmentRotation.copy(scene.environmentRotation);stage.fog=scene.fog;
    const alpha=gl.getClearAlpha(),shade=gl.shadowMap.needsUpdate;gl.getClearColor(clear);
    // Point the lens at the car's part of the view only.
    const sx=w/size.x,sy=h/size.y,cx=(2*x+w)/size.x-1,cy=(2*y+h)/size.y-1;
    lens0.copy(camera.projectionMatrix);inverse0.copy(camera.projectionMatrixInverse);
    camera.projectionMatrix.premultiply(cut.set(1/sx,0,0,-cx/sx,0,1/sy,0,-cy/sy,0,0,1,0,0,0,0,1));camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    // The sun's shadows are drawn with the world, which holds everything that casts them.
    gl.shadowMap.needsUpdate=false;gl.setClearColor(0,0);hero.viewport.set(0,0,pw,ph);crop=1/sy;
    try{gl.setRenderTarget(hero);gl.render(stage,camera)}
    finally{crop=1;camera.projectionMatrix.copy(lens0);camera.projectionMatrixInverse.copy(inverse0);gl.setClearColor(clear,alpha);gl.shadowMap.needsUpdate=shade;gl.setRenderTarget(null)}
    u.heroAt.value.set(x/size.x,y/size.y,sx,sy);u.heroUse.value.set(pw/hero.width,ph/hero.height);u.heroTexel.value.set(1/hero.width,1/hero.height);
    u.crisp.value=k<.98?.9*(1-k)+.15:0;
  }
  /** The two drawings behind every frame: the car, then the world around it. */
  function draw(gl:T.WebGLRenderer,scene:T.Scene,camera:T.Camera,into:T.WebGLRenderTarget,c:Controls,inside:boolean,scale:number){
    const rig=scene.getObjectByName("Rig"),mask0=camera.layers.mask,lens=camera as T.PerspectiveCamera;
    if(rig&&beat++%20===0)assign(scene,rig);
    const car=()=>{if(rig&&lens.isPerspectiveCamera){camera.layers.set(heroLayer);drawHero(gl,scene,lens,rig,inside,scale,c.quality)}};
    const world=()=>{camera.layers.mask=mask0;camera.layers.disable(heroLayer);gl.setRenderTarget(into);gl.render(scene,camera)};
    u.within.value=inside?1:0;u.range.value.set(lens.near,lens.far);
    try{
      // The car comes first. What it hides, a large part of a close or an inside
      // view, then costs nothing when the world is drawn.
      camera.updateMatrixWorld();rig?.updateWorldMatrix(true,false);rig?.updateMatrixWorld();car();
      if(!u.heroAt.value.z){world();return}
      gl.setRenderTarget(into);mask.render(gl);gl.autoClearDepth=false;world();
    }finally{gl.autoClearDepth=true;camera.layers.mask=mask0;gl.setRenderTarget(null)}
  }
  return {
    prepare,assign,
    /** Everything once, unseen, so that no first drawing falls into a drive. */
    rehearse(gl:T.WebGLRenderer,scene:T.Scene,camera:T.Camera,scale:number,c:Controls){draw(gl,scene,camera,prepare(gl,scale,c.quality),c,c.mode==="cockpit"||c.mode==="wide",scale)},
    render(gl:T.WebGLRenderer,scene:T.Scene,camera:T.Camera,scale:number,c:Controls){
      const into=prepare(gl,scale,c.quality),s=c.here as Drive|undefined,inside=c.mode==="cockpit"||c.mode==="wide";
      draw(gl,scene,camera,into,c,inside,scale);
      const moving=!!s&&c.quality!=="low"&&s.speed>=50&&["chase","drone","fpv","wide","cockpit"].includes(c.mode);
      u.strength.value=moving?(inside?.018:.075)*T.MathUtils.smoothstep(s!.speed,50,175)*(s!.nitroActive?1.7:1):0;
      u.turn.value=T.MathUtils.clamp((s?.yawRate??0)*.23,-.21,.21);
      u.glow.value=c.quality==="low"?0:c.time==="night"?.8:c.time==="evening"?.35:0;
      u.sharp.value=.16+.22*(1-scale);
      u.shade.value=inside?.34:.16;
      quad.render(gl);
      return into;
    },
    dispose(){quad.dispose();material.dispose();mask.dispose();cover.dispose();target?.depthTexture?.dispose();target?.dispose();hero?.depthTexture?.dispose();hero?.dispose()},
  };
}
