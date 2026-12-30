import * as T from "three";
import {paneFor} from "./Windshield.ts";
import type {Car} from "./physics.ts";

/** A tapered, raked pane with regular UV spacing for the ceramic gradient.
 * Its vertices share the same surface as the optical rain pass. */
export function frontGlassGeometry(car:Car) {
  const p=paneFor(car),g=new T.PlaneGeometry(1,1,16,16),pos=g.attributes.position,uv=g.attributes.uv;
  for(let i=0;i<pos.count;i++){
    const u=uv.getX(i),v=uv.getY(i);
    pos.setXYZ(i,(2*u-1)*T.MathUtils.lerp(p.bottomHalf,p.topHalf,v),
      T.MathUtils.lerp(p.bottomY,p.topY,v),T.MathUtils.lerp(p.bottomZ,p.topZ,v));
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
      varying vec3 sight;
      void main(){
        paneUV=uv;
        vec4 mv=modelViewMatrix*vec4(position,1.);
        sight=mv.xyz;
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`
      varying vec2 paneUV;
      varying vec3 sight;
      uniform float brightness;
      void main(){
        vec2 q=paneUV;
        float edge=min(min(q.x,1.-q.x)*1.85,min(q.y,1.-q.y));
        float top=1.-q.y-.032*pow(abs(2.*q.x-1.),2.);
        float strip=1.-smoothstep(.11,.36,top);
        float seal=1.-smoothstep(.011,.015,edge);
        float dotZone=min(edge,top-.023);
        vec2 dotPos=q*vec2(195.,98.);
        dotPos.x+=.5*mod(floor(dotPos.y),2.);
        float r=.44*(1.-smoothstep(.009,.078,dotZone));
        float aa=max(.015,min(.30,fwidth(dotPos.x)*.42));
        float dots=(1.-smoothstep(r-aa,r+aa,length(fract(dotPos)-.5)))*smoothstep(.0,.08,r);
        float ceramic=max(seal,dots*.94);
        vec3 view=normalize(sight);
        float glancing=pow(1.-abs(view.z),2.);
        float gleam=q.x+.46*q.y+.09*view.x;
        float sky=smoothstep(.17,.38,gleam)*(1.-smoothstep(.42,.61,gleam));
        float lip=q.y-.19-.042*cos(5.4*q.x)-.025*view.y;
        float dash=exp(-abs(lip)*55.)+.24*exp(-abs(lip-.032)*105.);
        vec3 tint=mix(vec3(.049,.142,.144),vec3(.009,.061,.083),strip);
        tint+=vec3(.115,.16,.17)*(sky*.55+dash*.67+glancing);
        float opacity=.20+.37*strip+.10*glancing+.082*sky+.105*dash;
        gl_FragColor=vec4(mix(tint*brightness,vec3(.004,.008,.011),ceramic),mix(opacity,.96,ceramic));
      }`
  });
}
