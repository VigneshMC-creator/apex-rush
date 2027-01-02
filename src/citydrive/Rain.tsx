import {useLayoutEffect,useMemo,useRef} from "react";
import {useFrame} from "@react-three/fiber";
import * as T from "three";
import {groundHeight,tunnelAt,tunnelBlend,vehicleSpecs,type Drive} from "./physics";
import type {Controls} from "./DriveScene";
import {seededRandom} from "./LookoutCorridor";
import {nearestLamps} from "./Structures";
import {lightning} from "./Scenery";
import {cityMask} from "./OpenWorldMap";

type RainProps={controls:{current:Controls};sim:{current:Drive}};
/** How many drops and splashes each quality draws at most. */
const drops={low:2600,medium:6200,high:9600} as const,splashes={low:160,medium:420,high:720} as const;
const lampCount=6;

/** Rain as an eye sees it. A drop is a tiny clear ball that falls at seven metres a second, so
 * it shows as a thin, soft streak. Each one has its own size, speed and light, leans with the
 * wind and with the speed of the camera, and is bright only where light falls through it. */
const shared=`
  uniform float time,night,shelter,viewHigh,flash;uniform vec3 origin,eyeWay,wind,sky,carAt,carSize,beamAt,beamWay;uniform vec2 carTurn,blown;uniform vec4 lamps[${lampCount}];uniform float beams,tails;
  float hash1(float n){return fract(sin(n*91.3458)*47453.5453);}
  // Light that reaches a point in the air: lamps overhead and the car's own beams.
  vec3 lightAt(vec3 p){
    vec3 l=sky*(1.+flash*3.);
    for(int i=0;i<${lampCount};i++){vec3 d=p-lamps[i].xyz;float a=dot(d,d),down=-d.y/sqrt(max(a,.01));l+=lamps[i].w*vec3(1.,.86,.62)*smoothstep(.25,.90,down)*26./(a+12.);}
    vec3 b=p-beamAt;float far=dot(b,beamWay),off=length(b-beamWay*far)/max(far,.1);
    l+=beams*vec3(1.,.96,.88)*step(.2,far)*exp(-off*off*9.)*16./(far*far*.35+9.);
    vec3 t=p-(beamAt-beamWay*(carSize.z*2.));float back=-dot(t,beamWay);l+=tails*vec3(.9,.03,.02)*step(0.,back)/(dot(t,t)*1.6+1.);
    return l;
  }
  // Nothing falls through the car.
  float inCar(vec3 p){vec3 d=p-carAt;vec3 q=vec3(d.x*carTurn.y-d.z*carTurn.x,d.y,d.x*carTurn.x+d.z*carTurn.y);return step(abs(q.x),carSize.x)*step(abs(q.z),carSize.z)*step(q.y,carSize.y);}`;
