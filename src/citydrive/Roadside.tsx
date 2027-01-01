import {useEffect,useMemo} from "react";
import {useFrame} from "@react-three/fiber";
import * as T from "three";
import {impactAudio} from "./audio";
import type {Controls} from "./DriveScene";
import {cityMask,nearPad,nearestRoad,openGround,openHouses,openPoles,openRoads,terrainAt} from "./OpenWorldMap";
import {vehicleSpecs,type Drive} from "./physics";

const {abs,cos,floor,hypot,max,min,sin}=Math;
const hash=(a:number,b:number)=>{let h=Math.imul(a|0,374761393)+Math.imul(b|0,668265263)|0;h=Math.imul(h^h>>>13,1274126177);return ((h^h>>>16)>>>0)/4294967296};
type Post={x:number;y:number;z:number;yaw:number};
/** Plastic marker posts where a road has no guardrail. */
function posts(){
  const list:Post[]=[];
  for(const road of openRoads){
    if(road.kind!=="main"&&road.kind!=="lane")continue;
    for(let i=2,next=20;i<road.x.length-2;i++){
      if(road.s[i]<next)continue;next=road.s[i]+34;
      if(road.rail[i]||road.tunnel[i]||road.joints.some(j=>abs(road.s[i]-road.s[j])<30))continue;
      const dx=road.x[i+1]-road.x[i-1],dz=road.z[i+1]-road.z[i-1],l=hypot(dx,dz);
      for(const side of [-1,1]){
        const x=road.x[i]-dz/l*side*(road.half+1.05),z=road.z[i]+dx/l*side*(road.half+1.05),hit=nearestRoad(x,z);
        if(!hit||hit.edge<.9||cityMask(x,z)>.2||nearPad(x,z,2)||openHouses.some(h=>hypot(h.x-x,h.z-z)<10)||openPoles.some(p=>hypot(p.x-x,p.z-z)<1.5))continue;
        list.push({x,y:openGround(x,z)-.05,z,yaw:Math.atan2(dx,dz)});
      }
    }
  }
  return list;
}
type Loose={x:number;y:number;z:number;vx:number;vy:number;vz:number;rx:number;rz:number;ry:number;wx:number;wz:number;age:number};

