import {addMover} from "./Movers";
import {useEffect,useMemo,useState} from "react";
import {useFrame} from "@react-three/fiber";
import * as T from "three";
import {openAir} from "./Atmosphere";
import {hornBlast,passBy} from "./audio";
import type {Controls} from "./DriveScene";
import {fleet,fleetIndex,isBike} from "./Fleet";
import {fleetGeometry,fleetLamps,fleetMaterial,part,Shape,wheelGeometry} from "./FleetModels";
import {loadFleet,type FleetShapes} from "./FleetAssets";
import {fleetCars} from "./FleetCars";
import {finishAsset,startAsset} from "./AssetProgress";
import {groundHeight,trafficCount,type Drive,type RoadMap} from "./physics";
import {useShadow} from "./Vehicles";
import {openTraffic} from "./OpenWorldMap";

const {abs,atan,atan2,cos,exp,hypot,max,min,sin}=Math;
/** Full models up to this distance, then a lighter one with fixed wheels. */
const fineReach=75;
/** How far the finest models reach. A laptop that is struggling shows them only right beside you. */
const realReach=(c?:Controls)=>{const strain=c?.strain??0;return c?.quality==="low"?26:strain>1?30:c?.quality==="high"&&!strain?60:44};
type Batch={mesh:T.InstancedMesh;slowing:T.InstancedBufferAttribute;bent:T.InstancedBufferAttribute};

