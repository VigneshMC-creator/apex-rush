import * as T from "three";
import {smoothNormals} from "./PanelSmoothing.ts";

export function automotivePaint(source: T.MeshStandardMaterial) {
  return new T.MeshPhysicalMaterial({
    name: source.name,
    color: source.color,
    map: source.map,
    normalMap: source.normalMap,
    normalScale: source.normalScale,
    aoMap: source.aoMap,
    aoMapIntensity: source.aoMapIntensity,
    roughnessMap: source.roughnessMap,
    metalnessMap: source.metalnessMap,
    vertexColors: source.vertexColors,
    side: source.side,
    // Wet-looking lacquer over a metallic base: the coat mirrors the sky sharply
    // while the base below keeps the broad, soft sheen that shows the shape.
    roughness: 0.24,
    metalness: source.vertexColors ? 0.34 : 0.56,
    clearcoat: 1,
    clearcoatRoughness: 0.030,
    envMapIntensity: 2.12,
  });
}

const tone={h:0,s:0,l:0};
/** Whites and pale solids are painted without metal in them, or they turn silver.
 * Rich and dark colours keep the metallic base that gives them depth. */
export function setPaint(material:T.MeshStandardMaterial,color:string,metal:number){
  material.color.set(color);material.color.getHSL(tone);
  const pale=T.MathUtils.smoothstep(tone.l,.55,.78)*(1-T.MathUtils.smoothstep(tone.s,.25,.6));
  // Yellow, orange and bright red are solid pigment under the lacquer. With metal
  // in them they would turn to gold and copper.
  const warm=(tone.h<.19||tone.h>.95)?T.MathUtils.smoothstep(tone.s,.55,.85)*T.MathUtils.smoothstep(tone.l,.26,.40):0;
  const solid=Math.max(pale,warm);
  material.metalness=metal*(1-solid*.95);material.roughness=T.MathUtils.lerp(.205,.36,solid);
}

// Metallic flakes far finer than a grain of sand. They only show with the camera
// right against the panel, so the body always reads as smooth, clear lacquer.
export function paintDetail(material: T.MeshStandardMaterial, unitsPerMeter = 1) {
  const compile = material.onBeforeCompile;
  const cacheKey = material.customProgramCacheKey();
  material.customProgramCacheKey = () => cacheKey + "/metallic-flake/" + unitsPerMeter;
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    shader.uniforms.paintFlakeScale = { value: 1400 / unitsPerMeter };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 paintPoint;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\npaintPoint = position;");
    shader.fragmentShader = shader.fragmentShader
      // The baked shade of a model may hold the dots it was worked out with. Read softly, only the shade is left.
      .replace("#include <aomap_fragment>", T.ShaderChunk.aomap_fragment.replace("texture2D( aoMap, vAoMapUv )", "texture( aoMap, vAoMapUv, 3.6 )"))
      .replace("#include <common>", "#include <common>\nvarying vec3 paintPoint;\nuniform float paintFlakeScale;")
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        {
          vec3 flakePoint = paintPoint * paintFlakeScale;
          // Only metal glints, and only while a flake is larger than a pixel. Solid lacquer is perfectly even.
          float detail = (1. - smoothstep(.18, .55, length(fwidth(flakePoint)))) * smoothstep(.10, .45, metalness);
          float flake = fract(sin(dot(floor(flakePoint), vec3(12.9898,78.233,39.425))) * 43758.5453);
          diffuseColor.rgb *= 1. + (flake - .5) * .022 * detail;
        }`)
      // Under the lacquer lie metal flakes, each tilted its own way: coarse ones that
      // glint in the sun and fine ones that only soften the sheen. Solid colours have none.
      .replace("#include <clearcoat_normal_fragment_maps>", `#include <clearcoat_normal_fragment_maps>
        {
          vec3 coarse = paintPoint * paintFlakeScale * .30;
          float seen = (1. - smoothstep(.16, .50, length(fwidth(coarse)))) * smoothstep(.10, .45, metalnessFactor);
          vec3 cell = floor(coarse);
          vec3 tilt = fract(sin(vec3(dot(cell, vec3(127.1,311.7,74.7)), dot(cell, vec3(269.5,183.3,246.1)), dot(cell, vec3(113.5,271.9,124.6)))) * 43758.5453) - .5;
          normal = normalize(normal + tilt * .30 * seen);
        }`)
      .replace("#include <lights_physical_fragment>", `#include <lights_physical_fragment>
        {
          // The colour coat deepens as the view grazes it, as light travels further through it.
          float graze = pow(1. - clamp(dot(normalize(nonPerturbedNormal), normalize(vViewPosition)), 0., 1.), 2.4);
          material.diffuseColor *= 1. - .16 * graze;
          material.specularColor = mix(material.specularColor, material.specularColor * (.62 + .6 * material.specularColor), graze * .55);
        }`);
  };
}

export function exteriorGlass(source: T.MeshStandardMaterial) {
  const glass = source.clone();
  glass.color.set("#202a32");
  glass.map = source.transparent ? null : source.map;
  glass.transparent = false;
  glass.opacity = 1;
  glass.alphaTest = 0;
  glass.alphaMap = null;
  glass.depthWrite = true;
  glass.roughness = 0.03;
  glass.metalness = 0.12;
  glass.side = T.DoubleSide;
  glass.envMapIntensity = 1.5;
  return glass;
}

// Porsche's main glazing combines windscreen and rear glass in one mesh.
// Embed the heater traces into the rear portion of that very surface.
export function rearWindowHeater(glass: T.MeshStandardMaterial) {
  glass.customProgramCacheKey = () => "porsche-rear-window-heater";
  glass.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 windowPoint;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nwindowPoint = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 windowPoint;")
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        float rearGlass = (1. - smoothstep(-304., -291., windowPoint.x))
          * (1. - smoothstep(62., 70., abs(windowPoint.y)));
        float heater = windowPoint.z / 2.1;
        float trace = abs(fract(heater) - .5);
        float width = max(fwidth(heater), .01);
        float line = (1. - smoothstep(.026, .026 + width, trace)) * min(1., .065 / width) * rearGlass;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * .6 + vec3(.025,.017,.012), line * .52);
        roughnessFactor = mix(roughnessFactor, .20, line * .35);`);
  };
}

