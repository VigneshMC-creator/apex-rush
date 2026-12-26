import * as T from "three";
import {grassTexture,leafLighting} from "./Forest";

type Shader=Parameters<T.Material["onBeforeCompile"]>[0];
/** Where a tuft stands: ground height, blade height in metres and dryness. */
export type Tuft={y:number;tall:number;tone:number};
const n=11,size=10,per=96,{floor}=Math;
const random=(a:number,b:number)=>{let h=Math.imul(a,374761393)+Math.imul(b,668265263)|0;h=Math.imul(h^h>>>13,1274126177);return ((h^h>>>16)>>>0)/4294967296};

/** How many of the tufts are drawn, from 0 to 1.12. A chip that cannot keep up draws fewer. */
export const grassKeep={value:1.12};
/** Scanned grass on a wrapping grid of 10 m cells. Moving one cell on rewrites
 * a single edge of the grid. `car` holds the car's x, z and heading. */
export function createGrass(scan:T.Texture,time:{value:number},car:{value:T.Vector4},place:(x:number,z:number,tone:number,out:Tuft)=>void,tint=new T.Color(1,1,1),dead=0){
  const blades=grassTexture(scan.image as HTMLImageElement),spots=new Float32Array(n*n*per*4),looks=new Float32Array(n*n*per*2);
  const tuft=new T.InstancedBufferGeometry(),a=new T.PlaneGeometry(1.5,1).translate(0,.5,0),p=a.attributes.position,position:number[]=[],uv:number[]=[],index:number[]=[];
  for(let k=0;k<2;k++){for(let v=0;v<4;v++){const x=p.getX(v);position.push(k?0:x,p.getY(v),k?x:0);uv.push(a.attributes.uv.getX(v),a.attributes.uv.getY(v))}for(const q of a.index!.array)index.push(q+k*4)}
  tuft.setAttribute("position",new T.Float32BufferAttribute(position,3));tuft.setAttribute("normal",new T.Float32BufferAttribute(position.map((_,k)=>k%3===1?1:0),3));tuft.setAttribute("uv",new T.Float32BufferAttribute(uv,2));tuft.setIndex(index);a.dispose();
  const spot=new T.InstancedBufferAttribute(spots,4),look=new T.InstancedBufferAttribute(looks,2);spot.setUsage(T.DynamicDrawUsage);look.setUsage(T.DynamicDrawUsage);
  tuft.setAttribute("spot",spot);tuft.setAttribute("look",look);tuft.instanceCount=n*n*per;
  const material=new T.MeshLambertMaterial({map:blades,alphaTest:.4,alphaToCoverage:true,side:T.DoubleSide});
  material.onBeforeCompile=(s:Shader)=>{
    s.uniforms.grassTime=time;s.uniforms.grassKeep=grassKeep;s.uniforms.carSpot=car;s.uniforms.grassTint={value:new T.Vector4(tint.r,tint.g,tint.b,dead)};leafLighting(s,.45);
    s.vertexShader=s.vertexShader.replace("#include <common>","#include <common>\nattribute vec4 spot;attribute vec2 look;uniform float grassTime,grassKeep;uniform vec4 carSpot;varying float grassTone,grassRoot;")
      .replace("#include <begin_vertex>",`float turn=look.x*6.283,cs=cos(turn),sn=sin(turn);
        float fade=(1.-smoothstep(34.,53.,distance(cameraPosition.xz,spot.xz)))*(1.-smoothstep(grassKeep-.12,grassKeep,fract(look.x*7.13)));
        vec3 transformed=vec3(position.x*cs+position.z*sn,position.y,position.z*cs-position.x*sn)*spot.w*vec3(1.,fade,1.);
        float bendy=position.y*position.y;
        transformed.x+=bendy*.17*spot.w*sin(grassTime*1.9+spot.x*.19+spot.z*.11);
        vec2 push=spot.xz-carSpot.xy;float close=exp(-dot(push,push)*.16);transformed.y*=1.-.72*close;
        transformed+=spot.xyz;grassTone=look.y;grassRoot=position.y;`);
    s.fragmentShader=s.fragmentShader.replace("#include <common>","#include <common>\nvarying float grassTone,grassRoot;uniform vec4 grassTint;")
      .replace("#include <color_fragment>","#include <color_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.3,.6,.1))),grassTint.w)*grassTint.rgb;diffuseColor.rgb*=(.36+.62*grassRoot)*mix(vec3(.62,.74,.5),vec3(1.02,.92,.62),grassTone);");
  };
  const mesh=new T.Mesh(tuft,material);mesh.frustumCulled=false;mesh.receiveShadow=true;
  const held=new Int32Array(n*n*2).fill(1<<30),out:Tuft={y:0,tall:0,tone:0};
  function plant(a:number,b:number){
    const slot=((b%n+n)%n)*n+(a%n+n)%n;if(held[slot*2]===a&&held[slot*2+1]===b)return;
    held[slot*2]=a;held[slot*2+1]=b;
    for(let k=0;k<per;k++){
      const id=slot*per+k,x=(a+random(a*61+k,b))*size,z=(b+random(a,b*67+k))*size;
      out.y=0;out.tall=0;out.tone=random(a+k*7,b-k*3);place(x,z,out.tone,out);
      spots.set([x,out.tall>0?out.y:-50,z,out.tall],id*4);looks.set([random(k,a+b*31),out.tone],id*2);
    }
    spot.addUpdateRange(slot*per*4,per*4);look.addUpdateRange(slot*per*2,per*2);spot.needsUpdate=look.needsUpdate=true;
  }
  return {
    mesh,
    update(x:number,z:number){const a=floor(x/size),b=floor(z/size),h=(n-1)/2;for(let j=b-h;j<=b+h;j++)for(let i=a-h;i<=a+h;i++)plant(i,j)},
    dispose(){blades.dispose();tuft.dispose();material.dispose()},
  };
}
