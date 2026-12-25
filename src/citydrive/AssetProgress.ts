import {DefaultLoadingManager} from "three";
import type {Car,RoadMap} from "./physics";
import {shadersWarming} from "./ShaderWarmup";

export type AssetTask={name:string;loaded:number;total:number;done:boolean;decoding:boolean;pending:number;failed?:boolean};
const tasks=new Map<string,AssetTask>();
let changedAt=0;
let watching=false;
const key=(path:string)=>new URL(path,document.baseURI).href;
function changed(){changedAt=performance.now()}
function plan(path:string){
  const id=key(path);
  if(!tasks.has(id)){tasks.set(id,{name:path.split("/").pop()??path,loaded:0,total:0,done:false,decoding:false,pending:0});changed()}
  return tasks.get(id)!;
}
export function startAsset(path:string){
  if(!watching)return;
  const task=plan(path);
  task.done=false;task.failed=false;task.pending++;task.decoding=false;changed();
}
export function downloadedAsset(path:string,loaded:number,total:number){
  if(!watching)return;
  const task=plan(path);
  task.loaded=loaded;if(total>0)task.total=total;
  if(task.total>0&&task.loaded>=task.total)task.decoding=true;
  changed();
}
export function finishAsset(path:string){
  if(!watching)return;
  const task=plan(path);
  task.pending=Math.max(0,task.pending-1);
  task.done=task.pending===0;task.decoding=false;
  if(task.total>0&&task.done&&!task.failed)task.loaded=task.total;
  changed();
}
export function failAsset(path:string){
  if(!watching)return;
  plan(path).failed=true;finishAsset(path);
}
function textureRequest(url:string){
  try{
    const u=new URL(url,document.baseURI);
    return u.origin===location.origin&&/\.(webp|png|jpe?g|ktx2|avif)$/i.test(u.pathname);
  }catch{return false}
}

// Track textures loaded by Three, including each material's image decode.
const originalStart=DefaultLoadingManager.itemStart.bind(DefaultLoadingManager);
const originalEnd=DefaultLoadingManager.itemEnd.bind(DefaultLoadingManager);
const originalError=DefaultLoadingManager.itemError.bind(DefaultLoadingManager);
DefaultLoadingManager.itemStart=(url)=>{
  if(watching&&textureRequest(url))startAsset(url);
  originalStart(url);
};
DefaultLoadingManager.itemEnd=(url)=>{
  if(watching&&textureRequest(url)&&tasks.has(key(url))){
    const task=plan(url);
    const entries=performance.getEntriesByName(key(url)) as PerformanceResourceTiming[];
    const size=entries.at(-1)?.decodedBodySize??0;
    if(!task.failed&&size>0){task.loaded=size;task.total=size}
    finishAsset(url);
  }
  originalEnd(url);
};
DefaultLoadingManager.itemError=url=>{
  if(watching&&textureRequest(url)&&tasks.has(key(url)))plan(url).failed=true;
  originalError(url);
};

let sceneReady=false;
export function prepareStartupAssets(car:Car,map:RoadMap){
  if(watching)return;
  watching=true;
  plan("./near.glb");
  if(car==="porsche"){
    if(["kaido","wilds","valley","alpine","dunes","snow"].includes(map)){
      plan("./exterior.glb");plan("./porsche-front-grille.glb");
    }else plan("./porsche_911_with_interior.glb");
  }else plan("./garage/"+car+".glb");
  plan("./moon.png");
}
export function markSceneReady(){sceneReady=true;changed()}
export function assetFraction(task:AssetTask){
  if(task.done)return 1;
  return task.total>0?Math.min(.97,task.loaded/task.total):0;
}
export function startupSnapshot(){
  const entries=[...tasks.values()],settled=entries.filter(t=>t.done).length,completed=entries.filter(t=>t.done&&!t.failed).length;
  const loaded=entries.reduce((n,t)=>n+t.loaded,0);
  const total=entries.reduce((n,t)=>n+t.total,0);
  // Each discovered resource contributes its measured download fraction; the
  // final resource represents the actual first rendered scene.
  const sum=entries.reduce((n,t)=>n+assetFraction(t),0)+Number(sceneReady);
  const count=entries.length+1;
  const complete=sceneReady&&!shadersWarming()&&settled===entries.length&&performance.now()-changedAt>200;
  if(complete)watching=false;
  const percent=complete?100:Math.min(99,Math.floor(sum/count*100));
  const active=entries.find(t=>!t.done&&t.pending>0&&t.total>0&&t.loaded<t.total)??entries.find(t=>!t.done&&t.pending>0);
  const label=complete?"Ready":active?.decoding?"Preparing "+active.name:active?"Loading "+active.name:
    sceneReady?"Finishing scenery and textures…":"Preparing game engine…";
  return {percent,completed,totalItems:entries.length,skipped:settled-completed,loaded,total,label,complete,waiting:sum===0};
}