/** Moulded lettering, ribs and wear blocks for a tyre's sidewall, drawn once at
 * 4096 pixels around half the wheel: about a quarter of a millimetre each. */
let sidewall:T.CanvasTexture|undefined;
function sidewallMap(){
  if(sidewall)return sidewall;
  const canvas=document.createElement("canvas");canvas.width=4096;canvas.height=384;const x=canvas.getContext("2d")!;
  x.fillStyle="#808080";x.fillRect(0,0,4096,384);
  // Fine radial knurling near the bead and shoulder, and three raised rings.
  for(let i=0;i<1024;i++){x.fillStyle=i%2?"#8c8c8c":"#747474";x.fillRect(i*4,8,4,34);x.fillRect(i*4,334,4,38)}
  for(const [y,h,v] of [[48,5,"#b8b8b8"],[56,3,"#505050"],[318,6,"#bdbdbd"],[327,3,"#4c4c4c"]] as const){x.fillStyle=v;x.fillRect(0,y,4096,h)}
  x.textBaseline="middle";
  const text=(words:string,at:number,y:number,font:string,face="#d6d6d6")=>{x.font=font;x.fillStyle="#3c3c3c";x.fillText(words,at+3,y+3);x.fillStyle=face;x.fillText(words,at,y)};
  text("APEX",180,190,"italic 900 205px Arial Black,Arial,sans-serif");text("SPORT RS",880,192,"italic 800 120px Arial,sans-serif");
  text("315/30 ZR22 (107Y) XL",1640,150,"700 70px Arial,sans-serif","#bcbcbc");text("TUBELESS   RADIAL   OUTSIDE",1640,232,"600 42px Arial,sans-serif","#a8a8a8");
  text("APEX",2640,190,"italic 900 205px Arial Black,Arial,sans-serif");text("TREADWEAR 180  TRACTION AA  TEMPERATURE A",3330,150,"600 30px Arial,sans-serif","#a4a4a4");text("DOT  4B9X  2126   MAX LOAD 975 kg   340 kPa",3330,210,"600 28px Arial,sans-serif","#a4a4a4");
  sidewall=new T.CanvasTexture(canvas);sidewall.wrapS=T.RepeatWrapping;sidewall.anisotropy=16;sidewall.colorSpace=T.NoColorSpace;return sidewall;
}
export function rubberDetail(
  source: T.MeshStandardMaterial,
  mesh: T.Mesh,
  spin: T.Object3D,
  radius: number,
  axis: "x" | "z" = "x",
) {
  const rubber = source.clone();
  const tireSpace = spin.matrixWorld.clone().invert().multiply(mesh.matrixWorld);
  const ring = axis === "x" ? "tirePoint.zy" : "tirePoint.xy";
  rubber.customProgramCacheKey = () => "rubber-tread-" + axis;
  rubber.onBeforeCompile = (shader) => {
    shader.uniforms.tireSpace = { value: tireSpace };
    shader.uniforms.tireRadius = { value: radius };
    shader.uniforms.tireWall = { value: sidewallMap() };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform mat4 tireSpace;\nvarying vec3 tirePoint;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\ntirePoint = (tireSpace * vec4(position, 1.0)).xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float tireRadius;\nuniform sampler2D tireWall;\nvarying vec3 tirePoint;")
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
        vec2 crossSection = ${ring} / tireRadius;
        float radial = length(crossSection);
        float angle = atan(crossSection.y, crossSection.x + 0.000001);
        float across = abs(tirePoint.${axis}) / tireRadius;
        float shoulder = smoothstep(0.76, 0.84, radial);
        float treadMask = smoothstep(0.92, 0.98, radial);
        float block = sin(angle * 33.0 + across * 25.0 + 0.7 * sin(across * 33.0));
        float fade = 1.0 - smoothstep(0.22, 0.66, length(fwidth(crossSection)) * 16.0);
        float grooves = max(
          smoothstep(0.59, 0.89, block),
          1.0 - smoothstep(0.02, 0.045, abs(across - 0.17))
        ) * fade * treadMask;
        // Read the moulding along the wheel. The seam's jump in angle is taken out
        // of the footprint, or one blurred line would run across the tyre.
        vec2 wallAt = vec2(angle * 0.31830989 * (tirePoint.${axis} > 0. ? -1. : 1.), 1. - clamp((radial - 0.775) / 0.185, 0., 1.));
        vec2 wallX = dFdx(wallAt), wallY = dFdy(wallAt);
        wallX.x -= floor(wallX.x + .5); wallY.x -= floor(wallY.x + .5);
        float moulded = textureGrad(tireWall, wallAt, wallX, wallY).r - .5;
        vec3 sidewall = vec3(0.0165 + 0.030 * max(moulded, -.3));
        vec3 tread = vec3(0.027 - 0.015 * grooves);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(sidewall, tread, treadMask), shoulder);
        roughnessFactor = mix(roughnessFactor, 0.78 + 0.16 * grooves, shoulder);`,
      )
      .replace(
        "#include <metalnessmap_fragment>",
        "#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - shoulder;",
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
        vec3 surfX = dFdx(-vViewPosition);
        vec3 surfY = dFdy(-vViewPosition);
        vec3 slopeX = cross(surfY, normal);
        vec3 slopeY = cross(normal, surfX);
        float det = dot(surfX, slopeX);
        vec3 grooveSlope = slopeX * dFdx(grooves) + slopeY * dFdy(grooves);
        float wallMask = shoulder * (1. - treadMask);
        grooveSlope -= (slopeX * dFdx(moulded) + slopeY * dFdy(moulded)) * wallMask * 1.6;
        normal = normalize(normal - 0.00055 * grooveSlope / max(abs(det), 0.000001));`,
      );
  };
  return rubber;
}

