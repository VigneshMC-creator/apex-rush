import * as T from "three";
import {
  townAt,cityArea,cityBlocks,cityMask,fbm,fieldMask,openGround,openPoles,openRoads,openTunnel,nearestRoad,
  lake,pavement,railOffset,terrainAt,terrainHeights,terrainMask,worldCell,worldGrid,worldHalf,smoothstep,type OpenRoad,
} from "./OpenWorldMap";
import {seededRandom} from "./LookoutCorridor";

const palette=new Map<string,readonly number[]>();
const rgb=(name:string)=>{let c=palette.get(name);if(!c)palette.set(name,c=new T.Color(name).toArray());return c};
const toByte=(v:number)=>v<=0?1:v>=1?255:Math.max(1,Math.round(v*255));
const shades=new Map<string,readonly number[]>();
/** The same colour as three bytes, ready to be written. */
const bytes=(name:string)=>{let c=shades.get(name);if(!c)shades.set(name,c=rgb(name).map(toByte));return c};
/** Shrubs are one metre each way here, with their own uneven skin. Every shrub in the world is one of
 * these, turned, stretched and tinted: working each one out anew took seconds of loading. */
const shrubs=new Map<number,{u:Float32Array;y:Float32Array;w:Float32Array;tone:Float32Array;blooms:Float32Array}>(),shrubSides=9,shrubRows=4;
function shrub(seed:number){
  const key=Math.abs(Math.floor(seed*3))%28;let found=shrubs.get(key);if(found)return found;
  const n=shrubSides,rough=(i:number,j:number)=>{const v=Math.sin((i%n)*12.9898+j*78.233+(key/3+1)*37.719)*43758.5453;return v-Math.floor(v)},q=(v:number)=>Math.sign(v)*Math.abs(v)**.72;
  const point=(i:number,j:number)=>{const t=j/shrubRows,a=i/n*2*Math.PI,r=Math.pow(Math.max(0,Math.cos(t*Math.PI/2)),.45)*(.90+.20*rough(i,j))/2;return [q(Math.cos(a))*r,Math.pow(t,.72)*(.94+.12*rough(i,j+7)),q(Math.sin(a))*r]};
  const count=n*(shrubRows+1);found={u:new Float32Array(count),y:new Float32Array(count),w:new Float32Array(count),tone:new Float32Array(n*shrubRows),blooms:new Float32Array(48)};
  for(let j=0;j<=shrubRows;j++)for(let i=0;i<n;i++){const k=j*n+i;[found.u[k],found.y[k],found.w[k]]=point(i,j);if(j<shrubRows)found.tone[k]=.52+.20*j+.22*rough(i+3,j+1)}
  for(let k=0;k<12;k++){const p=point(k*7%n+.5,1.5+rough(k,3)*2.2);found.blooms.set([p[0],p[1],p[2],.05+.035*rough(k,5)],k*4)}
  shrubs.set(key,found);return found;
}
/** The same ball three.js would find, without an object for every corner. */
function ballAround(p:Float32Array,to:number){
  let ax=1e9,ay=1e9,az=1e9,bx=-1e9,by=-1e9,bz=-1e9;
  for(let k=0;k<to;k+=3){const x=p[k],y=p[k+1],z=p[k+2];if(x<ax)ax=x;if(x>bx)bx=x;if(y<ay)ay=y;if(y>by)by=y;if(z<az)az=z;if(z>bz)bz=z}
  const c=new T.Vector3((ax+bx)/2,(ay+by)/2,(az+bz)/2);let far=0;
  for(let k=0;k<to;k+=3){const x=p[k]-c.x,y=p[k+1]-c.y,z=p[k+2]-c.z,d=x*x+y*y+z*z;if(d>far)far=d}
  return new T.Sphere(c,to?Math.sqrt(far):0);
}
/** Collects simple solids into one vertex-coloured mesh per 512 m square. */
export class Merge{
  // Written straight into growing buffers: this runs a million times while loading. Corners take
  // twenty bytes each and are shared within a face, as the whole world has to fit a small laptop.
  private p=new Float32Array(6144);private n=new Int8Array(8192);private k=new Uint8Array(8192);private i=new Uint32Array(3072);private at=0;private used=0;
  /** The colour in use, as bytes. */
  private c:readonly number[]=[255,255,255];
  private room(corners:number,indices:number){
    if((this.at+corners)*3>this.p.length){const p=new Float32Array(this.p.length*2),n=new Int8Array(this.n.length*2),k=new Uint8Array(this.k.length*2);p.set(this.p);n.set(this.n);k.set(this.k);this.p=p;this.n=n;this.k=k}
    if(this.used+indices>this.i.length){const i=new Uint32Array(this.i.length*2);i.set(this.i);this.i=i}
  }
  private corner(v:readonly number[],x:number,y:number,z:number){
    const {p,n,k,c}=this,a=this.at*3,b=this.at*4;p[a]=v[0];p[a+1]=v[1];p[a+2]=v[2];n[b]=x*127;n[b+1]=y*127;n[b+2]=z*127;
    k[b]=c[0];k[b+1]=c[1];k[b+2]=c[2];this.at++;
  }
  tri(a:number[],b:number[],c:number[]){
    this.room(3,3);
    const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];
    const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx,l=Math.sqrt(x*x+y*y+z*z)||1,o=this.at;
    for(const v of [a,b,c])this.corner(v,x/l,y/l,z/l);for(let q=0;q<3;q++)this.i[this.used++]=o+q;
  }
  face(a:number[],b:number[],c:number[],d:number[]){
    this.room(4,6);
    // The direction across both diagonals suits faces that are not quite flat as well.
    const ux=c[0]-a[0],uy=c[1]-a[1],uz=c[2]-a[2],vx=d[0]-b[0],vy=d[1]-b[1],vz=d[2]-b[2];
    const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx,l=Math.sqrt(x*x+y*y+z*z)||1,o=this.at;
    for(const v of [a,b,c,d])this.corner(v,x/l,y/l,z/l);for(const q of [0,1,2,0,2,3])this.i[this.used++]=o+q;
  }
  quad(a:number[],b:number[],c:number[],d:number[],color:string){this.c=bytes(color);this.face(a,b,c,d)}
  /** Box centred on x,z with its base at y, turned about the vertical axis. */
  box(x:number,y:number,z:number,w:number,h:number,d:number,color:string,yaw=0,tilt=0){
    const s=Math.sin(yaw),c=Math.cos(yaw),st=Math.sin(tilt),ct=Math.cos(tilt);
    this.c=bytes(color);
    const p=(i:number,j:number,k:number)=>{
      const a=i*w/2,b0=j*h,e=k*d/2,a1=a*ct-b0*st,b=a*st+b0*ct;
      return [x+a1*c+e*s,y+b,z-a1*s+e*c];
    };
    const a=p(-1,0,1),b=p(1,0,1),e=p(1,0,-1),f=p(-1,0,-1),i=p(-1,1,1),j=p(1,1,1),k=p(1,1,-1),l=p(-1,1,-1);
    this.face(a,b,j,i);this.face(e,f,l,k);this.face(b,e,k,j);this.face(f,a,i,l);this.face(i,j,k,l);
  }
  /** A clipped shrub: a dome with an uneven skin, lighter on top, with flower heads if given. */
  bush(x:number,y:number,z:number,wide:number,high:number,deep:number,color:string,yaw=0,bloom="",seed=1){
    const shape=shrub(seed),n=shrubSides,c=Math.cos(yaw),s=Math.sin(yaw),base=rgb(color),at:number[][]=[];
    for(let k=0;k<shape.u.length;k++){const u=shape.u[k]*wide,w=shape.w[k]*deep;at.push([x+u*c+w*s,y+shape.y[k]*high,z-u*s+w*c])}
    for(let j=0;j<shrubRows;j++)for(let i=0;i<n;i++){
      const tone=shape.tone[j*n+i],next=(i+1)%n,a=at[j*n+i],b=at[j*n+next],d=at[j*n+n+i];this.c=[toByte(base[0]*tone),toByte(base[1]*tone),toByte(base[2]*tone)];
      const out=(v:number[])=>{const u=(v[0]-x)/(wide*wide),t=(v[1]-y-high*.28)/(high*high),w=(v[2]-z)/(deep*deep),q=Math.sqrt(u*u+t*t+w*w)||1;this.corner(v,u/q,t/q,w/q)};
      this.room(6,6);const o=this.at;out(a);out(d);out(b);this.i[this.used++]=o;this.i[this.used++]=o+1;this.i[this.used++]=o+2;
      if(j<shrubRows-1){out(b);out(d);out(at[j*n+n+next]);this.i[this.used++]=o+3;this.i[this.used++]=o+4;this.i[this.used++]=o+5}
    }
    if(!bloom)return;this.c=bytes(bloom);
    for(let k=0;k<48;k+=4){const u=shape.blooms[k]*wide,w=shape.blooms[k+2]*deep,px=x+u*c+w*s,pz=z-u*s+w*c,r=shape.blooms[k+3],up=y+shape.blooms[k+1]*high+.035;this.face([px-r,up,pz],[px,up+.01,pz+r],[px+r,up,pz],[px,up+.01,pz-r])}
  }
  geometry(){
    const g=new T.BufferGeometry(),k=this.k.slice(0,this.at*4),color=new T.InterleavedBuffer(k,4);
    g.setAttribute("position",new T.BufferAttribute(this.p.slice(0,this.at*3),3));
    g.setAttribute("normal",new T.InterleavedBufferAttribute(new T.InterleavedBuffer(this.n.slice(0,this.at*4),4),3,0,true));
    g.setAttribute("color",new T.InterleavedBufferAttribute(color,3,0,true));
    g.setIndex(new T.BufferAttribute(this.at<65536?Uint16Array.from(this.i.subarray(0,this.used)):this.i.slice(0,this.used),1));
    g.boundingSphere=ballAround(this.p,this.at*3);return g;
  }
}
/** Every separate shape costs the processor time in every picture, however small it is. Shapes that
 * look alike and lie in the same square become one. All of them have to carry the same data. */
