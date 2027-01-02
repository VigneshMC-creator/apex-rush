/** Lacquer shows every fault in a panel, because what it mirrors bends with it. The models were cut down
 * in size, which left faint dents and facets in their shading. This evens them out the way a body shop
 * would: each point looks at its neighbours and takes on their direction, but never across an edge
 * the designer drew. The shape itself is not touched. */
const {abs,cos,max,min,round,sqrt,imul}=Math;
type List=ArrayLike<number>;

/** New directions, three numbers a corner, for corners `p`, directions `n` and triangles `index`. `reach` is how
 * far dents may stretch, in the same unit as the corners. `edge` is the angle from which a bend is meant. */
export function smoothNormals(p:Float32Array,n:Float32Array,index:List,reach:number,edge=24*Math.PI/180){
  const count=p.length/3,out=new Float32Array(n.length);if(!count)return out;
  let lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];for(let i=0;i<p.length;i++){const k=i%3;if(p[i]<lo[k])lo[k]=p[i];if(p[i]>hi[k])hi[k]=p[i]}
  const grain=max(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2])/60000||1e-6,sharp=cos(edge);
  // Corners in one place that point almost the same way are one point of the panel.
  let size=1024;while(size<count*2)size*=2;
  const table=new Int32Array(size).fill(-1),next=new Int32Array(count).fill(-1),node=new Int32Array(count),first:number[]=[];
  for(let i=0;i<count;i++){
    const a=i*3,x=round((p[a]-lo[0])/grain),y=round((p[a+1]-lo[1])/grain),z=round((p[a+2]-lo[2])/grain);
    let h=(imul(x,73856093)^imul(y,19349663)^imul(z,83492791))&size-1,same=-1;
    for(;table[h]>=0;h=h+1&size-1){const b=first[table[h]]*3;if(abs(p[a]-p[b])<=grain&&abs(p[a+1]-p[b+1])<=grain&&abs(p[a+2]-p[b+2])<=grain){for(let q=table[h];q>=0;q=next[q]){const c=first[q]*3;if(n[a]*n[c]+n[a+1]*n[c+1]+n[a+2]*n[c+2]>sharp){same=q;break}}break}}
    if(same<0){same=first.length;first.push(i);next[same]=table[h];table[h]=same}
    node[i]=same;
  }
  const points=first.length;let now=new Float32Array(points*3);
  for(let i=0;i<count;i++){const a=i*3,b=node[i]*3;now[b]+=n[a];now[b+1]+=n[a+1];now[b+2]+=n[a+2]}
  const unit=(v:Float32Array)=>{for(let i=0;i<v.length;i+=3){const l=sqrt(v[i]*v[i]+v[i+1]*v[i+1]+v[i+2]*v[i+2])||1;v[i]/=l;v[i+1]/=l;v[i+2]/=l}};unit(now);
  // How far apart neighbours are decides how often word has to be passed on.
  let long=0,sides=0;for(let t=0;t<index.length;t+=21){const a=index[t]*3,b=index[t-t%3+(t+1)%3]*3;long+=sqrt((p[a]-p[b])**2+(p[a+1]-p[b+1])**2+(p[a+2]-p[b+2])**2);sides++}
  const rounds=max(2,min(10,round((reach/max(1e-9,long/max(1,sides)))**2))),from=new Float32Array(now.length),soft=1/(1-sharp);
  for(let r=0;r<rounds;r++){
    from.set(now);for(let i=0;i<now.length;i++)now[i]*=1.5;
    for(let t=0;t<index.length;t+=3)for(let e=0;e<3;e++){
      const a=node[index[t+e]]*3,b=node[index[t+(e+1)%3]]*3;if(a===b)continue;
      const d=from[a]*from[b]+from[a+1]*from[b+1]+from[a+2]*from[b+2];if(d<=sharp)continue;
      let w=(d-sharp)*soft;w*=w;now[a]+=from[b]*w;now[a+1]+=from[b+1]*w;now[a+2]+=from[b+2]*w;now[b]+=from[a]*w;now[b+1]+=from[a+1]*w;now[b+2]+=from[a+2]*w;
    }
    unit(now);
  }
  for(let i=0;i<count;i++){const a=i*3,b=node[i]*3;out[a]=now[b];out[a+1]=now[b+1];out[a+2]=now[b+2]}
  return out;
}
/** How uneven the shading is: the mean angle between neighbours that belong to one panel, in degrees. */
export function unevenness(n:Float32Array,index:List,edge=24*Math.PI/180){
  let sum=0,seen=0;const sharp=cos(edge);for(let t=0;t<index.length;t+=3)for(let e=0;e<3;e++){const a=index[t+e]*3,b=index[t+(e+1)%3]*3,d=min(1,n[a]*n[b]+n[a+1]*n[b+1]+n[a+2]*n[b+2]);if(d>sharp){sum+=Math.acos(d);seen++}}
  return seen?sum/seen*180/Math.PI:0;
}
