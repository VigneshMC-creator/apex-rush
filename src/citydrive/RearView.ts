import * as T from "three";
import {shadersWarming} from "./ShaderWarmup";

/** Blades, petals and the like, which are too small to make out in any mirror. */
export const tinyScenery:{parts:readonly T.Object3D[]}={parts:[]};
/** Counts drawn frames. Mirrors in the car use the even ones and the wet road the odd ones,
 * so that two extra pictures never fall into the same frame and make it late. */
export const frameBeat={value:0,mirror:-9};
export const mirrorsTurn=()=>frameBeat.value%2===0;
/** True while the car's own mirrors are in use and have this frame to themselves. */
export const mirrorsBusy=()=>frameBeat.value-frameBeat.mirror<4&&mirrorsTurn();

/** Draws what lies behind the car. `hide` is left out, as the cabin would fill the picture. */
export function drawBehind(gl:T.WebGLRenderer,scene:T.Scene,camera:T.Camera,target:T.WebGLRenderTarget,hide:readonly (T.Object3D|null|undefined)[]){
  frameBeat.mirror=frameBeat.value;
  const before=gl.getRenderTarget(),shadows=gl.shadowMap.autoUpdate,off:T.Object3D[]=[];
  for(const o of [...hide,...tinyScenery.parts])if(o?.visible){o.visible=false;off.push(o)}
  gl.shadowMap.autoUpdate=false;
  try{gl.setRenderTarget(target);gl.render(scene,camera)}
  finally{gl.setRenderTarget(before);gl.shadowMap.autoUpdate=shadows;for(const o of off)o.visible=true}
}
/** The picture all mirrors of a car share, as seen from between its seats. */
export class RearView{
  readonly target=new T.WebGLRenderTarget(640,266,{type:T.HalfFloatType});
  private readonly camera=new T.PerspectiveCamera(54,2.4,.3,140);
  private drawn=false;
  /** `height` is that of the driver's eyes above the origin of the car. */
  update(gl:T.WebGLRenderer,scene:T.Scene,chassis:T.Object3D|null|undefined,height:number,hide:readonly (T.Object3D|null|undefined)[]){
    if(!chassis||shadersWarming()||this.drawn&&!mirrorsTurn())return;
    const cam=this.camera;this.drawn=true;
    chassis.localToWorld(cam.position.set(0,height,.4));chassis.getWorldQuaternion(cam.quaternion);cam.rotateY(Math.PI);cam.rotateX(-.05);
    drawBehind(gl,scene,cam,this.target,hide);
  }
  dispose(){this.target.dispose()}
}