export function joinSquares(list:readonly T.BufferGeometry[],size=512){
  const cells=new Map<string,T.BufferGeometry[]>();
  for(const g of list){if(!g.boundingSphere)g.computeBoundingSphere();const c=g.boundingSphere!.center,k=Math.floor(c.x/size)+","+Math.floor(c.z/size),l=cells.get(k);if(l)l.push(g);else cells.set(k,[g])}
  return [...cells.values()].map(group=>{
    if(group.length===1)return group[0];
    const out=new T.BufferGeometry(),corners=group.reduce((n,g)=>n+g.attributes.position.count,0),first=group[0];
    for(const name of Object.keys(first.attributes)){
      const a=first.attributes[name],loose=(a as T.InterleavedBufferAttribute).isInterleavedBufferAttribute,width=loose?(a as T.InterleavedBufferAttribute).data.stride:a.itemSize;
      const from=(g:T.BufferGeometry)=>{const q=g.attributes[name];return ((q as T.InterleavedBufferAttribute).isInterleavedBufferAttribute?(q as T.InterleavedBufferAttribute).data.array:q.array) as Float32Array};
      const all=new (from(first).constructor as Float32ArrayConstructor)(corners*width);let at=0;for(const g of group){const q=from(g);all.set(q,at);at+=q.length}
      out.setAttribute(name,loose?new T.InterleavedBufferAttribute(new T.InterleavedBuffer(all,width),a.itemSize,0,a.normalized):new T.BufferAttribute(all,width,a.normalized));
    }
    const index=new Uint32Array(group.reduce((n,g)=>n+g.index!.count,0));let at=0,base=0;
    for(const g of group){const i=g.index!.array;for(let k=0;k<i.length;k++)index[at++]=i[k]+base;base+=g.attributes.position.count;g.dispose()}
    out.setIndex(new T.BufferAttribute(corners<65536?Uint16Array.from(index):index,1));
    out.boundingSphere=ballAround(out.attributes.position.array as Float32Array,corners*3);return out;
  });
}
/** Takes the small parts out of a set of solids: leaves, slats, bolts and kerb stones, which nobody sees from
 * far off. They come back in tiles of their own, so that only those close by need to be drawn. */
export function splitDetail(list:readonly T.BufferGeometry[],longest=1.05,tile=128){
  const big:T.BufferGeometry[]=[],tiles=new Map<number,Part>(),limit=longest*longest;
  for(const g of list){
    const p=g.attributes.position.array as Float32Array,n=(g.attributes.normal as T.InterleavedBufferAttribute).data.array,k=(g.attributes.color as unknown as T.InterleavedBufferAttribute).data.array,index=g.index!.array,count=index.length/3;
    const where=new Int32Array(count),seen=new Set<number>();let large=0;
    for(let t=0;t<count;t++){
      const a=index[t*3]*3,b=index[t*3+1]*3,c=index[t*3+2]*3,d=(u:number,v:number)=>(p[u]-p[v])**2+(p[u+1]-p[v+1])**2+(p[u+2]-p[v+2])**2;
      if(Math.max(d(a,b),d(b,c),d(c,a))>limit){where[t]=-1;large++;continue}
      const key=(Math.floor(p[a]/tile)+512)*2048+Math.floor(p[a+2]/tile)+512;where[t]=key;seen.add(key);
    }
    if(large===count){big.push(g);continue}
    const corners=p.length/3,mark=new Int32Array(corners).fill(-1);
    const take=(key:number,into:Part)=>{mark.fill(-1);for(let t=0;t<count;t++){if(where[t]!==key)continue;roomFor(into,3,3);for(let q=0;q<3;q++){const v=index[t*3+q];let m=mark[v];if(m<0){m=mark[v]=into.at++;const a=m*3,b=m*4;into.p[a]=p[v*3];into.p[a+1]=p[v*3+1];into.p[a+2]=p[v*3+2];into.n[b]=n[v*4];into.n[b+1]=n[v*4+1];into.n[b+2]=n[v*4+2];into.k[b]=k[v*4];into.k[b+1]=k[v*4+1];into.k[b+2]=k[v*4+2]}into.i[into.used++]=m}}};
    for(const key of seen){let part=tiles.get(key);if(!part)tiles.set(key,part=emptyPart(512));take(key,part)}
    if(large){const rest=emptyPart(Math.min(corners,large*3));take(-1,rest);big.push(shapeOf(rest))}
    g.dispose();
  }
  const small:T.BufferGeometry[]=[];for(const [key,part] of tiles){small.push(shapeOf(part));tiles.delete(key)}
  return {big,small};
}
/** A shape in the making, in plain blocks of bytes. Lists of numbers took two gigabytes for the same work, and a
 * phone closes the page long before that. */
