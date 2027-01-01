import * as T from "three";

/** Four long-crested waves that run in from the open sea. The same sum moves the
 * surface and shades it, so light and shape always agree. Written once for both. */
export const waves:readonly (readonly [number,number,number,number])[]=[
  // Direction, length from crest to crest and height above the middle, in metres.
  [.24,-.97,41,.40],[-.37,-.93,23,.25],[.63,-.78,13.5,.145],[-.74,-.67,7.6,.075],
];
const f=(v:number)=>v.toFixed(4);
export const waveGlsl=`
  void seaWave(vec2 p,vec2 d,float len,float amp,float t,float grain,inout vec3 move,inout vec2 slope,inout float crest){
    float k=6.28319/len,a=k*(dot(d,p)-sqrt(9.81/k)*t),s=sin(a),c=cos(a),keep=1.-smoothstep(.12,.45,grain/len);
    move+=vec3(d.x*c*.78,s,d.y*c*.78)*amp;slope+=d*k*amp*c*keep;crest+=s*amp;
  }
  void seaSum(vec2 p,float t,float grain,out vec3 move,out vec2 slope,out float crest){
    move=vec3(0.);slope=vec2(0.);crest=0.;
    ${waves.map(([x,z,len,amp])=>`seaWave(p,vec2(${f(x)},${f(z)}),${f(len)},${f(amp)},t,grain,move,slope,crest);`).join("\n    ")}
    crest/=${f(waves.reduce((sum,w)=>sum+w[3],0))};
  }`;
/** Height of the open sea at a point, for the tests and for anything that floats. */
export function seaHeight(x:number,z:number,t:number){
  return waves.reduce((sum,[dx,dz,len,amp])=>{const k=2*Math.PI/len;return sum+amp*Math.sin(k*(dx*x+dz*z-Math.sqrt(9.81/k)*t))},0);
}
/** Rings round the camera, fine close by and wide at the horizon. */
export function seaGrid(rings=92,arms=112,first=3,grow=1.09){
  const position=[0,0,0],index:number[]=[];
  for(let j=0;j<rings;j++){const r=first*((grow**(j+1)-1)/(grow-1));for(let i=0;i<arms;i++){const a=(i+(j%2)*.5)/arms*Math.PI*2;position.push(Math.cos(a)*r,0,Math.sin(a)*r)}}
  for(let i=0;i<arms;i++)index.push(0,1+(i+1)%arms,1+i);
  for(let j=0;j<rings-1;j++)for(let i=0;i<arms;i++){const a=1+j*arms+i,b=1+j*arms+(i+1)%arms,c=a+arms,d=b+arms;index.push(a,b,c,b,d,c)}
  const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(position,3));g.setAttribute("normal",new T.Float32BufferAttribute(position.map((_,k)=>k%3===1?1:0),3));g.setIndex(index);return g;
}
