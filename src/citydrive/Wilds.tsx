import {useEffect,useMemo,useRef} from "react";
import {useFrame,useThree} from "@react-three/fiber";
import * as T from "three";
import type {Controls} from "./DriveScene";
import type {Drive} from "./physics";
import {atmosphere} from "./Atmosphere";
import {skyDirection} from "./SkyDirection";
import {createGrass} from "./Grass";
import {grainGlsl} from "./NaturalGround";
import {natureScans,useScans,type Scans} from "./Scans";
import {noiseGlsl} from "./Townscape";
import {createWoods} from "./Woods";
import {chunkLevels,terrainGrid} from "./OpenWorldBuild";
import {fbm} from "./OpenWorldMap";
import {skyGlow} from "./Scenery";
import {beachGlow,lakeEdge,wild,wildCell,wildCoast,wildFeel,wildGrid,wildGround,wildHalf,wildLakes,wildScenery} from "./WildMap";
import {boulderList,boulderShapes,riverGeometry,wildBackdrop,wildProps,wildTextures} from "./WildBuild";

type Shader=Parameters<T.Material["onBeforeCompile"]>[0];
const {floor,hypot,max,min}=Math,half=wildHalf.toFixed(1),span=(wildHalf*2+wildCell).toFixed(1);
/** The terrain grid is 64 cells wide, which is 128 m at this region's finer spacing. */
const cells=64,square=cells*wildCell,across=wildHalf*2/square;
export const pinkDay=new T.Color("#e9b3c4"),pinkEvening=new T.Color("#ef8f9d");

const groundFragment=`
  vec2 at=landPoint.xz;float away=length(vViewPosition);
  vec4 cover=texture2D(landCover,(at+${half}+${(wildCell/2).toFixed(1)})/${span});
  float broad=landNoise(at*.021),patchy=landNoise(at*.11+7.),fine=landNoise(at*.9),grit=landNoise(at*6.3);
  float trail=cover.r,mud=cover.g,sand=cover.b*(1.-cover.g),off=(cover.a*255.-128.)/14.;
  float nearby=1.-smoothstep(38.,85.,away);
  // Turf and leaf litter under the trees.
  float woods=smoothstep(.40,.62,landNoise(at*.0068+3.)*.65+broad*.35);
  vec3 meadow=mix(vec3(.082,.112,.034),vec3(.158,.160,.066),broad*.75+patchy*.35),litter=mix(vec3(.050,.058,.022),vec3(.105,.082,.042),patchy);
  vec3 ground=mix(meadow,litter,woods*.85);
  // Two wheel tracks, a worn crown between them and loose earth thrown outwards.
  float wander=.16*(landNoise(at*.33)-.5),side=abs(off+wander)-.90,ruts=exp(-side*side*13.)*trail,crown=exp(-off*off*7.)*trail;
  vec3 earth=mix(vec3(.165,.112,.068),vec3(.275,.200,.130),patchy*.6+fine*.35);
  ground=mix(ground,earth*(1.-.26*ruts),trail);
  ground=mix(ground,meadow,crown*(1.-mud)*(1.-sand)*smoothstep(.30,.62,patchy+.3*fine)*.7);
  // Beach: pale dry sand with wind ripples, dark where the waves have been.
  float damp=1.-smoothstep(.20,1.05,landPoint.y+.22*patchy),ripple=.5+.5*sin(dot(at,vec2(.62,.78))*5.2+3.*landNoise(at*.45));
  vec3 beach=mix(vec3(.60,.485,.325)*(.88+.16*fine+.05*ripple),vec3(.265,.200,.128),damp);
  ground=mix(ground,beach*(1.-.16*ruts*(1.-damp)),sand);
  // Banks of the lakes and the river: pebbles and dark wet soil at the water's edge.
  float shore=landWet<8.?1.-smoothstep(.12,1.0,landWet+.3*(patchy-.5)):0.;
  ground=mix(ground,mix(vec3(.085,.070,.050),vec3(.30,.275,.225)*(.7+.5*grit),smoothstep(-.1,.45,landWet)),shore*(1.-sand)*.9);
  // Mud: churned ridges that stay matt, and hollows that fill with water.
  float churn=landNoise(at*1.55+wander*6.)*.55+landNoise(at*4.7)*.30+grit*.15;
  float hollow=mud*clamp(ruts*.70+(1.-churn)*.66+.30*(broad-.45),0.,1.);
  float pool=smoothstep(.44,.53,hollow)*smoothstep(.35,.75,mud);
  ground=mix(ground,mix(vec3(.052,.034,.021),vec3(.152,.100,.060),churn),mud);
  ground=mix(ground,vec3(.030,.022,.015),pool);
  // Steep faces show rock.
  float rock=smoothstep(.80,.62,landUp+patchy*.12-.04)*(1.-trail)*(1.-sand*.8);
  ground=mix(ground,mix(vec3(.165,.150,.128),vec3(.30,.28,.24),landNoise(vec2(at.x+at.y,landPoint.y*1.7)*.23)),rock);
  vec2 sx=dFdx(at),sy=dFdy(at);
  if(away<420.){
    vec3 grain=vec3(1.);float bare=max(max(trail,mud),sand);
    if(bare<.99)grain=mix(landGrain(landLawn,at*.42,sx*.42,sy*.42),landGrain(landForest,at*.29,sx*.29,sy*.29),woods);
    // Only the light and dark of the scan is used on bare earth, so it keeps its own colour.
    if(bare>.01)grain=mix(grain,mix(vec3(1.),vec3(dot(landGrain(landForest,at*.21,sx*.21,sy*.21),vec3(.35,.5,.15))),trail*(1.-sand)*(1.-mud*.6)*.8),bare);
    if(rock>.01)grain=mix(grain,landGrain(landRock,at*.13,sx*.13,sy*.13),rock);
    ground*=mix(vec3(1.),clamp(pow(grain,vec3(1.35)),vec3(.12),vec3(2.6)),(1.-pool)*(1.-smoothstep(50.,260.,away)*.8)*(1.-smoothstep(300.,420.,away)));
  }
  ground*=mix(1.,.82+.36*grit,nearby*(1.-pool)*.7);
  diffuseColor.rgb=ground;
  float relief=nearby*(trail*(-.075*ruts+.020*fine)+mud*(.085*churn-.10*ruts)*(1.-pool)+sand*(1.-damp)*.012*ripple+.012*grit*(1.-pool));
  vec2 gone=at-carSpot.xy;vec2 axis=vec2(sin(carSpot.z),cos(carSpot.z));
  vec2 body=abs(vec2(dot(gone,vec2(axis.y,-axis.x)),dot(gone,axis)+2.2))-vec2(.8,2.1);
  diffuseColor.rgb*=1.-.62*(1.-smoothstep(-.25,.65,length(max(body,0.))+min(max(body.x,body.y),0.)));`;