type Part={p:Float32Array;n:Int8Array;k:Uint8Array;i:Uint32Array;at:number;used:number};
const emptyPart=(corners:number):Part=>({p:new Float32Array(corners*3),n:new Int8Array(corners*4),k:new Uint8Array(corners*4),i:new Uint32Array(corners*2),at:0,used:0});
function roomFor(q:Part,corners:number,indices:number){
  if((q.at+corners)*3>q.p.length){const size=Math.ceil((q.at+corners)*1.6),p=new Float32Array(size*3),n=new Int8Array(size*4),k=new Uint8Array(size*4);p.set(q.p);n.set(q.n);k.set(q.k);q.p=p;q.n=n;q.k=k}
  if(q.used+indices>q.i.length){const i=new Uint32Array(Math.ceil((q.used+indices)*1.6));i.set(q.i);q.i=i}
}
function shapeOf(q:Part){
  const g=new T.BufferGeometry(),p=q.p.slice(0,q.at*3);g.setAttribute("position",new T.BufferAttribute(p,3));
  g.setAttribute("normal",new T.InterleavedBufferAttribute(new T.InterleavedBuffer(q.n.slice(0,q.at*4),4),3,0,true));g.setAttribute("color",new T.InterleavedBufferAttribute(new T.InterleavedBuffer(q.k.slice(0,q.at*4),4),3,0,true));
  g.setIndex(new T.BufferAttribute(q.at<65536?Uint16Array.from(q.i.subarray(0,q.used)):q.i.slice(0,q.used),1));g.boundingSphere=ballAround(p,p.length);return g;
}
/** Once the graphics card has a shape that never changes, the computer's own copy is let go. */
export function handOver<G extends T.BufferGeometry>(g:G){
  const drop=(a:{array:ArrayLike<number>;onUploadCallback:()=>void})=>{a.onUploadCallback=function(this:{array:ArrayLike<number>|null}){this.array=null}};
  for(const a of [...Object.values(g.attributes),...(g.index?[g.index]:[])])drop(((a as T.InterleavedBufferAttribute).isInterleavedBufferAttribute?(a as T.InterleavedBufferAttribute).data:a) as never);
  return g;
}
export class Cells{
  map=new Map<string,Merge>();
  constructor(private size=512){}
  at(x:number,z:number){
    const key=Math.floor(x/this.size)+","+Math.floor(z/this.size);let m=this.map.get(key);
    if(!m)this.map.set(key,m=new Merge());return m;
  }
  geometries(){return [...this.map.values()].map(m=>m.geometry())}
}

const boxShape=()=>{
  // One metre each way, standing on the ground, without the side nobody sees.
  const g=new T.BoxGeometry(1,1,1).translate(0,.5,0),index=Array.from(g.index!.array);g.setIndex(index.filter((_,i)=>Math.floor(i/6)!==3));g.deleteAttribute("uv");
  // Its own colour is white, so that each box shows the colour it was given.
  g.setAttribute("color",new T.BufferAttribute(new Float32Array(g.attributes.position.count*3).fill(1),3));return g;
};
/** Tens of thousands of small boxes. Each is kept as its size, place and colour, not as triangles,
 * and sorted into squares small enough that only those close by are drawn. */
export class SmallBoxes{
  private cells=new Map<string,number[]>();count=0;
  constructor(private size=64){}
  box(x:number,y:number,z:number,w:number,h:number,d:number,color:string,yaw=0){
    const key=Math.floor(x/this.size)+","+Math.floor(z/this.size),c=rgb(color);let list=this.cells.get(key);if(!list)this.cells.set(key,list=[]);
    list.push(x,y,z,w,h,d,yaw,c[0],c[1],c[2]);this.count++;
  }
  meshes(material:T.Material){
    const shape=boxShape(),m=new T.Matrix4(),q=new T.Quaternion(),up=new T.Vector3(0,1,0),at=new T.Vector3(),size=new T.Vector3(),tint=new T.Color();
    return [...this.cells.values()].map(list=>{
      const n=list.length/10,mesh=new T.InstancedMesh(shape,material,n);
      for(let i=0;i<n;i++){const k=i*10;mesh.setMatrixAt(i,m.compose(at.set(list[k],list[k+1],list[k+2]),q.setFromAxisAngle(up,list[k+6]),size.set(list[k+3],list[k+4],list[k+5])));mesh.setColorAt(i,tint.setRGB(list[k+7],list[k+8],list[k+9]))}
      mesh.computeBoundingSphere();mesh.receiveShadow=true;mesh.name="Small parts";return mesh;
    });
  }
}
/** Heights and slopes for the vertex shader, ground cover for the fragment shader. */
export function terrainTextures(){
  const n=worldGrid,data=new Float32Array(n*n);
  for(let k=0;k<data.length;k++)data[k]=terrainHeights[k]+terrainMask[k]*1e4;
  const height=new T.DataTexture(data,n,n,T.RedFormat,T.FloatType);height.needsUpdate=true;
  const m=960,cover=new Uint8Array(m*m*4),step=worldHalf*2/m;
  for(let j=0;j<m;j++)for(let i=0;i<m;i++){
    const x=(i+.5)*step-worldHalf,z=(j+.5)*step-worldHalf,k=(j*m+i)*4;if(z>1800||x<-2540){cover[k+3]=255;continue}const city=cityMask(x,z),field=fieldMask(x,z);
    cover[k]=255*smoothstep(fbm(x/170+40,z/170,3),.36,.54)*(1-field)*(1-city);
    cover[k+1]=255*field;cover[k+2]=255*(city>.99?1:townAt(x,z,46)?townAt(x,z,12)?1:.5:0);cover[k+3]=255;
  }
  const covers=new T.DataTexture(cover,m,m);covers.minFilter=covers.magFilter=T.LinearFilter;covers.needsUpdate=true;
  return {height,covers};
}
export const chunk=256,chunkLevels=[1,2,4,8];
/** Shared grid for every 256 m terrain square, with a hidden skirt at its rim. */
export function terrainGrid(stride:number){
  const n=chunk/worldCell/stride,position:number[]=[],index:number[]=[];
  for(let j=0;j<=n;j++)for(let i=0;i<=n;i++)position.push(i*stride,0,j*stride);
  const at=(i:number,j:number)=>j*(n+1)+i;
  // The same diagonal as terrainAt(), so wheels and ground always agree.
  for(let j=0;j<n;j++)for(let i=0;i<n;i++)index.push(at(i,j),at(i,j+1),at(i+1,j),at(i+1,j),at(i,j+1),at(i+1,j+1));
  const rim:number[]=[];
  for(let i=0;i<n;i++)rim.push(at(i,0));for(let j=0;j<n;j++)rim.push(at(n,j));
  for(let i=n;i>0;i--)rim.push(at(i,n));for(let j=n;j>0;j--)rim.push(at(0,j));
  const base=position.length/3;
  for(const k of rim)position.push(position[k*3],1,position[k*3+2]);
  rim.forEach((k,i)=>{const j=(i+1)%rim.length;index.push(k,rim[j],base+i,rim[j],base+j,base+i)});
  return {position:new T.Float32BufferAttribute(position,3),index};
}