export function scratchFinish(){
  const damage={value:new T.Vector4()},dirt={value:0},carSpace={value:new T.Matrix4()},rain={value:new T.Vector3()};let last=0;
  return {
    apply(material:T.MeshStandardMaterial){
      const compile=material.onBeforeCompile,cacheKey=material.customProgramCacheKey();
      material.customProgramCacheKey=()=>cacheKey+"/surface-scratches-rain";
      material.onBeforeCompile=(shader,renderer)=>{
        compile.call(material,shader,renderer);
        shader.uniforms.scratchDamage=damage;shader.uniforms.carDirt=dirt;shader.uniforms.carRain=rain;shader.uniforms.scratchCarSpace=carSpace;
        shader.vertexShader=shader.vertexShader
          .replace("#include <common>","#include <common>\nuniform mat4 scratchCarSpace; varying vec3 scratchPoint;")
          .replace("#include <project_vertex>","scratchPoint=(scratchCarSpace*modelMatrix*vec4(transformed,1.)).xyz;\n#include <project_vertex>");
        shader.fragmentShader=shader.fragmentShader
          .replace("#include <clearcoat_normal_fragment_maps>",`#include <clearcoat_normal_fragment_maps>
            // Rain on the lacquer: beads that stand still, and runs that the wind drives back. They bend what the paint mirrors.
            if(carRain.x>.01){
              float foot_=max(length(dFdx(scratchPoint)),length(dFdy(scratchPoint))),close_=(1.-smoothstep(.007,.021,foot_))*carRain.x;
              if(close_>.01){
                mat3 toCar_=mat3(scratchCarSpace);vec3 n_=toCar_*inverseTransformDirection(normal,viewMatrix),a_=abs(n_),tilt_=vec3(0.);vec2 q_=a_.y>.62?scratchPoint.xz:a_.x>a_.z?scratchPoint.yz:scratchPoint.xy;
                vec3 still_=rainBead(q_,vec2(.036),.60*carRain.x),run_=rainBead(vec2(q_.x,q_.y-carRain.y*(.35+.65*scratchHash(vec2(floor(q_.x/.055),7.)))),vec2(.055,.12),.46*carRain.x);
                vec2 g_=still_.z>run_.z?still_.xy:run_.xy;float bead_=max(still_.z,run_.z);
                tilt_=a_.y>.62?vec3(g_.x,0.,g_.y):a_.x>a_.z?vec3(0.,g_.x,g_.y):vec3(g_.x,g_.y,0.);
                vec3 lean_=mat3(viewMatrix)*(tilt_*toCar_)*close_*.62;
                normal=normalize(normal+lean_*.55);
                #ifdef USE_CLEARCOAT
                  clearcoatNormal=normalize(clearcoatNormal+lean_);
                #endif
                diffuseColor.rgb*=1.-close_*(.10+.24*smoothstep(0.,.25,bead_)*(1.-smoothstep(.25,.8,bead_)));
              }
            }`)
          .replace("#include <common>","#include <common>\nuniform vec3 carRain; uniform mat4 scratchCarSpace; uniform vec4 scratchDamage; uniform float carDirt; varying vec3 scratchPoint; float dirtCover=0.;\nfloat scratchHash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}\nvec3 rainBead(vec2 q,vec2 cell,float many){vec2 id=floor(q/cell),f=fract(q/cell)-.5;float a=scratchHash(id+3.1),b=scratchHash(id+17.7),c=scratchHash(id+41.3),r=.15+.27*a*a;if(scratchHash(id+63.9)>many)return vec3(0.);vec2 d=(f-(vec2(b,c)-.5)*(.96-2.*r))/r;float h=1.-dot(d,d);return h>0.?vec3(d*(.35+.65*(1.-h)),h):vec3(0.);}\nfloat scratchNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(scratchHash(i),scratchHash(i+vec2(1.,0.)),f.x),mix(scratchHash(i+vec2(0.,1.)),scratchHash(i+vec2(1.)),f.x),f.y);}")
          .replace("#include <roughnessmap_fragment>",`#include <roughnessmap_fragment>
            { vec3 p=scratchPoint;
            float endMask=smoothstep(1.75,2.06,abs(p.z));
            // An undamaged car skips all of this.
            if(dot(scratchDamage,vec4(1.))>.002){
            float sideDamage=p.x<0.?scratchDamage.x:scratchDamage.y;
            float endDamage=p.z<0.?scratchDamage.z:scratchDamage.w;
            float sideMask=smoothstep(.55,.8,abs(p.x))*(1.-smoothstep(1.65,2.22,abs(p.z)));
            float panelHeight=smoothstep(-.60,-.44,p.y)*(1.-smoothstep(-.12,.16,p.y));
            float across=mix(p.z,p.x,endMask);
            float wear=max(sideDamage*sideMask,endDamage*endMask);
            // Long gouges of different depth, broken up by a patchy contact area.
            // Only where the car really touched: a few stretches of it, never the whole side.
            float level=smoothstep(.05,1.,wear),patchy=scratchNoise(vec2(across*1.15,p.y*2.3)+7.)*.7+scratchNoise(vec2(across*4.1,p.y*6.)+3.)*.3;
            float area=panelHeight*smoothstep(1.02-level*.50,1.22-level*.44,patchy+.30*(1.-abs(p.y+.28)*2.6));
            float slant=p.y+across*.035+.010*sin(across*3.1+p.y*5.);
            float thin=smoothstep(.60,.92,scratchNoise(vec2(across*2.6,slant*330.))),wide=smoothstep(.80,.96,scratchNoise(vec2(across*1.7+30.,slant*120.)));
            float scuffMask=area*(.22+.40*thin+.45*wide),exposed=area*max(wide*.8,thin*.45)*step(.12,wear);
            diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.42+vec3(.030),min(1.,scuffMask)*.75);
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.25,.245,.235),min(1.,exposed)*.72);
            roughnessFactor=mix(roughnessFactor,.83,min(1.,scuffMask));
            }
            // Mud: caked along the sills and behind the wheels, spattered higher up.
            if(carDirt>.004){
              float high=clamp((p.y+.70)/1.25,0.,1.),flank=mix(p.z,p.x,endMask);
              float drops=scratchNoise(vec2(flank,p.y)*8.+p.x*2.)*.45+scratchNoise(vec2(flank,p.y)*27.)*.33+scratchNoise(vec2(flank,p.y)*3.1+9.)*.42;
              float arch=max(1.-abs(abs(p.z)-1.35)*1.5,0.)*.22+smoothstep(1.6,2.3,p.z)*.20;
              dirtCover=smoothstep(.02,.20,carDirt*1.30-high*1.02+arch*carDirt+(drops-.62)*.95);
              vec3 clay=vec3(.092,.060,.036)*(.62+.75*scratchNoise(vec2(flank,p.y)*14.));
              diffuseColor.rgb=mix(diffuseColor.rgb,clay,dirtCover*.95);roughnessFactor=mix(roughnessFactor,.90,dirtCover);
            } }
          `).replace("#include <metalnessmap_fragment>","#include <metalnessmap_fragment>\nmetalnessFactor*=1.-dirtCover;").replace("#include <lights_physical_fragment>",`#include <lights_physical_fragment>
            #ifdef USE_CLEARCOAT
              material.clearcoat*=1.-dirtCover*.96;
            #endif`);
      };
    },
    update(root:T.Object3D,values:readonly number[],mud=0,wet=0,speed=0){
      dirt.value=mud;
      // How far the runs have come is added up, so that a change of speed never makes them jump.
      const now=performance.now()/1000,dt=Math.min(.05,now-last),pace=Math.min(1,Math.abs(speed)/38);last=now;rain.value.set(wet,(rain.value.y+dt*(.012+1.5*pace))%64,pace);
      damage.value.set(values[0]??0,values[1]??0,values[2]??0,values[3]??0);
      const rig=root.parent;
      if(rig){rig.updateWorldMatrix(true,false);carSpace.value.copy(rig.matrixWorld).invert()}
    }
  };
}

