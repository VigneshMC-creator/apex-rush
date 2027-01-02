import {paneFor,wrap,bow} from "./Windshield";
import {wipers,wiperGlsl,aspect} from "./Wipers";
import {LensWater} from "./LensWater";
import {badGlsl,dither} from "./SafeShading";
import {skyDirection} from "./SkyDirection";
import {mostMovers,movers,settleMovers} from "./Movers";
import * as T from "three";
import {FullScreenQuad} from "three/examples/jsm/postprocessing/Pass.js";
import type {Controls} from "./DriveScene";
import {groundHeight,vehicleSpecs,type Drive} from "./physics";

/** The player's car is drawn on its own layer, at full size, so it always stays
 * as sharp as the screen however small the world behind it is drawn. */
export const heroLayer=3;
/** The space the car fills: half its width, half its length and its height. */
let bulk={halfWidth:1,halfLength:2.4,height:1.5};
/** Set while nitro flames reach out behind the car. */
let burning=false;
/** Set while the graphics chip is at its limit: edges then take two samples, not four. */
let tight=false,bare=false;
/** Set while the picture is drawn for 2K. */
let sharp2k=false;
/** Set while someone has asked for High and for the picture to be kept: nothing is saved on edges. */
let rich=false;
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
    mist:{value:new T.Vector4()},mistColor:{value:new T.Color()},worldBack:{value:new T.Matrix4()},previousView:{value:new T.Matrix4()},glass:{value:new T.Vector4()},wipe:{value:new T.Vector4(0,1.45,0,1e3)},strokes:{value:0},beads:{value:null as T.Texture|null},glassFromClip:{value:new T.Matrix4()},glassToView:{value:new T.Matrix4()},glassEye:{value:new T.Vector3()},glassShape:{value:new T.Vector4()},glassWidth:{value:new T.Vector2()},glassLight:{value:new T.Color()},ao:{value:null as T.Texture|null},aoEnabled:{value:0},
    movingCount:movers.count,movingAt:movers.at,movingWay:movers.way,movingHere:movers.here,movingTurn:movers.turn,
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
    // The sharp picture gathered over several frames, when there is one.
    steady:{value:null as T.Texture|null},gathered:{value:0},outTexel:{value:new T.Vector2()},film:{value:0},
    // The part of the screen the player's car covers and how far it reaches, so it never smears.
    ownBox:{value:new T.Vector4()},ownFar:{value:0},ownSpace:{value:new T.Matrix4()},ownSize:{value:new T.Vector3()},
    // Exposure follows the light like an eye, and the grade gives the picture its look.
    expose:{value:1},look_:{value:1},dusk:{value:0},lens_:{value:new T.Vector4()},lensTime:{value:0},fringe:{value:0},lensWide:{value:16/9},moment_:{value:0},daylit:{value:0},bounce:{value:new T.Color(0,0,0)},
  };
  /** The car, remembered: looking through a thousand names for it every frame takes time. */
  let rigAt:T.Object3D|null=null;
  let target:T.WebGLRenderTarget|undefined,hero:T.WebGLRenderTarget|undefined,beat=0;
  const last=new T.Matrix4(),now=new T.Matrix4(),eye=new T.Vector3(),seen=new T.Vector3();const water=new LensWater(),high_=new T.Vector3();let drawnAt=0,fresh=true,kick=0,glassWet=0,glassClock=0;const inverse1=new T.Matrix4();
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
      uniform mat4 worldBack,previousView;uniform vec4 mist,glass;uniform vec3 mistColor;uniform float strokes,aoEnabled;uniform vec4 wipe;uniform sampler2D beads;uniform mat4 glassFromClip,glassToView;uniform vec3 glassEye,glassLight;uniform vec4 glassShape;uniform vec2 glassWidth;uniform sampler2D ao;
      uniform int movingCount;uniform vec4 movingAt[${mostMovers}],movingWay[${mostMovers}],movingHere[${mostMovers}];uniform vec2 movingTurn[${mostMovers}];
      uniform sampler2D depth,hero;uniform vec4 heroAt;uniform vec2 heroUse,range,heroTexel;uniform float within,crisp,heroFrom,lean,gathered,film;uniform sampler2D steady;uniform vec2 outTexel;uniform vec4 ownBox;uniform vec4 lens_;uniform float fringe,lensTime,lensWide;uniform float ownFar,expose,look_,dusk,moment_,daylit;uniform vec3 bounce;uniform mat4 ownSpace;uniform vec3 ownSize;
      ${badGlsl}
      // Film colour: cool shade and warm light, leaves less vivid than a screen would
      // like them, and a gentle curve that holds on to both ends.
      vec3 grade(vec3 c){
        float leaf=max(0.,c.g-max(c.r,c.b));c+=vec3(.16,-.27,.05)*leaf*look_;
        float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,1.-.05*look_);
        // Strong reds, the car and its lamps, keep their own colour while the shadows turn to teal.
        float red=smoothstep(.30,.72,(c.r-max(c.g,c.b))/max(c.r,.004));
        c*=mix(vec3(1.),mix(vec3(.90,.985,1.10),vec3(.80,1.0,1.10),dusk),(1.-smoothstep(.0,.20,l))*.72*look_*(1.-red));c*=mix(vec3(1.),vec3(1.045,1.005,.935),smoothstep(.22,.85,l)*look_*(1.-red));
        // By night the foot of the picture sinks a little further, and a fine grain lies over the dark.
        c*=1.-.20*dusk*look_*(1.-smoothstep(.0,.36,v.y))*(1.-smoothstep(.10,.45,l))*(1.-within);
        float speck=fract(sin(dot(floor(gl_FragCoord.xy*.75)+fract(floor(moment_*24.)*.1373)*61.,vec2(12.9898,78.233)))*43758.5453)-.5;c+=speck*(.0016+.0034*dusk)*look_*(1.-smoothstep(.25,.9,l));
        c=mix(c,.18*pow(max(c,vec3(0.))/.18,vec3(1.085)),look_);
        return clamp(c,0.,1.);
      }
      float metres(float d){return range.x*range.y/(range.y-d*(range.y-range.x));}
      // Bright lamps are held back while filtering, so they never ring.
      vec3 tap(vec2 p){vec3 c=look(source,p).rgb;return c/(1.+.5*max(c.r,max(c.g,c.b)));}
      vec3 open_(vec3 c){return c/max(.02,1.-.5*max(c.r,max(c.g,c.b)));}
      float rainHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      ${wiperGlsl}
      // Water on the glass. Every drop has its own moment of landing, counted from the last pass
      // of a blade, then spreads and stays. Returns the way it bends light, its cover and its depth.
      vec4 dropField(vec2 p,float cells,float rate,float age,float pass,vec2 size,float keep){
        vec2 g=p*cells,cell=floor(g);vec2 salt=vec2(pass*7.3,pass*3.1);
        float seed=rainHash(cell+1.3+salt),lands=-log(max(.003,1.-rainHash(cell+9.7+salt)*keep))/rate,old=age-lands;
        if(old<=0.||seed>keep)return vec4(0.);
        float grown=smoothstep(0.,.05,old)*(.55+.45*smoothstep(0.,7.,old)),r=mix(size.x,size.y,seed*seed/(keep*keep))*grown;
        vec2 center=vec2(.5)+(vec2(rainHash(cell+6.1+salt),rainHash(cell+23.7+salt))-.5)*(1.-2.*size.y);
        vec2 d=fract(g)-center;float lean=(seed-.5)*1.6;d=vec2(d.x+d.y*lean*.35,d.y*(.86+.25*rainHash(cell+3.3)));
        // Real drops are never round: a slow wobble of the outline.
        float turn=atan(d.y,d.x);r*=1.+.13*sin(turn*2.+seed*40.)+.07*sin(turn*3.+seed*90.);
        vec2 local=d/max(r,1e-3);float q=dot(local,local);if(q>1.25)return vec4(0.);
        return vec4(local,1.-smoothstep(.80,1.12,q),q);
      }
      // Drops heavy enough to run: down the glass in town, up and over the roof at speed, with a wet track behind.
      vec4 runner(vec2 p,float age,out float track){
        track=0.;float cols=15.,c=floor(p.x*cols),h=rainHash(vec2(c,4.7));
        float way=glass.z>.27?-1.:1.,go=glass.y*(.55+.9*h)+h*7.,slip=go+.16*sin(go*5.1+h*30.)+.05*sin(go*13.+h*9.);
        float y=p.y*1.35+slip,row=floor(y),k=rainHash(vec2(c+2.1,row));if(k<.52)return vec4(0.);
        float bend_=.16*sin(y*6.3+h*20.)+.07*sin(y*17.+k*9.);
        vec2 d=vec2((fract(p.x*cols)-.5-bend_*.6)/cols,(fract(y)-.5)/1.35);
        float r=.0075+.0055*k,ahead=d.y*way;
        track=(1.-smoothstep(r*.45,r*.8,abs(d.x)))*smoothstep(0.,.01,ahead)*(1.-smoothstep(.04,.30,ahead))*smoothstep(.4,1.1,age);
        vec2 local=vec2(d.x/r,d.y/(r*(ahead>0.?1.9:1.15)));float q=dot(local,local);
        return q>1.25?vec4(0.):vec4(local,(1.-smoothstep(.80,1.12,q))*smoothstep(.4,1.1,age),q);
      }
      float covered(vec2 p){vec2 h=(p-heroAt.xy)/max(heroAt.zw,vec2(1e-4));return heroAt.z<=0.||h.x<0.||h.y<0.||h.x>1.||h.y>1.?0.:look(hero,h*heroUse).a;}
      // The shade of corners is worked out from a few rays a point, which leaves a pattern of dots. A dozen
      // neighbours on the same surface together make it smooth.
      float corners_(vec2 p,float z){
        vec2 t=1./vec2(textureSize(ao,0));float sum=0.,all=0.;
        for(int i=0;i<12;i++){float a=float(i)*2.39996,r=.75+.78*sqrt(float(i));vec2 q=p+vec2(cos(a),sin(a))*r*t;float w=max(.02,1.-abs(metres(look(depth,q).r)-z)/(.05*z+.03));sum+=look(ao,q).r*w;all+=w;}
        return sum/all;
      }
      // One drop on the glass right before the eye: a small lens with the scene upside down in it.
      vec3 throughDrop(vec3 col,vec4 drop,float much){
        if(drop.z<.01||much<.01)return col;
        vec2 at=clamp(v-drop.xy*(.25+.75*drop.w)*vec2(.07,.13),vec2(.004),vec2(.996));vec3 c=textureLod(beads,at,0.).rgb;
        float rim=smoothstep(.40,1.02,drop.w);c*=1.-.46*rim*smoothstep(-.9,.7,drop.y);
        vec2 spot=drop.xy-vec2(-.32,.44);c+=glassLight*(.40*exp(-dot(spot,spot)*22.)+.10*rim*smoothstep(.1,.9,-drop.y));
        return mix(col,c,drop.z*much);
      }
      vec3 wetView(vec3 col){
        vec2 q=vec2(v.x*lensWide,v.y);float keep_=1.-.80*covered(v),outer=smoothstep(.14,.50,length((v-.5)*vec2(1.08,1.)));
        // Rain: two sets of drops take turns, so the glass is never bare and never changes all at once.
        if(lens_.x>.01)for(int i=0;i<2;i++){
          float k=float(i),t=lensTime+k*5.,age=mod(t,10.),pass=floor(t/10.)+k*31.;
          vec4 d=dropField(q+vec2(k*.37,age*age*.0009),i==0?8.:15.,.26,age,pass,vec2(.05,.21),.50);
          col=throughDrop(col,d,lens_.x*outer*keep_*(1.-smoothstep(7.8,10.,age)));
        }
        // A burst: the whole view swims for a moment, then the water breaks up into drops and runs off.
        float left_=lens_.z*exp(-lens_.y*1.15);
        if(left_>.02){
          float run=lens_.y*lens_.y*.055,sheet=left_*exp(-lens_.y*3.6)*.72;vec2 n_=vec2(sin(q.y*19.+lens_.w*3.+sin(q.x*11.)*2.),cos(q.x*17.+lens_.w*5.+sin(q.y*9.+lens_.y*3.)*2.));
          col=mix(col,textureLod(beads,clamp(v+n_*.016*sheet,0.,1.),.6).rgb,min(.85,sheet*1.35)*(.12+.88*keep_));
          col=throughDrop(col,dropField(q+vec2(.13,run),7.,40.,lens_.y+.06,lens_.w,vec2(.10,.30),.62),left_*keep_);
          col=throughDrop(col,dropField(q+vec2(.71,run*1.7),16.,26.,lens_.y+.05,lens_.w+40.,vec2(.09,.28),.72),left_*keep_);
        }
        return col;
      }
      // Inside the car's own box, measured in the car's space. The road under it is not part of it.
      bool own_(vec2 p){
        if(ownFar<=0.||p.x<ownBox.x||p.y<ownBox.y||p.x>ownBox.z||p.y>ownBox.w)return false;
        float d=look(depth,p).r;if(metres(d)>ownFar)return false;if(ownSize.x<=0.)return true;
        vec4 h=ownSpace*vec4(vec3(p,d)*2.-1.,1.);vec3 at=h.xyz/h.w;return abs(at.x)<ownSize.x&&abs(at.z)<ownSize.z&&at.y>-.69&&at.y<ownSize.y;
      }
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
      /** The gathered picture, with the last touch of crispness. */
      vec3 finish(vec2 uv){
        #define mild(q) texelFetch(steady,clamp(at_+q,ivec2(0),textureSize(steady,0)-1),0).rgb
        #define full(c) (c*c*2.)
        ivec2 at_=ivec2(gl_FragCoord.xy);vec3 c=mild(ivec2(0)),a=mild(ivec2(1,0)),b=mild(ivec2(-1,0)),d=mild(ivec2(0,1)),e=mild(ivec2(0,-1));c=full(c);a=full(a);b=full(b);d=full(d);e=full(e);
        vec3 low=min(c,min(min(a,b),min(d,e))),high=max(c,max(max(a,b),max(d,e)));
        vec3 room=sqrt(clamp(min(low,1.1-high)/max(high,.001),0.,1.));
        return open_(clamp(c+(c-(a+b+d+e)*.25)*room*(sharp*1.7+.25),low*.86,min(high*1.12,vec3(1.96))));
      }
      void main(){
        vec2 p=v-vec2(.5,.53),move=vec2(0.);float far=0.;
        if(strength>.001&&!own_(v)){
          // An open shutter: every point smears along the way it moved since the
          // last picture. Asphalt at the bumper streaks and the horizon stays still.
          float z=look(depth,v).r;
          vec4 screen=vec4(vec3(v,z)*2.-1.,1.),was=travel*screen;
          // The same moving-object data used by temporal reconstruction also
          // contributes independent velocity to the film shutter.
          if(z<.9998&&movingCount>0){
            vec4 h=worldBack*screen;vec3 world=h.xyz/h.w;
            for(int i=0;i<movingCount;i++){
              if(v.x<movingHere[i].x||v.y<movingHere[i].y||v.x>movingHere[i].z||v.y>movingHere[i].w)continue;
              vec3 r=world-movingAt[i].xyz;vec2 axis=movingTurn[i];
              if(r.y>.02&&r.y<4.4&&abs(r.x*axis.x+r.z*axis.y)<movingWay[i].w+.25&&abs(r.x*axis.y-r.z*axis.x)<1.4){
                was-=h.w*(previousView*vec4(movingWay[i].xyz,0.));break;
              }
            }
          }
          move=was.w>0.?(v-(was.xy/was.w*.5+.5))*strength:vec2(0.);
          move+=p*rush*smoothstep(.12,.6,length(p));
          // The view ahead stays sharp. Only what rushes past close by, at the rim, streaks.
          move*=mix(smoothstep(.20,.74,length(p*vec2(1.02,1.12)))*(1.-smoothstep(26.,95.,metres(look(depth,v).r))),1.,film);
          far=length(move);move*=min(1.,.085/max(far,1e-5));far*=texels.x;
        }
        // A smeared point needs no careful sharpening, which is most of the work.
        vec3 col=far>5.?look(source,v).rgb:gathered>.5?finish(v):rebuild(v);
        {
          if(far>1.2){
            float grain=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5,sum=1.;vec3 blur=col;
            for(int i=0;i<8;i++){
              vec2 q=v+move*((float(i)+.5+grain)/8.-.5);
              // The car is not part of this image, so its empty outline must not smear out.
              float w=(heroAt.z>0.&&all(greaterThan(q,heroAt.xy))&&all(lessThan(q,heroAt.xy+heroAt.zw))?step(covered(q),.02):1.)*step(0.,q.x)*step(q.x,1.)*step(0.,q.y)*step(q.y,1.)*(own_(q)?0.:1.);blur+=look(source,q).rgb*w;sum+=w;
            }
            col=blur/sum;
          }
        }
        // Height fog affects the world only, before the sharp cockpit is composited.
        float depthNow=look(depth,v).r;
        if(mist.x>0.&&depthNow<.999999){
          vec4 world=worldBack*vec4(v*2.-1.,depthNow*2.-1.,1.);
          float height=max(0.,world.y/world.w-mist.y),dist=metres(depthNow);
          float density=mist.x*(.16+.84*exp(-height*.095));
          float veil=(1.-exp(-dist*density))*smoothstep(12.,30.,dist);
          col=mix(col,mistColor,min(.58,veil));
        }
        // Intersect the actual chassis-space pane with this camera ray. The
        // opaque dashboard, wheel, A-pillars and roof occlude the glass in depth.
        if(aoEnabled>.5)col*=mix(.68,1.,corners_(v,metres(depthNow)));
        if(glass.w>.5){
          vec4 h=glassFromClip*vec4(v*2.-1.,1.,1.);
          vec3 ray=h.xyz/h.w-glassEye;
          float dy=glassShape.y-glassShape.x,dz=glassShape.w-glassShape.z;
          float v0=(glassEye.y-glassShape.x)/dy,dv=ray.y/dy;
          const float wrapX=${wrap},bowY=${bow};
          float qa=wrapX*ray.x*ray.x+bowY*dv*dv;
          float qb=2.*wrapX*glassEye.x*ray.x+(dz+bowY*(2.*v0-1.))*dv-ray.z;
          float qc=glassShape.z+dz*v0+wrapX*glassEye.x*glassEye.x+bowY*v0*(v0-1.)-glassEye.z;
          float disc=qb*qb-4.*qa*qc,root=sqrt(max(0.,disc));
          float hit=disc<0.?-1.:(qb>=0.?-2.*qc/max(1e-8,qb+root):(root-qb)/max(1e-8,2.*qa));
          vec3 point=glassEye+ray*hit;
          float vv=(point.y-glassShape.x)/dy;
          float halfWidth=mix(glassWidth.x,glassWidth.y,clamp(vv,0.,1.));
          vec2 uv=vec2(point.x/(2.*halfWidth)+.5,vv);
          float paneDepth=-(glassToView*vec4(point,1.)).z;
          float visible=step(0.,hit)*step(0.,paneDepth)*step(paneDepth-.025,metres(depthNow));
          if(visible>.5&&uv.x>=0.&&uv.x<=1.&&uv.y>=0.&&uv.y<=1.){
            vec2 p=uv*vec2(${aspect},1.);float way=wipe.x<.5?1.:-1.;
            if(glass.x>.01){
              vec3 past=rained(p);float age=past.x,pass=past.y+strokes*3.,inside_=smoothstep(0.,.03,min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y))),wet=glass.x*inside_;
              // Glass never wiped is the same as glass rained on for a long time.
              if(age>60.){age=60.;pass=0.;}
              float track;vec4 run=runner(p,age,track);
              vec4 fine=track>.35?vec4(0.):dropField(p,48.,1.05,age,pass,vec2(.11,.30),.90);
              vec4 wide_=dropField(p+vec2(.37,.11),21.,.24,age,pass,vec2(.11,.25),.66);
              vec4 drop=run.z>.02?run:wide_.z>.02?wide_:fine;
              // A film of water softens what is seen between the drops, and thin arcs follow the rubber.
              vec3 soft=textureLod(beads,v,1.).rgb;
              float arcs=exp(-age*5.5)*smoothstep(.45,.9,rainHash(vec2(floor(past.z*190.),pass)))*step(age,3.);
              float film=(.05+.17*smoothstep(1.5,20.,age)+.34*arcs+.55*track)*wet;
              col=mix(col,textureLod(beads,clamp(v+vec2(track*.02,arcs*.006),0.,1.),.5).rgb,film);
              if(drop.z>.01){
                // Each drop is a small lens that shows the road upside down: sky below, ground above.
                vec2 at=clamp(v-drop.xy*(.30+.70*drop.w)*vec2(.085,.20),vec2(.004),vec2(.996));
                vec3 lens=textureLod(beads,at,0.).rgb;
                float rim=smoothstep(.42,1.02,drop.w);
                lens*=(1.-.62*rim*smoothstep(-.9,.7,drop.y))*.97;
                // One highlight from the sky, no more, or the glass would glitter.
                vec2 spot=drop.xy-vec2(-.30,.44);lens+=(glassLight*.34+soft*.25)*exp(-dot(spot,spot)*26.);
                lens+=glassLight*.10*rim*smoothstep(.1,.9,-drop.y);
                col=mix(col,lens,drop.z*wet*.96);
              }
            }
            float hitAge=lens_.y,left_=lens_.z*exp(-hitAge*.9);
            if(left_>.02){vec3 past=rained(p);if(past.x>=hitAge){
              float sheet=left_*exp(-hitAge*2.4);vec2 n_=vec2(sin(p.y*23.+lens_.w*3.+sin(p.x*13.)*2.),cos(p.x*19.+lens_.w*5.+sin(p.y*11.)*2.));
              col=mix(col,textureLod(beads,clamp(v+n_*.018*sheet,0.,1.),.6).rgb,min(.94,sheet*1.7));
              col=throughDrop(col,dropField(p+vec2(.13,hitAge*hitAge*.05),16.,40.,hitAge+.06,lens_.w,vec2(.10,.30),.72),left_);
            }}
            if(wipe.z>0.||glass.x>.01){
              vec3 arm=bladesAt(p,way);
              if(wipe.z>0.)col=mix(col,textureLod(beads,clamp(v+vec2(.0,.03),0.,1.),1.).rgb*1.06,arm.z*.72*glass.x);
              col=mix(col,vec3(.010,.012,.014)+glassLight*.055*arm.y,arm.x*.97);
            }
          }
        }
        if(heroAt.z>0.){
          vec2 h=(v-heroAt.xy)/heroAt.zw;
          if(h.x>0.&&h.y>0.&&h.x<1.&&h.y<1.){
            vec4 car=look(hero,h*heroUse);if(bad_(car.rgb))car=vec4(.04,.04,.04,1.);
            if(car.a>.002){
              // Anything clearly nearer than the car, like a lamp post, hides it.
              float seen=within>.5?1.:1.-smoothstep(.10,.45,heroFrom-metres(look(depth,v).r));
              if(crisp>0.){
                vec2 q=h*heroUse;vec3 near=(look(hero,q+vec2(heroTexel.x,0.)).rgb+look(hero,q-vec2(heroTexel.x,0.)).rgb+look(hero,q+vec2(0.,heroTexel.y)).rgb+look(hero,q-vec2(0.,heroTexel.y)).rgb)*.25;
                car.rgb=max(vec3(0.),car.rgb+clamp((car.rgb-near)*crisp,-.22*car.rgb,.22*car.rgb));
              }
              // Lift shadowed trim in linear light without boosting emissive
              // instruments or specular highlights before the ACES pass.
              if(within>.5){
                float peak=max(car.r,max(car.g,car.b))/max(car.a,.01);
                car.rgb*=1.+.22*(1.-smoothstep(.025,.35,peak));
              }
              col=mix(col,col*(1.-car.a)+car.rgb,seen);
            }
          }
        }
        if(within<.5&&(lens_.x>.01||lens_.z*exp(-lens_.y*1.15)>.02))col=wetView(col);
        if(bad_(col))col=vec3(.05);
        // Light spreads softly around lamps, close in and far out.
        if(glow>.001)col+=(look(near,v).rgb*.55+look(wide,v).rgb*.45)*glow;
        // And it bends red and blue a little apart there, by about a pixel.
        if(fringe>0.){vec2 off=v-.5;float r2=dot(off*vec2(1.15,1.),off*vec2(1.15,1.)),e=smoothstep(.13,.42,r2);if(e>.01){vec2 d=off*e*fringe;col.r=mix(col.r,col.r*look(source,v+d).r/max(.02,look(source,v).r),.8*step(covered(v),.02));col.b=mix(col.b,col.b*look(source,v-d).b/max(.02,look(source,v).b),.8*step(covered(v),.02));}}
        // A lens passes a little less light towards its corners.
        col*=1.-shade*smoothstep(.35,.95,length(p*vec2(1.,.82))*1.35);
        // Inside, the cabin is far darker than the road. Lift it the way an eye would,
        // without touching lamps and dials, so both can be seen at once.
        if(within>.5&&metres(depthNow)<2.3){float peak=max(col.r,max(col.g,col.b));// Only what is really dark is lifted much. A light cabin and the screens keep their contrast.
          col*=1.+.62*(1.-smoothstep(.015,.42,peak))+daylit*1.15*(1.-smoothstep(.006,.075,peak));
          // Light that has bounced about the cabin: a little of the sky's colour on every dark surface.
          col+=bounce*.90*(1.-smoothstep(.0,.05,peak))*(.45+.55*smoothstep(0.,1.,v.y));}
        col*=expose;
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        gl_FragColor.rgb=grade(gl_FragColor.rgb);
        #include <colorspace_fragment>
      }`,
  });
  const quad=new FullScreenQuad(material);
  // Every frame looks at slightly different points of the world. This pass moves what
  // earlier frames saw to where it is now and adds the new points, so a small image
  // slowly fills in to a full-size one with clean edges.
  const nudge=new T.Vector2(),history:T.WebGLRenderTarget[]=[];let turn=0,step=0,primed=false;
  const gatherUp=new T.ShaderMaterial({
    uniforms:{source:u.source,depth:u.depth,hero:u.hero,heroAt:u.heroAt,heroUse:u.heroUse,heroFrom:u.heroFrom,range:u.range,past:{value:null as T.Texture|null},texels:u.texels,outTexel:u.outTexel,nudge:{value:nudge},travel:u.travel,fresh:{value:1},fleeting:{value:0},moment:{value:0},movers:movers.count,moverAt:movers.at,moverWay:movers.way,moverBox:movers.box,moverFrom:movers.from,moverHere:movers.here,moverTurn:movers.turn,back:{value:new T.Matrix4()},before:{value:new T.Matrix4()},corners:{value:null as T.Texture|null},cornerTexel:{value:new T.Vector2()},turned:{value:0}},
    depthWrite:false,depthTest:false,vertexShader:"varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}",
    fragmentShader:`varying vec2 v;
      #define look(s,p) textureLod(s,p,0.)
      uniform sampler2D source,depth,past,hero,corners;uniform vec2 cornerTexel;uniform float turned;uniform int movers;uniform vec4 moverAt[${mostMovers}],moverWay[${mostMovers}],moverBox[${mostMovers}];uniform float moverFrom[${mostMovers}];uniform vec4 moverHere[${mostMovers}];uniform vec2 moverTurn[${mostMovers}];uniform mat4 back,before;uniform vec2 texels,outTexel,nudge,heroUse,range;uniform vec4 heroAt;uniform mat4 travel;uniform float fresh,fleeting,heroFrom,moment;
      // Kept as square roots, which suits the eye, with a grain finer than one step so that slow changes are never lost.
      vec4 pack_(vec3 c){float n=fract(52.9829189*fract(dot(gl_FragCoord.xy+moment*5.588238,vec2(.06711056,.00583715))));return vec4(sqrt(clamp(c*.5,0.,1.))+(n-.5)/1023.,1.);}
      float covered(vec2 p){vec2 h=(p-heroAt.xy)/max(heroAt.zw,vec2(1e-4));return heroAt.z<=0.||h.x<0.||h.y<0.||h.x>1.||h.y>1.?0.:look(hero,h*heroUse).a;}
      // The car is marked in the depth so that nothing is drawn behind it. That mark is no thing in the world.
      float reach(vec2 p){float d=look(depth,p).r;return abs(range.x*range.y/(range.y-d*(range.y-range.x))-heroFrom)<.04*heroFrom&&covered(p-nudge)>.5?1.:d;}
      ${badGlsl}
      vec3 tap(vec2 p){vec3 c=look(source,p).rgb;return c/(1.+.5*max(c.r,max(c.g,c.b)));}
      void weights(vec2 uv,vec2 size,out vec2 p0,out vec2 p12,out vec2 p3,out vec2 w0,out vec2 w12,out vec2 w3){
        vec2 at=uv*size,mid=floor(at-.5)+.5,f=at-mid,s=1./size;
        w0=f*(-.5+f*(1.-.5*f));vec2 w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f));w3=f*f*(-.5+.5*f);w12=w1+w2;
        p0=(mid-1.)*s;p3=(mid+2.)*s;p12=(mid+w2/w12)*s;
      }
      void main(){
        // Nobody sees what lies behind the car.
        if(heroAt.z>0.&&covered(v)>.998&&min(covered(v+outTexel*6.),covered(v-outTexel*6.))>.998)discard;
        vec2 uv=v+nudge,p0,p12,p3,w0,w12,w3;weights(uv,texels,p0,p12,p3,w0,w12,w3);
        vec3 up=tap(vec2(p12.x,p0.y)),left=tap(vec2(p0.x,p12.y)),centre=tap(p12),right=tap(vec2(p3.x,p12.y)),down=tap(vec2(p12.x,p3.y));
        float a=w12.x*w0.y,b=w0.x*w12.y,c=w12.x*w12.y,d=w3.x*w12.y,e=w12.x*w3.y;
        vec3 low=min(centre,min(min(up,down),min(left,right))),high=max(centre,max(max(up,down),max(left,right)));
        vec3 now=clamp((up*a+left*b+centre*c+right*d+down*e)/(a+b+c+d+e),low,high);if(bad_(now))now=vec3(.05);
        // Four rays' worth of neighbours take the grain out before time does the rest.
        vec2 half_=cornerTexel;if(turned>.5)half_.y=-half_.y;float open_=.5*(look(corners,uv+half_).r+look(corners,uv-half_).r);now*=open_;low*=open_;high*=open_;
        // Where this point was. An edge belongs to whatever is nearest, so look around for it.
        vec2 s=1./texels;vec3 span=high-low;float most=max(span.r,max(span.g,span.b)),lit=max(high.r,max(high.g,high.b));bool flat_=most<.045*(lit+.03);
        float z=reach(uv);if(turned>.5)s.y=-s.y;if(!flat_)z=min(z,min(reach(uv+s),reach(uv-s)));
        vec4 screen_=vec4(vec3(v,z)*2.-1.,1.),was=travel*screen_;
        // A car that drives was elsewhere by its own speed as well.
        bool mine=false;if(movers>0&&z<.9985){for(int i=0;i<movers;i++){
          if(v.x<moverHere[i].x||v.y<moverHere[i].y||v.x>moverHere[i].z||v.y>moverHere[i].w)continue;vec4 h=back*screen_;vec3 spot=h.xyz/h.w;
          vec3 r=spot-moverAt[i].xyz;if(r.y<.05||r.y>4.4)continue;float s_=moverTurn[i].x,c_=moverTurn[i].y;
          if(abs(r.x*s_+r.z*c_)<moverWay[i].w+.3&&abs(r.x*c_-r.z*s_)<1.5){was-=h.w*(before*vec4(moverWay[i].xyz,0.));mine=true;break;}}}
        vec2 q=was.xy/was.w*.5+.5;float left_=0.;
        // Road and trees that such a car hid a moment ago are seen afresh.
        // The way back carries no distance of its own, so it is put back in.
        float then_=was.w*range.x*range.y/(range.y-z*(range.y-range.x));
        if(!mine)for(int i=0;i<movers;i++)if(then_>moverFrom[i]+.4&&q.x>moverBox[i].x-.006&&q.y>moverBox[i].y-.01&&q.x<moverBox[i].z+.006&&q.y<moverBox[i].w+.01){left_=1.;break;}
        // A pixel close to a point seen just now trusts it more than one in between.
        vec2 o=fract(uv*texels)-.5;float trust=mix(.035,.13,exp(-5.*dot(o,o)));
        // Road that comes out from under the car has not been seen before.
        if(fresh>.5||was.w<=0.||q.x<0.||q.y<0.||q.x>1.||q.y>1.||covered(q)>.02){gl_FragColor=pack_((now*2.+(up+down+left+right)*open_)/6.);return;}
        vec3 old;
        // Sky, fog and smooth walls hold no detail that a careful read would keep.
        if(flat_)old=look(past,q).rgb;
        else{
        vec2 size=1./outTexel;weights(q,size,p0,p12,p3,w0,w12,w3);
        a=w12.x*w0.y,b=w0.x*w12.y,c=w12.x*w12.y,d=w3.x*w12.y,e=w12.x*w3.y;
        old=max(vec3(0.),(look(past,vec2(p12.x,p0.y)).rgb*a+look(past,vec2(p0.x,p12.y)).rgb*b+look(past,p12).rgb*c+look(past,vec2(p3.x,p12.y)).rgb*d+look(past,vec2(p12.x,p3.y)).rgb*e)/(a+b+c+d+e));}
        old*=old*2.;
        // What cannot be there any more, such as the place a car has just left, is let go.
        vec3 wide=(high-low)*.30+.006,kept=clamp(old,low-wide,high+wide);
        float gone=dot(abs(old-kept),vec3(.3,.59,.11))/(dot(high-low,vec3(.3,.59,.11))+.03);
        // What comes nearer was smaller and coarser in every earlier picture. The faster it grows
        // or runs past, the more the newest one counts, or the road ahead would turn to paste.
        if(!mine)trust=mix(trust,.80,clamp((was.w-1.)*3.6,0.,1.));
        trust=max(trust,.40*smoothstep(8.,70.,length((q-v)/outTexel)));
        // Points seen for the first time stand alone. Softened a little they do not show as blocks.
        float part=max(clamp(trust+gone*.45+fleeting,0.,.9),left_);now=mix(now,(now*2.+(up+down+left+right)*open_)/6.,smoothstep(.60,1.,part)*.55);
        gl_FragColor=pack_(mix(kept,now,part));
      }`,
  }),gatherUpQuad=new FullScreenQuad(gatherUp);
  // Light that cannot reach a corner. From every point, short rays are followed through
  // the depth of the picture: some all round, to find how closed in the place is, and one
  // towards the sun, to find what stands in its way. Each frame looks along other rays and
  // the gathering above blends them into one soft shade.
  const shading={depth:u.depth,range:u.range,lens:{value:new T.Vector2(1,1)},texel:{value:new T.Vector2()},moment:{value:0},sunward:{value:new T.Vector3(0,1,0)},sunlit:{value:1},heroFrom:u.heroFrom,heroAt:u.heroAt},
    shadeTarget=new T.WebGLRenderTarget(8,8,{type:T.UnsignedByteType,format:T.RedFormat,depthBuffer:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter});
  const occlude=new T.ShaderMaterial({uniforms:shading,depthWrite:false,depthTest:false,vertexShader:"varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}",
    fragmentShader:`varying vec2 v;uniform sampler2D depth;uniform vec2 range,lens,texel;uniform float moment,sunlit,heroFrom;uniform vec3 sunward;uniform vec4 heroAt;
      // Where the car covers the view the depth holds only a mark. No ray may be stopped by it.
      bool marked(vec2 p,float m){return abs(m-heroFrom)<.03*heroFrom&&p.x>heroAt.x&&p.y>heroAt.y&&p.x<heroAt.x+heroAt.z&&p.y<heroAt.y+heroAt.w;}
      float metres(vec2 p){float d=textureLod(depth,p,0.).r,m=range.x*range.y/(range.y-d*(range.y-range.x));return marked(p,m)?9e3:m;}
      vec3 place(vec2 p,float z){return vec3((p*2.-1.)/lens*z,-z);}
      void main(){
        float z=metres(v);gl_FragColor=vec4(1.);
        if(z>150.)return;
        vec3 P=place(v,z);
        // The way the surface faces, from whichever neighbours lie on it.
        vec2 ex=vec2(texel.x,0.),ey=vec2(0.,texel.y);float l=metres(v-ex),r=metres(v+ex),b=metres(v-ey),t=metres(v+ey);
        vec3 X=abs(l-z)<abs(r-z)?P-place(v-ex,l):place(v+ex,r)-P,Y=abs(b-z)<abs(t-z)?P-place(v-ey,b):place(v+ey,t)-P,n=normalize(cross(X,Y));
        float noise=fract(52.9829189*fract(dot(gl_FragCoord.xy+moment*5.588238,vec2(.06711056,.00583715)))),turn=noise*6.2832;
        const float R=1.35;float wide=clamp(R*lens.y*.5/z,texel.y*3.,.16),closed=0.;
        for(int i=0;i<4;i++){
          float a=turn+float(i)*2.39996,q=sqrt((float(i)+.35+.6*noise)/4.);vec2 p=v+vec2(cos(a)*lens.x/lens.y,sin(a))*wide*q;
          vec3 d=place(p,metres(p))-P;float far=dot(d,d);closed+=max(0.,dot(d,n)-.012-.0016*z)/(far+.03)*max(0.,1.-far/(R*R))*sqrt(far+.01);
        }
        float open_=clamp(1.-closed*1.05,0.,1.);open_=open_*(.35+.65*open_);
        // Towards the sun: what is just in front of this point, seen from there?
        float reach=.28+.016*z,sun=1.;float side=dot(n,sunward);
        if(sunlit>.01&&side>.02){
          vec3 from=P+n*(.012+.0022*z);for(int i=0;i<5;i++){
            vec3 q=from+sunward*reach*((float(i)+.4+.6*noise)/5.);if(q.z>-range.x)break;vec2 s=(q.xy*lens/-q.z)*.5+.5;if(s.x<0.||s.y<0.||s.x>1.||s.y>1.)break;
            float gap=-q.z-metres(s);if(gap>.012+.0016*z&&gap<reach*.9+.12){sun=float(i)/6.5;break;}
          }
        }
        float fade=1.-smoothstep(70.,150.,z);
        gl_FragColor=vec4(mix(1.,(.16+.84*open_)*mix(1.,.40+.60*sun,sunlit),fade));
      }`}),occludeQuad=new FullScreenQuad(occlude);
  // Plain white: no shade at all. A picture of its own and never drawn into, because whatever
  // is drawn is lost when the scene is taken apart to load a cockpit, and lost shade is black.
  const unshaded=new T.DataTexture(new Uint8Array([255,255,255,255]),1,1);unshaded.needsUpdate=true;
  function shadeCorners(gl:T.WebGLRenderer,camera:T.PerspectiveCamera,into:T.WebGLRenderTarget,c:Controls){
    // A chip that cannot keep up lets go of this shade first. The sharp picture stays.
    if((c.strain??0)>0){gatherUp.uniforms.corners.value=unshaded;return}
    const k=Math.min(1,Math.sqrt((c.tight?.30e6:.55e6)/(into.width*into.height))),w=Math.round(into.width*k),h=Math.round(into.height*k);
    if(shadeTarget.width!==w||shadeTarget.height!==h)shadeTarget.setSize(w,h);
    shading.lens.value.set(camera.projectionMatrix.elements[0],camera.projectionMatrix.elements[5]);shading.texel.value.set(1/w,1/h);shading.moment.value=step;
    const [x,y,z]=skyDirection(c.time);shading.sunward.value.set(x,y,z).normalize().transformDirection(camera.matrixWorldInverse);
    shading.sunlit.value=c.weather==="clear"?c.time==="night"?.25:1:.15;
    gl.setRenderTarget(shadeTarget);occludeQuad.render(gl);gl.setRenderTarget(null);gatherUp.uniforms.corners.value=shadeTarget.texture;
  }
  /** The order in which points inside a pixel are looked at: spread out, never twice the same soon. */
  const halton=(i:number,base:number)=>{let f=1,r=0;while(i>0){f/=base;r+=f*(i%base);i=Math.floor(i/base)}return r};
  function gather_(gl:T.WebGLRenderer,cut_:boolean,fleeting:number){
    if(history.length!==2||history[0].width!==size.x||history[0].height!==size.y){
      for(const h of history)h.dispose();history.length=0;
      // Ten bits a colour in four bytes. Twice that costs an integrated chip two milliseconds a frame.
      const slim=gl.extensions.has("EXT_color_buffer_float")||gl.capabilities.isWebGL2;
      for(let i=0;i<2;i++){const h=new T.WebGLRenderTarget(size.x,size.y,{type:slim?"UNSIGNED_INT_2_10_10_10_REV" as unknown as T.TextureDataType:T.HalfFloatType,depthBuffer:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter});if(slim)h.texture.internalFormat="RGB10_A2";history.push(h)}
      primed=false;
    }
    const to=history[turn^=1],q=gatherUp.uniforms;q.past.value=history[turn^1].texture;q.fresh.value=cut_||!primed?1:0;q.fleeting.value=fleeting;q.cornerTexel.value.set(1/shadeTarget.width,1/shadeTarget.height);q.moment.value=step;q.turned.value=step&1;primed=true;
    gl.setRenderTarget(to);gatherUpQuad.render(gl);gl.setRenderTarget(null);u.steady.value=to.texture;
  }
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
  const beadView=new T.WebGLRenderTarget(256,144,{type:T.HalfFloatType,depthBuffer:false,minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,generateMipmaps:true});
  const shrink=new T.ShaderMaterial({uniforms:{source:u.source,step_:{value:new T.Vector2(1/1024,1/576)}},depthWrite:false,depthTest:false,
    vertexShader:"varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}",
    fragmentShader:`varying vec2 v;uniform sampler2D source;uniform vec2 step_;${badGlsl}
      void main(){vec3 sum=vec3(0.);for(int y=0;y<2;y++)for(int x=0;x<2;x++){vec3 c=textureLod(source,v+(vec2(float(x),float(y))*2.-1.)*step_,0.).rgb;sum+=bad_(c)?vec3(0.):min(c,vec3(12.));}gl_FragColor=vec4(sum*.25,1.);}`}),shrinkQuad=new FullScreenQuad(shrink);
  u.beads.value=beadView.texture;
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
    const width=Math.max(320,Math.round(size.x*scale/8)*8),height=Math.max(180,Math.round(size.y*scale/8)*8),wanted=Math.min(u.gathered.value||bare?0:tight?Math.min(2,samples[quality]):samples[quality],gl.capabilities.maxSamples);
    if(!target||target.width!==width||target.height!==height||target.samples!==wanted){
      // Eleven bits a colour and no alpha: half the memory traffic of the usual
      // format, which is what an integrated graphics chip runs out of first.
      target?.depthTexture?.dispose();target?.dispose();target=new T.WebGLRenderTarget(width,height,{samples:wanted,type:gl.extensions.has("EXT_color_buffer_float")?T.HalfFloatType:T.UnsignedByteType,format:T.RGBAFormat,minFilter:T.LinearFilter,magFilter:T.LinearFilter});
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
      // Nothing in the world is nearer than a car this close. With the distance of an earlier
      // view, the shaded road underneath would count as nearer and be painted over the car.
      if(near){u.heroFrom.value=camera.near*2;return box.set(0,0,size.x,size.y)}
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
    const room=rich?4.2e6:(quality==="low"?.55e6:inside?(tight?1.15e6:1.7e6):tight?.78e6:1.5e6)*T.MathUtils.clamp((scale/.6)**2,1,2.4)*(sharp2k&&!tight?1.5:1),k=Math.min(1,Math.sqrt(room/(w*h))),pw=Math.round(w*k),ph=Math.round(h*k);
    // Sizes go up in blocks, so a moving camera does not keep making new images.
    const W=Math.ceil(pw/192)*192,H=Math.ceil(ph/192)*192,wanted=Math.min(rich?4:quality==="low"||inside||tight?2:4,gl.capabilities.maxSamples);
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
  const sunAt=new T.Vector3();
  /** By day only the sun itself outshines the sky enough to need a halo. */
  function sunSeen(lens:T.PerspectiveCamera,c:Controls){
    sunAt.set(...skyDirection(c.time)).normalize().multiplyScalar(100).add(eye).project(lens);return sunAt.z<1&&Math.abs(sunAt.x)<1.15&&Math.abs(sunAt.y)<1.2;
  }
  /** Where the player's car lies on the screen and how far away its far end is. */
  function ownPart(lens:T.PerspectiveCamera,inside:boolean,mode:Controls["mode"]){
    if(inside){u.ownBox.value.set(-1,-1,2,2);u.ownFar.value=2.3;u.ownSize.value.set(0,0,0);return}
    if(mode==="fpv"||!rigAt){u.ownFar.value=0;return}
    let x0=2,y0=2,x1=-1,y1=-1,far=0;
    for(const x of [-bulk.halfWidth-.2,bulk.halfWidth+.2])for(const y of [-.74,bulk.height-.60])for(const z of [-bulk.halfLength-.15,bulk.halfLength+.3]){
      corner.set(x,y,z).applyMatrix4(rigAt.matrixWorld);const away=-probe.copy(corner).applyMatrix4(lens.matrixWorldInverse).z;far=Math.max(far,away);
      if(away<lens.near*2){x0=y0=-1;x1=y1=2;continue}
      corner.project(lens);x0=Math.min(x0,corner.x*.5+.5);x1=Math.max(x1,corner.x*.5+.5);y0=Math.min(y0,corner.y*.5+.5);y1=Math.max(y1,corner.y*.5+.5);
    }
    u.ownBox.value.set(x0-.004,y0-.006,x1+.004,y1+.006);u.ownFar.value=far+.1;
    u.ownSize.value.set(bulk.halfWidth+.22,bulk.height-.58,bulk.halfLength+.18);u.ownSpace.value.copy(rigAt.matrixWorld).invert().multiply(lens.matrixWorld).multiply(lens.projectionMatrixInverse);
  }
  /** The two drawings behind every frame: the car, then the world around it. */
  function draw(gl:T.WebGLRenderer,scene:T.Scene,camera:T.Camera,into:T.WebGLRenderTarget,c:Controls,inside:boolean,scale:number){
    if(!rigAt?.parent||rigAt.name!=="Rig")rigAt=scene.getObjectByName("Rig")??null;
    const mask0=camera.layers.mask,lens=camera as T.PerspectiveCamera;
    // One coherent camera and one depth buffer: no projection jitter, no
    // history reprojection, no separately resized foreground mask.
    u.heroAt.value.set(0,0,0,0);u.within.value=inside?1:0;u.range.value.set(lens.near,lens.far);
    try{
      camera.layers.enable(heroLayer);camera.updateMatrixWorld();
      gl.setRenderTarget(into);gl.clear();gl.render(scene,camera);
    }finally{camera.layers.mask=mask0;gl.setRenderTarget(null)}

  }
  if(import.meta.env.DEV)Object.assign(window,{display:u,displayParts:{gatherUp,material,occlude}});
  return {
    prepare,assign,
    /** Everything once, unseen, so that no first drawing falls into a drive. */
    rehearse(gl:T.WebGLRenderer,scene:T.Scene,camera:T.Camera,scale:number,c:Controls){draw(gl,scene,camera,prepare(gl,scale,c.quality),c,c.mode==="cockpit"||c.mode==="wide",scale)},
    render(gl:T.WebGLRenderer,scene:T.Scene,camera:T.Camera,scale:number,c:Controls){
      sharp2k=!!c.twoK;rich=c.quality==="high"&&c.priority==="picture";burning=!!c.nitroGlow;tight=!!c.tight;bare=(c.strain??0)>2&&c.quality!=="high";bulk=vehicleSpecs[c.car];u.gathered.value=0;const into=prepare(gl,scale,c.quality),s=c.here as Drive|undefined,inside=c.mode==="cockpit"||c.mode==="wide";
      // More points are needed the smaller the world is drawn.
      step=0;dither.value=0;nudge.set(0,0);u.outTexel.value.set(1/size.x,1/size.y);
      draw(gl,scene,camera,into,c,inside,scale);
      const lens=camera as T.PerspectiveCamera,time=performance.now(),apart=time-drawnAt;drawnAt=time;
      now.multiplyMatrices(lens.projectionMatrix,lens.matrixWorldInverse);eye.setFromMatrixPosition(lens.matrixWorld);
      // A cut to another place or view is not movement.
      const cut_=fresh||apart>120||eye.distanceTo(seen)>9;fresh=false;seen.copy(eye);
      settleMovers(last,now);u.previousView.value.copy(last);gatherUp.uniforms.before.value.copy(last);u.travel.value.copy(last).multiply(inverse1.copy(now).invert());gatherUp.uniforms.back.value.copy(inverse1);u.worldBack.value.copy(inverse1);last.copy(now);
      const night=c.time==="night",wet=c.weather==="rain"||c.weather==="rain-4k";
      u.mist.value.set(c.quality==="low"||!s?0:wet?(night?.0015:.0018):night?.00035:c.time==="evening"?.0008:.00035,
        s?groundHeight(s.map,s.x,s.z,true,s.rideHeight):0,0,0);
      // Haze lies low. From a hilltop one looks over it.
      u.mist.value.x*=1-.8*T.MathUtils.smoothstep(lens.getWorldPosition(high_).y,150,360);
      u.mistColor.value.set(night?"#303d51":wet?"#a2b8c8":c.time==="evening"?"#ebbb91":"#adc7d8");
      const frameTime=Math.min(Math.max(0,apart/1000),.05);
      const kmh=s?.speed??0;wipers.step(frameTime,c.wipers,kmh);
      // No rain falls in a tunnel, so the glass dries there as well.
      glassWet=T.MathUtils.damp(glassWet,wet?Math.min(1,(s?.wetness??1)*1.15):0,wet?2.2:.45,frameTime);
      // Running drops turn round where the wind on the glass outweighs their own weight.
      glassClock+=frameTime*T.MathUtils.lerp(.16,-1.15,T.MathUtils.smoothstep(Math.abs(kmh),35,150));if(glassWet<.01)glassClock=0;
      const pane=rigAt&&inside?paneFor(c.car):null;
      u.glass.value.set(pane?glassWet:0,glassClock,kmh/220,pane&&(glassWet>.01||wipers.moving)?1:0);u.wipe.value.set(wipers.phase,wipers.period,wipers.ran,wipers.idle);u.strokes.value=wipers.strokes%8;
      u.glassLight.value.set(night?"#6689a0":c.time==="evening"?"#e0bf98":"#b6d5dc").multiplyScalar(night?1.05:1.3);
      if(pane&&rigAt){
        rigAt.updateWorldMatrix(true,false);
        u.glassFromClip.value.copy(rigAt.matrixWorld).invert().multiply(lens.matrixWorld).multiply(lens.projectionMatrixInverse);
        u.glassToView.value.copy(lens.matrixWorldInverse).multiply(rigAt.matrixWorld);
        u.glassEye.value.copy(eye).applyMatrix4(cut.copy(rigAt.matrixWorld).invert());
        u.glassShape.value.set(pane.bottomY,pane.topY,pane.bottomZ,pane.topZ);u.glassWidth.value.set(pane.bottomHalf,pane.topHalf);
      }
      // Never blur a moving windshield or use history. Only a deliberate,
      // subtle peripheral shutter option in exterior views is retained.
      const blur=c.motionBlur??"off",pace=T.MathUtils.smoothstep(s?.speed??0,25,170),nitro=s?.nitroActive&&!inside?1:0;
      // The car itself is found on the screen and left out, in any view.
      const edges=!cut_&&blur==="edges"&&c.mode!=="cinema"&&(c.strain??0)<1;
      u.film.value=0;
      u.rush.value=edges&&!inside?.028*nitro*pace:0;
      u.strength.value=edges?pace*(c.mode==="chase"||c.mode==="far"?.62:c.mode==="drone"?.2:inside?.34:.46):0;
      if(edges)ownPart(lens,inside,c.mode);
      // An eye opens slowly in the dark and closes fast in the light.
      const dark=c.sheltered??0,wanted=(1+.55*dark)*(inside?1.06:1)*(night?1.24:1);
      u.expose.value+=(wanted-u.expose.value)*(1-Math.exp(-frameTime*(wanted>u.expose.value?1.1:3.2)));
      u.look_.value=c.look==="natural"?0:1;u.dusk.value=c.time==="night"?1:c.time==="evening"?.45:0;u.moment_.value=(u.moment_.value+frameTime)%100;
      u.fringe.value=c.quality==="low"||(c.strain??0)>1||c.look==="natural"?0:inside?.0022:.0034;
      u.daylit.value=night?0:(c.time==="evening"?1:.7)*(1-dark);u.bounce.value.set(night?"#05070c":c.time==="evening"?"#2b2019":"#22272d").multiplyScalar(night?1:1-.8*dark);
      u.aoEnabled.value=c.quality!=="low"&&(c.strain??0)===0?1:0;
      if(u.aoEnabled.value){shadeCorners(gl,lens,into,c);u.ao.value=shadeTarget.texture;}
      // In full daylight nothing outshines the sky, so the soft halos are left out with their five passes.
      u.glow.value=c.quality==="low"?0:c.time==="night"?.72:c.time==="evening"?.44:c.weather==="clear"&&!nitro&&!c.lights?(sunSeen(lens,c)?.16:0):.22;
      if(u.glow.value)halo(gl);
      // Water on the view itself. A photo mode picture and the film camera stay dry.
      water.step(frameTime,{raining:wet&&!((c.sheltered??0)>.5),wetness:wet?s?.wetness??1:0,speed:Math.abs(s?.speed??0),x:s?.x??0,z:s?.z??0,traffic:s?.traffic});
      const dry=c.mode==="cinema"||c.quality==="low";u.lens_.value.set(dry||inside?0:water.wet,water.age,dry?0:water.force,water.serial);u.lensTime.value=water.time;u.lensWide.value=size.x/Math.max(1,size.y);
      if(u.glass.value.w>.5||u.lens_.value.x>.01||u.lens_.value.z*Math.exp(-water.age)>.02){gl.setRenderTarget(beadView);shrinkQuad.render(gl);gl.setRenderTarget(null)}
      // At 2K the screen has pixels enough that stepped edges barely show.
      u.lean.value=bare?0:1;
      u.sharp.value=.25+.15*(1-scale);
      u.shade.value=inside?.22:.10;
      quad.render(gl);
      return into;
    },
    dispose(){primed=false;unshaded.dispose();quad.dispose();material.dispose();for(const d of [shadeTarget,occlude,occludeQuad,gatherUp,gatherUpQuad,...history,gather,gatherQuad,smear,smearQuad,shrink,shrinkQuad,beadView,...halos])d.dispose();mask.dispose();cover.dispose();target?.depthTexture?.dispose();target?.dispose();hero?.dispose()},
  };
}
