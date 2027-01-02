import {useEffect,useMemo} from "react";
import {useFrame,useThree} from "@react-three/fiber";
import * as T from "three";
import {groundHeight,vehicleSpecs,type Dent,type Drive} from "./physics";
import type {Controls} from "./DriveScene";
import {overCar} from "./Display";

const spinning=/wheel|spin_|axle_|steering pivot/i;
/** Panes and lamps do not fold like metal. They move as far as the metal around them, but stay smooth. */
const brittle=/glass|window|screen|lamp|head|tail|light|lens|reflector/i;
const wrinkle=(x:number,y:number,z:number)=>Math.sin(x*5.3+y*3.1)*Math.sin(z*4.7-y*3.9)+.30*Math.sin(x*11+z*9+y*7);
/** Pushes metal in around each dent, in car space. Returns how far it moved. */
export function dentPoint(p:T.Vector3,dents:readonly Dent[],height:number,stiff=false,more=1){
  let moved=0;
  for(const d of dents){
    const radius=.5+d.depth*2.1,dx=p.x-d.x,dz=p.z-d.z,dy=(p.y-height)*.75,distance=Math.sqrt(dx*dx+dy*dy+dz*dz);
    if(distance>=radius)continue;
    const w=1-distance/radius,soft=w*w*(3-2*w),fold=stiff?0:wrinkle(p.x,p.y,p.z);
    const push=d.depth*soft*(1+.16*fold)*more;
    p.x-=d.nx*push;p.z-=d.nz*push;
    // Sheet metal that shortens has to go somewhere: it buckles up and out.
    p.y+=d.depth*soft*(1-soft)*(.26+.22*fold);
    moved+=push;
  }
  return moved;
}
/** Dark parts behind the panels give way a little further, or they would show through the dent. */
const hidden=/black|bl_pl|plastic|reisin|interior|under/i;
const o_=(m:T.Mesh)=>m.name+" "+[m.material].flat().map(q=>q.name).join(" ");
/** Reshapes the body a few vertices at a time so an impact never drops a frame. */
function bodyShop(){
  const original=new Map<T.Mesh,T.BufferGeometry>();
  let work:Generator<void>|undefined;
  function restore(){
    work=undefined;
    for(const [mesh,geometry] of original){
      const copy=mesh.geometry;mesh.geometry=geometry;
      copy.index=null;copy.attributes={position:copy.attributes.position,normal:copy.attributes.normal};copy.dispose();
    }
    original.clear();
  }
  function* reshape(body:T.Object3D,rig:T.Object3D,dents:Dent[]):Generator<void>{
    const p=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),jobs:T.Mesh[]=[];
    const visit=(o:T.Object3D)=>{
      if(spinning.test(o.name))return;
      if(o instanceof T.Mesh&&!(o instanceof T.InstancedMesh)&&o.geometry.attributes.position)jobs.push(o);
      o.children.forEach(visit);
    };visit(body);
    const inverse=rig.matrixWorld.clone().invert();
    for(const mesh of jobs){
      mesh.updateWorldMatrix(true,false);
      const toRig=inverse.clone().multiply(mesh.matrixWorld),local=toRig.clone().invert(),source=original.get(mesh)??(mesh.geometry as T.BufferGeometry);
      if(!source.boundingBox)source.computeBoundingBox();
      const box=source.boundingBox!.clone().applyMatrix4(toRig);
      if(!dents.some(d=>{const r=.5+d.depth*2.1;return d.x>box.min.x-r&&d.x<box.max.x+r&&d.z>box.min.z-r&&d.z<box.max.z+r}))continue;
      const stiff=brittle.test(o_(mesh)),more=hidden.test(o_(mesh))?1.35:1,from=source.attributes.position,count=from.count,position=new Float32Array(count*3),touched=new Uint8Array(count);let any=false;
      for(let i=0;i<count;i++){
        p.fromBufferAttribute(from,i).applyMatrix4(toRig);
        if(dentPoint(p,dents,-.12,stiff,more)>.004){touched[i]=1;any=true}
        p.applyMatrix4(local).toArray(position,i*3);
        if((i&511)===511)yield;
      }
      if(!any)continue;
      const normal=new Float32Array(count*3),sum=new Float32Array(count*3),old=source.attributes.normal,index=source.index,corners=index?index.count:count;
      for(let i=0;i<corners;i+=3){
        const x=index?index.getX(i):i,y=index?index.getX(i+1):i+1,z=index?index.getX(i+2):i+2;
        if(touched[x]||touched[y]||touched[z]){
          a.fromArray(position,x*3);b.fromArray(position,y*3).sub(a);c.fromArray(position,z*3).sub(a);b.cross(c);
          for(const v of [x,y,z]){sum[v*3]+=b.x;sum[v*3+1]+=b.y;sum[v*3+2]+=b.z}
        }
        if(i%3072===0)yield;
      }
      for(let i=0;i<count;i++){
        if(old)a.fromBufferAttribute(old,i);
        if(touched[i]&&!stiff||!old){b.fromArray(sum,i*3);if(b.lengthSq()>0){b.normalize();if(old&&b.dot(a)<0)b.negate();a.lerp(b,old?.82:1).normalize()}}
        a.toArray(normal,i*3);if((i&2047)===2047)yield;
      }
      const copy=new T.BufferGeometry();copy.index=source.index;copy.groups=source.groups;
      copy.attributes={...source.attributes,position:new T.BufferAttribute(position,3),normal:new T.BufferAttribute(normal,3)};
      copy.boundingSphere=source.boundingSphere?.clone()??null;if(copy.boundingSphere)copy.boundingSphere.radius*=1.25;
      if(original.has(mesh)){const last=mesh.geometry;last.index=null;last.attributes={position:last.attributes.position,normal:last.attributes.normal};last.dispose()}
      original.set(mesh,source);mesh.geometry=copy;yield;
    }
  }
  return {restore,start(body:T.Object3D,rig:T.Object3D,dents:Dent[]){work=reshape(body,rig,dents.map(d=>({...d})))},
    advance(){if(!work)return;const end=performance.now()+1.6;while(performance.now()<end)if(work.next().done){work=undefined;return}}};
}

