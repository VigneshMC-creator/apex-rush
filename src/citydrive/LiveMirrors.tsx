import {useEffect,useMemo,useRef} from "react";
import {useFrame} from "@react-three/fiber";
import * as T from "three";
import {RoundedBoxGeometry} from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {ownCabins,type CabinCar,type Seat} from "./CabinLayout";
import {mirrorsOf,otherSide,type Mirror} from "./Mirrors";
import {RearView} from "./RearView";
import type {Controls} from "./DriveScene";

const none=new T.Vector4(0,0,1,1);
/** The road behind the car, in all of its mirrors, in every cockpit. One picture serves them
 * all: the middle mirror shows nearly the whole of it, each door mirror its own side. */
export function LiveMirrors({id,controls}:{id:CabinCar;controls:{current:Controls}}){
  const group=useRef<T.Group>(null);
  const set=useMemo(()=>{
    const view=new RearView(),seat:Seat=ownCabins[id],own=mirrorsOf[id],trash:{dispose():void}[]=[view],root=new T.Group();root.name="Live mirrors";
    // Cabins with a mirror of their own already say where its glass is, above the floor.
    const m=seat.mirror,shift=seat.shift??[0,0,0],middle:Mirror|undefined=own?.middle??(m&&{x:m.at[0]+shift[0],y:m.at[1]+shift[1]-.72,z:m.at[2]+shift[2],wide:m.size[0],high:m.size[1],face:m.face}),door=own?.door;
    const box=(q?:Mirror)=>q?new T.Vector4(q.x,q.y,Math.max(.02,q.wide*(own?.glass&&q!==middle?1:Math.hypot(q.face[2],q.face[1]))),q.high):none.clone();
    const toCar={value:new T.Matrix4()};
    const live=new T.ShaderMaterial({side:T.DoubleSide,uniforms:{behind:{value:view.target.texture},toCar,middle:{value:box(middle)},door:{value:box(door)}},
      vertexShader:"uniform mat4 toCar;varying vec3 at;void main(){vec4 w=modelMatrix*vec4(position,1.);at=(toCar*w).xyz;gl_Position=projectionMatrix*viewMatrix*w;}",
      fragmentShader:`uniform sampler2D behind;uniform vec4 middle,door;varying vec3 at;
        void main(){
          bool mid=abs(at.x)<.45;vec4 b=mid?middle:vec4(door.x*sign(at.x),door.yzw);
          vec2 q=(at.xy-b.xy)/b.zw;float share=mid?.94:.46;
          // Left and right change places, as in any mirror, and each door looks past its own side.
          vec2 uv=vec2(.5-q.x*share-(mid?0.:sign(at.x)*.25),(mid?.50:.47)+q.y*share*b.w/b.z*2.4);
          vec3 c=texture2D(behind,clamp(uv,vec2(.004),vec2(.996))).rgb;
          // Silvered glass keeps a little of the light and is darker at its bevel.
          float rim=max(abs(q.x),abs(q.y));c*=vec3(.84,.87,.88)*mix(1.,.55,smoothstep(.455,.5,rim)*float(mid));
          gl_FragColor=vec4(c,1.);
          #include <colorspace_fragment>
        }`});
    live.name="Live mirror";trash.push(live);
    const pane=(q:Mirror,round:number)=>{
      const w=q.wide,h=q.high,r=Math.min(w,h)*round,s=new T.Shape();
      s.moveTo(-w/2+r,-h/2);s.lineTo(w/2-r,-h/2);s.quadraticCurveTo(w/2,-h/2,w/2,-h/2+r);s.lineTo(w/2,h/2-r);s.quadraticCurveTo(w/2,h/2,w/2-r,h/2);s.lineTo(-w/2+r,h/2);s.quadraticCurveTo(-w/2,h/2,-w/2,h/2-r);s.lineTo(-w/2,-h/2+r);s.quadraticCurveTo(-w/2,-h/2,-w/2+r,-h/2);
      const g=new T.ShapeGeometry(s,8),glass=new T.Mesh(g,live),face=new T.Vector3(...q.face).normalize(),holder=new T.Group();
      // Upright first, then turned towards the driver, so that the glass never rolls.
      holder.position.set(q.x,q.y,q.z);holder.rotation.set(-Math.asin(face.y),Math.atan2(face.x,face.z),0,"YXZ");glass.position.z=q.housing||q===middle?.004:.007;glass.name="Mirror glass";holder.add(glass);trash.push(g);
      if(q.housing){
        const shell=new RoundedBoxGeometry(w+.018,h+.018,.034,4,.014),stalk=new T.CylinderGeometry(.007,.010,.10,10),plastic=new T.MeshStandardMaterial({color:"#15171a",roughness:.55,side:T.DoubleSide});
        const back=new T.Mesh(shell,plastic),arm=new T.Mesh(stalk,plastic);back.position.z=-.0165;arm.position.set(0,h/2+.045,-.035);arm.rotation.x=-.5;holder.add(back,arm);trash.push(shell,stalk,plastic);
      }
      root.add(holder);
    };
    if(middle&&!(own?.glass&&own.middle))pane(middle,.30);
    if(door&&!own?.glass)for(const q of [door,otherSide(door)])pane(q,.34);
    return {view,root,live,toCar,eye:seat.eye[1]-.72,uses:!!own?.glass,trash};
  },[id]);
  const swapped=useRef(new Map<T.Mesh,T.Material|T.Material[]>());
  useEffect(()=>{const old=swapped.current;return ()=>{for(const [mesh,material] of old)mesh.material=material;old.clear();for(const t of set.trash)t.dispose()}},[set]);
  useFrame(({gl,scene})=>{
    const c=controls.current,inside=c.mode==="cockpit"||c.mode==="wide",rig=scene.getObjectByName("Rig"),old=swapped.current;
    if(!inside||!rig){if(old.size){for(const [mesh,material] of old)mesh.material=material;old.clear()}return}
    // The mirrors in the model show the same picture while someone sits behind the wheel.
    if(set.uses&&!old.size)rig.traverse(o=>{if(o instanceof T.Mesh&&!Array.isArray(o.material)&&o.material.name==="mirror"){old.set(o,o.material);o.material=set.live}});
    rig.updateWorldMatrix(true,false);set.toCar.value.copy(rig.matrixWorld).invert();
    // The back seats would fill the door mirrors, which look past them from outside.
    set.view.update(gl,scene,rig,set.eye,[rig.getObjectByName("Cabin")]);
  });
  return <group ref={group}><primitive object={set.root} dispose={null}/></group>;
}