// Across UV splits, treat nearly parallel normals at the same point as one
// painted surface. Preserve hard folds, panel gaps, original UVs and rig indices.
const polished=new WeakSet<T.BufferGeometry>();
export function smoothPaintSeams(geometry:T.BufferGeometry){
  const {position:p,normal:n}=geometry.attributes;
  if(!p||!n||polished.has(geometry)||geometry.morphAttributes.normal)return;
  polished.add(geometry);const count=p.count,at=new Float32Array(count*3),way=new Float32Array(count*3);
  for(let i=0;i<count;i++){at[i*3]=p.getX(i);at[i*3+1]=p.getY(i);at[i*3+2]=p.getZ(i);const x=n.getX(i),y=n.getY(i),z=n.getZ(i),l=Math.hypot(x,y,z)||1;way[i*3]=x/l;way[i*3+1]=y/l;way[i*3+2]=z/l}
  const index=geometry.index?.array??Uint32Array.from({length:count},(_,i)=>i);
  // Every model has a unit of its own. A car is about four and a half metres long.
  let low=1e9,high=-1e9;for(let k=0;k<3;k++){let a=1e9,b=-1e9;for(let i=k;i<at.length;i+=3){if(at[i]<a)a=at[i];if(at[i]>b)b=at[i]}if(b-a>high-low){low=a;high=b}}
  const even=smoothNormals(at,way,index,(high-low)/4.5*.065),fine=new Int16Array(count*3);for(let i=0;i<fine.length;i++)fine[i]=Math.round(even[i]*32767);
  geometry.setAttribute("normal",new T.BufferAttribute(fine,3,true));
}
