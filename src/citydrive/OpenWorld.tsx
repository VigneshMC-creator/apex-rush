import {createRegions} from "./Regions";
import {createBeams,createSigns} from "./NightSigns";
import {createSignalPosts} from "./SignalPosts";
import {lightness} from "./BootGuard";
import {noiseUniform} from "./SharedNoise";
import {createSkyLife} from "./SkyLife";
import {createUseful} from "./UsefulObjects";
import {createHouse} from "./SkyviewHouse";
import {homeLawn} from "./HomeHill";
import {cityWalls,facadeMaterial,facadeParts} from "./Facades";
import {tinyScenery} from "./RearView";
import {coastLife} from "./CoastLife";
import {useEffect,useMemo,useRef} from "react";
import {useFrame,useThree} from "@react-three/fiber";
import * as T from "three";
import type {Controls} from "./DriveScene";
import type {Drive} from "./physics";
import {atmosphere} from "./Atmosphere";
import {skyDirection} from "./SkyDirection";
import {createForest} from "./Forest";
import {createGrass} from "./Grass";
import {createMeadow} from "./Meadow";
import {seaGrid,waveGlsl} from "./Ocean";
import {skylineGeometry,towerMaterial} from "./Skyline";
import {createVoyagers} from "./Voyagers";
import {createPeople,createPetals,gardenGeometry,pondGeometry} from "./Garden";
import {grainGlsl} from "./NaturalGround";
import {natureScans,townScans,useScans,type Scan,type Scans} from "./Scans";
import {grovePictures,nearTrees,shadowReach} from "./Woods";
import {createRoadReflection,roadFinish,roadVehicle} from "./WetRoad";
import {useSurfaceMaps} from "./SurfaceMaps";
import {berlinShops,houseGeometry,lampPools,noiseGlsl,shopMaterial,shopSigns,townGeometry,weathered} from "./Townscape";
import {backdropGeometry,chunk,chunkLevels,roadRibbons,roadsideGeometry,signGeometry,handOver,joinSquares,splitDetail,terrainGrid,terrainTextures,tunnelGeometry,wireGeometry} from "./OpenWorldBuild";
import {openBuildings,openTunnelBlend,smoothstep,nearPad,blockAt,cityMask,fbm,fieldMask,lake,lakeShore,nearestRoad,terrainAt,trodden,terrainHeights,treesIn,openPoles,desertMask,snowMask,treeTile,worldCell,worldGrid,worldHalf} from "./OpenWorldMap";

import {inWild} from "./WildMap";
import {deckLamps,lightRibbon,stationSigns,structureGeometry,yardRibbons} from "./Structures";
import {balloonGeometry,landmarkGeometry,roadSignGeometry,rotorGeometry,turbines} from "./Landmarks";

type Shader=Parameters<T.Material["onBeforeCompile"]>[0];
/** Distant trees are detailed pictures, so few full models are ever needed. */
const reach={low:{near:24,far:460,grass:0},medium:{near:40,far:820,grass:1},high:{near:47,far:920,grass:1}} as const;
const scanNames=[...natureScans,...townScans,"roof","roof-normal","concrete","concrete-normal"] as const;
const {abs,floor,hypot,max,min}=Math;
const hash2=(x:number,z:number)=>{const v=Math.sin(x*12.9898+z*78.233)*43758.5453;return v-floor(v)};

const laneGlsl=`
  float laneLine(float at,float half_){float w=fwidth(vLane.x)+.0001;float d=abs(vLane.x-at);return clamp((half_-d)/w+.5,0.,1.)*min(1.,half_*2.6/w);}
  float laneDash(float len,float gap){float p=len+gap,m=mod(vLane.y,p),w=fwidth(vLane.y)+.0001;return mix(clamp(m/w,0.,1.)*clamp((len-m)/w,0.,1.),len/p,smoothstep(p*.3,p*.9,w));}`;
const laneFragment=`
  float laneKind=floor(vLane.w+.02),laneMark=smoothstep(.05,.85,fract(vLane.w+.02));
  float laneSide=abs(vLane.x),laneHalf=vLane.z;
  {
    // Rolled tyre paths polish the aggregate, and old repairs change its tone.
    float path=exp(-pow((abs(laneSide-laneHalf*.48)-.78)*2.6,2.));
    diffuseColor.rgb*=1.-path*.10;
    // Oil drips along the middle of each lane, and sand gathers at the edge.
    diffuseColor.rgb*=1.-.13*exp(-pow((laneSide-laneHalf*.48)*2.1,2.))*laneMark;
    float dust=smoothstep(laneHalf-.95,laneHalf-.05,laneSide)*(1.-smoothstep(laneHalf,laneHalf+.02,laneSide));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.20,.175,.135),dust*.42*roadNoise(vLane.xy*vec2(3.,.7)));
    // Squares cut out and filled again: darker, smoother and sealed with tar.
    if(length(vViewPosition)<90.&&laneKind<4.5){
      vec2 plot=vec2(vLane.x/2.9+.5,vLane.y/13.),id=floor(plot),in_=fract(plot);float pick=roadRandom(id+floor(laneHalf*7.));
      if(pick>.90&&laneSide<laneHalf-.5){
        vec2 lo=vec2(.06,.12+.3*fract(pick*37.)),hi=vec2(.94,.55+.4*fract(pick*91.)),rim=min(in_-lo,hi-in_)*vec2(2.9,13.);float d=min(rim.x,rim.y),aa_=fwidth(vLane.x)+fwidth(vLane.y)+.004;
        diffuseColor.rgb*=mix(1.,.70+.1*fract(pick*13.),smoothstep(0.,aa_,d));
        diffuseColor.rgb*=1.-.55*(1.-smoothstep(.018,.03+aa_,abs(d)))*min(1.,.06/aa_);
      }
    }
    vec3 white=vec3(.66,.66,.63),amber=vec3(.72,.33,.035);float w=0.,a=0.;
    float edge=laneLine(sign(vLane.x)*(laneHalf-(laneKind>1.5&&laneKind<2.5?1.15:.42)),.075);
    if(laneKind<.5)w=edge;
    else if(laneKind<1.5){w=edge;a=laneLine(0.,.075);}
    else if(laneKind<2.5){w=max(edge,laneLine(sign(vLane.x)*laneHalf*.45,.075)*laneDash(8.,12.));a=max(laneLine(.17,.07),laneLine(-.17,.07));}
    else if(laneKind<3.5){w=max(edge,laneLine(sign(vLane.x)*laneHalf*.5,.07)*laneDash(5.,5.));a=max(laneLine(.15,.065),laneLine(-.15,.065));}
    else w=max(edge*.0,laneLine(0.,.07)*laneDash(5.,5.));
    float worn=.80+.2*sin(vLane.y*.83+sin(vLane.x*9.)*2.);
    diffuseColor.rgb=mix(diffuseColor.rgb,white,w*laneMark*worn*.94);
    diffuseColor.rgb=mix(diffuseColor.rgb,amber,a*laneMark*worn*.94);
    // Concrete gutter, then the grass verge.
    // Zebra crossings where a city street meets a junction.
    if(laneKind>2.5){
      float near_=fract(vLane.w+.02),band=smoothstep(.030,.036,near_)*(1.-smoothstep(.42,.45,near_)),aa_=fwidth(vLane.x)+.001,bar=abs(fract(vLane.x/.92)-.5)*.92;
      diffuseColor.rgb=mix(diffuseColor.rgb,white,band*(1.-smoothstep(.225,.235+aa_,bar))*step(laneSide,laneHalf-.35)*worn*.92);
    }
    float gutter=smoothstep(laneHalf-.02,laneHalf+.02,laneSide)*laneMark;
    float joint=.9+.1*smoothstep(.0,.05,abs(fract(vLane.y/2.)-.5)*2.);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.215,.212,.2)*joint,gutter);
    float turf=smoothstep(laneHalf+.46,laneHalf+.62,laneSide);
    if(turf>0.){
      // The same scanned lawn as the terrain, so the verge has blades and soil.
      vec3 blades=mix(texture2D(laneLawn,vLane.xy*.42).rgb,texture2D(laneLawn,vLane.xy*.11+.37).rgb,.4)/max(textureLod(laneLawn,vLane.xy,11.).rgb,vec3(.004));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.113,.130,.047)*clamp(blades,vec3(.12),vec3(2.6)),turf);
    }
    // Snow packed between the wheel tracks up north, and sand blown in from the dunes.
    float cold_=snowAt(roadPoint.xz),dry_=desertAt(roadPoint.xz);
    if(max(cold_,dry_)>.01){
      float tracks=exp(-pow((abs(laneSide-laneHalf*.48)-.78)*2.1,2.)),rim_=smoothstep(laneHalf-2.2,laneHalf+.1,laneSide),blown=roadNoise(roadPoint.xz*.31)*.6+roadNoise(roadPoint.xz*1.9)*.4;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.68,.74,.83)*(.92+.1*blown),cold_*max(turf,smoothstep(.36,.66,blown+.62*rim_-.34*tracks)*.88));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.50,.275,.14),dry_*max(turf,smoothstep(.56,.97,blown+.38*rim_-.27*tracks)*(.10+.55*rim_)));
    }
  }`;