/** A small lit sign on the roof, which turns a saloon into a taxi. */
function withSign(g:T.BufferGeometry,height:number){
  const sign=new Shape();sign.box(0,height-.015,-.18,.44,.135,.16,part.sign,.12);sign.box(0,height-.02,-.18,.50,.03,.20,part.black);const extra=sign.geometry(),out=new T.BufferGeometry(),n=g.attributes.position.count,m=extra.attributes.position.count;
  for(const [name,size] of [["position",3],["normal",3],["kind",1]] as const){const a=new Float32Array((n+m)*size);a.set(g.attributes[name].array as Float32Array);a.set(extra.attributes[name].array as Float32Array,n*size);out.setAttribute(name,new T.BufferAttribute(a,size))}
  const index=new Uint32Array(g.index!.count+m);index.set(g.index!.array);for(let i=0;i<m;i++)index[g.index!.count+i]=n+i;out.setIndex(new T.BufferAttribute(index,1));out.computeBoundingSphere();extra.dispose();return out;
}
function build(map:RoadMap,shadow:T.Texture,shapes:FleetShapes){
  const total=trafficCount(map),group=new T.Group(),night={value:0},material=fleetMaterial(night),trash:{dispose():void}[]=[material];group.name="Traffic";
  const kinds=Array.from({length:total},(_,i)=>fleetIndex(map,i)),batches=new Map<number,[Batch,Batch]>();
  const batch=(g:T.BufferGeometry,room:number):Batch=>{
    const slowing=new T.InstancedBufferAttribute(new Float32Array(room),1).setUsage(T.DynamicDrawUsage) as T.InstancedBufferAttribute;g.setAttribute("slowing",slowing);
    const bent=new T.InstancedBufferAttribute(new Float32Array(room*3),3).setUsage(T.DynamicDrawUsage) as T.InstancedBufferAttribute;g.setAttribute("bent",bent);
    const mesh=new T.InstancedMesh(g,material,room);mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.setColorAt(0,new T.Color());mesh.instanceColor!.setUsage(T.DynamicDrawUsage);
    mesh.count=0;mesh.frustumCulled=false;mesh.receiveShadow=true;group.add(mesh);trash.push(g,mesh);return {mesh,slowing,bent};
  };
  /** The wheels that belong to a real car, for the few of its kind that are near. */
  const rolls=new Map<number,Batch>(),nearMost=10;
  for(const k of new Set(kinds)){
    const room=kinds.filter(q=>q===k).length,kind=fleet[k],own=kind.model&&shapes.get(kind.model);
    if(own){
      const dress=(g:T.BufferGeometry)=>kind.id==="taxi"?withSign(g,kind.height):g.clone();
      batches.set(k,[batch(dress(own.near),min(room,nearMost)),batch(dress(own.far),room)]);rolls.set(k,batch(own.roll.clone(),min(room,nearMost)*4));
    }else batches.set(k,[batch(fleetGeometry(kind,true),room),batch(fleetGeometry(kind,false),room)]);
  }
  const wheels=batch(wheelGeometry(true),min(total,40)*8),rolling=new Map<number,number>();
  const shade=new T.InstancedMesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),new T.MeshBasicMaterial({map:shadow,transparent:true,depthWrite:false}),total);
  shade.instanceMatrix.setUsage(T.DynamicDrawUsage);shade.frustumCulled=false;shade.count=0;shade.renderOrder=1;group.add(shade);trash.push(shade,shade.geometry,shade.material as T.Material);
  const lamps=new Map([...batches].map(([k,pair])=>[k,fleetLamps(pair[1].mesh.geometry)]));
  // Glare: one soft spot per lamp, brightest when it points at the driver.
  const most=total*4,glare=new T.BufferGeometry(),attribute=(size:number)=>new T.BufferAttribute(new Float32Array(most*size),size).setUsage(T.DynamicDrawUsage);
  const spot=attribute(3),tint=attribute(3),wide=attribute(1);glare.setAttribute("position",spot);glare.setAttribute("tint",tint);glare.setAttribute("wide",wide);
  const shine=new T.ShaderMaterial({uniforms:{tall:{value:1}},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`attribute vec3 tint;attribute float wide;uniform float tall;varying vec3 vTint;
      void main(){vec4 p=modelViewMatrix*vec4(position,1.);float d=max(.5,-p.z);p.xyz*=1.-min(.5,.55/d);
      gl_Position=projectionMatrix*p;float size=wide*projectionMatrix[1][1]*tall*.5/d,least=tall*.006;
      // Far off a lamp stays a clear point of light instead of vanishing.
      gl_PointSize=clamp(size,least,tall*.34);vTint=tint*min(1.,.35+size/least*.65)*exp(-d*.0011);}`,
    fragmentShader:`varying vec3 vTint;void main(){vec2 q=gl_PointCoord*2.-1.;float r=length(q);if(r>1.)discard;
      float core=exp(-r*r*34.)*1.5,halo=(1.-r)*(1.-r)*exp(-r*2.2)*.34;gl_FragColor=vec4(vTint*(core+halo),1.);}`});
  const flare=new T.Points(glare,shine);flare.frustumCulled=false;flare.renderOrder=905;flare.name="Traffic lamps";
  flare.onBeforeRender=gl=>{shine.uniforms.tall.value=gl.getCurrentViewport(port).w};group.add(flare);trash.push(glare,shine);
  // Light on the road: a pair of beams ahead. It brightens the asphalt that is there,
  // grain, paint and all, instead of laying a flat colour over it.
  const pool=new T.InstancedMesh(new T.PlaneGeometry(1,1,1,1).rotateX(-Math.PI/2),new T.ShaderMaterial({uniforms:{power:night},transparent:true,depthWrite:false,blending:T.CustomBlending,blendSrc:T.DstColorFactor,blendDst:T.OneFactor,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,
    vertexShader:"varying vec2 v;varying float vFar;void main(){v=uv;vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);vFar=-p.z;gl_Position=projectionMatrix*p;}",
    fragmentShader:`varying vec2 v;varying float vFar;uniform float power;void main(){float t=1.-v.y,x=(v.x-.5)*2.;
      float w=.16+.62*t,a=exp(-pow((x-.17)/w,2.)*2.2)+exp(-pow((x+.17)/w,2.)*2.2);
      float along=smoothstep(0.,.10,t)*pow(1.-t,1.5)*(1.+1.4*exp(-t*7.));
      gl_FragColor=vec4(vec3(1.,.93,.78)*a*along*2.5*power*(1.-smoothstep(120.,200.,vFar))*smoothstep(2.,13.,vFar),1.);}`}),total);
  pool.instanceMatrix.setUsage(T.DynamicDrawUsage);pool.frustumCulled=false;pool.count=0;pool.renderOrder=904;pool.name="Traffic beams";group.add(pool);trash.push(pool,pool.geometry,pool.material as T.Material);
  const paint=kinds.map((k,i)=>new T.Color(fleet[k].paints[(i*5+(i>>3))%fleet[k].paints.length]));
  const state=kinds.map(()=>({x:NaN,z:0,yaw:0,turn:0,lean:0,roll:0,brake:0,front:0,wait:0}));
  const pose:{x:number;z:number;y?:number;yaw:number;vx:number;vz:number}={x:0,z:0,y:0,yaw:0,vx:0,vz:0},o=new T.Object3D(),wheel=new T.Matrix4(),spin=new T.Matrix4(),m=new T.Matrix4(),ahead=new T.Vector3(),size=new T.Vector3();o.rotation.order="YXZ";
  const lamp=new T.Vector3(),toEye=new T.Vector3();
  return {
    group,night,
    update(sim:Drive,camera:T.Camera,dt:number,controls?:Controls){
      const near=realReach(controls);
      const reach=openAir(map)?520:240,counts=new Map<number,[number,number]>();rolling.clear();let wheelCount=0,shades=0,lit=0,pools=0;const on=night.value;camera.getWorldDirection(ahead);
      for(let i=0;!sim.closedCourse&&i<total;i++){
        const s=state[i],k=kinds[i],kind=fleet[k],rough=sim.traffic[i];
        // Most vehicles are far away, and a rough look is enough to leave them out.
        if(map==="kaido"&&abs(rough.x-camera.position.x)+abs(rough.z-camera.position.z)>reach*1.42+20){s.x=NaN;continue}
        sim.renderTraffic(i,pose);
        const dx=pose.x-camera.position.x,dz=pose.z-camera.position.z,d=hypot(dx,dz);
        if(d>reach){s.x=NaN;continue}
        const wreck=sim.wrecks.get(i);
        const moved=Number.isNaN(s.x)?0:hypot(pose.x-s.x,pose.z-s.z);let swing=pose.yaw-s.yaw;swing=atan2(sin(swing),cos(swing));
        if(dt>0&&moved<6){
          s.roll+=moved/kind.wheel;s.turn+=((moved>.001?swing/dt:0)-s.turn)*(1-exp(-4*dt));
          const rate=sim.traffic[i].rate;if(wreck){s.turn=0;s.brake=wreck.age%1<.5?1:0}else s.brake+=(Number(rate<.93&&rate<=(s.brake>.5?.97:.93))-s.brake)*(1-exp(-10*dt));
        }
        // Beside the car: a rush of air as it goes by, or a horn when kept waiting.
        const rx=pose.x-sim.x,rz=pose.z-sim.z,apart=hypot(rx,rz);
        if(apart<16&&abs((pose.y??0)-sim.rideHeight)<4&&!(map==="kaido"&&i>=openTraffic)){
          const along=-(rx*sin(sim.yaw)+rz*cos(sim.yaw)),across=rx*cos(sim.yaw)-rz*sin(sim.yaw),closing=hypot(pose.vx-sim.vx,pose.vz-sim.vz),heavy=kind.height>2.5;
          if(s.front>0&&along<=0&&closing>11&&abs(across)<8)passBy(across/5,min(1,closing/48)*(1-abs(across)/9),heavy);
          s.front=along;
          const blocked=sim.traffic[i].rate<.05&&sim.speed<4&&-(rx*sin(pose.yaw)+rz*cos(pose.yaw))>0&&!isBike(kind);
          s.wait=blocked?s.wait+dt:0;if(s.wait>3.2+(i%5)*.7){s.wait=-4-(i%3);hornBlast(across/6,1-apart/20,heavy)}
        }else{s.front=0;s.wait=0}
        s.x=pose.x;s.z=pose.z;s.yaw=pose.yaw;
        // Nothing behind the lens needs drawing, except what stands close by.
        if(d>30&&(dx*ahead.x+dz*ahead.z)<-kind.halfLength)continue;
        const speed=dt>0?min(45,moved/dt):0,pull=max(-9,min(9,speed*s.turn)),front=kind.axles[0],rear=kind.axles[kind.axles.length-1];
        const hx=sin(pose.yaw),hz=cos(pose.yaw),a=groundHeight(map,pose.x+hx*front,pose.z+hz*front,true,pose.y),b=groundHeight(map,pose.x+hx*rear,pose.z+hz*rear,true,pose.y);
        // A bike leans into the bend. Everything on four wheels leans out of it.
        s.lean+=((wreck?.side?wreck.side*1.38:isBike(kind)?-atan(pull/9.8)*.95:pull*(kind.height>2.5?.0075:.0045))-s.lean)*(1-exp(-5*dt));
        const nose=atan((a-b)/(front-rear));
        o.position.set(pose.x,a-(a-b)*front/(front-rear),pose.z);o.rotation.set(-nose,pose.yaw,0);o.scale.set(kind.halfWidth*2.75,1,kind.halfLength*2.45);
        o.position.y+=.022;o.updateMatrix();shade.setMatrixAt(shades++,o.matrix);
        o.position.y-=.022;o.scale.setScalar(1);o.rotation.z=s.lean;
        const tumble=wreck?.tumble;
        if(tumble){
          const body={half:kind.halfWidth,tall:kind.height,mass:1},roll=tumble.roll,off=kind.height/2*sin(roll);o.position.x+=off*hz;o.position.z-=off*hx;o.position.y+=tumble.raised(body)+kind.height/2*(1-cos(roll));o.rotation.z+=roll;o.rotation.x+=tumble.pitch;
        }
        o.updateMatrix();
        addMover(i,pose.x,o.position.y,pose.z,pose.yaw,kind.halfLength,d);
        // Lamps burn after dark, and brake lights at any hour.
        const places=lamps.get(k)!,dead=wreck&&wreck.force>.45;
        if((on&&!(map==="kaido"&&i>=openTraffic))||s.brake>.3)for(const [list,rear] of [[places.front,false],[places.rear,true]] as const)for(let n=0;n<list.length;n++){
          if(!rear&&(!on||dead&&n===i%2))continue;const [x,y,z,size]=list[n];
          lamp.set(x,y,z).applyMatrix4(o.matrix);toEye.subVectors(camera.position,lamp).normalize();
          const facing=(toEye.x*hx+toEye.z*hz)*(rear?-1:1);if(facing<.02||lit>=most)continue;
          const aim=rear?.35+.65*facing:.16+.84*facing**3,glow=rear?on*.34+s.brake*1.1:on*.62;
          spot.setXYZ(lit,lamp.x,lamp.y,lamp.z);wide.setX(lit,(rear?1.0+s.brake*.6:2.1)*(.75+size));
          if(rear)tint.setXYZ(lit,glow*aim,glow*aim*.045,glow*aim*.02);else tint.setXYZ(lit,glow*aim,glow*aim*.95,glow*aim*.84);lit++;
        }
        const bend=sim.traffic[i].turn;
        if(abs(bend)>.55&&!wreck&&d<160&&(sim.railwayTime*1.5+i*.37)%1<.5)for(const along of [1,-1]){
          const list=along>0?places.front:places.rear;if(!list.length)continue;const side=bend>0?1:-1;
          lamp.set(side*(abs(list[list.length-1][0])+.10),list[0][1],list[0][2]).applyMatrix4(o.matrix);toEye.subVectors(camera.position,lamp).normalize();if((toEye.x*hx+toEye.z*hz)*along<-.15||lit>=most)continue;
          spot.setXYZ(lit,lamp.x,lamp.y,lamp.z);wide.setX(lit,1.5);tint.setXYZ(lit,1.5,.55,.03);lit++;
        }
        if(on&&d<200&&!(map==="kaido"&&i>=openTraffic)&&!dead&&places.front.length){
          const reachOut=isBike(kind)?15:kind.height>2.5?25:22;
          ray.makeTranslation(0,.05,kind.halfLength+reachOut/2-.6);ray.multiply(m.makeRotationY(Math.PI));ray.scale(size.set(isBike(kind)?4.5:8.5,1,reachOut));
          pool.setMatrixAt(pools++,m.multiplyMatrices(o.matrix,ray));
        }
        let c=counts.get(k);if(!c)counts.set(k,c=[0,0]);const roll=rolls.get(k),fine=d<(roll?near:fineReach)&&(!roll||c[0]<nearMost),pair=batches.get(k)!,q=pair[fine?0:1],at=c[fine?0:1]++;
        q.mesh.setMatrixAt(at,o.matrix);q.mesh.setColorAt(at,paint[i]);q.slowing.setX(at,s.brake);q.bent.setXYZ(at,wreck?.dentX??0,wreck?.dentZ??0,wreck?.dent??0);
        if(fine&&roll){
          const spots=fleetCars[kind.model!].wheels;let w=rolling.get(k)??0;
          for(let n=0;n<4;n++){
            const [wx,wy,wz]=spots[n],steer=n<2?max(-.5,min(.5,s.turn*(front-rear)/max(3,speed))):0,left=wx<0;
            wheel.makeTranslation(wx,wy,wz);if(steer||left)wheel.multiply(m.makeRotationY(steer+(left?Math.PI:0)));wheel.multiply(spin.makeRotationX((left?-1:1)*(s.roll%(Math.PI*2))));
            roll.mesh.setMatrixAt(w,m.multiplyMatrices(o.matrix,wheel));roll.mesh.setColorAt(w++,white);
          }
          rolling.set(k,w);
        }else if(fine)for(let axle=0;axle<kind.axles.length;axle++)for(const side of kind.track?[-1,1]:[0]){
          if(wheelCount>=wheels.mesh.instanceMatrix.count)break;
          const steer=axle===0?max(-.5,min(.5,s.turn*(front-rear)/max(3,speed))):0;
          wheel.makeTranslation(side*kind.track,kind.wheel,kind.axles[axle]);if(steer)wheel.multiply(m.makeRotationY(steer));
          wheel.multiply(spin.makeRotationX(s.roll%(Math.PI*2)));wheel.scale(size.set(kind.tyre,kind.wheel,kind.wheel));
          wheels.mesh.setMatrixAt(wheelCount,m.multiplyMatrices(o.matrix,wheel));wheels.mesh.setColorAt(wheelCount++,white);
        }
      }
      for(const [k,pair] of batches)pair.forEach((q,n)=>commit(q,counts.get(k)?.[n]??0));
      flare.visible=lit>0;glare.setDrawRange(0,lit);for(const a of [spot,tint,wide]){a.clearUpdateRanges();a.addUpdateRange(0,lit*a.itemSize);a.needsUpdate=lit>0}
      pool.count=pools;pool.visible=pools>0;pool.instanceMatrix.needsUpdate=pools>0;
      for(const [k,b] of rolls)commit(b,rolling.get(k)??0);
      commit(wheels,wheelCount);shade.count=shades;shade.instanceMatrix.needsUpdate=true;
    },
    dispose(){for(const t of trash)t.dispose()},
  };
}
const white=new T.Color(1,1,1),port=new T.Vector4(),ray=new T.Matrix4();
function commit({mesh,slowing,bent}:Batch,count:number){
  mesh.count=count;mesh.visible=count>0;if(!count)return;
  for(const [a,size] of [[mesh.instanceMatrix,16],[mesh.instanceColor!,3],[slowing,1],[bent,3]] as const){a.clearUpdateRanges();a.addUpdateRange(0,count*size);a.needsUpdate=true}
}

