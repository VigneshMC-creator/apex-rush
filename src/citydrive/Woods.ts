import * as T from "three";
import {createForest,leafTint,type ForestOptions} from "./Forest";
import type {Controls} from "./DriveScene";

/** Kinds: 0 cedar (or palm), 1 broadleaf, 2 pine, 3 shrub, 4 cherry in blossom. */
export type Planted={x:number;y:number;z:number;height:number;kind:0|1|2|3|4;turn:number;tone:number};
type Forest=ReturnType<typeof createForest>;
const {floor,hypot,max}=Math;
const nearCapacity=420,casterCapacity=900;
/** Trees further from the car than this cast no shadow. */
export const shadowReach=92;
/** Kind, brightness, which photograph, and whether it is mirrored. */
const leafOf=(t:Planted)=>[t.kind,.78+t.tone*.44,t.turn>3.14?1:0,floor(t.turn*2.7)%2?1:-1] as const;
const treeCard=()=>new T.PlaneGeometry(1,1).translate(0,.5,0);

/** Distant trees: one photographed card each, drawn as a single mesh. */
export function grovePictures(forest:Forest,card:T.BufferGeometry,trees:readonly Planted[]){
  const g=new T.InstancedBufferGeometry();g.index=card.index;
  for(const k of ["position","normal","uv"] as const)g.setAttribute(k,card.attributes[k]);
  const tree=new Float32Array(trees.length*4),leaf=new Float32Array(trees.length*4),box=new T.Box3(),p=new T.Vector3();
  trees.forEach((t,k)=>{tree.set([t.x,t.y-.1,t.z,t.height],k*4);leaf.set(leafOf(t),k*4);box.expandByPoint(p.set(t.x,t.y,t.z));box.expandByPoint(p.set(t.x,t.y+t.height,t.z))});
  g.setAttribute("tree",new T.InstancedBufferAttribute(tree,4));g.setAttribute("leaf",new T.InstancedBufferAttribute(leaf,4));
  g.instanceCount=trees.length;g.boundingSphere=box.getBoundingSphere(new T.Sphere());g.boundingSphere.radius+=10;
  const mesh=new T.Mesh(g,forest.cards);mesh.receiveShadow=true;return mesh;
}

/** Full models around the car, and the cards that cast its trees' shadows. */
export function nearTrees(forest:Forest,parent:T.Object3D){
  const card=treeCard(),dummy=new T.Object3D(),tint=new T.Color();
  const models=forest.kinds.map(g=>{
    const m=new T.InstancedMesh(g,forest.material,nearCapacity);m.count=0;m.frustumCulled=false;m.receiveShadow=true;
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);m.setColorAt(0,tint);m.instanceColor!.setUsage(T.DynamicDrawUsage);parent.add(m);return m;
  });
  const dynamic=()=>new T.InstancedBufferAttribute(new Float32Array(casterCapacity*4),4).setUsage(T.DynamicDrawUsage) as T.InstancedBufferAttribute;
  const spots=dynamic(),leaves=dynamic(),g=new T.InstancedBufferGeometry();g.index=card.index;
  for(const k of ["position","normal","uv"] as const)g.setAttribute(k,card.attributes[k]);
  g.setAttribute("tree",spots);g.setAttribute("leaf",leaves);g.instanceCount=0;
  const casters=new T.Mesh(g,forest.unseen);casters.customDepthMaterial=forest.depth;casters.castShadow=true;casters.frustumCulled=false;parent.add(casters);
  return {
    card,
    refresh(x:number,z:number,near:number,around:(visit:(t:Planted)=>void)=>void){
      const counts=[0,0,0,0,0],keepOut=near+13;let cast=0;
      around(t=>{
        const apart=hypot(t.x-x,t.z-z);if(apart>shadowReach)return;
        if(cast<casterCapacity){spots.setXYZW(cast,t.x,t.y-.1,t.z,t.height);leaves.setXYZW(cast++,...leafOf(t))}
        if(apart>keepOut||counts[t.kind]>=nearCapacity)return;
        dummy.position.set(t.x,t.y-.1,t.z);dummy.rotation.y=t.turn;dummy.scale.setScalar(t.height);dummy.updateMatrix();
        const m=models[t.kind],k=counts[t.kind]++,tone=.78+t.tone*.44;m.setMatrixAt(k,dummy.matrix);m.setColorAt(k,leafTint(tone,t.kind,tint));
      });
      g.instanceCount=cast;for(const q of [spots,leaves]){q.clearUpdateRanges();q.addUpdateRange(0,cast*4);q.needsUpdate=true}
      models.forEach((m,k)=>{m.count=counts[k];m.visible=counts[k]>0;
        m.instanceMatrix.clearUpdateRanges();m.instanceMatrix.addUpdateRange(0,counts[k]*16);m.instanceMatrix.needsUpdate=true;
        m.instanceColor!.clearUpdateRanges();m.instanceColor!.addUpdateRange(0,counts[k]*3);m.instanceColor!.needsUpdate=true});
    },
    dispose(){card.dispose();g.dispose();for(const m of models)m.dispose()},
  };
}