function streakMaterial(uniforms:Record<string,T.IUniform>){
  return new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:`attribute vec4 drop;varying vec2 at;varying vec4 tint;${shared}
      void main(){
        // Half of the drops fill a small space near the eye, the rest a larger one behind it.
        float big=drop.w*drop.w,outer=step(.46,hash1(drop.x*7.1+drop.z*3.7));vec3 room=mix(vec3(17.,11.,17.),vec3(58.,26.,58.),outer);
        vec3 fall=vec3(0.,-(5.6+3.6*big),0.)+wind*(1.15-.5*big);
        // How far the wind has carried the drops so far is added up outside. Wind times the whole time
        // that has passed would throw every drop aside whenever a gust changes, and ever farther.
        vec3 p=drop.xyz*room+vec3(blown.x*(1.15-.5*big),fall.y*time,blown.y*(1.15-.5*big));
        p.xz+=vec2(-.55*cos(time*.9+drop.z*9.),.71*sin(time*.7+drop.x*9.));
        fall.xz+=.5*vec2(sin(time*.9+drop.z*9.),cos(time*.7+drop.x*9.));p=mod(p-origin+room*.5,room)-room*.5+origin;
        // What the eye sees while the shutter is open: the drop's way past the moving camera.
        vec3 pass=(fall-eyeWay)*.0165,a=p-pass*.5,b=p+pass*.5;
        vec4 va=viewMatrix*vec4(a,1.),vb=viewMatrix*vec4(b,1.);
        float gone=max(inCar(p),step(-.25,max(va.z,vb.z)));
        vec2 sa=va.xy/max(.2,-va.z),sb=vb.xy/max(.2,-vb.z),way=sb-sa;float l=length(way);way=l>1e-5?way/l:vec2(0.,1.);
        float end=position.y,deep=mix(-va.z,-vb.z,end+.5),pixel=deep/(viewHigh*projectionMatrix[1][1]*.5);
        // A streak is never drawn thinner than the screen can show. It gets fainter instead.
        float real=.0011+.0022*big,wide=max(real,pixel*.62),thin=min(1.,real/wide*1.9);
        // Right before the eye a drop is out of focus: wide, short-lived and hardly there.
        float near_=1.-smoothstep(.7,2.4,deep);wide*=1.+5.*near_;thin*=1.-.86*near_;
        vec4 v=mix(va,vb,end+.5);v.xy+=(vec2(-way.y,way.x)*position.x*2.+way*end*.35)*wide;
        gl_Position=gone>.5?vec4(2.,2.,2.,1.):projectionMatrix*v;at=position.xy*2.;
        float reach=mix(1.-smoothstep(6.5,8.5,length(p-origin)),smoothstep(5.,8.,length(p-origin))*(1.-smoothstep(20.,28.,length(p-origin))),outer);
        tint=vec4(lightAt(p),thin*reach*(.34+.66*hash1(drop.x*31.7+drop.y))*(1.-shelter));
      }`,
    fragmentShader:`varying vec2 at;varying vec4 tint;
      void main(){
        // Soft at both sides, faint where the drop came from and brighter where it is.
        float across=exp(-at.x*at.x*3.4),along=smoothstep(-1.,-.2,at.y)*(1.-smoothstep(.72,1.,at.y));
        float a=min(.9,tint.a*across*along*1.05);if(a<.003)discard;gl_FragColor=vec4(tint.rgb,a);
        #include <colorspace_fragment>
      }`});
}
/** Where a drop lands it throws up a small crown for a tenth of a second. */
function splashMaterial(uniforms:Record<string,T.IUniform>){
  return new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:`attribute vec4 drop;uniform vec4 floor_;varying vec2 at;varying vec4 tint;varying float age,own;${shared}
      void main(){
        float life=.13+.10*drop.w,beat=time/(life*1.35)+drop.y*17.,turn=floor(beat);age=fract(beat)*1.35;own=hash1(turn+drop.y*77.);
        vec2 room=vec2(30.),q=(drop.xz+vec2(hash1(turn*1.7+drop.x*50.),hash1(turn*2.3+drop.z*50.)))*room;
        vec3 p;p.xz=mod(q-origin.xz+room*.5,room)-room*.5+origin.xz;
        p.y=floor_.w-(floor_.x*(p.x-carAt.x)+floor_.z*(p.z-carAt.z))/max(.2,floor_.y)+.008;
        float size=(.022+.040*drop.w)*(.35+.65*min(1.,age*1.6));vec3 v0=(viewMatrix*vec4(p,1.)).xyz;
        vec3 out_=normalize(cameraPosition-p),right=normalize(vec3(out_.z,0.,-out_.x));
        vec3 w=p+right*position.x*2.*size+vec3(0.,(position.y+.5)*size*1.25,0.);vec4 v=viewMatrix*vec4(w,1.);
        float far=length(p-origin),pixel=-v0.z/(viewHigh*projectionMatrix[1][1]*.5);
        float gone=max(step(1.,age),max(inCar(p+vec3(0.,.3,0.)),step(-.4,v.z)));gl_Position=gone>.5?vec4(2.,2.,2.,1.):projectionMatrix*v;at=vec2(position.x*2.,position.y+.5);
        vec3 l=lightAt(p+vec3(0.,.1,0.));tint=vec4(l,(1.-smoothstep(9.,15.,far))*min(1.,size*.5/pixel)*(1.-shelter));
      }`,
    fragmentShader:`varying vec2 at;varying vec4 tint;varying float age,own;
      float hash1(float n){return fract(sin(n*91.3458)*47453.5453);}
      void main(){
        // A thin sheet that opens like a cup, and a few beads that fly off its edge.
        float t=clamp(age,0.,1.),wide=.35+.60*t,high=.62*sin(3.1416*min(1.,t*.92+.08)),x=at.x/wide,sheet=0.,bead=0.;
        float wall=abs(x)<1.?high*(.30+.70*x*x)*(1.+.25*sin(x*13.+own*40.)):0.;
        sheet=(1.-smoothstep(wall-.06,wall+.03,at.y))*smoothstep(1.,.90,abs(x))*(.25+.75*smoothstep(wall*.35,wall,at.y))*(1.-t);
        for(int i=0;i<5;i++){float h=hash1(own*97.+float(i)*13.1),k=hash1(own*57.+float(i)*7.7);vec2 c=vec2((h*2.-1.)*(.25+.75*t),(.35+.65*k)*3.2*t*(1.-t));bead+=1.-smoothstep(.02,.055,length((at-c)*vec2(1.,.8)));}
        float a=tint.a*(sheet*.34+min(1.,bead)*.62)*(1.-t*t);if(a<.004)discard;gl_FragColor=vec4(tint.rgb*1.15,a);
        #include <colorspace_fragment>
      }`});
}
/** Rain further away, seen as drifting curtains rather than as drops. */
function curtainMaterial(uniforms:Record<string,T.IUniform>){
  return new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,side:T.BackSide,
    vertexShader:`varying vec3 way;uniform vec3 origin;void main(){way=position;gl_Position=projectionMatrix*viewMatrix*vec4(position*vec3(34.,34.,34.)+origin,1.);}`,
    fragmentShader:`varying vec3 way;${shared}
      float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);float a=hash1(dot(i,vec2(1.,57.))),b=hash1(dot(i+vec2(1.,0.),vec2(1.,57.))),c=hash1(dot(i+vec2(0.,1.),vec2(1.,57.))),d=hash1(dot(i+1.,vec2(1.,57.)));return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);}
      void main(){
        float turn=atan(way.x,way.z),tall=way.y/max(.2,length(way.xz)),sum=0.;
        float lean=(wind.x-eyeWay.x)*cos(turn)-(wind.z-eyeWay.z)*sin(turn);
        for(int i=0;i<2;i++){float k=i==0?1.:1.9;vec2 q=vec2((turn+tall*lean*.018)*(96.*k),tall*2.6*k+time*(2.9+.8*float(i)));q.y+=hash1(floor(q.x))*9.;
          float s=n2(vec2(floor(q.x)*3.7,q.y*1.3)),line=1.-smoothstep(.0,.46,abs(fract(q.x)-.5));sum+=line*smoothstep(.66,.95,s)*(i==0?.6:.42);}
        // Gusts carry the rain past in veils.
        float gust=.35+.65*n2(vec2(turn*2.6-time*.22,tall*.8+time*.11)),band=smoothstep(-.34,-.02,tall)*(1.-smoothstep(.75,1.5,tall));
        float a=(sum*.16+.020)*gust*band*(1.-shelter);if(a<.002)discard;gl_FragColor=vec4(sky*(1.+flash*3.)*1.04,a);
        #include <colorspace_fragment>
      }`});
}