const kindCode={lane:0,main:1,expressway:2,avenue:3,street:4} as const;
/** Asphalt ribbons. The shader paints lines from across/along coordinates. */
export function roadRibbons(){
  const out:T.BufferGeometry[]=[];
  for(const road of openRoads){
    const n=road.x.length,code=road.name==="Skyview Drive"?kindCode.main:kindCode[road.kind],h=road.half;
    for(let from=0;from<n-1;from+=60){
      const to=Math.min(n-1,from+60),position:number[]=[],normal:number[]=[],lane:number[]=[],uv:number[]=[],index:number[]=[];
      for(let i=from;i<=to;i++){
        const a=Math.max(0,i-1),b=Math.min(n-1,i+1),dx=road.x[b]-road.x[a],dz=road.z[b]-road.z[a],l=Math.hypot(dx,dz);
        const nx=-dz/l,nz=dx/l,grade=(road.y[b]-road.y[a])/l,up=1/Math.hypot(1,grade);
        let mark=1;for(const j of road.joints)mark=Math.min(mark,smoothstep(Math.abs(road.s[i]-road.s[j]),h+4,h+10));
        for(const [wide,low] of [[-h-1.7,-.6],[-h-.5,-.02],[-h,0],[0,0],[h,0],[h+.5,-.02],[h+1.7,-.6]]){
          // A bridge ends at its parapet and has no verge.
          const span=road.deck[i]===1,u=span?Math.sign(wide)*Math.min(Math.abs(wide),h+.86):wide,y=span?0:low;
          const x=road.x[i]+nx*u,z=road.z[i]+nz*u;
          position.push(x,road.y[i]+y,z);normal.push(-dx/l*grade*up,up,-dz/l*grade*up);
          lane.push(span?Math.sign(u)*Math.min(Math.abs(u),h+.42):u,road.s[i],h,code+mark*.9);uv.push(x/5.5,z/5.5);
        }
        if(i<to){const k=(i-from)*7;for(let q=0;q<6;q++)index.push(k+q,k+q+1,k+q+8,k+q,k+q+8,k+q+7)}
      }
      const g=new T.BufferGeometry();
      g.setAttribute("position",new T.Float32BufferAttribute(position,3));g.setAttribute("normal",new T.Float32BufferAttribute(normal,3));
      g.setAttribute("uv",new T.Float32BufferAttribute(uv,2));g.setAttribute("lane",new T.Float32BufferAttribute(lane,4));
      g.setIndex(index);g.computeBoundingSphere();out.push(g);
    }
  }
  return out;
}

