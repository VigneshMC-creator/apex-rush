import * as T from "three";
/** Matches the layer in Display.ts, which imports this file's neighbours. */
const heroLayer=3;

type Program={isReady():boolean};
/** Drops every shader that is ready, and every one that a change of car has thrown away meanwhile: nobody waits
 * for those, and the graphics chip must not be asked about them. Tells whether any is still being built. */
export function allReady(gl:Pick<T.WebGLRenderer,"info">,waiting:Set<Program>){
  const alive=new Set((gl.info.programs??[]) as unknown as Program[]);
  for(const p of waiting){if(alive.has(p)&&!p.isReady())return false;waiting.delete(p)}return true;
}
/** Views prepared for the present light and weather: true is inside the cabin. */
const prepared=new Set<boolean>();
export const viewPrepared=(inside:boolean)=>prepared.has(inside);
export const forgetViews=()=>prepared.clear();
/** Starts every shader in the scene at once. Drivers then compile them side by
 * side, instead of freezing the game for each one on its first appearance. */
export function startShaders(gl:T.WebGLRenderer,scene:T.Scene,camera:T.Camera,other=false){
  // Reflections use their own version of each shader, so start those as well.
  // The world is always drawn into an image, never straight to the screen, so
  // one version of every shader serves the view, the mirrors and reflections.
  const before=gl.getRenderTarget(),small=new T.WebGLRenderTarget(16,16,{type:T.HalfFloatType});
  // The number of lights is part of every shader. The world never sees the
  // cabin's own lights, so only the car itself needs a second look with them.
  const cabin=scene.getObjectByName("Cabin"),rig=scene.getObjectByName("Rig"),shown=!!cabin?.visible,want=other?!shown:shown,mask=camera.layers.mask;
  gl.setRenderTarget(small);
  try{
    if(cabin)cabin.visible=want;
    camera.layers.disable(heroLayer);gl.compile(scene,camera);
    if(rig&&want){camera.layers.set(heroLayer);gl.compile(rig,camera,scene)}
  }finally{camera.layers.mask=mask}
  gl.setRenderTarget(before);
  if(cabin)cabin.visible=shown;
  prepared.add(want);
  small.dispose();
  // One material can need several shaders, so ask the renderer for all of them.
  const programs=new Set((gl.info.programs??[]) as unknown as Program[]),size=programs.size;
  return {size,ready:()=>allReady(gl,programs)};
}
/** The same for the side not in view, during a drive: a few objects a frame. The cabin brings
 * lamps of its own, which means another version of every shader in the world, and a hundred
 * of them at once held the picture for half a second. */