export function Rainfall({controls,sim}:RainProps){
  const group=useRef<T.Group>(null);
  const rain=useMemo(()=>{
    const random=seededRandom(940),uniforms={
      time:{value:0},night:{value:0},shelter:{value:0},viewHigh:{value:720},flash:{value:0},origin:{value:new T.Vector3()},eyeWay:{value:new T.Vector3()},wind:{value:new T.Vector3()},blown:{value:new T.Vector2()},sky:{value:new T.Color()},
      carAt:{value:new T.Vector3()},carSize:{value:new T.Vector3(1,1,2)},carTurn:{value:new T.Vector2(0,1)},beamAt:{value:new T.Vector3()},beamWay:{value:new T.Vector3(0,0,-1)},beams:{value:0},tails:{value:0},
      lamps:{value:Array.from({length:lampCount},()=>new T.Vector4(0,-999,0,0))},floor_:{value:new T.Vector4(0,1,0,0)},
    };
    const quad=(count:number)=>{
      const g=new T.InstancedBufferGeometry(),v=new Float32Array(count*4);for(let i=0;i<v.length;i++)v[i]=random();
      g.setAttribute("position",new T.BufferAttribute(new Float32Array([-.5,-.5,0,.5,-.5,0,.5,.5,0,-.5,.5,0]),3));g.setIndex([0,1,2,0,2,3]);g.setAttribute("drop",new T.InstancedBufferAttribute(v,4));return g;
    };
    const streaks=new T.Mesh(quad(drops.high),streakMaterial(uniforms)),crowns=new T.Mesh(quad(splashes.high),splashMaterial(uniforms)),
      curtain=new T.Mesh(new T.CylinderGeometry(1,1,2,40,1,true),curtainMaterial(uniforms));
    streaks.name="Rain";crowns.name="Rain splashes";curtain.name="Rain curtains";curtain.renderOrder=880;crowns.renderOrder=890;streaks.renderOrder=895;
    for(const m of [streaks,crowns,curtain]){m.frustumCulled=false;m.raycast=()=>{}}
    return {uniforms,streaks,crowns,curtain,last:new T.Vector3(),way:new T.Vector3(),fresh:true,lampsAt:-1,clock:0};
  },[]);
  useLayoutEffect(()=>()=>{for(const m of [rain.streaks,rain.crowns,rain.curtain]){m.geometry.dispose();(m.material as T.Material).dispose()}},[rain]);
  useFrame(({clock,camera,gl},delta)=>{
    const c=controls.current,s=sim.current,u=rain.uniforms,active=(c.weather==="rain"||c.weather==="rain-4k")&&!tunnelAt(s.map,s.x,s.z);
    if(group.current)group.current.visible=active;
    if(!active){rain.fresh=true;return}
    const still=delta<1e-4,dt=Math.max(1e-3,Math.min(delta,.1)),eye=camera.position,night=c.time==="night"?1:0;
    // The camera's own speed, freed of cuts and of the jitter between two frames.
    const go=rain.way.copy(eye).sub(rain.last).divideScalar(dt);rain.last.copy(eye);
    if(rain.fresh||go.length()>140)u.eyeWay.value.set(s.vx,0,s.vz);else if(!still)u.eyeWay.value.lerp(go,1-Math.exp(-9*dt));rain.fresh=false;
    if(!still)rain.clock+=dt;u.time.value=rain.clock%3600;u.origin.value.copy(eye);u.night.value=night;u.flash.value=lightning.value;u.viewHigh.value=gl.getDrawingBufferSize(size2).y;
    const gust=Math.sin(clock.elapsedTime*.37)*.5+Math.sin(clock.elapsedTime*1.13)*.25;u.wind.value.set(1.9+1.5*gust+s.windX*.6,0,.7+.8*gust+s.windZ*.6);
    if(!still){u.blown.value.x+=u.wind.value.x*dt;u.blown.value.y+=u.wind.value.z*dt}
    u.shelter.value=Math.min(1,tunnelBlend(s.map,s.x,s.z)+(c.sheltered??0));
    // Drops carry the light of the sky. In the dark that is next to nothing.
    u.sky.value.set(night?"#33425a":c.time==="evening"?"#c9a892":"#c3d2dc");
    // Thousands of lit windows brighten the rain over a city.
    if(night&&s.map==="kaido")u.sky.value.lerp(cityGlow,.55*cityMask(s.x,s.z));
    const spec=vehicleSpecs[c.car],sin=Math.sin(s.yaw),cos=Math.cos(s.yaw),ground=groundHeight(s.map,s.x,s.z,true,s.rideHeight);
    u.carAt.value.set(s.x,ground,s.z);u.carSize.value.set(spec.halfWidth+.06,spec.height+.05,spec.halfLength+.05);u.carTurn.value.set(sin,cos);
    u.beamWay.value.set(-sin,-.02,-cos).normalize();u.beamAt.value.set(s.x-sin*spec.halfLength,ground+.66,s.z-cos*spec.halfLength);
    u.beams.value=c.lights?(night?1:.10):0;u.tails.value=night*(s.braking?1:.22);
    // The road round the car as a plane, for the splashes to stand on.
    const gx=groundHeight(s.map,s.x+2,s.z,true,s.rideHeight)-groundHeight(s.map,s.x-2,s.z,true,s.rideHeight),gz=groundHeight(s.map,s.x,s.z+2,true,s.rideHeight)-groundHeight(s.map,s.x,s.z-2,true,s.rideHeight);
    u.floor_.value.set(-gx/4,1,-gz/4,ground);
    if(clock.elapsedTime>rain.lampsAt){
      rain.lampsAt=clock.elapsedTime+.3;const near=night&&s.map==="kaido"?nearestLamps(eye.x,eye.z,lampCount):[];
      u.lamps.value.forEach((v,i)=>{const p=near[i];if(p)v.set(p.x,p.y,p.z,1);else v.set(0,-999,0,0)});
    }
    // Fewer drops when the graphics chip is short of time. Nobody counts them.
    const less=(c.strain??0)>1?.5:(c.strain??0)>0?.72:1;
    (rain.streaks.geometry as T.InstancedBufferGeometry).instanceCount=Math.round(drops[c.quality]*less);(rain.crowns.geometry as T.InstancedBufferGeometry).instanceCount=Math.round(splashes[c.quality]*less);
    rain.curtain.visible=c.quality!=="low";
  });
  return <group ref={group} visible={false}><primitive object={rain.curtain} dispose={null}/><primitive object={rain.crowns} dispose={null}/><primitive object={rain.streaks} dispose={null}/></group>;
}
const size2=new T.Vector2(),cityGlow=new T.Color("#a9a39a");