const frame=(road:OpenRoad,i:number)=>{
  const a=Math.max(0,i-1),b=Math.min(road.x.length-1,i+1),dx=road.x[b]-road.x[a],dz=road.z[b]-road.z[a],l=Math.hypot(dx,dz);
  return {x:road.x[i],y:road.y[i],z:road.z[i],nx:-dz/l,nz:dx/l,yaw:Math.atan2(dx,dz)};
};
/** Everything beside the road: rails, posts, poles, houses, farms and pavements. */
export function roadsideGeometry(){
  const cells=new Cells(),random=seededRandom(515);
  const zinc="#b9c0c4",zincDark="#8e979c";
  for(const road of openRoads)for(let i=0;i<road.x.length-1;i++){
    if(!road.rail[i]||!road.rail[i+1]||road.deck[i]&&road.deck[i+1])continue;
    const a=frame(road,i),b=frame(road,i+1),m=cells.at(a.x,a.z);
    for(const side of [-1,1]){
      const at=(f:typeof a,out:number,up:number)=>[f.x+f.nx*side*(road.half+railOffset+out),f.y+up,f.z+f.nz*side*(road.half+railOffset+out)];
      // Folded W-beam seen from the road and from behind.
      const profile=[[.07,.40],[0,.50],[.07,.59],[0,.68],[.07,.78]];
      for(let k=0;k<4;k++){
        const [o,y]=profile[k],[p,v]=profile[k+1],q=[at(a,o,y),at(b,o,y),at(b,p,v),at(a,p,v)];
        if(side<0)m.quad(q[0],q[1],q[2],q[3],k%2?zinc:zincDark);else m.quad(q[1],q[0],q[3],q[2],k%2?zinc:zincDark);
      }
      const back=[at(a,.075,.40),at(b,.075,.40),at(b,.075,.78),at(a,.075,.78)];
      if(side<0)m.quad(back[1],back[0],back[3],back[2],zincDark);else m.quad(back[0],back[1],back[2],back[3],zincDark);
      const post=at(a,.15,-.55);m.box(post[0],post[1],post[2],.12,1.42,.12,"#eceeea",a.yaw);
      if(i%3===0)m.box(post[0],post[1]+1.42,post[2],.09,.13,.09,"#ff7a12",a.yaw);
    }
  }
  // Expressway sound walls on the approach to the city.
  const express=openRoads.find(r=>r.kind==="expressway")!;
  for(let i=18;i<110;i++){
    const a=frame(express,i),b=frame(express,i+1),m=cells.at(a.x,a.z);
    for(const side of [-1,1]){
      const at=(f:typeof a,up:number,o=0)=>[f.x+f.nx*side*(express.half+2.1+o),f.y+up,f.z+f.nz*side*(express.half+2.1+o)];
      const q=[at(a,-.8),at(b,-.8),at(b,3.1),at(a,3.1)],w=[at(a,-.8,.25),at(b,-.8,.25),at(b,3.1,.25),at(a,3.1,.25)],tone=i%2?"#b4b2a8":"#a9a89f";
      if(side>0){m.quad(q[1],q[0],q[3],q[2],tone);m.quad(w[0],w[1],w[2],w[3],"#8f9088")}else{m.quad(q[0],q[1],q[2],q[3],tone);m.quad(w[1],w[0],w[3],w[2],"#8f9088")}
      if(side>0)m.quad(q[3],q[2],w[2],w[3],"#c5c3b8");else m.quad(q[2],q[3],w[3],w[2],"#c5c3b8");
    }
  }
  for(const pole of openPoles){
    const m=cells.at(pole.x,pole.z),{x,y,z,yaw}=pole;
    if(pole.kind==="utility"){
      m.box(x,y-.4,z,.3,9.8,.3,"#9c9a92",yaw);
      for(const h of [8.55,7.75])m.box(x,y+h,z,1.9,.11,.13,"#6d6e6b",yaw);
      for(const k of [-.8,0,.8])m.box(x+Math.cos(yaw)*k,y+8.66,z-Math.sin(yaw)*k,.1,.2,.1,"#dcdcd2",yaw);
      if((x*7+z*3|0)%3===0)m.box(x+Math.cos(yaw)*.5,y+6.3,z-Math.sin(yaw)*.5,.55,1.05,.55,"#a7aca9",yaw);
    }else{
      m.box(x,y,z,.16,8,.16,"#5b6469",yaw);
      m.box(x+Math.cos(yaw)*1.1,y+7.9,z-Math.sin(yaw)*1.1,2.4,.1,.14,"#5b6469",yaw);
      m.box(x+Math.cos(yaw)*2.1,y+7.78,z-Math.sin(yaw)*2.1,.75,.12,.3,"#f6f3e2",yaw);
    }
  }
  // Vinyl greenhouses in the rice plain.
  for(const [gx,gz] of [[-620,1010],[-602,1010],[-584,1010],[-250,1050],[-232,1050],[60,980],[78,980]]){
    if((nearestRoad(gx,gz)?.edge??50)<14)continue;
    const m=cells.at(gx,gz),y=terrainAt(gx,gz)-.3;
    for(let k=0;k<10;k++){
      const a=k/10*Math.PI,b=(k+1)/10*Math.PI,p=(t:number,e:number)=>[gx+Math.cos(t)*3.6,y+Math.sin(t)*3.7,gz+e];
      m.quad(p(a,19),p(a,-19),p(b,-19),p(b,19),k%2?"#e3ecec":"#d3dfe1");
      for(const e of [-19,19]){const f=[gx,y,gz+e];if(e>0)m.quad(f,p(a,e),p(b,e),p(b,e),"#cddadb");else m.quad(f,p(b,e),p(a,e),p(a,e),"#cddadb")}
    }
  }
  // Red and white transmission towers.
  for(const [px,pz] of [[-1010,640],[-430,560],[180,470],[-1470,1185]]){
    const y=terrainAt(px,pz),m=cells.at(px,pz),H=46;
    const leg=(t:number)=>4.6*(1-t)**1.25+.7;
    for(let k=0;k<9;k++){
      const t0=k/9,t1=(k+1)/9,a=leg(t0),b=leg(t1),tone=k%2?"#f1f0ea":"#c93526",bar=(p:number[],q:number[],r=.12)=>{
        for(const [ex,ez] of [[r,0],[0,r]]){m.quad([p[0]-ex,p[1],p[2]-ez],[p[0]+ex,p[1],p[2]+ez],[q[0]+ex,q[1],q[2]+ez],[q[0]-ex,q[1],q[2]-ez],tone);m.quad([p[0]+ex,p[1],p[2]+ez],[p[0]-ex,p[1],p[2]-ez],[q[0]-ex,q[1],q[2]-ez],[q[0]+ex,q[1],q[2]+ez],tone)}
      };
      const corner=[[-1,-1],[1,-1],[1,1],[-1,1]];
      corner.forEach(([i,j],n)=>{
        const [u,v]=corner[(n+1)%4],p=[px+i*a,y+H*t0,pz+j*a],q=[px+i*b,y+H*t1,pz+j*b];
        bar(p,q);bar(p,[px+u*b,y+H*t1,pz+v*b],.07);bar([px+u*a,y+H*t0,pz+v*a],q,.07);
      });
    }
    for(const h of [30,36,42])m.box(px,y+h,pz,h===36?17:13,.35,.5,h===36?"#f1f0ea":"#c93526");
  }
  // City pavements with granite kerbs, a park lawn and shop fronts.
  for(const b of cityBlocks){
    const cx=(b.west+b.east)/2,cz=(b.north+b.south)/2,w=b.east-b.west,d=b.south-b.north,m=cells.at(cx,cz);
    m.box(cx,cityArea.height-.9,cz,w,.9+pavement-cityArea.height-.012,d,"#b9b7ae");
    m.box(cx,pavement-.03,cz,w-.5,.03,d-.5,b.park?"#56663a":"#9d9a92");
    if(!b.park)m.box(cx,pavement-.002,cz,w-9,.006,d-9,"#8a8883");
  }
  // Street furniture: hedge boxes, benches, drink machines, bins and bollards.
  for(const b of cityBlocks)if(!b.park){
    const y=pavement;
    for(const [x0,z0,x1,z1,nx,nz] of [[b.west,b.north,b.east,b.north,0,1],[b.west,b.south,b.east,b.south,0,-1],[b.west,b.north,b.west,b.south,1,0],[b.east,b.north,b.east,b.south,-1,0]]){
      const run=Math.hypot(x1-x0,z1-z0),yaw=nx?Math.PI/2:0,ax=(x1-x0)/run,az=(z1-z0)/run;
      const put=(s:number,out:number,h:number,w:number,tall:number,deep:number,color:string)=>{const x=x0+ax*s+nx*out,z=z0+az*s+nz*out;cells.at(x,z).box(x,y+h,z,w,tall,deep,color,yaw)};
      for(let s=22.5,k=0;s<run-14;s+=19,k++){
        const pick=random();
        if(pick<.42){put(s,1.45,0,5.2,.46,.95,"#a8a399");for(let q=-2;q<=2;q++){const x=x0+ax*(s+q*.98)+nx*1.45,z=z0+az*(s+q*.98)+nz*1.45;cells.at(x,z).bush(x,y+.40,z,1.12,.50+.12*((k+q+4)%3),.86,k%2?"#4a7038":"#557d3c",yaw,["#d65a86","#e8bd3c","#f1efe8","#9a7ad8"][(k+(q+2>>1))%4],k*9+q)}}
        else if(pick<.62){put(s,1.7,.40,1.9,.07,.46,"#7a5434");put(s,1.7,0,1.5,.40,.10,"#3b4043");put(s,1.92,.5,1.9,.38,.06,"#7a5434")}
        else if(pick<.76){const tone=["#c8202a","#e9ebea","#1f56a8"][k%3];put(s,4.05,0,1.05,1.86,.74,tone);put(s,3.67,.86,.86,.80,.03,"#dfeaf0");put(s,3.665,.42,.80,.22,.03,"#20262a");put(s+1.15,4.05,0,.5,1.0,.5,"#7f8a90")}
        else if(pick<.9)for(let q=-2;q<=2;q++){put(s+q*1.25,.42,0,.13,.88,.13,"#565d61");put(s+q*1.25,.42,.74,.135,.07,.135,"#e8d36a")}
      }
    }
  }
  // Beside the lake: a shrine gate in the water, a boardwalk, boats and reeds.
  {
    const gx=lake.x+18,gz=lake.z-128,y=lake.level,red="#c23a26",g=cells.at(gx,gz);
    for(const s of [-1,1]){
      g.box(gx+s*5.2,y-6,gz,1.0,15.2,1.0,red);g.box(gx+s*5.2,y-1.1,gz,1.35,1.5,1.35,"#2b2a29");
      for(const e of [-1,1]){g.box(gx+s*5.2,y-6,gz+e*2.3,.55,9.4,.55,red);g.box(gx+s*5.2,y+1.5,gz+e*1.2,.36,.42,2.6,red);g.box(gx+s*5.2,y+3.3,gz+e*2.3,.8,.16,.8,"#25282a")}
    }
    g.box(gx,y+6.3,gz,13.4,.78,.62,red);g.box(gx,y+7.1,gz,.9,1.6,.4,"#1f2224");g.box(gx,y+8.7,gz,14.6,.6,1.0,red);
    for(const s of [-1,1]){g.box(gx+s*3.9,y+9.3,gz,8.2,.42,1.5,"#24282b",0,s*.045);g.box(gx+s*7.7,y+9.62,gz,1.6,.36,1.45,"#24282b",0,s*.13)}
    // Boardwalk from the bank, with a deck at the end.
    const px=lake.x-92,from=lake.z-214,to=lake.z-150,deck=y+.72,m=cells.at(px,from);
    for(let z=from;z<to;z+=.42)m.box(px+(Math.round(z*7)%3-1)*.02,deck,z,2.5,.07,.37,Math.round(z*2.4)%3?"#8a6b4a":"#7b5d3f");
    for(let x=-4.5;x<=4.5;x+=.42)m.box(px+x,deck,to+2.2,.37,.07,5,Math.round(x*2.4)%2?"#8a6b4a":"#7b5d3f");
    for(let z=from;z<=to+4;z+=4)for(const s of [-1.15,1.15]){m.box(px+s,y-5,z,.2,6.6,.2,"#5b4733");if(z<to+4){m.box(px+s,deck+.86,z+2,.07,.07,4,"#6d5238");m.box(px+s,deck+.46,z+2,.05,.05,4,"#6d5238")}}
    const boat=(x:number,z:number,yaw:number,hull:string)=>{
      const b=cells.at(x,z),c=Math.cos(yaw),s=Math.sin(yaw),at=(a:number,h:number,e:number)=>[x+a*c+e*s,y+h,z-a*s+e*c];
      const line=[[0,2.3],[.55,1.35],[.74,.2],[.70,-1.2],[.5,-2.0]];
      for(let i=0;i<line.length-1;i++)for(const k of [-1,1]){const [w,l]=line[i],[v,n]=line[i+1],q=[at(k*w,.48,l),at(k*v,.44,n),at(k*v*.55,-.16,n*.94),at(k*w*.55,-.16,l*.9)];if(k>0)b.quad(q[1],q[0],q[3],q[2],hull);else b.quad(q[0],q[1],q[2],q[3],hull);if(k>0)b.quad(q[0],q[1],q[2],q[3],"#6c5136");else b.quad(q[1],q[0],q[3],q[2],"#6c5136")}
      b.quad(at(.5,.44,-2),at(-.5,.44,-2),at(-.28,-.16,-1.9),at(.28,-.16,-1.9),hull);for(const e of [.5,-.8])b.box(...(at(0,.24,e) as [number,number,number]),1.3,.05,.28,"#a07b52",yaw);
    };
    boat(px-3.2,to-6,.12,"#e9e6dc");boat(px-3.4,to-13,-.08,"#2f6a86");boat(px+3.3,to-9,3.0,"#b5442f");boat(lake.x+96,lake.z-40,1.1,"#e9e6dc");
    // Reeds in the shallows, thick in some places and open in others.
    for(let i=0;i<900;i++){
      const a=random()*Math.PI*2;if(fbm(Math.cos(a)*3+9,Math.sin(a)*3,2)<.5)continue;
      const r=.955+random()*.05,k=1+.085*Math.sin(3*a+.6)+.05*Math.sin(5*a+2.2)+.025*Math.sin(9*a),x=lake.x+Math.cos(a)*r*k*lake.halfX,z=lake.z+Math.sin(a)*r*k*lake.halfZ;
      if(Math.abs(x-px)<5&&z<lake.z)continue;cells.at(x,z).box(x,y-.5,z,.07,1.5+random()*.9,.07,["#7d8a3c","#93934a","#66772f"][i%3],random()*3,(random()-.5)*.3);
    }
  }
  // Region arch over the start road, painted like a shrine gate.
  const gate=frame(openRoads[0],150),g=cells.at(gate.x,gate.z),cross=gate.yaw;
  for(const side of [-1,1])g.box(gate.x+gate.nx*side*7.7,openGround(gate.x+gate.nx*side*7.7,gate.z+gate.nz*side*7.7)-.4,gate.z+gate.nz*side*7.7,.85,8.8,.85,"#c4402a",cross);
  g.box(gate.x,gate.y+7.1,gate.z,16.6,.6,.62,"#c4402a",cross);g.box(gate.x,gate.y+8.4,gate.z,19.4,.75,.95,"#b7371f",cross);g.box(gate.x,gate.y+9.15,gate.z,20.2,.28,1.25,"#26282a",cross);
  void random;
  return cells.geometries();
}

