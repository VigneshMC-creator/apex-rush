import * as T from "three";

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
    roughness: 0.27,
    metalness: source.vertexColors ? 0.28 : 0.44,
    clearcoat: 1,
    clearcoatRoughness: 0.09,
    envMapIntensity: 1.12,
  });
}

// Subtle metallic flakes in the base coat. The clear coat stays uninterrupted,
// so distant cars retain smooth highlights and the flakes never shimmer.
export function paintDetail(material: T.MeshStandardMaterial, unitsPerMeter = 1) {
  const compile = material.onBeforeCompile;
  const cacheKey = material.customProgramCacheKey();
  material.customProgramCacheKey = () => cacheKey + "/metallic-flake/" + unitsPerMeter;
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    shader.uniforms.paintFlakeScale = { value: 120 / unitsPerMeter };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 paintPoint;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\npaintPoint = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 paintPoint;\nuniform float paintFlakeScale;")
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        {
          vec3 flakePoint = paintPoint * paintFlakeScale;
          float detail = 1. - smoothstep(.35, 1.2, length(fwidth(flakePoint)));
          float flake = fract(sin(dot(floor(flakePoint), vec3(12.9898,78.233,39.425))) * 43758.5453);
          roughnessFactor = clamp(roughnessFactor + (flake - .5) * .045 * detail, .07, 1.);
          diffuseColor.rgb *= 1. + (flake - .5) * .075 * detail;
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
  glass.roughness = 0.095;
  glass.metalness = 0.04;
  glass.side = T.DoubleSide;
  glass.envMapIntensity = 1.15;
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
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform mat4 tireSpace;\nvarying vec3 tirePoint;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\ntirePoint = (tireSpace * vec4(position, 1.0)).xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float tireRadius;\nvarying vec3 tirePoint;")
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
        vec3 sidewall = vec3(0.027 + 0.013 * sin(radial * 96.0) * fade);
        vec3 tread = vec3(0.044 - 0.023 * grooves);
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
        normal = normalize(normal - 0.00055 * grooveSlope / max(abs(det), 0.000001));`,
      );
  };
  return rubber;
}

export function scratchFinish(){
  const damage={value:new T.Vector4()},carSpace={value:new T.Matrix4()};
  return {
    apply(material:T.MeshStandardMaterial){
      const compile=material.onBeforeCompile,cacheKey=material.customProgramCacheKey();
      material.customProgramCacheKey=()=>cacheKey+"/surface-scratches";
      material.onBeforeCompile=(shader,renderer)=>{
        compile.call(material,shader,renderer);
        shader.uniforms.scratchDamage=damage;shader.uniforms.scratchCarSpace=carSpace;
        shader.vertexShader=shader.vertexShader
          .replace("#include <common>","#include <common>\nuniform mat4 scratchCarSpace; varying vec3 scratchPoint;")
          .replace("#include <project_vertex>","scratchPoint=(scratchCarSpace*modelMatrix*vec4(transformed,1.)).xyz;\n#include <project_vertex>");
        shader.fragmentShader=shader.fragmentShader
          .replace("#include <common>","#include <common>\nuniform vec4 scratchDamage; varying vec3 scratchPoint;\nfloat scratchHash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}\nfloat scratchNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(scratchHash(i),scratchHash(i+vec2(1.,0.)),f.x),mix(scratchHash(i+vec2(0.,1.)),scratchHash(i+vec2(1.)),f.x),f.y);}")
          .replace("#include <roughnessmap_fragment>",`#include <roughnessmap_fragment>
            { vec3 p=scratchPoint;
            float sideDamage=p.x<0.?scratchDamage.x:scratchDamage.y;
            float endDamage=p.z<0.?scratchDamage.z:scratchDamage.w;
            float sideMask=smoothstep(.55,.8,abs(p.x))*(1.-smoothstep(1.65,2.22,abs(p.z)));
            float endMask=smoothstep(1.75,2.06,abs(p.z));
            float panelHeight=smoothstep(-.64,-.42,p.y)*(1.-smoothstep(.08,.37,p.y));
            float across=mix(p.z,p.x,endMask);
            float wear=max(sideDamage*sideMask,endDamage*endMask);
            // Long gouges of different depth, broken up by a patchy contact area.
            float level=smoothstep(.05,.8,wear),patchy=scratchNoise(vec2(across*2.3,p.y*3.1)+7.);
            float area=panelHeight*smoothstep(1.02-level*.95,1.25-level*.9,patchy+.35*(1.-abs(p.y+.2)*2.2));
            float slant=p.y+across*.05+.012*sin(across*9.);
            float thin=smoothstep(.62,.9,scratchNoise(vec2(across*1.9,slant*210.))),wide=smoothstep(.72,.92,scratchNoise(vec2(across*1.1+30.,slant*58.)));
            float scuffMask=area*(.28+.45*thin+.5*wide),exposed=area*max(wide*.9,thin*.55)*step(.12,wear);
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.17,.17,.165),min(1.,scuffMask)*.7);
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.55,.54,.51),min(1.,exposed)*.85);
            roughnessFactor=mix(roughnessFactor,.83,min(1.,scuffMask)); }
          `);
      };
    },
    update(root:T.Object3D,values:readonly number[]){
      damage.value.set(values[0]??0,values[1]??0,values[2]??0,values[3]??0);
      const rig=root.parent;
      if(rig){rig.updateWorldMatrix(true,false);carSpace.value.copy(rig.matrixWorld).invert()}
    }
  };
}