const terrainVertex=`
  ivec2 landCell=clamp(ivec2(landChunk.xy+position.xz+.5),ivec2(0),ivec2(${worldGrid-1}));
  float land0=texelFetch(landHeight,landCell,0).x,mark_=floor((land0+5000.)*1e-4);
  vec4 land=vec4(land0-mark_*1e4,(landY(landCell-ivec2(1,0))-landY(landCell+ivec2(1,0)))*.125,(landY(landCell-ivec2(0,1))-landY(landCell+ivec2(0,1)))*.125,mark_);`;
/** Heights carry the road mark in steps of ten thousand, which keeps the big world in one small texture. */
const landYGlsl=`float landY(ivec2 c){float v=texelFetch(landHeight,clamp(c,ivec2(0),ivec2(${worldGrid-1})),0).x;return v-1e4*floor((v+5000.)*1e-4);}`;
/** The same regions as in the map data, close enough for colour. */
const biomeGlsl=`
  float snowAt(vec2 p){return smoothstep(2080.,2420.,-p.y+90.*(landNoise(p/260.+2.)-.5))*(1.-smoothstep(2050.,2500.,p.x));}
  float desertAt(vec2 p){return smoothstep(2120.,2560.,p.x+160.*(landNoise(p/300.+7.)-.5))*(1.-smoothstep(60.,430.,p.y));}`;
const terrainFragment=`
  if(landMouth>.004)discard;
  vec2 at=landPoint.xz;
  float distanceTo=length(vViewPosition);
  vec4 cover=texture2D(landCover,at/${(worldHalf*2).toFixed(1)}+.5);
  float broad=landNoise(at*.021),patchy=landNoise(at*.11+7.),fine=landNoise(at*.9);
  float slopeUp=landUp;
  vec3 meadow=mix(vec3(.066,.084,.030),vec3(.142,.134,.064),broad*.75+patchy*.35);
  vec3 floorTone=mix(vec3(.045,.062,.02),vec3(.095,.082,.04),patchy);
  vec3 ground=mix(meadow,floorTone,cover.r*.86);
  // Rice plots: long rectangles in several stages of growth, split by banks.
  if(cover.g>.02){
    vec2 plot=vec2(at.x*.985+at.y*.17,at.y*.985-at.x*.17)/vec2(54.,23.),id=floor(plot),f=fract(plot);
    float stage=fract(sin(dot(id,vec2(41.3,289.1)))*43758.5);
    vec3 crop=stage<.52?vec3(.16,.27,.045):stage<.8?vec3(.33,.31,.085):stage<.92?vec3(.17,.115,.065):vec3(.115,.19,.045);
    float rows=.86+.14*sin(plot.y*23.*4.2)*(1.-smoothstep(25.,110.,distanceTo));
    vec2 rim=min(f,1.-f)*vec2(54.,23.);float bank=1.-smoothstep(.55,1.1,min(rim.x,rim.y));
    ground=mix(ground,mix(crop*rows*(.86+.28*patchy),vec3(.13,.16,.05),bank),cover.g*smoothstep(.93,.985,slopeUp));
  }
  ground=mix(ground,vec3(.27,.265,.25)*(.9+.2*fine),smoothstep(.72,.97,cover.b));
  float rock=(1.-smoothstep(.62,.80,slopeUp+patchy*.12-.04))*.85;
  ground=mix(ground,mix(vec3(.17,.155,.13),vec3(.30,.28,.24),landNoise(vec2(landFace>0.?at.y:at.x,landPoint.y*1.7)*.23))*(.85+.4*patchy),rock);
  float snow_=snowAt(at),desert_=desertAt(at);
  if(desert_>.003){
    // Eroded sandstone: vary the beds in world space, with shorter
    // fractures crossing them. Fade the smaller ripples with distance.
    float ripple=sin(dot(at,vec2(.44,.90))*3.6+5.*patchy+9.*broad);
    float strata=landPoint.y*.23+1.7*broad+.73*patchy+.17*fine;
    float beds=landNoise(vec2(strata,at.x*.015+at.y*.022));
    float faults=landNoise(vec2(at.x*.28+at.y*.19,landPoint.y*.071)+broad*3.);
    vec3 dune=mix(vec3(.46,.235,.115),vec3(.60,.355,.185),broad*.6+patchy*.4);
    dune*=.98+.06*ripple*(1.-smoothstep(18.,82.,distanceTo))+.06*(fine-.5);
    vec3 cliff=mix(vec3(.255,.104,.058),vec3(.56,.302,.158),smoothstep(.12,.86,beds));
    cliff*=.80+.34*faults+.11*fine;
    ground=mix(ground,mix(dune,cliff,1.-smoothstep(.69,.92,landUp+.09*(patchy-.5))),desert_);
  }
  if(snow_>.003){
    float held=smoothstep(.56,.78,landUp+.16*(patchy-.5));
    ground=mix(ground,vec3(.70,.76,.85)*(.90+.12*fine)*(1.-.16*cover.r*patchy),snow_*held);
  }
  ground=mix(ground,vec3(.50,.43,.29)*(.92+.14*fine),(1.-smoothstep(3.6,5.2,landPoint.y+patchy))*(1.-cover.b));
  // Pebbles and wet sand along the lake.
  float lakeside=1.-smoothstep(1.12,1.32,length((at-vec2(${lake.x.toFixed(1)},${lake.z.toFixed(1)}))/vec2(${lake.halfX.toFixed(1)},${lake.halfZ.toFixed(1)})));
  if(lakeside>0.){float bank=landPoint.y-${lake.level.toFixed(2)}+patchy*.35;ground=mix(ground,mix(vec3(.10,.085,.06),vec3(.36,.32,.25)*(.8+.35*fine),smoothstep(-.05,.35,bank)),lakeside*(1.-smoothstep(.55,1.15,bank)));}
  float close=1.-smoothstep(12.,70.,distanceTo);
  // Slopes are taken outside the branches, where they are always defined.
  vec2 stepX=dFdx(at),stepY=dFdy(at),wall=mix(at,vec2(landFace>0.?at.y:at.x,landPoint.y),step(landUp,.86)),wallX=dFdx(wall),wallY=dFdy(wall);
  if(distanceTo<420.){
    float woods=smoothstep(.25,.7,cover.r),stone=max(rock,smoothstep(.72,.97,cover.b)*.5);
    vec3 grain=vec3(0.);
    if(woods<.99)grain+=(1.-woods)*landGrain(landLawn,at*.42,stepX*.42,stepY*.42);
    if(woods>.01)grain+=woods*landGrain(landForest,at*.29,stepX*.29,stepY*.29);
    if(stone>.01)grain=mix(grain,landGrain(landRock,wall*.13,wallX*.13,wallY*.13),stone);
    float sand_=(1.-smoothstep(3.6,5.2,landPoint.y+patchy))*(1.-cover.b);grain=mix(grain,vec3(dot(grain,vec3(.333))),sand_*.85);
      ground*=mix(vec3(1.),clamp(pow(grain,vec3(mix(1.4,.55,sand_))),vec3(.10),vec3(2.8)),(1.-smoothstep(50.,260.,distanceTo)*.8)*(1.-smoothstep(300.,420.,distanceTo))*(1.-.86*max(snow_,desert_*(1.-stone))));
  }
  if(close>0.)ground*=mix(1.,.80+.4*landNoise(at*3.7),close*.5);
  diffuseColor.rgb=ground;
  // Soft contact shade keeps the car planted away from the asphalt.
  vec2 off=at-carSpot.xy;vec2 axis=vec2(sin(carSpot.z),cos(carSpot.z));
  vec2 body=abs(vec2(dot(off,vec2(axis.y,-axis.x)),dot(off,axis)+2.2))-vec2(.8,2.1);
  diffuseColor.rgb*=1.-.68*(1.-smoothstep(-.25,.65,length(max(body,0.))+min(max(body.x,body.y),0.)));`;
