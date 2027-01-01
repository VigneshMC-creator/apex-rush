import * as T from "three";

/** A small lamp that only lights the cabin it belongs to. A light of the scene would be worked
 * out for every pixel of the road and the trees as well, and would give each shader in the world
 * a second version, so opening the cockpit view meant building them all again. */
export class CabinLamp extends T.Object3D{
  readonly color:T.Color;
  readonly at={value:new T.Vector3()};readonly glow={value:new T.Color(0,0,0)};
  constructor(color:T.ColorRepresentation,public intensity:number,readonly reach:number,readonly decay:number){super();this.color=new T.Color(color)}
  /** Once a frame, after the car has been placed. */
  update(){this.getWorldPosition(this.at.value);this.glow.value.copy(this.color).multiplyScalar(this.intensity)}
}
const lit=new WeakSet<T.Material>();
export function lightCabin(root:T.Object3D,lamps:readonly CabinLamp[]){
  root.traverse(o=>{
    for(const m of [(o as T.Mesh).material].flat()){
      if(!(m instanceof T.MeshStandardMaterial)||lit.has(m))continue;lit.add(m);
      const compile=m.onBeforeCompile,key=m.customProgramCacheKey();
      m.customProgramCacheKey=()=>key+"/cabin-lamps"+lamps.length;
      m.onBeforeCompile=(s,gl)=>{
        compile.call(m,s,gl);lamps.forEach((l,i)=>{s.uniforms["lampAt"+i]=l.at;s.uniforms["lampGlow"+i]=l.glow});
        s.fragmentShader=s.fragmentShader
          .replace("#include <common>",`#include <common>\n${lamps.map((_,i)=>`uniform vec3 lampAt${i},lampGlow${i};`).join("")}
            vec3 cabinLamp(vec3 at,vec3 glow,float reach,float decay,vec3 n,vec3 here){vec3 to=(viewMatrix*vec4(at,1.)).xyz-here;float d=max(.01,length(to)),edge=clamp(1.-pow(d/reach,4.),0.,1.);return glow*pow(d,-decay)*edge*edge*max(0.,dot(n,to/d));}`)
          .replace("#include <lights_fragment_end>",`#include <lights_fragment_end>\n${lamps.map((l,i)=>`reflectedLight.directDiffuse+=cabinLamp(lampAt${i},lampGlow${i},${l.reach.toFixed(2)},${l.decay.toFixed(2)},geometryNormal,-vViewPosition)*material.diffuseColor*RECIPROCAL_PI;`).join("\n")}`);
      };
      m.needsUpdate=true;
    }
  });
}