function easeShaders(gl:T.WebGLRenderer,scene:T.Scene,camera:T.Camera,lamp?:T.Object3D,lit=false){
  const cabin=scene.getObjectByName("Cabin"),want=lamp?!!cabin?.visible:!cabin?.visible,small=new T.WebGLRenderTarget(16,16,{type:T.HalfFloatType}),todo:T.Object3D[]=[],kinds=new Set<string>();
  const inside=new Set<T.Object3D>();cabin?.traverse(o=>{inside.add(o)});
  // One object for every kind of material and mesh is enough.
  scene.traverse(o=>{
    const m=(o as T.Mesh).material;if(!m||!lamp&&!want&&inside.has(o))return;
    const mesh=o as T.InstancedMesh,kind=[m].flat().map(q=>q.uuid).join()+(mesh.isInstancedMesh?"i"+!!mesh.instanceColor:"")+o.receiveShadow+Object.keys(mesh.geometry.attributes).length;
    if(!kinds.has(kind)){kinds.add(kind);todo.push(o)}
  });
  const seen=new Set<Program>(),batch=lamp?1:3;let drained=false,rest=0;
  return {
    /** Starts the next few, or many at once when somebody waits for them. True once every shader has been started and is finished. */
    step(hurry=false){
      const before=gl.getRenderTarget(),mask=camera.layers.mask,shown=!!cabin?.visible,known=gl.info.programs?.length??0;
      if(todo.length){
        // One at a time for the lamp: the driver gets to finish each before it is given another.
        if(lamp){if(seen.size){if(!allReady(gl,seen))return false;rest=3}if(rest-->0)return false}
        gl.setRenderTarget(small);if(cabin)cabin.visible=want;camera.layers.enable(heroLayer);const glows=!!lamp?.visible;if(lamp)lamp.visible=lit;
        try{const from=performance.now();while(todo.length&&performance.now()-from<(hurry?9:3)&&(gl.info.programs?.length??0)-known<(hurry?10:batch)){const o=todo.pop()!;const family=o.children;o.children=[];try{gl.compile(o,camera,scene)}finally{o.children=family}}}
        finally{camera.layers.mask=mask;if(cabin)cabin.visible=shown;if(lamp)lamp.visible=glows;gl.setRenderTarget(before)}
        if(lamp)for(const p of ((gl.info.programs??[]) as unknown as Program[]).slice(known))seen.add(p);
        return false;
      }
      if(!drained){drained=true;small.dispose();for(const p of (gl.info.programs??[]) as unknown as Program[])seen.add(p)}
      if(!allReady(gl,seen))return false;
      if(!lamp)prepared.add(want);return true;
    },
    cancel(){if(!drained)small.dispose()},
  };
}
/** The headlamp is a light, and the number of lights is part of every shader. Turning it on for the
 * first time used to hold the picture for seconds. The versions for the other state are made ready
 * during the drive, a few a frame, whenever something new has been loaded. */
export function createLampWarmup(){
  let job:ReturnType<typeof easeShaders>|null=null,doing="",beat=0,cabin:T.Object3D|undefined,lamp:T.Object3D|undefined;
  // What has been made ready once stays ready, however often the view changes.
  const done=new Set<string>();
  return {
    step(gl:T.WebGLRenderer,scene:T.Scene,camera:T.Camera,what:string){
      // Looking a name up goes through the whole scene, so only now and then.
      if(beat++%40===0){lamp=scene.getObjectByName("Headlamp");cabin=scene.getObjectByName("Cabin")}if(!lamp||waits.length)return;
      const key=what+!!cabin+!!cabin?.visible;if(done.has(key)){if(job){job.cancel();job=null;doing=""}return}
      if(key!==doing||!job){job?.cancel();job=easeShaders(gl,scene,camera,lamp,!lamp.visible);doing=key}
      if(job.step()){job=null;done.add(key);doing=""}
    },
    // The scene is taken apart and put together again whenever something large is loaded. Start afresh then.
    dispose(){job?.cancel();job=null;done.clear();doing="";beat=0;lamp=cabin=undefined},
  };
}
let warming=false,readyFor="";
/** The map whose scenery has been fully prepared. */
export const preparedMap=()=>readyFor;
export const setPreparedMap=(map:string)=>{readyFor=map};
export const shadersWarming=()=>warming;
export const setShadersWarming=(value:boolean)=>{warming=value};

type Wait={name:string;promise:Promise<void>;done:()=>void;since:number;
  /** Somebody has pressed the key and looks at "Preparing view". Then speed comes before a perfectly even picture. */
  hurry?:boolean;warm?:ReturnType<typeof easeShaders>;compiled?:boolean;textures?:T.Texture[]};
const waits:Wait[]=[];let beat=0;
/** Resolves once the named part of the scene can be shown without a stall. */
export function partReady(name:string,hurry=false){
  // Whoever asks while the part is being prepared waits for the same work.
  const same=waits.find(w=>w.name===name);if(same){same.hurry||=hurry;return same.promise}
  let done=()=>{};const promise=new Promise<void>(resolve=>{done=resolve});
  waits.push({name,promise,done,since:performance.now(),hurry});return promise;
}
/** Whether the graphics card has this picture already. Going through all of a cabin's pictures again at every change
 * of light kept people waiting for fourteen seconds. */