/** Sagging power lines between consecutive poles, one draw call. */
export function wireGeometry(){
  const p:number[]=[];
  for(let i=1;i<openPoles.length;i++){
    const a=openPoles[i-1],b=openPoles[i];if(a.run!==b.run||a.kind!=="utility")continue;
    for(const [o,h] of [[-.8,8.86],[0,8.86],[.8,8.86],[-.7,7.9],[.7,7.9]]){
      let last:number[]|undefined;
      for(let k=0;k<=5;k++){
        const t=k/5,sag=1.1*4*t*(1-t),x=a.x+Math.cos(a.yaw)*o,z=a.z-Math.sin(a.yaw)*o,u=b.x+Math.cos(b.yaw)*o,v=b.z-Math.sin(b.yaw)*o;
        const q=[x+(u-x)*t,a.y+h+(b.y-a.y)*t-sag,z+(v-z)*t];if(last)p.push(...last,...q);last=q;
      }
    }
  }
  const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(p,3));return g;
}

/** Lining, lamps and portals for the mountain tunnel. */
export function tunnelGeometry(){
  const {road,first,last}=openTunnel,shell=new Merge(),lamps=new Merge(),r=road.half+1.75,n=16;
  const point=(f:ReturnType<typeof frame>,t:number,grow=0)=>{
    const a=Math.PI*t,u=-Math.cos(a)*(r+grow),v=Math.pow(Math.sin(a),.62)*(7.6+grow);
    return [f.x+f.nx*u,f.y-.3+v,f.z+f.nz*u];
  };
  for(let i=first;i<last;i++){
    const a=frame(road,i),b=frame(road,i+1);
    for(let k=0;k<n;k++){
      const t=k/n,u=(k+1)/n,low=k<3||k>=n-3;
      shell.quad(point(a,t),point(a,u),point(b,u),point(b,t),low?"#d9d6c8":i%4===0?"#77756e":"#8d8b84");
    }
    if(i%3===0)for(const t of [.36,.64]){
      const p=point(a,t,-.35),q=point(b,t,-.35);
      lamps.box((p[0]+q[0])/2,p[1]-.05,(p[2]+q[2])/2,.34,.12,2.6,"#fff0cf",a.yaw);
    }
  }
  for(const [i,out] of [[first,-1],[last,1]] as const){
    const f=frame(road,i),dx=Math.sin(f.yaw)*out,dz=Math.cos(f.yaw)*out,depth=5;
    const at=(p:number[],e:number)=>[p[0]+dx*e,p[1],p[2]+dz*e];
    for(let k=0;k<n;k++){
      const p=point(f,k/n),q=point(f,(k+1)/n);
      // The lining runs a few metres past the hillside, then a stone ring.
      const inner=[at(p,0),at(q,0),at(q,depth),at(p,depth)];
      if(out>0)shell.quad(inner[0],inner[1],inner[2],inner[3],"#8d8b84");else shell.quad(inner[1],inner[0],inner[3],inner[2],"#8d8b84");
      const outer=(t:number)=>{const u=-Math.cos(Math.PI*t)*(r+9),v=Math.min(12.6,Math.pow(Math.sin(Math.PI*t),.4)*15);return at([f.x+f.nx*u,f.y-1+v,f.z+f.nz*u],depth)};
      const a=at(p,depth),b=at(q,depth),c=outer((k+1)/n),d=outer(k/n);
      if(out>0)shell.quad(b,a,d,c,k%2?"#b3b0a6":"#a8a59b");else shell.quad(a,b,c,d,k%2?"#b3b0a6":"#a8a59b");
      const back=(v:number[])=>[v[0]-dx*(depth+14),v[1],v[2]-dz*(depth+14)];
      if(out>0)shell.quad(c,d,back(d),back(c),"#7e8573");else shell.quad(d,c,back(c),back(d),"#7e8573");
    }
  }
  return {shell:shell.geometry(),lamps:lamps.geometry()};
}

