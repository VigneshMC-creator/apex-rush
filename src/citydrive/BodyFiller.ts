import * as T from "three";

type Wheel={position:T.Vector3;radius:number};
/** Builds a dark inner volume inside a car's skin: floor, wheel tubs and cabin
 * core. Panel gaps and open arches then show shadow, never the road behind the
 * car. A cell is solid only when the skin encloses it from above, from both
 * sides and from both ends. `lateral` names the model axis across the car. */
export function bodyFiller(body:T.Object3D,wheels:Wheel[],lateral:"x"|"z",skip:(mesh:T.Mesh)=>boolean){
  body.updateMatrixWorld(true);
  const toBody=body.matrixWorld.clone().invert(),step=.08,m=new T.Matrix4(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
  const meshes:T.Mesh[]=[],bounds=new T.Box3();
  body.traverse(o=>{if(o instanceof T.Mesh&&!skip(o)&&o.geometry.attributes.position){meshes.push(o);if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();bounds.union(o.geometry.boundingBox!.clone().applyMatrix4(m.multiplyMatrices(toBody,o.matrixWorld)))}});
  const along=(v:T.Vector3)=>lateral==="x"?v.z:v.x,across=(v:T.Vector3)=>lateral==="x"?v.x:v.z;
  const s0=along(bounds.min),t0=across(bounds.min),y0=bounds.min.y;
  const n=Math.ceil((along(bounds.max)-s0)/step),k=Math.ceil((across(bounds.max)-t0)/step),l=Math.ceil((bounds.max.y-y0)/step);
  if(!Number.isFinite(n*k*l)||n*k*l>200000)return null;
  const roof=new Float32Array(n*k).fill(-1e3),left=new Float32Array(n*l).fill(1e3),right=new Float32Array(n*l).fill(-1e3),tail=new Float32Array(k*l).fill(1e3),nose=new Float32Array(k*l).fill(-1e3);
  const mark=(s:number,y:number,t:number)=>{
    const i=Math.floor((s-s0)/step),j=Math.floor((t-t0)/step),h=Math.floor((y-y0)/step);
    if(i<0||j<0||h<0||i>=n||j>=k||h>=l)return;
    roof[i*k+j]=Math.max(roof[i*k+j],y);
    left[i*l+h]=Math.min(left[i*l+h],t);right[i*l+h]=Math.max(right[i*l+h],t);
    tail[j*l+h]=Math.min(tail[j*l+h],s);nose[j*l+h]=Math.max(nose[j*l+h],s);
  };
  for(const mesh of meshes){
    const p=mesh.geometry.attributes.position,index=mesh.geometry.index,count=index?index.count:p.count;m.multiplyMatrices(toBody,mesh.matrixWorld);
    for(let q=0;q+2<count;q+=3){
      a.fromBufferAttribute(p,index?index.getX(q):q).applyMatrix4(m);b.fromBufferAttribute(p,index?index.getX(q+1):q+1).applyMatrix4(m);c.fromBufferAttribute(p,index?index.getX(q+2):q+2).applyMatrix4(m);
      const parts=Math.max(1,Math.min(32,Math.ceil(Math.max(a.distanceTo(b),b.distanceTo(c),c.distanceTo(a))/(step*.7))));
      for(let u=0;u<=parts;u++)for(let v=0;v<=parts-u;v++){
        const x=u/parts,y=v/parts,z=1-x-y;
        mark(along(a)*x+along(b)*y+along(c)*z,a.y*x+b.y*y+c.y*z,across(a)*x+across(b)*y+across(c)*z);
      }
    }
  }
  const ground=Math.min(...wheels.map(w=>w.position.y-w.radius)),track=Math.max(...wheels.map(w=>Math.abs(across(w.position))));
  const solid=new Uint8Array(n*k*l),at=(i:number,j:number,h:number)=>i<0||j<0||h<0||i>=n||j>=k||h>=l?0:solid[(i*k+j)*l+h];
  for(let i=1;i<n-1;i++)for(let j=1;j<k-1;j++){
    let top=1e3;for(let di=-1;di<=1;di++)for(let dj=-1;dj<=1;dj++)top=Math.min(top,roof[(i+di)*k+j+dj]);
    const s=s0+(i+.5)*step,t=t0+(j+.5)*step;
    for(let h=0;h<l;h++){
      const y=y0+(h+.5)*step;
      if(y<ground+.2||y+step*.5>top-.05)continue;
      if(t-step*.5<left[i*l+h]+.06||t+step*.5>right[i*l+h]-.06)continue;
      // Grilles and lamp housings sit well behind the bumper line.
      if(s<tail[j*l+h]+.34||s>nose[j*l+h]-.34)continue;
      // Above the shoulder line the mirrors must not widen the volume.
      if(y>ground+.82&&Math.abs(t)>track-.1)continue;
      if(wheels.some(w=>Math.hypot(s-along(w.position),Math.max(0,y-w.position.y))<w.radius+.11&&t*across(w.position)>0&&Math.abs(t)>Math.abs(across(w.position))-.34))continue;
      solid[(i*k+j)*l+h]=1;
    }
  }
  const position:number[]=[],push=(s:number,y:number,t:number)=>{if(lateral==="x")position.push(t,y,s);else position.push(s,y,t)};
  // One face wherever a solid cell meets an empty one.
  const sides=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]],ring=[[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]];
  for(let i=0;i<n;i++)for(let j=0;j<k;j++)for(let h=0;h<l;h++){
    if(!at(i,j,h))continue;
    for(const [di,dj,dh] of sides){
      if(at(i+di,j+dj,h+dh))continue;
      for(const [u,v] of ring){
        const ci=di?(di+1)/2:u,cj=dj?(dj+1)/2:di?u:v,ch=dh?(dh+1)/2:v;
        push(s0+(i+ci)*step,y0+(h+ch)*step,t0+(j+cj)*step);
      }
    }
  }
  if(!position.length)return null;
  const geometry=new T.BufferGeometry();geometry.setAttribute("position",new T.Float32BufferAttribute(position,3));
  const material=new T.MeshBasicMaterial({color:"#050607",side:T.DoubleSide}),mesh=new T.Mesh(geometry,material);mesh.name="Chassis filler";
  return {mesh,geometry,material};
}