const limit=220;
/** Sparks, glass and paint chips in one draw call, plus steam from the bonnet. */
function particles(){
  const position=new Float32Array(limit*3),look=new Float32Array(limit*4),velocity=new Float32Array(limit*3),life=new Float32Array(limit),span=new Float32Array(limit).fill(1),kind=new Uint8Array(limit);
  const geometry=new T.BufferGeometry(),at=new T.BufferAttribute(position,3).setUsage(T.DynamicDrawUsage),style=new T.BufferAttribute(look,4).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute("position",at);geometry.setAttribute("look",style);
  const material=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{viewport:{value:720}},
    vertexShader:`attribute vec4 look;uniform float viewport;varying vec4 v;
      void main(){v=look;vec4 p=viewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=clamp(look.x*viewport/max(.4,-p.z),0.,190.);}`,
    fragmentShader:`varying vec4 v;void main(){
      vec2 p=gl_PointCoord*2.-1.;float r=length(p),k=v.z;
      if(k<.5){float glow=pow(max(0.,1.-r),2.);gl_FragColor=vec4(mix(vec3(3.,.55,.05),vec3(4.,2.6,1.1),v.y)*glow*v.y,0.);}
      else if(k<1.5){if(abs(p.x*.7+p.y*.4)>.55||r>.95)discard;vec3 c=v.w>.5?vec3(.62,.78,.82):vec3(.028,.03,.034);gl_FragColor=vec4(c,1.)*min(1.,v.y*4.);}
      else{float puff=(1.-smoothstep(.05,1.,r+.08*sin(p.x*9.+v.w*20.)+.08*sin(p.y*8.)))*v.y;vec3 c=mix(vec3(.30,.32,.34),vec3(.025),v.w);gl_FragColor=vec4(c*puff,puff);}
      #include <colorspace_fragment>
    }`});
  const points=new T.Points(geometry,material);points.frustumCulled=false;points.renderOrder=7;points.visible=false;overCar(points);
  let next=0,floor=0;
  const spawn=(type:number,x:number,y:number,z:number,vx:number,vy:number,vz:number,seconds:number,size:number,tone:number)=>{
    const i=next++%limit;position.set([x,y,z],i*3);velocity.set([vx,vy,vz],i*3);life[i]=span[i]=seconds;kind[i]=type;look.set([size,1,type,tone],i*4);
  };
  return {points,spawn,setFloor(y:number){floor=y},
    update(dt:number){
      let alive=false;
      for(let i=0;i<limit;i++){
        if(life[i]<=0){look[i*4]=0;continue}
        alive=true;life[i]-=dt;const type=kind[i],k=i*3,left=Math.max(0,life[i]/span[i]);
        velocity[k+1]+=(type===2?.35:-9.8)*dt;const drag=Math.exp(-dt*(type===2?1.1:.35));velocity[k]*=drag;velocity[k+2]*=drag;
        for(let n=0;n<3;n++)position[k+n]+=velocity[k+n]*dt;
        if(type<2&&position[k+1]<floor+.02){position[k+1]=floor+.02;velocity[k+1]*=-.34;velocity[k]*=.62;velocity[k+2]*=.62}
        if(type===2)look[i*4]+=dt*.85;
        look[i*4+1]=type===2?Math.sin(Math.PI*left)*.2:left;if(life[i]<=0)look[i*4]=0;
      }
      at.needsUpdate=style.needsUpdate=true;points.visible=alive;
    },
    dispose(){geometry.dispose();material.dispose()}};
}