/** Mountains beyond the drivable region, with a snow-capped volcano. */
export function backdropGeometry(){
  const position:number[]=[],snow:number[]=[],index:number[]=[],count=400;
  const steps=[1,1.012,1.06,1.16,1.32,1.56,1.9,2.35,2.9,3.5];
  for(let j=0;j<steps.length;j++)for(let i=0;i<=count;i++){
    const t=i/count*4,side=Math.floor(t)%4,u=(t-Math.floor(t))*2-1,s=steps[j]*worldHalf;
    const [x,z]=side===0?[u*s,-s]:side===1?[s,u*s]:side===2?[-u*s,s]:[-s,-u*s];
    const ex=Math.max(-worldHalf,Math.min(worldHalf,x)),ez=Math.max(-worldHalf,Math.min(worldHalf,z));
    const land=1-smoothstep(z,1500,2300),d=smoothstep(steps[j],1,1.9);
    const ridge=1-Math.abs(2*fbm(x/1500+5,z/1500+3,4)-1),peak=60+ridge*ridge*(300+420*d)*(.5+.9*fbm(x/3200+9,z/3200,2));
    const h=j===0?terrainAt(ex,ez):terrainAt(ex,ez)*(1-d)+peak*d;
    position.push(x,j===0?h-.5:h*land-40*(1-land),z);snow.push(0);
  }
  for(let j=0;j<steps.length-1;j++)for(let i=0;i<count;i++){const k=j*(count+1)+i;index.push(k,k+1,k+count+1,k+1,k+count+2,k+count+1)}
  const base=position.length/3,rings=22,arms=96,fx=12600,fz=-3600,R=5600,H=2150;
  for(let j=0;j<=rings;j++)for(let i=0;i<=arms;i++){
    const r=j/rings,a=i/arms*Math.PI*2,gully=.5+.5*Math.sin(a*17+Math.sin(a*5)*2);
    const y=H*(Math.pow(1-r,2.15)*.93+.07*(1-r))-(1-r)*r*gully*150-(j===0?45:0);
    position.push(fx+Math.cos(a)*r*R,y-30,fz+Math.sin(a)*r*R);snow.push(smoothstep(y-gully*330,900,1230)+.001);
  }
  for(let j=0;j<rings;j++)for(let i=0;i<arms;i++){const k=base+j*(arms+1)+i;index.push(k,k+1,k+arms+1,k+1,k+arms+2,k+arms+1)}
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.Float32BufferAttribute(position,3));g.setAttribute("snow",new T.Float32BufferAttribute(snow,1));
  g.setIndex(index);g.computeVertexNormals();g.computeBoundingSphere();return g;
}