function build(gl:T.WebGLRenderer,scans:Scans<typeof scanNames[number]>){
  const scan=(name:typeof scanNames[number])=>scans[name];
  const world=new T.Group();world.name="Kaido open world";
  const shared={time:{value:0},hide:{value:72},sun:{value:new T.Vector3()},haze:{value:new T.Color()},light:{value:new T.Color()},shade:{value:new T.Color()},car:{value:new T.Vector4()}};
  const trash:{dispose():void}[]=[];
  const keep=<V extends {dispose():void}>(v:V)=>{trash.push(v);return v};

  // Terrain: four shared grids, instanced per 256 m square and lifted on the GPU.
  const maps=terrainTextures();keep(maps.height);keep(maps.covers);
  const land=keep(new T.MeshLambertMaterial());
  land.onBeforeCompile=(s:Shader)=>{
    Object.assign(s.uniforms,{landHeight:{value:maps.height},landCover:{value:maps.covers},carSpot:shared.car,landForest:{value:scan("forest-floor")},landLawn:{value:scan("lawn")},landRock:{value:scan("rock")}});
    s.vertexShader=s.vertexShader.replace("#include <common>",`#include <common>
      attribute vec2 landChunk;uniform highp sampler2D landHeight;varying vec3 landPoint;varying float landUp,landMouth,landFace;${landYGlsl}`)
      .replace("#include <beginnormal_vertex>",terrainVertex+"\nvec3 objectNormal=normalize(vec3(land.y,1.,land.z));landUp=objectNormal.y;landMouth=step(1.5,land.w);landFace=abs(land.y)-abs(land.z);")
      .replace("#include <begin_vertex>",`vec3 transformed=vec3(float(landCell.x)*${worldCell}.-${worldHalf}.,land.x-position.y*9.,float(landCell.y)*${worldCell}.-${worldHalf}.);landPoint=transformed;`);
    s.fragmentShader=s.fragmentShader.replace("#include <common>",`#include <common>
      uniform sampler2D landCover,landForest,landLawn,landRock;uniform vec4 carSpot;varying vec3 landPoint;varying float landUp,landMouth,landFace;${noiseGlsl}${grainGlsl}${biomeGlsl}`)
      .replace("#include <color_fragment>",terrainFragment);
  };
  const across=worldHalf*2/chunk,total=across*across;
  const squares=Array.from({length:total},(_,k)=>{
    const i=k%across,j=floor(k/across),cells=chunk/worldCell;let low=1e9,high=-1e9;
    for(let b=0;b<=cells;b+=2)for(let a=0;a<=cells;a+=2){const h=terrainHeights[(j*cells+b)*worldGrid+i*cells+a];low=min(low,h);high=max(high,h)}
    const x=(i+.5)*chunk-worldHalf,z=(j+.5)*chunk-worldHalf;
    return {i:i*cells,j:j*cells,x,z,sphere:new T.Sphere(new T.Vector3(x,(low+high)/2,z),hypot(chunk*.71,(high-low)/2+4))};
  });
  const lands=chunkLevels.map(stride=>{
    const grid=terrainGrid(stride),g=keep(new T.InstancedBufferGeometry());
    g.setAttribute("position",grid.position);g.setIndex(grid.index);
    const at=new T.InstancedBufferAttribute(new Float32Array(total*2),2);at.setUsage(T.DynamicDrawUsage);
    g.setAttribute("landChunk",at);g.instanceCount=0;
    const mesh=new T.Mesh(g,land);mesh.frustumCulled=false;mesh.receiveShadow=true;
    // Trees, roads and walls hide most of the ground, so it is shaded after them.
    mesh.renderOrder=800;world.add(mesh);return {g,at};
  });

  // Asphalt.
  const road={wet:{value:0},rain:{value:0},rear:roadVehicle(),mirror:createRoadReflection(),material:keep(new T.MeshStandardMaterial({color:0x5b5e62,roughness:.86}))};
  trash.push(road.mirror);
  const finish=roadFinish(shared.time,road.wet,road.mirror,road.rear,road.rain);
  road.material.onBeforeCompile=(s:Shader)=>{
    finish(s);s.uniforms.laneLawn={value:scan("lawn")};s.uniforms.townNight=night;
    s.vertexShader=s.vertexShader.replace("#include <common>","#include <common>\nattribute vec4 lane;attribute float lampLit;varying vec4 vLane;varying float vLamp;")
      .replace("#include <begin_vertex>","#include <begin_vertex>\nvLane=lane;vLamp=lampLit;transformed.y+=smoothstep(170.,900.,distance(cameraPosition.xz,position.xz))*1.9;");
    s.fragmentShader=s.fragmentShader.replace("#include <common>","#include <common>\nvarying vec4 vLane;varying float vLamp;uniform sampler2D laneLawn;uniform float townNight;"+laneGlsl+lampPools+noiseGlsl+biomeGlsl)
      .replace("#include <emissivemap_fragment>",`#include <emissivemap_fragment>
        if(townNight>.01)totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.80,.56)*townNight*vLamp*2.1;
        if(townNight>.01&&laneKind>2.5)totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.74,.46)*townNight*townLight(roadPoint.xz)*1.6;`)
      .replace("#include <roughnessmap_fragment>",laneFragment+"\n#include <roughnessmap_fragment>");
  };
  const pavingSquares:T.Mesh[]=[];
  for(const g of joinSquares([...roadRibbons().map(lightRibbon),...yardRibbons()],560)){keep(g);const m=new T.Mesh(handOver(g),road.material);m.receiveShadow=true;world.add(m);pavingSquares.push(m)}

  // Props share one material, split into 512 m cells for culling.
  const night={value:0},props=keep(weathered(new T.MeshStandardMaterial({vertexColors:true,roughness:.78,metalness:.02}),night,{concrete:scan("concrete"),relief:scan("concrete-normal")}));
  const solids:T.Mesh[]=[];
  // Plain solids wait until all of them are there, and are then joined by squares.
  const plain:T.BufferGeometry[]=[],isPlain=(g:T.BufferGeometry)=>!!g.index&&!g.attributes.uv&&(g.attributes.color as unknown as T.InterleavedBufferAttribute|undefined)?.isInterleavedBufferAttribute===true;
  const solid=(g:T.BufferGeometry,m:T.Material=props)=>{
    if(m===props&&isPlain(g)){plain.push(g);return new T.Mesh(g,m)}
    keep(g);if(!g.boundingSphere)g.computeBoundingSphere();const mesh=new T.Mesh(handOver(g),m);mesh.castShadow=mesh.receiveShadow=true;world.add(mesh);solids.push(mesh);return mesh};
  roadsideGeometry().forEach(g=>solid(g));
  const updateCoast=coastLife(world,keep,props,shared.time);
  const signs=signGeometry();solid(signs.posts);keep(signs.map);keep(signs.signs);
  const signMaterial=keep(new T.MeshStandardMaterial({map:signs.map,roughness:.45,emissiveMap:signs.map,emissive:"#ffffff",emissiveIntensity:.06}));
  world.add(new T.Mesh(signs.signs,signMaterial));
  landmarkGeometry().forEach(g=>solid(g));
  // Bridges, underpasses, filling stations and their lights.
  const built=structureGeometry(),glowing=keep(new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})),warning=keep(new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})),boards=stationSigns();
  built.solids.forEach(g=>solid(g));boards.posts.forEach(g=>solid(g));keep(boards.map);
  world.add(new T.Mesh(keep(built.glow),glowing),new T.Mesh(keep(built.warning),warning));
  const boardMaterial=keep(new T.MeshStandardMaterial({map:boards.map,roughness:.4,emissiveMap:boards.map,emissive:"#ffffff",emissiveIntensity:.25}));world.add(new T.Mesh(keep(boards.signs),boardMaterial));
  const rules=roadSignGeometry();keep(rules.map);keep(rules.signs);rules.posts.forEach(g=>solid(g));
  const ruleMaterial=keep(new T.MeshStandardMaterial({map:rules.map,roughness:.4,alphaTest:.5,emissiveMap:rules.map,emissive:"#ffffff",emissiveIntensity:.06}));world.add(new T.Mesh(rules.signs,ruleMaterial));
  // Wind turbines turn, and balloons drift over the valley.
  const mills=turbines(),rotors=keep(new T.InstancedMesh(keep(rotorGeometry()),keep(new T.MeshStandardMaterial({color:"#eef1f1",roughness:.45})),mills.length)),mill=new T.Object3D();rotors.frustumCulled=false;world.add(rotors);
  const flights=[[2700,900,95],[3050,1150,130],[2350,700,80],[3350,700,150],[2000,1000,115],[-300,1050,120],[-520,1250,95]],balloons=keep(new T.InstancedMesh(keep(balloonGeometry()),keep(new T.MeshStandardMaterial({vertexColors:true,roughness:.75,side:T.DoubleSide})),flights.length));balloons.frustumCulled=false;world.add(balloons);
  const drift=(now:number)=>{
    mills.forEach((m,i)=>{mill.position.set(m.x+Math.sin(m.yaw)*5.2,m.y,m.z+Math.cos(m.yaw)*5.2);mill.rotation.set(0,m.yaw,now*(.62+i%3*.07)+i,"YXZ");mill.scale.setScalar(1);mill.updateMatrix();rotors.setMatrixAt(i,mill.matrix)});rotors.instanceMatrix.needsUpdate=true;
    flights.forEach(([x,z,h],i)=>{mill.position.set(x+90*Math.sin(now*.011+i*1.7),h+9*Math.sin(now*.05+i),z+70*Math.cos(now*.009+i*2.3));mill.rotation.set(0,now*.02+i,0,"YXZ");mill.scale.setScalar(1.5);mill.updateMatrix();balloons.setMatrixAt(i,mill.matrix)});balloons.instanceMatrix.needsUpdate=true;
  };
  // Skyscrapers, the garden in mid town, people, petals, and all that sails or flies.
  const towers=skylineGeometry();solid(towers.glass,keep(towerMaterial(night)));towers.solids.forEach(g=>solid(g));gardenGeometry().forEach(g=>solid(g));
  const pool=keep(new T.MeshStandardMaterial({color:"#11302b",roughness:.05,metalness:.15,envMapIntensity:1.5}));
  pool.onBeforeCompile=(s:Shader)=>{s.uniforms.time=shared.time;s.vertexShader=s.vertexShader.replace("#include <common>","#include <common>\nvarying vec3 poolAt;").replace("#include <begin_vertex>","#include <begin_vertex>\npoolAt=position;");
    s.fragmentShader=s.fragmentShader.replace("#include <common>","#include <common>\nvarying vec3 poolAt;uniform float time;"+noiseGlsl).replace("#include <normal_fragment_maps>","normal=normalize(normal+(viewMatrix*vec4(landNoise(poolAt.xz*1.6+time*.35)-.5,0.,landNoise(poolAt.zx*1.5-time*.3)-.5,0.)).xyz*.07);")};
  const pondMesh=new T.Mesh(keep(pondGeometry()),pool);pondMesh.receiveShadow=true;world.add(pondMesh);
  const regions=createRegions(world,keep,props,night,shared.time);
  const skyLife=createSkyLife(world,keep,shared.time),useful=createUseful(world,keep,props,night,shared.time),house=createHouse(world,keep,scan("lawn"),night,shared.time);
  const signs_=keep(createSigns(night,shared.time)),beams=keep(createBeams(night,shared.time));world.add(signs_.mesh,beams.mesh);
  const lightTime={value:0},posts_=keep(createSignalPosts(lightTime,night));world.add(posts_.mesh);
  const people=createPeople(world,keep,shared.time),petals=createPetals(world,keep,shared.time),voyagers=createVoyagers(world,keep,shared.time,night);
  // The town: scanned walls, rooms behind shop glass and tiled roofs.
  const town=townGeometry(openBuildings,true),homes=houseGeometry();
  const lampPosts=[...openPoles.filter(p=>p.kind==="lamp"),...deckLamps],lampGlow=keep(new T.MeshBasicMaterial({color:"#f6f3e2"}));
  const heads=keep(new T.InstancedMesh(keep(new T.BoxGeometry(.8,.05,.32)),lampGlow,lampPosts.length)),head=new T.Matrix4();
  lampPosts.forEach((p,i)=>heads.setMatrixAt(i,head.makeRotationY(p.yaw).setPosition(p.x+Math.cos(p.yaw)*2.1,p.y+7.75,p.z-Math.sin(p.yaw)*2.1)));
  heads.computeBoundingSphere();world.add(heads);
  solid(cityWalls(),keep(facadeMaterial(night,shared.sun)));
  // Balconies, pipes and roofs are built a block at a time as someone comes near, and given up far behind.
  type Quarter={x:number;z:number;ids:number[];small?:T.InstancedMesh[];large?:T.Mesh[]};const quarters=new Map<string,Quarter>();
  openBuildings.forEach((b,i)=>{const x=floor(b.x/110),z=floor(b.z/110),k=x+","+z;let q=quarters.get(k);if(!q)quarters.set(k,q={x:(x+.5)*110,z:(z+.5)*110,ids:[]});q.ids.push(i)});
  const dressQuarters=(x:number,z:number,reach:number,all:boolean)=>{
    let next:Quarter|undefined,best=reach;
    for(const q of quarters.values()){
      const d=hypot(q.x-x,q.z-z);if(!q.small){if(d<best){best=d;next=q}continue}
      if(d>reach+420){for(const m of q.small){world.remove(m);m.dispose();m.geometry.dispose()}for(const m of q.large!){world.remove(m);m.geometry.dispose()}q.small=q.large=undefined}
    }
    if(!next)return false;
    const p=facadeParts(next.ids);next.small=p.near.meshes(props);next.large=joinSquares([...p.green,...p.always],1e6).map(g=>{const m=new T.Mesh(handOver(g),props);m.castShadow=m.receiveShadow=true;return m});for(const m of [...next.small,...next.large])world.add(m);
    if(all)while(dressQuarters(x,z,reach,false));return true;
  };
  solid(town.shops,keep(shopMaterial(keep(shopSigns()),night)));solid(town.roofs);
  solid(town.berlinShops,keep(shopMaterial(keep(shopSigns(berlinShops)),night)));
  const pane=keep(new T.MeshStandardMaterial({vertexColors:true,roughness:.07,metalness:.55,envMapIntensity:1.2}));
  for(const g of [...town.trim,...homes.solid])solid(g);for(const g of homes.glass)solid(g,pane).castShadow=false;
  solid(homes.tiles,keep(new T.MeshStandardMaterial({map:scan("roof"),normalMap:scan("roof-normal"),vertexColors:true,roughness:.7,normalScale:new T.Vector2(1.6,1.6)})));
  const wires=new T.LineSegments(keep(wireGeometry()),keep(new T.LineBasicMaterial({color:"#1c2124"})));world.add(wires);
  const bore=tunnelGeometry(),lining=keep(new T.MeshStandardMaterial({vertexColors:true,roughness:.7,side:T.DoubleSide,emissive:"#ffd9a0",emissiveIntensity:.05}));
  const shell=solid(bore.shell,lining);shell.castShadow=false;
  world.add(new T.Mesh(keep(bore.lamps),keep(new T.MeshBasicMaterial({color:"#ffe6b8",toneMapped:false}))));

  // Mountains and the bay.
  const hills=keep(new T.ShaderMaterial({uniforms:{sun:shared.sun,haze:shared.haze,light:shared.light,shade:shared.shade,...noiseUniform},
    vertexShader:`attribute float snow;varying vec3 vN,vP;varying float vSnow;
      void main(){vN=normal;vP=position;vSnow=snow;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 vN,vP;varying float vSnow;uniform vec3 sun,haze,light,shade;${noiseGlsl}
      void main(){
        float n=landNoise(vP.xz*.03)*.6+landNoise(vP.xz*.11)*.4;
        vec3 c=mix(vec3(.05,.085,.03),vec3(.11,.15,.05),n);
        if(vSnow>0.){c=mix(vec3(.10,.115,.13),vec3(.88,.92,.98),smoothstep(.25,.75,vSnow+(n-.5)*.35));}
        float lit=max(0.,dot(normalize(vN),sun));
        vec3 col=c*(shade+light*lit);
        float d=distance(cameraPosition,vP);
        float air=1.-exp(-d*(vSnow>0.?.000105:.00023));
        gl_FragColor=vec4(mix(col,haze,air),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`}));
  const backdrop=new T.Mesh(keep(backdropGeometry()),hills);backdrop.frustumCulled=false;backdrop.renderOrder=860;world.add(backdrop);
  /** Water that knows its depth: clear over the sand, dark in the middle, with a
   * line of foam at the edge and the far bank mirrored near the horizon. */
  const water=(level:number,wooded:number,calm:number,open=false)=>{
    const m=keep(new T.MeshStandardMaterial({color:"#0d3f52",roughness:wooded?.075:.13,metalness:.02,envMapIntensity:1.3,transparent:true}));
    m.onBeforeCompile=(s:Shader)=>{
      s.uniforms.seaTime=shared.time;s.uniforms.landHeight={value:maps.height};s.uniforms.bankTone=bankTone;
      s.vertexShader=s.vertexShader.replace("#include <common>",`#include <common>\nvarying vec3 seaPoint;uniform float seaTime;uniform highp sampler2D landHeight;${landYGlsl}${open?waveGlsl:""}`).replace("#include <begin_vertex>",`#include <begin_vertex>
        seaPoint=(modelMatrix*vec4(position,1.)).xyz;
        ${open?`{
          // Waves rise in deep water near the camera and die out on the beach.
          ivec2 cell_=clamp(ivec2((seaPoint.xz+${worldHalf.toFixed(1)})/${worldCell.toFixed(1)}),ivec2(0),ivec2(${worldGrid-1}));
          bool known_=max(abs(seaPoint.x),abs(seaPoint.z))<${worldHalf.toFixed(1)};
          float deep_=known_?-landY(cell_):30.,grow_=smoothstep(.25,4.5,deep_)*(1.-smoothstep(260.,900.,distance(cameraPosition.xz,seaPoint.xz)));
          vec3 move_;vec2 slope_;float crest_;seaSum(seaPoint.xz,seaTime,0.,move_,slope_,crest_);transformed+=move_*grow_;
        }`:""}`);
      s.fragmentShader=s.fragmentShader.replace("#include <common>",`#include <common>${open?waveGlsl:""}\nuniform float seaTime;uniform vec3 bankTone;uniform highp sampler2D landHeight;varying vec3 seaPoint;${noiseGlsl}${landYGlsl}
        float bed(vec2 p){vec2 g=(p+${worldHalf.toFixed(1)})/${worldCell.toFixed(1)};if(min(g.x,g.y)<0.||max(g.x,g.y)>${(worldGrid-2).toFixed(1)})return -30.;ivec2 i=ivec2(g);vec2 f=g-vec2(i);
          return mix(mix(landY(i),landY(i+ivec2(1,0)),f.x),mix(landY(i+ivec2(0,1)),landY(i+ivec2(1,1)),f.x),f.y);}`)
        .replace("#include <color_fragment>",`#include <color_fragment>
          ${open?"if(seaPoint.z<1520.)discard;":""}
          float deep=max(0.,${level.toFixed(2)}-bed(seaPoint.xz)),clear_=exp(-deep*.62);
          // Water swallows red first and blue last, so depth turns sand to turquoise and then to ink.
          diffuseColor.rgb=${open?"mix(vec3(.006,.046,.082),vec3(.34,.40,.33)*exp(-deep*vec3(.95,.20,.24)),exp(-deep*.27))":"mix(vec3(.010,.052,.066),vec3(.085,.205,.165),clear_)"};
          float lap=landNoise(seaPoint.xz*.55+vec2(seaTime*.12,0.)),edge_=deep+.10*sin(seaTime*.8+lap*6.);
          float foam=(1.-smoothstep(.05,.30,edge_))*smoothstep(.38,.72,landNoise(seaPoint.xz*2.6+seaTime*.25)+.25*lap);
          float swell=sin(dot(seaPoint.xz,vec2(.065,.27))-seaTime*1.6)+.48*sin(dot(seaPoint.xz,vec2(-.21,.40))-seaTime*2.2);
          float breaker=smoothstep(.94,1.32,swell)*(1.-smoothstep(1.2,5.5,deep))*smoothstep(.37,.7,lap);
          foam=max(foam,breaker*.85);
          ${open?`vec3 rise_;vec2 tilt_;float crest=0.;float grain_=max(length(dFdx(seaPoint.xz)),length(dFdy(seaPoint.xz)));
          seaSum(seaPoint.xz,seaTime,grain_,rise_,tilt_,crest);float alive=smoothstep(.25,4.5,deep),lace=landNoise(seaPoint.xz*.9+seaTime*.1)*.6+landNoise(seaPoint.xz*3.3-seaTime*.3)*.4;
          // Lines of surf follow the depth in to the shore, and the steepest crests break white.
          float surf=sin(deep*2.05+seaTime*.95+2.6*landNoise(seaPoint.xz*.045)),line=smoothstep(.62,.98,surf)*(1.-smoothstep(1.,4.6,deep))*smoothstep(.05,.35,deep);
          foam=max(foam,line*smoothstep(.30,.62,lace));
          foam=max(foam,smoothstep(.58,.92,crest+.34*(lace-.5))*alive*smoothstep(.42,.70,lace)*.62*(1.-smoothstep(300.,1100.,length(vViewPosition))));
          // Thin crests let the light through.
          diffuseColor.rgb+=vec3(.0,.050,.042)*max(0.,crest)*alive;`:""}
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.66,.65),foam*.75);diffuseColor.a=smoothstep(.0,.16,deep)*mix(1.,.62,clear_)+foam*.3;`)
        .replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>
          float seaFar=1.-smoothstep(40.,900.,length(vViewPosition));
          vec2 w=vec2(landNoise(seaPoint.xz*.21+seaTime*.5)-landNoise(seaPoint.xz*.21+vec2(1.7,0.)+seaTime*.5),landNoise(seaPoint.zx*.17-seaTime*.45)-landNoise(seaPoint.zx*.17+vec2(1.9,0.)-seaTime*.45));
          w+=.55*vec2(landNoise(seaPoint.xz*1.3-seaTime*.9)-.5,landNoise(seaPoint.zx*1.2+seaTime*.8)-.5);
          ${open?`vec2 chop=vec2(landNoise(seaPoint.xz*.055+seaTime*.16)-landNoise(seaPoint.xz*.055+vec2(2.3,0.)+seaTime*.16),landNoise(seaPoint.zx*.048-seaTime*.14)-landNoise(seaPoint.zx*.048+vec2(2.1,0.)-seaTime*.14));
          vec3 up_w=(viewMatrix*vec4(normalize(vec3(-tilt_.x*alive,1.,-tilt_.y*alive)),0.)).xyz;
          normal=normalize(up_w+(viewMatrix*vec4(w.x,0.,w.y,0.)).xyz*(.02+.13*seaFar)+(viewMatrix*vec4(chop.x,0.,chop.y,0.)).xyz*.075);`
          :`w+=vec2(.065,.27)*cos(dot(seaPoint.xz,vec2(.065,.27))-seaTime*1.6)*2.1+vec2(-.21,.40)*cos(dot(seaPoint.xz,vec2(-.21,.40))-seaTime*2.2)*.8;
          normal=normalize(normal+(viewMatrix*vec4(w.x,0.,w.y,0.)).xyz*(.03+.15*seaFar)*${calm.toFixed(2)});`}`)
        .replace("#include <opaque_fragment>",`{
          vec3 look_=normalize(vViewPosition),up_=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz),back_=reflect(-look_,normal);
          float rise=dot(back_,up_),shine_=.03+.97*pow(clamp(1.-dot(normal,look_),0.,1.),5.);
          float trees_=(1.-smoothstep(.07,.17,rise+.05*(landNoise(seaPoint.xz*vec2(.35,.06))-.5)))*${wooded.toFixed(2)};
          outgoingLight=mix(outgoingLight,bankTone,trees_*shine_*.85);diffuseColor.a=max(diffuseColor.a,shine_*smoothstep(.0,.2,deep));
        }
        #include <opaque_fragment>`)
        // The horizon keeps some blue in it instead of melting into the haze.
        .replace("#include <fog_fragment>",`vec3 crisp_=gl_FragColor.rgb;\n#include <fog_fragment>\ngl_FragColor.rgb=mix(gl_FragColor.rgb,crisp_,${wooded?".0":".34"});`);
    };
    m.customProgramCacheKey=()=>"water"+level+wooded+calm+open;return m;
  };
  const bankTone={value:new T.Color(.03,.045,.02)};
  const bay=new T.Mesh(keep(seaGrid()),water(0,0,1,true));bay.frustumCulled=false;bay.renderOrder=850;world.add(bay);
  const calmSea=water(0,0,1);
  // The western sea lies on three sides of the wild coast, which draws its own bay.
  const west=([[10000,7976,-7096,-5012],[10000,526,-7096,1287],[8000,1454,-8096,297]] as const).map(([w,d,x,z])=>{const m=new T.Mesh(keep(new T.PlaneGeometry(w,d).rotateX(-Math.PI/2)),calmSea);m.position.set(x,0,z);m.renderOrder=850;world.add(m);return m});
  const pond=new T.Mesh(keep(new T.PlaneGeometry(lake.halfX*2.5,lake.halfZ*2.5).rotateX(-Math.PI/2)),water(lake.level,1,.24));pond.position.set(lake.x,lake.level,lake.z);pond.renderOrder=851;world.add(pond);
  /** The hills hide the sea from everywhere but the coast and the high passes. */
  const seaInSight=(camera:T.Camera)=>camera.position.z>1040||camera.position.y>terrainAt(camera.position.x,camera.position.z)+25||camera.position.y>95;

  // Trees: full models near the car, photographed impostors beyond.
  const forest=keep(createForest(gl,scans.foliage.image as HTMLImageElement,shared.hide,shared.sun,{time:shared.time,north:true})),near=keep(nearTrees(forest,world));
  const groves=new Map<number,T.Mesh|null>();
  function grove(i:number,j:number){
    const list=[];for(let b=0;b<4;b++)for(let a=0;a<4;a++)list.push(...treesIn((i*256-worldHalf)/treeTile+a,(j*256-worldHalf)/treeTile+b));
    if(!list.length)return null;
    const mesh=grovePictures(forest,near.card,list);world.add(mesh);return mesh;
  }

  const grass=keep(createGrass(scans.grass,shared.time,shared.car,(x,z,tone,out)=>{
    const hit=nearestRoad(x,z),edge=hit?.edge??40,block=blockAt(x,z);
    if(edge<=1.15||edge<34&&nearPad(x,z,2)||block||trodden(x,z)||homeLawn(x,z)||cityMask(x,z)>=.8||inWild(x,z)||snowMask(x,z)>.35||desertMask(x,z)>.3)return;
    // Scattered taller tufts stand between the blades of the meadow.
    if(hash2(x,z)>.27)return;
    if(fieldMask(x,z)>.5&&edge>7){out.tall=.5+.2*tone;out.tone=.15+tone*.3}
    else out.tall=.72*(.34+.8*fbm(x/14,z/14,2)*(.45+.9*tone))*(edge<1.9?.62:1);
    const y=terrainAt(x,z);if(y<4.2||lakeShore(x,z)<1.07)out.tall=0;
    // On the shoulder the road skirt sits above the terrain.
    out.y=edge<2.6&&hit?max(y-.05,hit.y-.5):y-.05;
  },new T.Color(.74,.70,.60),.30));world.add(grass.mesh);
  const meadow=keep(createMeadow(shared.time,shared.car,(x,z,tone,out)=>{
    const hit=nearestRoad(x,z),edge=hit?.edge??40;
    if(hit&&hit.road.deck[hit.index]&&edge<1.5&&hit.y-terrainAt(x,z)<4||edge<=.62&&!(hit&&hit.road.deck[hit.index])||edge<34&&nearPad(x,z,2)||blockAt(x,z)||trodden(x,z)||inWild(x,z)||cityMask(x,z)>.97&&edge<4||snowMask(x,z)>.35||desertMask(x,z)>.3)return;
    const y=terrainAt(x,z);if(y<4.2||lakeShore(x,z)<1.07)return;
    const field=fieldMask(x,z)>.5&&edge>7,patch=fbm(x/17+5,z/17,2),town=cityMask(x,z);
    // Kept short beside the kerb and in town, knee high further out.
    if(homeLawn(x,z)){out.tall=.13+.05*tone;out.tone=.42+.3*tone;out.bloom=0;out.y=y;return}
    out.tall=field?.55+.2*tone:(.20+.62*patch*(.5+.8*tone))*(edge<1.7?.55:1)*(1-.45*town);
    out.tone=field?.2+.3*tone:Math.min(1,.20+.75*fbm(x/46-3,z/46+8,2)+(tone-.5)*.5);
    out.bloom=smoothstep(fbm(x/23+40,z/23-7,2),.50,.66)*(field?.1:.42)*(edge<1.5?.3:1);
    out.y=edge<2.6&&hit&&!hit.road.deck[hit.index]?max(y-.03,hit.y-.02-.34*smoothstep(edge,.5,1.7)):y-.03;
  }));world.add(meadow.mesh);

  const frustum=new T.Frustum(),matrix=new T.Matrix4();
  let nearX=1e9,nearZ=1e9,nearR=0,first=true;
  const detail:T.Mesh[]=[],parts=splitDetail(plain);
  // The lightest version does without leaves, slats and kerb stones: fifty megabytes of them.
  if(lightness()>1)for(const g of parts.small.splice(0))g.dispose();
  for(const g of parts.small){keep(g);const mesh=new T.Mesh(handOver(g),props);mesh.receiveShadow=true;mesh.name="Fine scenery";world.add(mesh);detail.push(mesh)}
  for(const g of joinSquares(parts.big)){keep(g);const mesh=new T.Mesh(handOver(g),props);mesh.castShadow=mesh.receiveShadow=true;world.add(mesh);solids.push(mesh)}
  return {
    world,road,shared,night,fine:[grass.mesh,meadow.mesh,...world.children.filter(o=>o.name==="Petals"||o.name==="People")] as T.Object3D[],bankTone,glowing,warning,boardMaterial,drift,ruleMaterial,lampGlow,lining,signMaterial,lands,
    /** Returns true when shadow casters moved. */
    update(camera:T.Camera,s:Drive,c:Controls){
      const range=reach[c.quality],x=s.x,z=s.z;updateCoast(x,z,shared.time.value);bay.visible=seaInSight(camera);bay.position.set(camera.position.x,0,camera.position.z);
      lightTime.value=s.trafficTime;posts_.update(x,z);const daylight=c.time==="night"?.16:c.time==="evening"?.72:1;voyagers.update(camera,bay.visible,c.time!=="night");people.update(x,z);regions.update(camera,shared.time.value);useful.update(camera,s,c.car,c.onFuelMessage);house.update(camera,s.x,s.z);skyLife.update(camera,c.time==="night",c.weather==="rain"||c.weather==="rain-4k",c.time==="evening");beams.update(camera,shared.time.value,c.weather==="clear"?0:1,c.strain??0);petals.update(camera,x,z,openTunnelBlend(x,z)>.2,daylight);for(const m of west)m.visible=camera.position.x<-1300||camera.position.y>150;pond.visible=hypot(camera.position.x-lake.x,camera.position.z-lake.z)<1500;
      // Rails and posts are thinner than a pixel long before this distance.
      // A road is a hair's breadth long before this distance.
      // Small parts from close by only, and a little less far when the chip is short of time.
      const fineTo=c.quality==="high"?(c.strain??0)>0?230:330:c.quality==="medium"?(c.strain??0)>1?125:190:90;for(const m of detail){const b=m.geometry.boundingSphere!,d=hypot(b.center.x-camera.position.x,b.center.z-camera.position.z)-b.radius;m.visible=d<fineTo;m.castShadow=d<30}
      const roadTo=c.quality==="high"?2300:1500;for(const m of pavingSquares){const b=m.geometry.boundingSphere!;m.visible=hypot(b.center.x-camera.position.x,b.center.z-camera.position.z)-b.radius<roadTo}
      // At most one block per frame once the drive is under way.
      dressQuarters(camera.position.x,camera.position.z,c.quality==="high"?400:c.quality==="medium"?300:180,first);
      const seenTo=c.quality==="high"?92:c.quality==="medium"?66:36;
      for(const q of quarters.values())if(q.small){for(const m of q.small){const b=m.boundingSphere!;m.visible=hypot(b.center.x-camera.position.x,b.center.z-camera.position.z)-b.radius<seenTo}}
      for(const m of solids)if(m.material===props){const b=m.geometry.boundingSphere;if(b&&b.radius<450)m.visible=hypot(b.center.x-camera.position.x,b.center.z-camera.position.z)-b.radius<520}
      camera.updateMatrixWorld();matrix.multiplyMatrices((camera as T.PerspectiveCamera).projectionMatrix,camera.matrixWorldInverse);frustum.setFromProjectionMatrix(matrix);
      const cabin=c.mode==="cockpit"||c.mode==="wide"?420:150,count=[0,0,0,0];
      for(const q of squares){
        const d=max(0,hypot(q.x-camera.position.x,q.z-camera.position.z)-chunk*.7);
        if(d>cabin&&!frustum.intersectsSphere(q.sphere))continue;
        const level=d<(c.quality==="low"?40:110)?0:d<420?1:d<1100?2:3;
        lands[level].at.setXY(count[level]++,q.i,q.j);
      }
      lands.forEach((l,k)=>{l.g.instanceCount=count[k];l.at.clearUpdateRanges();l.at.addUpdateRange(0,count[k]*2);l.at.needsUpdate=count[k]>0});
      // Plant at most one new grove per frame after the first.
      const ci=floor((x+worldHalf)/256),cj=floor((z+worldHalf)/256),r=Math.ceil(range.far/256);let planted=0;
      for(let ring=0;ring<=r;ring++)for(let j=cj-ring;j<=cj+ring;j++)for(let i=ci-ring;i<=ci+ring;i++){
        if(max(abs(i-ci),abs(j-cj))!==ring||i<0||j<0||i>=across||j>=across)continue;
        const key=j*across+i,d=hypot((i+.5)*256-worldHalf-x,(j+.5)*256-worldHalf-z);
        let mesh=groves.get(key);
        if(mesh===undefined){if(d>range.far+180||!first&&planted)continue;planted++;mesh=grove(i,j);groves.set(key,mesh)}
        if(mesh)mesh.visible=d<range.far+180;
      }
      for(const [key,mesh] of groves){
        const i=key%across,j=floor(key/across);
        if(max(abs(i-ci),abs(j-cj))<=r+1)continue;
        if(mesh){world.remove(mesh);mesh.geometry.dispose()}groves.delete(key);
      }
      shared.hide.value=range.near;
      let moved=false;
      // At speed, new trees join a little further apart, or shadows would be redrawn all the time.
      if(hypot(x-nearX,z-nearZ)>7+s.speed*.085||nearR!==range.near){
        nearX=x;nearZ=z;nearR=range.near;moved=true;
        near.refresh(x,z,range.near,visit=>{
          for(let b=floor((z-shadowReach)/treeTile);b<=floor((z+shadowReach)/treeTile);b++)for(let a=floor((x-shadowReach)/treeTile);a<=floor((x+shadowReach)/treeTile);a++)treesIn(a,b).forEach(visit);
        });
      }
      grass.mesh.visible=range.grass>0;if(grass.mesh.visible)grass.update(x,z);
      meadow.mesh.visible=c.quality!=="low"&&s.rideHeight-terrainAt(x,z)<9;if(meadow.mesh.visible)meadow.update(x,z);
      first=false;return moved;
    },
    dispose(){for(const m of groves.values())m?.geometry.dispose();for(const t of trash)t.dispose()},
  };
}

