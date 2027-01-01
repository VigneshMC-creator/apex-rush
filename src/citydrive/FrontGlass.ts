import * as T from "three";
import {paneFor,paneZ} from "./Windshield.ts";
import type {Car} from "./physics.ts";

/** A tapered, raked pane with regular UV spacing for the ceramic gradient.
 * Its vertices share the same surface as the optical rain pass. */
export function frontGlassGeometry(car:Car) {
  const p=paneFor(car),g=new T.PlaneGeometry(1,1,48,24),pos=g.attributes.position,uv=g.attributes.uv;
  for(let i=0;i<pos.count;i++){
    const u=uv.getX(i),v=uv.getY(i);
    const x=(2*u-1)*T.MathUtils.lerp(p.bottomHalf,p.topHalf,v);
    pos.setXYZ(i,x,
      T.MathUtils.lerp(p.bottomY,p.topY,v),paneZ(p,x,v));
  }
  g.computeVertexNormals();g.computeBoundingSphere();
  return g;
}

export function frontGlassMaterial(){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,depthTest:true,side:T.DoubleSide,forceSinglePass:true,
    uniforms:{brightness:{value:1}},
    vertexShader:`
      varying vec2 paneUV;
      varying vec3 sight, paneNormal;
      void main(){
        paneUV=uv;
        vec4 mv=modelViewMatrix*vec4(position,1.);
        sight=mv.xyz;
        paneNormal=normalMatrix*normal;
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`
      varying vec2 paneUV;
      varying vec3 sight, paneNormal;
      uniform float brightness;
      void main(){
        vec2 q=paneUV;
        // Fade the perimeter under the trim. Avoid painting a second
        // opaque window frame over an imported cabin's actual pillars.
        vec2 margin=min(q,1.-q);
        float coverage=smoothstep(0.,.045,min(margin.x*1.8,margin.y));
        vec3 incident=normalize(sight);
        vec3 n=normalize(paneNormal);
        float cosine=clamp(abs(dot(incident,n)),0.,1.);
        // Schlick approximation for soda-lime glass, IOR 1.52.
        float fresnel=.043+.957*pow(1.-cosine,5.);
        vec3 bounce=reflect(incident,n);
        float sky=smoothstep(-.3,.85,bounce.y);
        float shade=smoothstep(.72,1.,q.y);
        vec3 glass=mix(vec3(.062,.092,.10),vec3(.13,.20,.24),sky);
        glass=mix(glass,vec3(.02,.055,.066),shade);
        float alpha=min(.19,.019+.55*fresnel+.046*shade);
        gl_FragColor=vec4(glass*brightness,coverage*alpha);
      }`
  });
}