function build(gl:T.WebGLRenderer,scans:Scans<typeof natureScans[number]>){
  const world=new T.Group();world.name="Wild Coast";
  const shared={time:{value:0},sun:{value:new T.Vector3()},haze:{value:new T.Color()},light:{value:new T.Color()},shade:{value:new T.Color()},car:{value:new T.Vector4()},glow:{value:0},rose:{value:new T.Color()}};
  const trash:{dispose():void}[]=[],keep=<V extends {dispose():void}>(v:V)=>{trash.push(v);return v};
  const maps=wildTextures();keep(maps.height);keep(maps.covers);
  const land=keep(new T.MeshStandardMaterial({roughness:.95,metalness:0,envMapIntensity:1}));
  land.onBeforeCompile=(s:Shader)=>{
    Object.assign(s.uniforms,{landHeight:{value:maps.height},landCover:{value:maps.covers},carSpot:shared.car,landForest:{value:scans["forest-floor"]},landLawn:{value:scans.lawn},landRock:{value:scans.rock}});
    s.vertexShader=s.vertexShader.replace("#include <common>",`#include <common>
      attribute vec2 landChunk;uniform highp sampler2D landHeight;varying vec3 landPoint;varying float landUp,landWet;`)
      .replace("#include <beginnormal_vertex>",`ivec2 landCell=clamp(ivec2(landChunk.xy+position.xz+.5),ivec2(0),ivec2(${wildGrid-1}));vec4 land_=texelFetch(landHeight,landCell,0);
        vec3 objectNormal=normalize(vec3(land_.y,1.,land_.z));landUp=objectNormal.y;landWet=land_.w<-90.?9.:land_.x-land_.w;`)
      .replace("#include <begin_vertex>",`vec3 transformed=vec3(float(landCell.x)*${wildCell}.-${half},land_.x-position.y*7.,float(landCell.y)*${wildCell}.-${half});landPoint=transformed;`);
    s.fragmentShader=s.fragmentShader.replace("#include <common>",`#include <common>
      uniform sampler2D landCover,landForest,landLawn,landRock;uniform vec4 carSpot;varying vec3 landPoint;varying float landUp,landWet;${noiseGlsl}${grainGlsl}`)
      .replace("#include <color_fragment>",groundFragment)
      .replace("#include <roughnessmap_fragment>","float roughnessFactor=mix(mix(mix(.96,.50,mud*.8),.42,sand*damp),.045,pool);")
      // Only water in the ruts and wet sand mirror the sky. Dry ground would look dusty and grey.
      .replace("#include <lights_fragment_maps>",`#include <lights_fragment_maps>
        iblIrradiance*=.10;radiance*=max(pool,max(sand*damp*.30,mud*.16));`)
      .replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>
        {vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition),r1=cross(py,normal),r2=cross(normal,px);float det=dot(px,r1);
        vec3 grad=sign(det)*(dFdx(relief)*r1+dFdy(relief)*r2);normal=normalize(abs(det)*normal-grad);
        normal=normalize(mix(normal,(viewMatrix*vec4(0.,1.,0.,0.)).xyz,pool*.92));}`);
  };
  const height=wild().height,squares=Array.from({length:across*across},(_,k)=>{
    const i=k%across,j=floor(k/across);let low=1e9,high=-1e9;
    for(let b=0;b<=cells;b+=4)for(let a=0;a<=cells;a+=4){const h=height[(j*cells+b)*wildGrid+i*cells+a];low=min(low,h);high=max(high,h)}
    const x=(i+.5)*square-wildHalf,z=(j+.5)*square-wildHalf;return {i:i*cells,j:j*cells,x,z,sphere:new T.Sphere(new T.Vector3(x,(low+high)/2,z),hypot(square*.71,(high-low)/2+5))};
  });
  const lands=chunkLevels.map(stride=>{
    const grid=terrainGrid(stride),g=keep(new T.InstancedBufferGeometry());g.setAttribute("position",grid.position);g.setIndex(grid.index);
    const at=new T.InstancedBufferAttribute(new Float32Array(across*across*2),2);at.setUsage(T.DynamicDrawUsage);g.setAttribute("landChunk",at);g.instanceCount=0;
    const mesh=new T.Mesh(g,land);mesh.frustumCulled=false;mesh.receiveShadow=true;mesh.renderOrder=800;world.add(mesh);return {g,at};
  });

  /** Water that knows its depth, with surf on the open shore and a current in the river. */
  const water=(kind:"sea"|"lake"|"river")=>{
    const m=keep(new T.MeshStandardMaterial({color:"#0d3f52",roughness:kind==="sea"?.11:.07,metalness:.02,envMapIntensity:1.25,transparent:true,side:T.DoubleSide}));
    m.onBeforeCompile=(s:Shader)=>{
      Object.assign(s.uniforms,{seaTime:shared.time,landHeight:{value:maps.height},glow:shared.glow,rose:shared.rose,carSpot:shared.car});
      s.vertexShader=s.vertexShader.replace("#include <common>","#include <common>\nvarying vec3 seaPoint;").replace("#include <begin_vertex>","#include <begin_vertex>\nseaPoint=(modelMatrix*vec4(position,1.)).xyz;");
      s.fragmentShader=s.fragmentShader.replace("#include <common>",`#include <common>\nuniform float seaTime,glow;uniform vec3 rose;uniform vec4 carSpot;uniform highp sampler2D landHeight;varying vec3 seaPoint;${noiseGlsl}
        float bed(vec2 p){vec2 g=(p+${half})/${wildCell.toFixed(1)};if(min(g.x,g.y)<0.||max(g.x,g.y)>${(wildGrid-2).toFixed(1)})return -13.;ivec2 i=ivec2(g);vec2 f=g-vec2(i);
          return mix(mix(texelFetch(landHeight,i,0).x,texelFetch(landHeight,i+ivec2(1,0),0).x,f.x),mix(texelFetch(landHeight,i+ivec2(0,1),0).x,texelFetch(landHeight,i+ivec2(1,1),0).x,f.x),f.y);}`)
        .replace("#include <color_fragment>",`#include <color_fragment>
          float deep=max(0.,seaPoint.y-bed(seaPoint.xz)),clear_=exp(-deep*${kind==="sea"?".42":".70"});
          diffuseColor.rgb=mix(${kind==="sea"?"vec3(.008,.060,.082),vec3(.075,.255,.235)":kind==="lake"?"vec3(.012,.046,.050),vec3(.095,.150,.095)":"vec3(.030,.052,.042),vec3(.130,.125,.075)"},clear_);
          float lap=landNoise(seaPoint.xz*.55+vec2(seaTime*.12,0.)),foam=0.;
          ${kind==="sea"?`// Swells rise from deep water, break in the shallows and run up the sand.
          float phase=deep*2.3+1.5*landNoise(seaPoint.xz*.035)+seaTime*.62,crest=fract(phase/3.1416),shallow=(1.-smoothstep(.55,2.3,deep));
          foam=smoothstep(.70,.97,crest)*shallow*(.45+.55*landNoise(seaPoint.xz*1.9+seaTime*.4));
          foam=max(foam,(1.-smoothstep(.03,.34,deep+.13*sin(seaTime*.62+landNoise(seaPoint.xz*.09)*7.)))*smoothstep(.30,.60,landNoise(seaPoint.xz*3.1)));`:
          `foam=(1.-smoothstep(.03,.18,deep+.05*sin(seaTime*.8+lap*6.)))*smoothstep(.45,.75,landNoise(seaPoint.xz*2.6+seaTime*.25))*.6;`}
          ${kind==="river"?`foam=max(foam,(1.-smoothstep(.10,.30,deep))*smoothstep(.74,.92,landNoise(seaPoint.xz*vec2(1.3,2.1)+vec2(0.,seaTime*1.7)))*.40);`:""}
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.84,.84),clamp(foam,0.,1.)*.88);diffuseColor.a=smoothstep(.0,.14,deep)*mix(1.,${kind==="river"?".50":".58"},clear_)+foam*.5;`)
        .replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>
          float seaFar=1.-smoothstep(40.,900.,length(vViewPosition));vec2 drift=vec2(0.,${kind==="river"?"seaTime*1.6":"0."});
          vec2 w=vec2(landNoise((seaPoint.xz+drift)*.21+seaTime*.5)-landNoise((seaPoint.xz+drift)*.21+vec2(1.7,0.)+seaTime*.5),landNoise(seaPoint.zx*.17-seaTime*.45)-landNoise(seaPoint.zx*.17+vec2(1.9,0.)-seaTime*.45));
          w+=.55*vec2(landNoise((seaPoint.xz+drift)*1.3-seaTime*.9)-.5,landNoise(seaPoint.zx*1.2+seaTime*.8)-.5);
          // Rings spread from a car standing or driving in it.
          float reach=distance(seaPoint.xz,carSpot.xy);w+=normalize(seaPoint.xz-carSpot.xy+.001)*sin(reach*4.6-seaTime*9.)*exp(-reach*.42)*step(.02,deep)*1.4;
          normal=normalize(normal+(viewMatrix*vec4(w.x,0.,w.y,0.)).xyz*(.03+.15*seaFar)*${kind==="sea"?"1.0":kind==="lake"?".28":".62"});`)
        .replace("#include <opaque_fragment>",`{
          vec3 look_=normalize(vViewPosition);float shine_=.03+.97*pow(clamp(1.-dot(normal,look_),0.,1.),5.);
          // The glowing sky lies on the water in long pink streaks.
          outgoingLight+=rose*glow*shine_*.85;diffuseColor.a=max(diffuseColor.a,shine_*smoothstep(.0,.2,deep));
        }
        #include <opaque_fragment>`);
    };
    m.customProgramCacheKey=()=>"wild-water-"+kind;return m;
  };
  const sea=new T.Mesh(keep(new T.PlaneGeometry(15000,7000).rotateX(-Math.PI/2)),water("sea"));sea.position.set(0,0,-3500-430);sea.renderOrder=850;world.add(sea);
  const still=water("lake"),ponds=wildLakes.map((l,i)=>{const m=new T.Mesh(keep(new T.PlaneGeometry(l.halfX*2.6,l.halfZ*2.6).rotateX(-Math.PI/2)),still);m.position.set(l.x,l.level,l.z);m.renderOrder=851+i;world.add(m);return m});
  const stream=new T.Mesh(keep(riverGeometry()),water("river"));stream.renderOrder=854;world.add(stream);

  const props=keep(new T.MeshStandardMaterial({vertexColors:true,roughness:.84,metalness:0,side:T.DoubleSide}));
  const solids=wildProps().map(g=>{keep(g);const m=new T.Mesh(g,props);m.castShadow=m.receiveShadow=true;world.add(m);return m});
  // Boulders carry scanned rock from three sides, so nothing stretches.
  const stone=keep(new T.MeshStandardMaterial({roughness:.92}));
  stone.onBeforeCompile=(s:Shader)=>{s.uniforms.landRock={value:scans.rock};
    s.vertexShader=s.vertexShader.replace("#include <common>","#include <common>\nvarying vec3 stoneAt,stoneOut;").replace("#include <project_vertex>","stoneAt=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;stoneOut=normalize(mat3(instanceMatrix)*normal);\n#include <project_vertex>");
    s.fragmentShader=s.fragmentShader.replace("#include <common>","#include <common>\nvarying vec3 stoneAt,stoneOut;uniform sampler2D landRock;"+noiseGlsl).replace("#include <color_fragment>",`{vec3 n_=pow(abs(normalize(stoneOut)),vec3(3.));n_/=n_.x+n_.y+n_.z;
      vec3 c=texture2D(landRock,stoneAt.zy*.42).rgb*n_.x+texture2D(landRock,stoneAt.xz*.42).rgb*n_.y+texture2D(landRock,stoneAt.xy*.42).rgb*n_.z;
      diffuseColor.rgb=c*1.25;float moss=smoothstep(.55,.85,normalize(stoneOut).y+.35*(landNoise(stoneAt.xz*2.3)-.5));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.075,.095,.030)*(.7+.7*landNoise(stoneAt.xz*7.)),moss*.62);}`)};
  const list=boulderList(),frame=new T.Matrix4(),turn=new T.Quaternion(),up=new T.Vector3(0,1,0);
  boulderShapes().forEach((g,k)=>{keep(g);const mine=list.filter((_,i)=>i%3===k),mesh=keep(new T.InstancedMesh(g,stone,mine.length));
    mine.forEach((r,i)=>mesh.setMatrixAt(i,frame.compose(new T.Vector3(r.x,r.y+r.r*.55,r.z),turn.setFromAxisAngle(up,r.turn),new T.Vector3(r.r,r.r*r.tall*1.25,r.r))));mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false;world.add(mesh)});

  const hills=keep(new T.ShaderMaterial({uniforms:{sun:shared.sun,haze:shared.haze,light:shared.light,shade:shared.shade},
    vertexShader:"varying vec3 vN,vP;void main(){vN=normal;vP=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}",
    fragmentShader:`varying vec3 vN,vP;uniform vec3 sun,haze,light,shade;${noiseGlsl}
      void main(){float n=landNoise(vP.xz*.03)*.6+landNoise(vP.xz*.11)*.4;vec3 c=mix(vec3(.050,.085,.030),vec3(.115,.150,.055),n);c=mix(c,vec3(.20,.19,.175),smoothstep(300.,620.,vP.y+n*90.));
        float air=1.-exp(-distance(cameraPosition,vP)*.00030);gl_FragColor=vec4(mix(c*(shade+light*max(0.,dot(normalize(vN),sun))),haze,air),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`}));
  const far=new T.Mesh(keep(wildBackdrop()),hills);far.frustumCulled=false;far.renderOrder=860;world.add(far);

  const scenery=wildScenery(),woods=createWoods(gl,scans.foliage),palms=createWoods(gl,scans.foliage,{palm:true});trash.push(woods,palms);
  woods.plant("woods",scenery.woods);palms.plant("palms",scenery.palms);world.add(woods.group,palms.group);
  const grass=keep(createGrass(scans.grass,shared.time,shared.car,(x,z,tone,out)=>{
    const f=wildFeel(x,z);out.y=wildGround(x,z)-.05;if(f.water>.02||f.mud>.15||f.trail>.35)return;
    if(f.sand>.45){if(f.sand<.98&&tone>.62||z-wildCoast(x)>58&&tone>.86){out.tall=.5+tone*.5;out.tone=.7+tone*.25}return}
    out.tall=(.30+.75*fbm(x/14,z/14,2)*(.45+.9*tone))*(1-f.trail);
  }));world.add(grass.mesh);

  const frustum=new T.Frustum(),matrix=new T.Matrix4();
  return {
    world,shared,woods,palms,
    update(camera:T.Camera,s:Drive,c:Controls,now:number){
      const {x,z}=s,eye=camera.position;
      camera.updateMatrixWorld();matrix.multiplyMatrices((camera as T.PerspectiveCamera).projectionMatrix,camera.matrixWorldInverse);frustum.setFromProjectionMatrix(matrix);
      const count=[0,0,0,0];
      for(const q of squares){
        const d=max(0,hypot(q.x-eye.x,q.z-eye.z)-square*.7);if(d>70&&!frustum.intersectsSphere(q.sphere))continue;
        const level=d<(c.quality==="low"?30:95)?0:d<290?1:d<700?2:3;lands[level].at.setXY(count[level]++,q.i,q.j);
      }
      lands.forEach((l,k)=>{l.g.instanceCount=count[k];l.at.clearUpdateRanges();l.at.addUpdateRange(0,count[k]*2);l.at.needsUpdate=count[k]>0});
      for(const m of solids){const b=m.geometry.boundingSphere!;m.visible=hypot(b.center.x-eye.x,b.center.z-eye.z)-b.radius<700}
      ponds.forEach((m,i)=>{m.visible=lakeEdge(wildLakes[i],eye.x,eye.z)<7});
      const a=woods.update(x,z,c.quality,now),b=palms.update(x,z,c.quality,now);
      grass.mesh.visible=c.quality!=="low";if(grass.mesh.visible)grass.update(x,z);
      return a||b;
    },
    dispose(){for(const t of trash)t.dispose()},
  };
}