export const onCard=(gl:{properties:{get(o:unknown):unknown}},t:T.Texture)=>t.version>0&&(gl.properties.get(t) as {__version?:number}).__version===t.version;
/** Called once a frame. Prepares newly loaded parts while the drive goes on:
 * shaders compile side by side and pictures go to the graphics card one at a time. */
export function prepareParts(gl:T.WebGLRenderer,scene:T.Scene,camera:T.Camera){
  const w=waits[0];if(!w)return;
  const part=scene.getObjectByName(w.name);let mounted=false;
  part?.traverse(o=>{if((o as T.Mesh).isMesh)mounted=true});
  const late=performance.now()-w.since>40000;
  if(!mounted&&!late)return;
  if(!w.warm&&!late){
    w.warm=easeShaders(gl,scene,camera);
    const found=new Set<T.Texture>();
    part!.traverse(o=>{
      const material=(o as T.Mesh).material;
      for(const m of Array.isArray(material)?material:material?[material]:[])
        for(const v of Object.values(m)){
          const t=v as T.Texture|null;
          if(t?.isTexture&&t.image&&!(t as T.CubeTexture).isCubeTexture&&!(t as unknown as {isRenderTargetTexture?:boolean}).isRenderTargetTexture&&!onCard(gl,t))found.add(t);
        }
    });
    w.textures=[...found];return;
  }
  // A large picture takes the card longer than a frame, so the drive gets a few frames between two.
  if(w.textures?.length&&!late){if(beat++%4===0||w.hurry)gl.initTexture(w.textures.pop()!);return}
  if(!w.compiled&&!late&&w.warm!.step(w.hurry))w.compiled=true;
  if(late||w.compiled){if(late)w.warm?.cancel();waits.shift();w.done()}
}

/** Draws every hidden effect once behind the loading screen. A graphics driver
 * finishes its setup at an object's first draw, so without this the first tyre
 * smoke, flame or spark would hold up a frame in the middle of a drive. */
export function drawHiddenOnce(gl:T.WebGLRenderer,scene:T.Scene,camera:T.Camera,view:()=>void){
  const undo:(()=>void)[]=[],shown=(o:T.Object3D|null):boolean=>!o||o.visible&&shown(o.parent);
  // Lights keep their state: one more or one fewer would change every shader.
  const dark:T.Object3D[]=[];scene.traverse(o=>{if((o as T.Light).isLight&&!shown(o))dark.push(o)});
  for(const o of dark){const was=o.visible;undo.push(()=>{o.visible=was});o.visible=false}
  const cabin=scene.getObjectByName("Cabin"),inside=!!cabin?.visible;
  scene.traverse(o=>{
    if((o as T.Light).isLight||o===cabin)return;
    if(!o.visible){undo.push(()=>{o.visible=false});o.visible=true}
    const mesh=o as T.InstancedMesh,g=mesh.geometry as T.BufferGeometry|undefined;if(!g)return;
    if(o.frustumCulled){undo.push(()=>{o.frustumCulled=true});o.frustumCulled=false}
    if(mesh.isInstancedMesh&&!mesh.count){undo.push(()=>{mesh.count=0});mesh.count=1}
    const many=g as T.InstancedBufferGeometry;
    if(many.isInstancedBufferGeometry&&!many.instanceCount){undo.push(()=>{many.instanceCount=0});many.instanceCount=1}
    if(!g.drawRange.count){const {start}=g.drawRange;undo.push(()=>g.setDrawRange(start,0));g.setDrawRange(0,3)}
  });
  // Once on screen and once as a reflection.
  const before=gl.getRenderTarget(),small=new T.WebGLRenderTarget(16,16,{type:T.HalfFloatType});
  try{
    if(cabin)cabin.visible=false;
    gl.setRenderTarget(small);gl.render(scene,camera);
    if(cabin)cabin.visible=inside;
    view();
  }finally{if(cabin)cabin.visible=inside;gl.setRenderTarget(before);small.dispose();undo.reverse().forEach(restore=>restore())}
}