export function OpenWorld({sim,controls,onScenery}:{sim:{current:Drive};controls:{current:Controls};onScenery:()=>void}){
  const gl=useThree(state=>state.gl);
  const scans=useScans(scanNames);
  const scene=useMemo(()=>build(gl,scans),[gl,scans]),clean=useRef<{near:number;far:number;clear:boolean}|null>(null);
  const maps=useSurfaceMaps("road",1,1);
  useEffect(()=>()=>scene.dispose(),[scene]);
  useEffect(()=>{
    if(!maps)return;
    const m=scene.road.material;m.map=maps.color;m.normalMap=maps.normal;m.normalScale.set(.95,.95);m.color.setRGB(4.35,4.95,5.25);m.needsUpdate=true;
  },[scene,maps]);
  const look=useRef("");
  useEffect(()=>{tinyScenery.parts=scene.fine;return ()=>{tinyScenery.parts=[]}},[scene]);
  useFrame(({clock,camera,scene:root})=>{
    const c=controls.current,s=sim.current;if(s.map!=="kaido")return;
    const {shared,road}=scene;shared.time.value=clock.elapsedTime;
    scene.drift(clock.elapsedTime);road.rear.update(s,c);road.rain.value=s.wetness;
    // A dry road still mirrors by as much as the driver has chosen, less below a roof.
    const gloss=Math.max(s.wetness,(c.roadShine??0)*.86*(1-.5*(c.sheltered??0)));road.wet.value=gloss;
    const yaw=s.previousYaw+(s.yaw-s.previousYaw)*s.alpha;
    shared.car.value.set(road.rear.value.x,road.rear.value.y,yaw,0);
    if(c.quality!=="low"&&(c.priority==="picture"||(c.renderFps??60)>(c.quality==="high"?30:42)&&((c.strain??0)<2||c.time==="night")))road.mirror.update(gl,root,camera,s,clock.elapsedTime,gloss,scene.fine);else road.mirror.enabled.value=0;
    // The air up high is clear, so the city, the coast and the far ranges all come into view.
    const fog=root.fog as T.Fog|null,air_=clean.current;if(fog?.isFog&&air_){const up=air_.clear?smoothstep(camera.position.y,150,360):0;fog.near=air_.near+1300*up;fog.far=air_.far*(1+1.9*up)}
    if(look.current!==c.time+c.weather){
      look.current=c.time+c.weather;
      const air=atmosphere("kaido",c.time,c.weather);
      shared.sun.value.set(...skyDirection(c.time)).normalize();
      clean.current={near:air.near,far:air.far,clear:c.weather==="clear"};
      shared.haze.value.set(air.fog);shared.light.value.set(air.sun).multiplyScalar(air.sunLevel*.32);shared.shade.value.set(air.sky).multiplyScalar(air.ambient*.34);
      scene.bankTone.value.set(c.time==="night"?"#05080a":c.time==="evening"?"#241a12":"#26301a");
      scene.night.value=c.time==="night"?1.15:c.time==="evening"?.42:0;
      scene.glowing.color.setScalar(c.time==="night"?3.2:c.time==="evening"?1.8:.9);scene.boardMaterial.emissiveIntensity=c.time==="night"?.9:c.time==="evening"?.5:.16;
      scene.lampGlow.color.setRGB(1,.80,.55).multiplyScalar(c.time==="night"?7:c.time==="evening"?3:.55);
      scene.lining.emissiveIntensity=c.time==="night"?.12:.05;scene.signMaterial.emissiveIntensity=scene.ruleMaterial.emissiveIntensity=c.time==="night"?.5:.06;
    }
    // Warning lamps on tall things blink slowly.
    scene.warning.color.setScalar((clock.elapsedTime%1.8<.9?1:.12)*(c.time==="day"?1.1:3.4));
    if(scene.update(camera,s,c))onScenery();
  });
  return <primitive object={scene.world} dispose={null}/>;
}
