import * as T from "three";

type Kept=T.Object3D&{__kept?:Float64Array;__under?:T.Object3D|null};
let done=false;
/** Most of a thousand objects in the scene never move, yet three.js works out the
 * place of each one again for every drawing. This does the sum only for objects
 * whose position, turn, size or parent has really changed. */
export function steadyObjects(){
  if(done)return;done=true;
  const compute=T.Object3D.prototype.updateMatrix;
  T.Object3D.prototype.updateMatrix=function(this:Kept){
    const p=this.position,q=this.quaternion,s=this.scale,k=this.__kept;
    if(k&&this.__under===this.parent&&k[0]===p.x&&k[1]===p.y&&k[2]===p.z&&k[3]===q.x&&k[4]===q.y&&k[5]===q.z&&k[6]===q.w&&k[7]===s.x&&k[8]===s.y&&k[9]===s.z)return;
    const n=k??(this.__kept=new Float64Array(10));n[0]=p.x;n[1]=p.y;n[2]=p.z;n[3]=q.x;n[4]=q.y;n[5]=q.z;n[6]=q.w;n[7]=s.x;n[8]=s.y;n[9]=s.z;this.__under=this.parent;
    compute.call(this);
  };
  // A copy starts with a matrix of its own and has to work it out once.
  const applied=T.Object3D.prototype.applyMatrix4;
  T.Object3D.prototype.applyMatrix4=function(this:Kept,m:T.Matrix4){this.__kept=undefined;applied.call(this,m);this.__kept=undefined;return this};
}
steadyObjects();