/** Road signs drawn into one atlas. */
export function signGeometry(){
  const canvas=document.createElement("canvas");canvas.width=1024;canvas.height=2816;
  const ctx=canvas.getContext("2d")!,rows=22,rh=128;
  const texts:[string,string,string][]=[
    ["#0d6b42","Hoshina City  ↑","Minori Fields  ↖"],["#0d6b42","Kaido Expressway  ↑","Tanzawa Tunnel  8 km"],["#0d6b42","Kita Mountains  ↑","Takamine Pass  ←"],
    ["#1d4f9c","Shiokaze Coast  →","Sugi Avenue  ↑"],["#1d4f9c","Takamine Pass  ↑","Winding road  4 km"],["#f3f1e9","ひかり 珈琲","HIKARI COFFEE ROASTERS"],["#b9271f","APEX RUSH GP","KAIDO CIRCUIT LEGENDS"],["#13294b","星名 タワー","HOSHINA TOWER"],
    ["#0d6b42","Frost Summit  ↑","Snow above 200 m"],["#a4471a","Red Dunes  ↑","Mesa Road  ↗"],["#0d6b42","Ember Valley  →","Cape Road  ↘"],["#1d4f9c","Wild Coast  ←","Off-road trails and beach"],
    ["#c9960c","SLOW  徐行","Steep hairpins ahead"],["#f3f1e9","道の駅 SUMMIT","REST AREA  500 m"],["#13294b","KAIDO RADIO 98.6","MUSIC FOR THE LONG WAY ROUND"],["#b9271f","APEX TYRES","GRIP IN EVERY SEASON"],
    ["#0d6b42","Hoshina Skyway  ↑","星名高架  City flyover"],["#0d6b42","Loop Bridge  ↑","Apex Meet  ←  Car park"],["#0d6b42","Shiokaze Bay Bridge  ↑","Cape Road  12 min"],
    ["#1d4f9c","Hanami Boulevard  ↑","花見通り  Bay Bridge"],["#c9960c","UNDERPASS  4.6 m","高さ制限  Headlights on"],["#0d6b42","Hoshina City  ↑","Kaido Expressway  ↗"]
  ];
  texts.forEach(([bg,a,b],i)=>{
    ctx.fillStyle=bg;ctx.fillRect(0,i*rh,1024,rh);const dark=bg==="#f3f1e9";
    ctx.strokeStyle=ctx.fillStyle=dark?"#33261c":"#fff";ctx.lineWidth=5;ctx.strokeRect(9,i*rh+9,1006,rh-18);
    ctx.textAlign="center";ctx.font="700 52px Arial, sans-serif";ctx.fillText(a,512,i*rh+60,960);ctx.font="600 33px Arial, sans-serif";ctx.fillText(b,512,i*rh+104,960);
  });
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  const position:number[]=[],normal:number[]=[],uv:number[]=[],posts=new Merge();
  const place=(name:string,s:number,row:number,way:1|-1,w:number,high:number,overhead:boolean)=>{
    const road=openRoads.find(r=>r.name===name)!;let i=0;while(i<road.s.length-2&&road.s[i]<s)i++;
    const f=frame(road,i),yaw=f.yaw+(way>0?Math.PI:0),h=w/4,off=overhead?0:-(road.half+w/2+2.6)*way,x=f.x+f.nx*off,z=f.z+f.nz*off,y=overhead?f.y:terrainAt(x,z);
    const rx=Math.cos(yaw),rz=-Math.sin(yaw),nx=Math.sin(yaw),nz=Math.cos(yaw);
    const p=(a:number,b:number)=>[x+rx*a*w/2+nx*.12,y+high+b*h,z+rz*a*w/2+nz*.12];
    for(const [a,b,u,v] of [[-1,0,0,0],[1,0,1,0],[1,1,1,1],[-1,0,0,0],[1,1,1,1],[-1,1,0,1]]){
      position.push(...p(a,b));normal.push(nx,0,nz);uv.push(u,1-(row+1-v)/rows);
    }
    posts.box(x,y+high-.05,z,w+.1,h+.1,.12,"#7b8286",yaw);
    const legs=overhead?[-(road.half+1.7),road.half+1.7]:[-w*.32,w*.32];
    for(const e of legs)posts.box(x+rx*e,y-1,z+rz*e,.24,high+h*.8+1,.24,"#8d9498",yaw);
    if(overhead)posts.box(x,y+high+h*.35,z-0,road.half*2+3.6,.2,.2,"#8d9498",yaw);
  };
  place("Hoshina Skyway",250,16,1,11,6.8,true);place("Hoshina Skyway",1010,17,1,11,6.8,true);place("Hoshina Skyway",820,21,-1,11,6.8,true);place("Hoshina Skyway",1480,17,1,11,6.8,true);place("Shiokaze Bay Bridge",150,18,1,11,6.8,true);place("Shiokaze Bay Bridge",1290,19,-1,11,6.8,true);
  place("Hanami Boulevard",70,19,1,10,6.4,true);place("Higashi Underpass",190,20,1,6,3,false);place("Higashi Underpass",690,20,-1,6,3,false);place("Kaido Expressway",1020,17,-1,11,6.6,true);
  place("Sugi Avenue",620,0,1,7.5,5.2,false);place("Sugi Avenue",1980,1,1,8.5,6,true);place("Kaido Expressway",420,1,1,11,6.6,true);
  place("Kaido Expressway",1500,2,1,11,6.6,true);place("Kaido Expressway",2900,2,1,11,6.6,true);place("Kaido Expressway",700,0,-1,11,6.6,true);
  place("Takamine Pass",90,4,1,5,2.4,false);place("Shiokaze Coast Road",160,3,-1,6,2.6,false);place("Minori Farm Road",700,3,1,5,2.4,false);
  place("Sugi Avenue",1560,5,1,8,3.2,false);place("Shiokaze Coast Road",1500,6,1,9,3,false);place("Kita Mountain Route",900,4,-1,5.4,2.4,false);
  place("Frost Summit Climb",120,8,1,7,3.6,false);place("Kita Mountain Route",120,8,-1,7,3.6,false);place("Frost Summit Climb",1400,12,1,5,2.4,false);place("Snowline Road",300,13,1,6,2.8,false);place("Pine Hollow Road",80,8,1,5,2.4,false);
  place("Red Dune Highway",160,9,1,11,6.6,true);place("Red Dune Highway",1500,9,1,11,6.6,true);place("Red Dune Highway",2900,8,1,11,6.6,true);place("Red Dune Highway",3300,10,-1,11,6.6,true);place("Kaido Expressway",3500,9,-1,11,6.6,true);place("Mesa Road",120,12,1,5,2.4,false);
  place("Ember Valley Loop",140,10,1,7,3.4,false);place("Ember Valley Loop",2100,15,1,8,3.2,false);place("Cape Road",120,10,1,6,2.8,false);place("Shiokaze Coast Road",3000,10,1,6,2.8,false);place("Ember Valley Loop",4200,3,1,6,2.8,false);
  place("Wild Coast Road",60,11,1,6,2.8,false);place("Kita Mountain Route",1250,11,-1,6,2.8,false);place("Orchard Road",1350,11,1,6,2.8,false);place("Sugi Avenue",1300,14,-1,8,3.2,false);place("Kaido Expressway",2300,15,-1,9,3.6,false);place("Red Dune Highway",2300,14,1,9,3.6,false);
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.Float32BufferAttribute(position,3));g.setAttribute("normal",new T.Float32BufferAttribute(normal,3));g.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
  return {signs:g,map,posts:posts.geometry()};
}