/** Cars of every class, 4x4s, lorries, buses and motorbikes. */
export function Traffic({map,sim,night,controls}:{map:RoadMap;sim:{current:Drive};night:number;controls?:{current:Controls}}){
  const shadow=useShadow(),[shapes,setShapes]=useState<FleetShapes>();
  useEffect(()=>{let here=true;startAsset("./fleet.bin");loadFleet().catch(()=>new Map() as FleetShapes).then(s=>{finishAsset("./fleet.bin");if(here)setShapes(s)});return ()=>{here=false}},[]);
  return shapes?<Vehicles map={map} sim={sim} night={night} shadow={shadow} shapes={shapes} controls={controls}/>:null;
}
function Vehicles({map,sim,night,shadow,shapes,controls}:{map:RoadMap;sim:{current:Drive};night:number;controls?:{current:Controls};shadow:T.Texture;shapes:FleetShapes}){
  const traffic=useMemo(()=>build(map,shadow,shapes),[map,shadow,shapes]);
  useEffect(()=>()=>traffic.dispose(),[traffic]);
  useFrame(({camera},dt)=>{if(sim.current.map!==map)return;traffic.night.value=night;traffic.update(sim.current,camera,min(dt,.05),controls?.current)});
  return <primitive object={traffic.group} dispose={null}/>;
}