export function CrashFX({sim,controls}:{sim:{current:Drive};controls:{current:Controls}}){
  const scene=useThree(s=>s.scene);
  const fx=useMemo(()=>({anchor:new T.Group(),shop:bodyShop(),dust:particles(),dents:-1,body:null as T.Object3D|null,serial:0,steam:0,point:new T.Vector3()}),[]);
  useEffect(()=>{scene.add(fx.dust.points);return ()=>{scene.remove(fx.dust.points);fx.shop.restore();fx.dust.dispose()}},[fx,scene]);
  useFrame((_,delta)=>{
    const rig=fx.anchor.parent,s=sim.current,c=controls.current,dt=Math.min(delta,.05);if(!rig)return;
    const body=rig.getObjectByName(c.car==="porsche"?"Porsche exterior":c.car)??null;
    if(body!==fx.body){fx.shop.restore();fx.body=body;fx.dents=-1}
    if(s.dentSerial!==fx.dents&&body){
      fx.dents=s.dentSerial;
      if(s.dents.length)fx.shop.start(body,rig,s.dents);else fx.shop.restore();
    }
    fx.shop.advance();
    if(s.collisionSerial!==fx.serial){
      if(s.collisionSerial>fx.serial){
        const force=s.collisionSound,spec=vehicleSpecs[c.car],at=fx.point.set(spec.halfWidth*Math.max(-1,Math.min(1,s.hitX*2)),-.32,spec.halfLength*Math.max(-1,Math.min(1,s.hitZ*2)));
        rig.localToWorld(at);fx.dust.setFloor(groundHeight(s.map,at.x,at.z,true,s.rideHeight));
        const count=Math.round((s.collisionScrape?16:8)+force*52),r=()=>Math.random()-.5;
        for(let i=0;i<count;i++){
          const glass=!s.collisionScrape&&i%3===0,chip=!glass&&!s.collisionScrape&&i%3===1&&force>.25;
          const spread=2+force*7;
          fx.dust.spawn(glass||chip?1:0,at.x+r()*.5,at.y+r()*.35,at.z+r()*.5,s.vx*.55+r()*spread,1+Math.random()*(2+force*4),s.vz*.55+r()*spread,
            glass||chip?1.1+Math.random():.25+Math.random()*.5,glass?.035:chip?.055:.022+Math.random()*.03,glass?1:0);
        }
      }
      fx.serial=s.collisionSerial;
    }
    // Steam escapes from a badly damaged front end, and turns dark in a wreck.
    const front=s.dents.reduce((v,d)=>d.nz<-.3?v+d.depth:v,0);
    if((s.crashed||front>.36)&&(fx.steam-=dt)<0){
      fx.steam=s.crashed?.07:.13;const p=rig.localToWorld(fx.point.set((Math.random()-.5)*.9,.02,-vehicleSpecs[c.car].halfLength*.72));
      fx.dust.spawn(2,p.x,p.y,p.z,s.vx*.3+(Math.random()-.5)*.5,.9+Math.random()*.6,s.vz*.3+(Math.random()-.5)*.5,2.1,.42,s.crashed?.35+Math.random()*.5:.08);
    }
    fx.dust.update(dt);
  });
  return <primitive object={fx.anchor}/>;
}