const reach={low:{near:22,far:330},medium:{near:38,far:560},high:{near:46,far:760}} as const;
const bucket=32,patch=144;
/** Trees for a region whose planting is known in advance, added in groups. */
export function createWoods(gl:T.WebGLRenderer,scan:T.Texture,options:ForestOptions={}){
  const hide={value:38},sun={value:new T.Vector3(0,1,0)},time={value:0},group=new T.Group();group.name="Woods";
  const forest=createForest(gl,scan.image as HTMLImageElement,hide,sun,{...options,time}),near=nearTrees(forest,group);
  const buckets=new Map<string,Planted[]>(),groves=new Map<string,{meshes:T.Mesh[];trees:readonly Planted[]}>();
  const key=(x:number,z:number,size:number)=>floor(x/size)+":"+floor(z/size);
  let lastX=1e9,lastZ=1e9,lastNear=0,stale=true;
  return {
    group,time,sun,
    plant(id:string,trees:readonly Planted[]){
      const squares=new Map<string,Planted[]>();
      const put=(map:Map<string,Planted[]>,k:string,t:Planted)=>{const list=map.get(k);if(list)list.push(t);else map.set(k,[t])};
      for(const t of trees){put(squares,key(t.x,t.z,patch),t);put(buckets,key(t.x,t.z,bucket),t)}
      const meshes=[...squares.values()].map(list=>grovePictures(forest,near.card,list));
      for(const m of meshes)group.add(m);
      groves.set(id,{meshes,trees});stale=true;
    },
    fell(id:string){
      const grove=groves.get(id);if(!grove)return;groves.delete(id);
      for(const m of grove.meshes){group.remove(m);m.geometry.dispose()}
      const gone=new Set(grove.trees);
      for(const k of new Set(grove.trees.map(t=>key(t.x,t.z,bucket)))){
        const left=buckets.get(k)!.filter(t=>!gone.has(t));if(left.length)buckets.set(k,left);else buckets.delete(k);
      }
      stale=true;
    },
    /** Returns true when the trees that cast shadows have changed. */
    update(x:number,z:number,quality:Controls["quality"],now:number){
      const range=reach[quality];time.value=now;hide.value=range.near;
      for(const {meshes} of groves.values())for(const m of meshes){
        const b=m.geometry.boundingSphere!;m.visible=max(0,hypot(b.center.x-x,b.center.z-z)-b.radius)<range.far;
      }
      if(!stale&&hypot(x-lastX,z-lastZ)<7&&lastNear===range.near)return false;
      stale=false;lastX=x;lastZ=z;lastNear=range.near;
      near.refresh(x,z,range.near,visit=>{
        for(let b=floor((z-shadowReach)/bucket);b<=floor((z+shadowReach)/bucket);b++)
          for(let a=floor((x-shadowReach)/bucket);a<=floor((x+shadowReach)/bucket);a++)buckets.get(a+":"+b)?.forEach(visit);
      });
      return true;
    },
    dispose(){for(const {meshes} of groves.values())for(const m of meshes)m.geometry.dispose();near.dispose();forest.dispose()},
  };
}
export type Woods=ReturnType<typeof createWoods>;
