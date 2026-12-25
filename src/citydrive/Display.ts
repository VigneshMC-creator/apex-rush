import * as T from "three";
import {FullScreenQuad} from "three/examples/jsm/postprocessing/Pass.js";
import type {Controls} from "./DriveScene";
import {vehicleSpecs,type Drive} from "./physics";

/** The player's car is drawn on its own layer, at full size, so it always stays
 * as sharp as the screen however small the world behind it is drawn. */
export const heroLayer=3;
/** The space the car fills: half its width, half its length and its height. */
let bulk={halfWidth:1,halfLength:2.4,height:1.5};
/** Set while nitro flames reach out behind the car. */
let burning=false;
/** Set while the graphics chip is at its limit: edges then take two samples, not four. */
let tight=false;
/** Set while the picture is drawn for 2K. */
let sharp2k=false;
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
    source:{value:null as T.Texture|null},texels:{value:new T.Vector2()},sharp:{value:.5},strength:{value:0},rush:{value:0},glow:{value:0},shade:{value:.16},
    // Where each point of the last picture was, so that the road streaks by its own speed.
    travel:{value:new T.Matrix4()},near:{value:null as T.Texture|null},wide:{value:null as T.Texture|null},
    depth:{value:null as T.Texture|null},hero:{value:null as T.Texture|null},
    // How far away the car begins, in metres. Whatever stands nearer than that hides it.
    heroFrom:{value:5},
    // Where the car's picture sits on the screen, and how much of its image is used.
    heroAt:{value:new T.Vector4()},heroUse:{value:new T.Vector2(1,1)},range:{value:new T.Vector2(.1,100)},
    // Nothing comes between the driver and the cabin; a cabin drawn small is sharpened.
    within:{value:0},crisp:{value:0},lean:{value:0},heroTexel:{value:new T.Vector2()},
  };
  let target:T.WebGLRenderTarget|undefined,hero:T.WebGLRenderTarget|undefined,beat=0;
  const last=new T.Matrix4(),now=new T.Matrix4(),eye=new T.Vector3(),seen=new T.Vector3();let drawnAt=0,fresh=true,kick=0;const inverse1=new T.Matrix4();
  const probe=new T.Vector3(),corner=new T.Vector3(),clear=new T.Color(),box=new T.Vector4(),lens0=new T.Matrix4(),inverse0=new T.Matrix4(),cut=new T.Matrix4();
  // The car is drawn from a small scene of its own, which borrows the car, the
  // lights and the smoke. A second look at the whole world would cost time, and
  // switching lights within one scene makes every shader check itself again.
  const stage=new T.Scene();stage.matrixWorldAutoUpdate=false;
  let lamps:T.Object3D[]=[],haze:T.Object3D[]=[];
  const shown=(o:T.Object3D|null):boolean=>!o||o.visible&&shown(o.parent);
  const material=new T.ShaderMaterial({
    uniforms:u,depthWrite:false,depthTest:false,
    vertexShader:"varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}",
    fragmentShader:`varying vec2 v;
      // Reading a fixed level lets the graphics chip truly skip the branches below.
      #define look(s,p) textureLod(s,p,0.)
      uniform sampler2D source;uniform vec2 texels;uniform float sharp,strength,rush,glow,shade;uniform mat4 travel;uniform sampler2D near,wide;
      uniform sampler2D depth,hero;uniform vec4 heroAt;uniform vec2 heroUse,range,heroTexel;uniform float within,crisp,heroFrom,lean;
      float metres(float d){return range.x*range.y/(range.y-d*(range.y-range.x));}
      // Bright lamps are held back while filtering, so they never ring.
      vec3 tap(vec2 p){vec3 c=look(source,p).rgb;return c/(1.+.5*max(c.r,max(c.g,c.b)));}
      vec3 open_(vec3 c){return c/max(.02,1.-.5*max(c.r,max(c.g,c.b)));}
      float covered(vec2 p){vec2 h=(p-heroAt.xy)/max(heroAt.zw,vec2(1e-4));return heroAt.z<=0.||h.x<0.||h.y<0.||h.x>1.||h.y>1.?0.:look(hero,h*heroUse).a;}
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
        // Flat areas such as sky and open road have no edges to look for.
        vec3 room_=high-low;if(lean>.5||max(room_.r,max(room_.g,room_.b))<.035*(max(high.r,max(high.g,high.b))+.02))return open_(col);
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
        vec2 p=v-vec2(.5,.53),move=vec2(0.);float far=0.;
        if(strength>.001){
          // An open shutter: every point smears along the way it moved since the
          // last picture. Asphalt at the bumper streaks and the horizon stays still.
          vec4 was=travel*vec4(vec3(v,look(depth,v).r)*2.-1.,1.);
          move=was.w>0.?(v-(was.xy/was.w*.5+.5))*strength:vec2(0.);
          move+=p*rush*smoothstep(.12,.6,length(p));
          far=length(move);move*=min(1.,.085/max(far,1e-5));far*=texels.x;
        }
        // A smeared point needs no careful sharpening, which is most of the work.
        vec3 col=far>5.?look(source,v).rgb:rebuild(v);
        {
          if(far>1.2){
            float grain=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5,sum=1.;vec3 blur=col;
            for(int i=0;i<8;i++){
              vec2 q=v+move*((float(i)+.5+grain)/8.-.5);
              // The car is not part of this image, so its empty outline must not smear out.
              float w=(heroAt.z>0.&&all(greaterThan(q,heroAt.xy))&&all(lessThan(q,heroAt.xy+heroAt.zw))?step(covered(q),.02):1.)*step(0.,q.x)*step(q.x,1.)*step(0.,q.y)*step(q.y,1.);blur+=look(source,q).rgb*w;sum+=w;
            }
            col=blur/sum;
          }
        }
        if(heroAt.z>0.){
          vec2 h=(v-heroAt.xy)/heroAt.zw;
          if(h.x>0.&&h.y>0.&&h.x<1.&&h.y<1.){
            vec4 car=look(hero,h*heroUse);
            if(car.a>.002){
              // Anything clearly nearer than the car, like a lamp post, hides it.
              float seen=within>.5?1.:1.-smoothstep(.10,.45,heroFrom-metres(look(depth,v).r));
              if(crisp>0.){
                vec2 q=h*heroUse;vec3 near=(look(hero,q+vec2(heroTexel.x,0.)).rgb+look(hero,q-vec2(heroTexel.x,0.)).rgb+look(hero,q+vec2(0.,heroTexel.y)).rgb+look(hero,q-vec2(0.,heroTexel.y)).rgb)*.25;
                car.rgb=max(vec3(0.),car.rgb+clamp((car.rgb-near)*crisp,-.22*car.rgb,.22*car.rgb));
              }
              col=mix(col,col*(1.-car.a)+car.rgb,seen);
            }
          }
        }
        // Light spreads softly around lamps, close in and far out.
        if(glow>.001)col+=(look(near,v).rgb*.55+look(wide,v).rgb*.45)*glow;
        // A lens passes a little less light towards its corners.
        col*=1.-shade*smoothstep(.35,.95,length(p*vec2(1.,.82))*1.35);
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const quad=new FullScreenQuad(material);
  // Glow: bright light is gathered into a small image and truly blurred there.
  const pass=(fragmentShader:string,uniforms:Record<string,{value:unknown}>)=>new T.ShaderMaterial({uniforms,depthWrite:false,depthTest:false,fragmentShader,vertexShader:"varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}"});
  const gather=pass(`varying vec2 v;uniform sampler2D source,hero;uniform vec2 texels,heroUse;uniform vec4 heroAt;
    // One bad pixel must not spread through the blur.
    vec3 bright(vec3 c){float m=max(c.r,max(c.g,c.b));if(!(m<1e4)||!(min(c.r,min(c.g,c.b))>=0.))return vec3(0.);return c*smoothstep(1.1,4.5,m)/(1.+m*.055);}
    void main(){
      vec2 s=1./texels;vec3 c=(bright(texture2D(source,v+vec2(s.x,s.y)).rgb)+bright(texture2D(source,v+vec2(-s.x,s.y)).rgb)+bright(texture2D(source,v+vec2(s.x,-s.y)).rgb)+bright(texture2D(source,v-s).rgb))*.25;
      vec2 h=(v-heroAt.xy)/max(heroAt.zw,vec2(1e-4));
      if(heroAt.z>0.&&h.x>0.&&h.y>0.&&h.x<1.&&h.y<1.){vec4 car=texture2D(hero,h*heroUse);c=c*(1.-car.a)+bright(car.rgb)*.6;}
      gl_FragColor=vec4(c,1.);}`,{source:u.source,hero:u.hero,texels:u.texels,heroUse:u.heroUse,heroAt:u.heroAt}),gatherQuad=new FullScreenQuad(gather);
  const spread={image:{value:null as T.Texture|null},way:{value:new T.Vector2()}},smear=pass(`varying vec2 v;uniform sampler2D image;uniform vec2 way;
    void main(){gl_FragColor=vec4(texture2D(image,v).rgb*.227+(texture2D(image,v+way*1.385).rgb+texture2D(image,v-way*1.385).rgb)*.316+(texture2D(image,v+way*3.231).rgb+texture2D(image,v-way*3.231).rgb)*.0703,1.);}`,spread),smearQuad=new FullScreenQuad(smear);
  const small=(filter=T.LinearFilter)=>new T.WebGLRenderTarget(8,8,{type:T.HalfFloatType,depthBuffer:false,minFilter:filter,magFilter:filter}),halos=[small(),small(),small(),small()];
  function halo(gl:T.WebGLRenderer){
    const w=Math.max(8,Math.round(u.texels.value.x/4)),h=Math.max(8,Math.round(u.texels.value.y/4));
    if(halos[0].width!==w||halos[0].height!==h){halos[0].setSize(w,h);halos[1].setSize(w,h);halos[2].setSize(w>>2,h>>2);halos[3].setSize(w>>2,h>>2)}
    gl.setRenderTarget(halos[0]);gatherQuad.render(gl);
    const blur=(from:T.WebGLRenderTarget,to:T.WebGLRenderTarget,x:number,y:number)=>{spread.image.value=from.texture;spread.way.value.set(x/from.width,y/from.height);gl.setRenderTarget(to);smearQuad.render(gl)};
    blur(halos[0],halos[1],1,0);blur(halos[1],halos[0],0,1);
    blur(halos[0],halos[2],2,0);blur(halos[2],halos[3],0,1.4);blur(halos[3],halos[2],1.4,0);blur(halos[2],halos[3],0,2);
    u.near.value=halos[0].texture;u.wide.value=halos[3].texture;gl.setRenderTarget(null);
  }
  // Marks where the car already covers the view, at the distance it begins, so that only
  // things in front of it are drawn there. The mark stops a little short of the
  // car's outline, because filters and blur look past it.
  const cover=new T.ShaderMaterial({
    uniforms:{hero:u.hero,heroFrom:u.heroFrom,range:u.range,heroAt:u.heroAt,heroUse:u.heroUse,texels:u.texels},colorWrite:false,depthFunc:T.AlwaysDepth,
    vertexShader:"varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,-1.,1.);}",
    fragmentShader:`varying vec2 v;uniform sampler2D hero;uniform vec4 heroAt;uniform vec2 heroUse,texels,range;uniform float heroFrom;
      vec2 at(vec2 p){return (p-heroAt.xy)/heroAt.zw;}
      float solid(float x,float y){vec2 h=at(clamp(v+vec2(x,y)/texels,.001,.999));return h.x<0.||h.y<0.||h.x>1.||h.y>1.?0.:textureLod(hero,h*heroUse,0.).a;}
      void main(){
        if(solid(0.,0.)<.998)discard;
        float a=min(min(solid(0.,0.),min(solid(8.,0.),solid(-8.,0.))),min(min(solid(16.,0.),solid(-16.,0.)),min(solid(0.,8.),solid(0.,-8.))));
        a=min(a,min(min(solid(3.,3.),solid(-3.,-3.)),min(solid(3.,-3.),solid(-3.,3.))));
        if(a<.998)discard;
        gl_FragDepth=clamp(range.y*(heroFrom-range.x)/(heroFrom*(range.y-range.x)),0.,.9999999);gl_FragColor=vec4(0.);
      }`,
  }),mask=new FullScreenQuad(cover);
  /** The off-screen image for this frame, resized when the scale has changed. */
  function prepare(gl:T.WebGLRenderer,scale:number,quality:Controls["quality"]){
    gl.getDrawingBufferSize(size);
    const width=Math.max(320,Math.round(size.x*scale/8)*8),height=Math.max(180,Math.round(size.y*scale/8)*8),wanted=Math.min(tight?Math.min(2,samples[quality]):samples[quality],gl.capabilities.maxSamples);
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
    let x0=1,y0=1,x1=-1,y1=-1,from=1e9;
    // Mirrors, wings and lamp glow reach a little past the body. Every pixel saved
    // here is saved at full size and four samples, so the box is a tight one.
    const wide=bulk.halfWidth+.24,tall=bulk.height-.72+.16;
    for(const x of [-wide,wide])for(const y of [-.76,tall])for(const z of [-bulk.halfLength-.1,bulk.halfLength+(burning?1.35:.16)]){
      corner.set(x,y,z).applyMatrix4(rig.matrixWorld);const away=-probe.copy(corner).applyMatrix4(camera.matrixWorldInverse).z,near=away<camera.near*1.5;from=Math.min(from,away);
      if(near)return box.set(0,0,size.x,size.y);
      corner.project(camera);x0=Math.min(x0,corner.x);x1=Math.max(x1,corner.x);y0=Math.min(y0,corner.y);y1=Math.max(y1,corner.y);
    }
    u.heroFrom.value=Math.max(camera.near*2,from);
    const left=Math.max(0,Math.floor((x0*.5+.5)*size.x)-4),low=Math.max(0,Math.floor((y0*.5+.5)*size.y)-4);
    return box.set(left,low,Math.min(size.x,Math.ceil((x1*.5+.5)*size.x)+4)-left,Math.min(size.y,Math.ceil((y1*.5+.5)*size.y)+4)-low);
  }
  function drawHero(gl:T.WebGLRenderer,scene:T.Scene,camera:T.PerspectiveCamera,rig:T.Object3D,inside:boolean,scale:number,quality:Controls["quality"]){
    const {x,y,z:w,w:h}=frame(rig,camera,inside);u.heroAt.value.set(0,0,0,0);if(w<8||h<8)return;
    // Full size as long as the car takes up part of the view. A cabin or a very
    // close car fills all of it, so its pixels are counted, and rise with the world's.
    const room=(quality==="low"?.55e6:inside?(tight?.72e6:.95e6):tight?.78e6:1.5e6)*T.MathUtils.clamp((scale/.6)**2,1,2.4)*(sharp2k&&!tight?1.5:1),k=Math.min(1,Math.sqrt(room/(w*h))),pw=Math.round(w*k),ph=Math.round(h*k);
    // Sizes go up in blocks, so a moving camera does not keep making new images.
    const W=Math.ceil(pw/192)*192,H=Math.ceil(ph/192)*192,wanted=Math.min(quality==="low"||inside||tight?2:4,gl.capabilities.maxSamples);
    if(!hero||hero.width<W||hero.height<H||hero.width>W+576||hero.height>H+576||hero.samples!==wanted){
      // Its depth is only needed while it is drawn. Not keeping a copy saves a large transfer.
      hero?.dispose();hero=new T.WebGLRenderTarget(W,H,{samples:wanted,type:T.HalfFloatType,minFilter:T.LinearFilter,magFilter:T.LinearFilter,resolveDepthBuffer:false});u.hero.value=hero.texture;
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
      // Only the car's own part of the picture can hide anything.
      const h=u.heroAt.value;gl.setRenderTarget(into);gl.clear();
      into.scissor.set(Math.floor(h.x*into.width),Math.floor(h.y*into.height),Math.ceil(h.z*into.width)+1,Math.ceil(h.w*into.height)+1);into.scissorTest=true;
      const wipe=gl.autoClear;gl.autoClear=false;gl.setRenderTarget(into);mask.render(gl);into.scissorTest=false;gl.autoClear=wipe;gl.autoClearDepth=false;world();
    }finally{gl.autoClearDepth=true;camera.layers.mask=mask0;gl.setRenderTarget(null)}
  }
  if(import.meta.env.DEV)Object.assign(window,{display:u});
  return {
    prepare,assign,
    /** Everything once, unseen, so that no first drawing falls into a drive. */
    rehearse(gl:T.WebGLRenderer,scene:T.Scene,camera:T.Camera,scale:number,c:Controls){draw(gl,scene,camera,prepare(gl,scale,c.quality),c,c.mode==="cockpit"||c.mode==="wide",scale)},
    render(gl:T.WebGLRenderer,scene:T.Scene,camera:T.Camera,scale:number,c:Controls){
      sharp2k=!!c.twoK;burning=!!c.nitroGlow;tight=!!c.tight;bulk=vehicleSpecs[c.car];const into=prepare(gl,scale,c.quality),s=c.here as Drive|undefined,inside=c.mode==="cockpit"||c.mode==="wide";
      draw(gl,scene,camera,into,c,inside,scale);
      const lens=camera as T.PerspectiveCamera,time=performance.now(),apart=time-drawnAt;drawnAt=time;
      now.multiplyMatrices(lens.projectionMatrix,lens.matrixWorldInverse);eye.setFromMatrixPosition(lens.matrixWorld);
      // A cut to another place or view is not movement.
      const cut_=fresh||apart>120||eye.distanceTo(seen)>9;fresh=false;seen.copy(eye);
      u.travel.value.copy(last).multiply(inverse1.copy(now).invert());last.copy(now);
      const pace=T.MathUtils.smoothstep(s?.speed??0,18,120),nitro=s?.nitroActive&&!inside?1:0;
      // The shutter stays open for the same time at any frame rate.
      u.strength.value=!cut_&&s&&c.quality!=="low"&&pace>0?T.MathUtils.clamp(16.7/Math.max(6,apart),.3,1.5)*(inside?.9:1.7)*pace:0;
      kick+=(nitro-kick)*(1-Math.exp(-Math.min(apart,60)*.006));u.rush.value=kick*.055+(inside?0:.020*T.MathUtils.smoothstep(s?.speed??0,110,245));
      u.glow.value=c.quality==="low"?0:c.time==="night"?1:c.time==="evening"?.6:.22;
      if(u.glow.value)halo(gl);
      // At 2K the screen has pixels enough that stepped edges barely show.
      u.lean.value=tight&&size.x*size.y>1.5e6?1:0;
      u.sharp.value=.16+.22*(1-scale);
      u.shade.value=inside?.34:.16;
      quad.render(gl);
      return into;
    },
    dispose(){quad.dispose();material.dispose();for(const d of [gather,gatherQuad,smear,smearQuad,...halos])d.dispose();mask.dispose();cover.dispose();target?.depthTexture?.dispose();target?.dispose();hero?.dispose()},
  };
}