export function Wilds({sim,controls,onScenery}:{sim:{current:Drive};controls:{current:Controls};onScenery:()=>void}){
  const gl=useThree(state=>state.gl),scans=useScans(natureScans),scene=useMemo(()=>build(gl,scans),[gl,scans]);
  useEffect(()=>()=>{skyGlow.value=0;scene.dispose()},[scene]);
  const look=useRef(""),clearFog=useRef(new T.Color()),rosy=useRef(new T.Color());
  useFrame(({clock,camera,scene:root},dt)=>{
    const c=controls.current,s=sim.current;if(s.map!=="wilds")return;
    const {shared}=scene,now=clock.elapsedTime;shared.time.value=now;
    shared.car.value.set(s.previousX+(s.x-s.previousX)*s.alpha,s.previousZ+(s.z-s.previousZ)*s.alpha,s.previousYaw+(s.yaw-s.previousYaw)*s.alpha,0);
    if(look.current!==c.time+c.weather){
      look.current=c.time+c.weather;const air=atmosphere("wilds",c.time,c.weather);
      shared.sun.value.set(...skyDirection(c.time)).normalize();scene.woods.sun.value.copy(shared.sun.value);scene.palms.sun.value.copy(shared.sun.value);
      clearFog.current.set(air.fog);rosy.current.copy(c.time==="evening"?pinkEvening:pinkDay);
      shared.light.value.set(air.sun).multiplyScalar(air.sunLevel*.32);shared.shade.value.set(air.sky).multiplyScalar(air.ambient*.34);
      shared.rose.value.copy(c.time==="evening"?new T.Color(1.15,.34,.42):new T.Color(.52,.20,.28));
    }
    // Close to the sea the whole sky warms to pink, and fades back inland.
    const strength=c.time==="night"||c.weather!=="clear"?0:c.time==="evening"?1:.72;
    skyGlow.value=T.MathUtils.damp(skyGlow.value,beachGlow(camera.position.x,camera.position.z)*strength,1.1,min(dt,.1));shared.glow.value=skyGlow.value;
    shared.haze.value.copy(clearFog.current).lerp(rosy.current,skyGlow.value*.85);if(root.fog)(root.fog as T.Fog).color.copy(shared.haze.value);
    if(scene.update(camera,s,c,now))onScenery();
  });
  return <primitive object={scene.world} dispose={null}/>;
}