function build(){
  const group=new T.Group(),trash:{dispose():void}[]=[],keep=<V extends {dispose():void}>(v:V)=>{trash.push(v);return v},list=posts(),cells=new Map<string,number[]>(),cell=64;group.name="Roadside";
  list.forEach((p,i)=>{const k=floor(p.x/cell)+":"+floor(p.z/cell),c=cells.get(k);if(c)c.push(i);else cells.set(k,[i])});
  // One mesh: a white blade with a dark band and an orange reflector.
  const shape=()=>{
    const parts=[[0,.95,.105,.035,"#dcdcd4"],[.70,.15,.112,.042,"#17191b"],[.735,.085,.06,.05,"#ff6a13"]] as const,position:number[]=[],normal:number[]=[],color:number[]=[],c=new T.Color();
    for(const [from,high,wide,deep,tone] of parts){const b=new T.BoxGeometry(wide,high,deep).translate(0,from+high/2,0).toNonIndexed();position.push(...b.attributes.position.array);normal.push(...b.attributes.normal.array);c.set(tone);for(let i=0;i<b.attributes.position.count;i++)color.push(c.r,c.g,c.b);b.dispose()}
    const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(position,3));g.setAttribute("normal",new T.Float32BufferAttribute(normal,3));g.setAttribute("color",new T.Float32BufferAttribute(color,3));return g;
  };
  const room=220,mesh=keep(new T.InstancedMesh(keep(shape()),keep(new T.MeshLambertMaterial({vertexColors:true})),room));mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.frustumCulled=false;mesh.receiveShadow=true;mesh.count=0;group.add(mesh);
  // Leaves: a few hundred lie around the car and only move when it stirs them.
  const n=300,span=46,leaf=new T.BufferGeometry();
  leaf.setAttribute("position",new T.Float32BufferAttribute([-.030,0,0,0,.006,-.052,.030,0,0,0,.006,.052],3));leaf.setAttribute("normal",new T.Float32BufferAttribute([0,1,0,0,1,0,0,1,0,0,1,0],3));leaf.setIndex([0,3,1,1,3,2]);keep(leaf);
  const leaves=keep(new T.InstancedMesh(leaf,keep(new T.MeshLambertMaterial({side:T.DoubleSide})),n)),tones=["#7a4a1e","#9a6a24","#5f3a1c","#8a7a2c","#6d5a2a","#a5501f"].map(c=>new T.Color(c));
  leaves.instanceMatrix.setUsage(T.DynamicDrawUsage);leaves.frustumCulled=false;for(let i=0;i<n;i++)leaves.setColorAt(i,tones[i%tones.length]);group.add(leaves);
  const lx=new Float32Array(n),ly=new Float32Array(n),lz=new Float32Array(n),lv=new Float32Array(n*3),turn=new Float32Array(n*2),awake=new Uint8Array(n),home=new Int32Array(n*2).fill(1<<30);
  const loose=new Map<number,Loose>(),o=new T.Object3D();let shown="",dirty=true;
  return {
    group,
    update(s:Drive,c:Controls,dt:number,shake:(amount:number)=>void){
      const spec=vehicleSpecs[c.car],sn=sin(s.yaw),cs=cos(s.yaw),fast=hypot(s.vx,s.vz),ci=floor(s.x/cell),cj=floor(s.z/cell);
      // ---- Posts ----
      for(let j=cj-1;j<=cj+1;j++)for(let i=ci-1;i<=ci+1;i++)for(const k of cells.get(i+":"+j)??[]){
        if(loose.has(k)||fast<1.2)continue;const p=list[k],dx=p.x-s.x,dz=p.z-s.z,across=dx*cs-dz*sn,along=dx*sn+dz*cs;
        if(abs(across)>spec.halfWidth+.08||abs(along)>spec.halfLength+.08)continue;
        const spinny=hash(k,3)-.5;
        loose.set(k,{x:p.x,y:p.y,z:p.z,vx:s.vx*.92+cs*across*2.2,vy:1.6+min(6,fast*.17),vz:s.vz*.92-sn*across*2.2,rx:0,rz:0,ry:p.yaw,wx:-fast*.55,wz:spinny*fast*.8,age:0});
        s.vx*=.992;s.vz*=.992;impactAudio(min(.24,.07+fast*.004),false,across/spec.halfWidth);shake(min(.3,.10+fast*.004));
      }
      for(const [k,p] of loose){
        p.age+=dt;const g=openGround(p.x,p.z,s.rideHeight)+.04;
        if(p.age<9&&(p.y>g+.01||hypot(p.vx,p.vz)>.12)){
          p.vy-=9.81*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;p.rx+=p.wx*dt;p.rz+=p.wz*dt;dirty=true;
          if(p.y<g){p.y=g;p.vy=abs(p.vy)>1.1?-p.vy*.36:0;const rub=Math.exp(-(p.vy?2:5)*dt);p.vx*=rub;p.vz*=rub;p.wx*=p.vy?.8:rub;p.wz*=p.vy?.8:rub;if(!p.vy){const flat=Math.round(p.rx/Math.PI-.5)*Math.PI+Math.PI/2;p.rx+=(flat-p.rx)*(1-Math.exp(-9*dt));p.rz*=Math.exp(-6*dt)}}
        }
        // Road crews put it back once nobody is looking.
        if(p.age>45&&hypot(p.x-s.x,p.z-s.z)>260&&hypot(list[k].x-s.x,list[k].z-s.z)>260){loose.delete(k);dirty=true}
      }
      if(shown!==ci+":"+cj){shown=ci+":"+cj;dirty=true}
      if(dirty){
        dirty=false;let count=0;
        for(let j=cj-3;j<=cj+3;j++)for(let i=ci-3;i<=ci+3;i++)for(const k of cells.get(i+":"+j)??[]){
          if(count>=room)break;const q=loose.get(k),p=list[k];
          if(q){o.position.set(q.x,q.y,q.z);o.rotation.set(q.rx,q.ry,q.rz,"YXZ")}else{o.position.set(p.x,p.y,p.z);o.rotation.set(0,p.yaw,0,"YXZ")}
          o.scale.setScalar(1);o.updateMatrix();mesh.setMatrixAt(count++,o.matrix);
        }
        mesh.count=count;mesh.instanceMatrix.needsUpdate=true;
      }
      // ---- Leaves ----
      leaves.visible=c.quality!=="low";if(!leaves.visible)return;let touched=false;
      for(let i=0;i<n;i++){
        // Each leaf belongs to a square that wraps round with the car.
        const u=hash(i,11)*span,v=hash(i,23)*span,a=floor((s.x-u)/span+.5),b=floor((s.z-v)/span+.5);
        if(home[i*2]!==a||home[i*2+1]!==b){
          home[i*2]=a;home[i*2+1]=b;const x=a*span+u+(hash(a*7+i,b)-.5)*9,z=b*span+v+(hash(a,b*7+i)-.5)*9,hit=nearestRoad(x,z,s.rideHeight);
          const lies=!!hit&&hit.edge<2.4&&!hit.road.tunnel[hit.index]&&cityMask(x,z)<.1&&z<1380&&(hit.edge>-1.8||hash(i+a,b)<.35);
          lx[i]=x;lz[i]=z;ly[i]=lies?openGround(x,z,s.rideHeight)+.012:-60;awake[i]=0;turn[i*2]=hash(i,a+b)*6.28;turn[i*2+1]=0;lv[i*3]=lv[i*3+1]=lv[i*3+2]=0;touched=true;
        }else if(!awake[i]){
          if(fast<6||ly[i]<-50)continue;
          const dx=lx[i]-s.x,dz=lz[i]-s.z,across=dx*cs-dz*sn,along=dx*sn+dz*cs;
          // The bow wave pushes them aside, the wake sucks them after the car.
          if(abs(across)<2.1&&along>-2.9&&along<4.2){const k=min(1.5,fast/24),r=hash(i,floor(s.x*3));awake[i]=1;lv[i*3]=s.vx*(.16+.22*r)+cs*Math.sign(across||1)*(1.1+2.4*r)*k;lv[i*3+1]=(1.1+2.6*hash(i,floor(s.z*3)))*k;lv[i*3+2]=s.vz*(.16+.22*r)-sn*Math.sign(across||1)*(1.1+2.4*r)*k}
          else continue;
        }
        if(awake[i]){
          const drag=Math.exp(-1.9*dt);lv[i*3]*=drag;lv[i*3+2]*=drag;lv[i*3+1]=max(-1.15,lv[i*3+1]-3.4*dt);
          lx[i]+=(lv[i*3]+sin(turn[i*2]*2.1)*.35)*dt;lz[i]+=(lv[i*3+2]+cos(turn[i*2]*1.7)*.35)*dt;ly[i]+=lv[i*3+1]*dt;turn[i*2]+=(3+i%5)*dt;turn[i*2+1]+=(5+i%7)*dt;touched=true;
          const g=(nearestRoad(lx[i],lz[i],s.rideHeight)?openGround(lx[i],lz[i],s.rideHeight):terrainAt(lx[i],lz[i]))+.012;if(ly[i]<=g&&lv[i*3+1]<0){ly[i]=g;awake[i]=0;turn[i*2+1]=0}
        }
        o.position.set(lx[i],ly[i],lz[i]);o.rotation.set(turn[i*2+1],turn[i*2],turn[i*2+1]*.7,"YXZ");o.scale.setScalar(.8+hash(i,5)*.7);o.updateMatrix();leaves.setMatrixAt(i,o.matrix);
      }
      if(touched)leaves.instanceMatrix.needsUpdate=true;
    },
    dispose(){for(const t of trash)t.dispose()},
  };
}

/** Small things beside the open world's roads that notice the car. */
export function Roadside({sim,controls,shake}:{sim:{current:Drive};controls:{current:Controls};shake:(amount:number)=>void}){
  const side=useMemo(build,[]);
  useEffect(()=>()=>side.dispose(),[side]);
  useFrame((_,dt)=>{if(sim.current.map==="kaido")side.update(sim.current,controls.current,min(dt,.05),shake)});
  return <primitive object={side.group} dispose={null}/>;
}
