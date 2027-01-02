import * as T from "three";
import type {FleetKind} from "./Fleet";

/** Surface types. The one shared material looks these up per vertex, so a whole
 * vehicle, glass and lamps included, is drawn in a single call. */
export const part={paint:0,glass:1,black:2,chrome:3,lamp:4,tail:5,rubber:6,white:7,amber:8,skin:9,plate:10,sign:11,named:12} as const;
type Part=number;
type P3=[number,number,number];
const {abs,cos,hypot,max,min,PI,sin,sqrt}=Math;
const mix=(a:number,b:number,t:number)=>a+(b-a)*t,ease=(t:number)=>t<=0?0:t>=1?1:t*t*(3-2*t);

export class Shape{
  position:number[]=[];normal:number[]=[];kind:number[]=[];
  tri(a:P3,b:P3,c:P3,n:P3[]|undefined,k:Part){
    let m=n;if(!m){const u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[c[0]-a[0],c[1]-a[1],c[2]-a[2]];const q:P3=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=hypot(...q)||1;const f:P3=[q[0]/l,q[1]/l,q[2]/l];m=[f,f,f]}
    this.position.push(...a,...b,...c);this.normal.push(...m[0],...m[1],...m[2]);this.kind.push(k,k,k);
  }
  quad(a:P3,b:P3,c:P3,d:P3,k:Part,n?:[P3,P3,P3,P3]){this.tri(a,b,c,n&&[n[0],n[1],n[2]],k);this.tri(a,c,d,n&&[n[0],n[2],n[3]],k)}
  /** x across, y up, z ahead. `taper` narrows the top. */
  box(x:number,y:number,z:number,w:number,h:number,l:number,k:Part,taper=0,rake=0){
    const p=(i:number,j:number,q:number):P3=>[x+i*w/2*(j?1-taper:1),y+j*h,z+q*l/2+j*rake];
    const v=[p(-1,0,1),p(1,0,1),p(1,0,-1),p(-1,0,-1),p(-1,1,1),p(1,1,1),p(1,1,-1),p(-1,1,-1)];
    for(const [a,b,c,d] of [[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7],[4,5,6,7],[3,2,1,0]])this.quad(v[a],v[b],v[c],v[d],k);
  }
  both(x:number,...rest:[number,number,number,number,number,Part,number?,number?]){this.box(x,...rest);this.box(-x,...rest)}
  ball(x:number,y:number,z:number,rx:number,ry:number,rz:number,k:Part|((up:number,ahead:number)=>Part),n=10){
    const at=(i:number,j:number):[P3,P3]=>{const a=PI*i/(n*.6|0),b=2*PI*j/n,s:P3=[sin(a)*cos(b),cos(a),sin(a)*sin(b)],m:P3=[s[0]/rx,s[1]/ry,s[2]/rz],l=hypot(...m);return [[x+s[0]*rx,y+s[1]*ry,z+s[2]*rz],[m[0]/l,m[1]/l,m[2]/l]]};
    for(let i=0;i<(n*.6|0);i++)for(let j=0;j<n;j++){const a=at(i,j),b=at(i,j+1),c=at(i+1,j+1),d=at(i+1,j);this.quad(a[0],b[0],c[0],d[0],typeof k==="number"?k:k((a[1][1]+c[1][1])/2,(a[1][2]+c[1][2])/2),[a[1],b[1],c[1],d[1]])}
  }
  tube(a:P3,b:P3,ra:number,rb:number,k:Part,n=8){
    const d=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],l=hypot(d[0],d[1],d[2])||1,w:P3=[d[0]/l,d[1]/l,d[2]/l],side:P3=abs(w[1])<.9?[0,1,0]:[1,0,0];
    const u:P3=[w[1]*side[2]-w[2]*side[1],w[2]*side[0]-w[0]*side[2],w[0]*side[1]-w[1]*side[0]],ul=hypot(...u);u[0]/=ul;u[1]/=ul;u[2]/=ul;const v:P3=[w[1]*u[2]-w[2]*u[1],w[2]*u[0]-w[0]*u[2],w[0]*u[1]-w[1]*u[0]];
    const ring=(c:P3,r:number,j:number):[P3,P3]=>{const t=2*PI*j/n,q:P3=[u[0]*cos(t)+v[0]*sin(t),u[1]*cos(t)+v[1]*sin(t),u[2]*cos(t)+v[2]*sin(t)];return [[c[0]+q[0]*r,c[1]+q[1]*r,c[2]+q[2]*r],q]};
    for(let j=0;j<n;j++){const p=ring(a,ra,j),q=ring(a,ra,j+1),s=ring(b,rb,j+1),t=ring(b,rb,j);this.quad(p[0],q[0],s[0],t[0],k,[p[1],q[1],s[1],t[1]]);this.tri(a,q[0],p[0],undefined,k);this.tri(b,t[0],s[0],undefined,k)}
  }
  geometry(){
    const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(this.position,3));g.setAttribute("normal",new T.Float32BufferAttribute(this.normal,3));
    g.setAttribute("kind",new T.Float32BufferAttribute(this.kind,1));g.computeBoundingSphere();return g;
  }
}

/** The lines a designer draws first: heights along the side view, in metres
 * ahead of the middle of the car, and how the body narrows. */
type Lines={
  /** Ground clearance, waistline, bonnet at the nose and the cowl, boot lid. */
  sill:number;belt:number;nose:number;cowl:number;tail:number;
  /** Where the windscreen starts and ends, and where the roof and rear glass end. */
  screen:number;roofFront:number;roofRear:number;rearGlass:number;
  /** Roof width, plan taper at both ends and how blunt the ends are. */
  roof:number;pinchFront:number;pinchRear:number;blunt:number;
  /** Side pillars, as distances ahead of the middle. */
  pillars:readonly number[];cladding?:boolean;arch?:number;
  /** How far the lamps wrap round the corners. Zero leaves them to `detail`. */
  lampWrap?:number;tailWrap?:number;
};
function body(s:Shape,k:FleetKind,l:Lines,fine:boolean){
  const L=k.halfLength,W=k.halfWidth,H=k.height,arch=k.wheel*(l.arch??1.09),count=fine?72:15;
  // Stations crowd towards the wheels, screens and ends, where the shape changes.
  const marks=[L,L-.05,L-.16,l.screen,l.screen-.03,l.roofFront,l.roofRear,l.rearGlass,-L+.16,-L+.05,-L,L-(l.lampWrap??.34),-L+(l.tailWrap??.20),...l.pillars.flatMap(p=>[p-.045,p+.045]),...(fine?k.axles.flatMap(a=>[-1,-.92,-.7,-.38,0,.38,.7,.92,1].map(q=>a+q*arch)):[])];
  for(let i=0;i<=count;i++)marks.push(L-2*L*i/count);
  const z=[...new Set(marks.map(v=>+max(-L,min(L,v)).toFixed(3)))].sort((a,b)=>b-a);
  const top=(q:number)=>q>l.screen?mix(l.cowl,l.nose,((q-l.screen)/(L-l.screen))**1.7):q>l.roofFront?mix(l.cowl,H-.02,ease((l.screen-q)/(l.screen-l.roofFront))*.35+.65*(l.screen-q)/(l.screen-l.roofFront)):
    q>l.roofRear?H-.02-.03*abs((q-(l.roofFront+l.roofRear)/2)/(l.roofFront-l.roofRear))**2*4*.25:q>l.rearGlass?mix(H-.045,l.tail,((l.roofRear-q)/(l.roofRear-l.rearGlass))**1.15):mix(l.tail,l.tail-.03,(l.rearGlass-q)/(L+l.rearGlass+.001));
  const rows=10,ring=(q:number):P3[]=>{
    const end=q>0?(q-L*.35)/(L*.65):(-q-L*.4)/(L*.6),pinch=q>0?l.pinchFront:l.pinchRear;
    let w=W*(1-pinch*max(0,end)**2.4);const close=min(1,(L-abs(q))/l.blunt);w*=sqrt(max(0,1-(1-close)**2.6))*.16+.84;
    const t=top(q),belt=min(l.belt,t-.012),lift=(1-close)**2,cab=ease((t-l.belt)/.22),rw=mix(w*.90,W*l.roof,cab);
    const under=l.sill+lift*.10;let sill=under+.07;
    for(const a of k.axles){const d=abs(q-a);if(fine&&d<arch)sill=max(sill,k.wheel+sqrt(arch*arch-d*d))}
    const mid=max(sill,mix(under,belt,.50)),shoulder=max(mid,belt-.075-.03*(1-cab)),y=t-lift*.06;
    return [[0,under,q],[w*.84,under,q],[w*.965,sill,q],[w,mid,q],[w*.998,max(mid,shoulder-.125),q],[w*.992,shoulder,q],[w*.955,belt-lift*.05,q],[rw,mix(y-.02,y-.075,cab),q],[rw*mix(.72,.86,cab),y-.004,q],[0,y+.012*(1-cab)+.012,q]];
  },grid=z.map(ring);
  const normals=grid.map((g,i)=>g.map((p,j)=>{
    const a=grid[max(0,i-1)][j],b=grid[min(grid.length-1,i+1)][j],c=g[max(0,j-1)],d=g[min(rows-1,j+1)];
    const u=[a[0]-b[0],a[1]-b[1],a[2]-b[2]],v=[d[0]-c[0],d[1]-c[1],d[2]-c[2]];let n:P3=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    const m=hypot(...n)||1;n=[n[0]/m,n[1]/m,n[2]/m];if(n[0]*p[0]+n[1]*(p[1]-min(.62,l.nose-.14))<0)n=[-n[0],-n[1],-n[2]];if(j===rows-1)n[0]=0;return n;
  }));
  const glassy=(q:number,j:number):Part=>{
    const screen=q<l.screen-.04&&q>l.roofFront+.03,rear=q<l.roofRear-.03&&q>l.rearGlass+.05&&l.roofRear-l.rearGlass>.14;
    if(j===4){if(q>L-(l.lampWrap??.34))return part.lamp;if(q<-L+(l.tailWrap??.20))return part.tail}
    if(j===8||j===7)return screen||rear?part.glass:part.paint;
    if(j===6){if(top(q)<l.belt+.10)return part.paint;return l.pillars.some(p=>abs(q-p)<.046)||q<l.rearGlass+.10&&l.roofRear-l.rearGlass<.5?part.black:q>l.screen-.12||q<l.rearGlass+.06?part.paint:part.glass}
    if(j<2)return part.black;if(j===2&&l.cladding)return part.black;return part.paint;
  };
  // Door gaps and the bonnet's edge, a finger wide and just proud of the panel.
  if(fine)for(const q of [l.screen-.16,...l.pillars])for(const m of [1,-1]){const a=ring(q+.006),b=ring(q-.006);for(let j=2;j<6;j++){const out=(p:P3):P3=>[(p[0]+.004)*m,p[1],p[2]];s.quad(out(a[j]),out(b[j]),out(b[j+1]),out(a[j+1]),part.black)}}
  for(let i=0;i<grid.length-1;i++)for(let j=0;j<rows-1;j++){
    const q=(z[i]+z[i+1])/2,k0=glassy(q,j),a=grid[i][j],b=grid[i+1][j],c=grid[i+1][j+1],d=grid[i][j+1],n=[normals[i][j],normals[i+1][j],normals[i+1][j+1],normals[i][j+1]] as [P3,P3,P3,P3];
    s.quad(a,b,c,d,k0,n);const f=(p:P3):P3=>[-p[0],p[1],p[2]];s.quad(f(d),f(c),f(b),f(a),k0,[f(n[3]),f(n[2]),f(n[1]),f(n[0])]);
  }
  // Close both ends.
  for(const [i,ahead] of [[0,1],[grid.length-1,-1]] as const)for(let j=0;j<rows-1;j++){
    const a=grid[i][j],b=grid[i][j+1],wrapped=(ahead>0?l.lampWrap:l.tailWrap)!==0,cut=[-1,-.56,.56,1];
    for(let q=0;q<3;q++){const u=cut[q],v=cut[q+1],p=(t:number,c:P3):P3=>[c[0]*t,c[1],c[2]],kind=j===4&&q!==1&&wrapped?(ahead>0?part.lamp:part.tail):j<3?part.black:part.paint,f:P3[]=[p(u,a),p(v,a),p(v,b),p(u,b)];
      if(ahead>0)s.quad(f[0],f[1],f[2],f[3],kind);else s.quad(f[1],f[0],f[3],f[2],kind)}
  }
}
/** The red supercar wears a plate that can be read: where it sits and how large it is. */
const named={text:"B\u2009KI 2026",front:.31,rear:.545,wide:.52,high:.115};
const plates=(s:Shape,k:FleetKind,front:number,rear:number)=>{s.box(0,front,k.halfLength+.005,.33,.165,.02,part.plate);s.box(0,rear,-k.halfLength-.005,.33,.165,.02,part.plate)};
const mirrors=(s:Shape,k:FleetKind,z:number,y:number,big=1)=>s.both(k.halfWidth+.09,y,z,.17*big,.13*big,.09*big,part.black,.15);

type Look={lines:Lines;detail(s:Shape,k:FleetKind):void};
const looks:Record<string,Look>={
  hatch:{lines:{sill:.17,belt:.93,nose:.70,cowl:.99,tail:.98,screen:.98,roofFront:.22,roofRear:-1.55,rearGlass:-1.88,roof:.74,pinchFront:.17,pinchRear:.10,blunt:.34,pillars:[-.32,-1.28]},detail(s,k){
    const L=k.halfLength;s.box(0,.36,L-.03,1.05,.17,.06,part.black);s.box(0,.62,L-.05,.72,.05,.05,part.chrome);s.box(0,1.44,-L+.32,1.05,.03,.22,part.paint);plates(s,k,.42,.60);mirrors(s,k,.62,.97)}},
  sedan:{lines:{sill:.165,belt:.94,nose:.71,cowl:.98,tail:1.03,screen:1.12,roofFront:.36,roofRear:-.92,rearGlass:-1.62,roof:.71,pinchFront:.16,pinchRear:.12,blunt:.36,pillars:[-.18,-1.10]},detail(s,k){
    const L=k.halfLength;s.box(0,.46,L-.03,.95,.22,.06,part.black);s.box(0,.67,L-.04,.95,.025,.05,part.chrome);plates(s,k,.34,.62);mirrors(s,k,.78,.98)}},
  executive:{lines:{sill:.15,belt:.95,nose:.72,cowl:1.0,tail:1.05,screen:1.10,roofFront:.30,roofRear:-1.05,rearGlass:-1.78,roof:.70,pinchFront:.14,pinchRear:.12,blunt:.32,pillars:[-.24,-1.24]},detail(s,k){
    const L=k.halfLength;s.both(.17,.45,L-.03,.27,.27,.06,part.black);for(const x of [-.31,0,.31])s.box(x,.44,L-.015,.03,.29,.05,part.chrome);s.box(0,.72,L-.02,.65,.02,.05,part.chrome);s.box(0,.80,-L+.06,1.52,.06,.10,part.tail);s.both(.56,.26,-L+.02,.20,.08,.08,part.chrome);plates(s,k,.30,.58);mirrors(s,k,.78,.99)}},
  estate:{lines:{sill:.165,belt:.94,nose:.71,cowl:.98,tail:1.02,screen:1.10,roofFront:.34,roofRear:-1.85,rearGlass:-2.26,roof:.72,pinchFront:.16,pinchRear:.08,blunt:.32,pillars:[-.18,-1.12]},detail(s,k){
    const L=k.halfLength;s.box(0,.46,L-.03,.95,.20,.06,part.black);s.both(.60,1.505,-.65,.05,.045,2.3,part.chrome);plates(s,k,.34,.60);mirrors(s,k,.78,.98)}},
  crossover:{lines:{sill:.24,belt:1.08,nose:.88,cowl:1.14,tail:1.12,screen:1.02,roofFront:.30,roofRear:-1.62,rearGlass:-2.10,roof:.73,pinchFront:.15,pinchRear:.10,blunt:.32,pillars:[-.26,-1.24],cladding:true,arch:1.12},detail(s,k){
    const L=k.halfLength;s.both(.72,.52,L-.10,.20,.10,.16,part.lamp);s.box(0,.58,L-.02,1.0,.27,.06,part.black);s.box(0,.30,L-.02,1.25,.10,.06,part.chrome);s.both(.62,1.675,-.6,.05,.05,1.9,part.black);plates(s,k,.44,.68);mirrors(s,k,.70,1.13)}},
  offroader:{lines:{sill:.34,belt:1.20,nose:1.10,cowl:1.20,tail:1.20,screen:.86,roofFront:.56,roofRear:-2.12,rearGlass:-2.28,roof:.86,pinchFront:.05,pinchRear:.03,blunt:.12,pillars:[-.22,-1.22],cladding:true,arch:1.16,lampWrap:0,tailWrap:0},detail(s,k){
    const L=k.halfLength;for(const x of [-.68,.68])s.tube([x,.90,L-.10],[x,.90,L+.02],.135,.135,part.lamp,14);s.box(0,.76,L-.01,.92,.30,.05,part.black);for(let i=-3;i<=3;i++)s.box(i*.12,.77,L+.01,.035,.28,.04,part.paint);s.box(0,.40,L+.05,1.86,.20,.20,part.black);s.both(.86,.80,-L+.02,.14,.34,.06,part.tail);s.tube([0,.98,-L-.02],[0,.98,-L-.24],.37,.37,part.rubber,18);s.tube([0,.98,-L-.24],[0,.98,-L-.26],.24,.22,part.chrome,14);s.box(0,.40,-L-.05,1.8,.16,.16,part.black);s.both(.70,1.97,-.8,.05,.06,2.5,part.black);for(const z of [-.1,-.8,-1.5])s.box(0,2.0,z,1.45,.04,.06,part.black);s.both(.97,.33,-.05,.16,.07,1.7,part.black);s.box(0,.62,L+.16,.33,.165,.02,part.plate);mirrors(s,k,.62,1.24,1.25)}},
  pickup:{lines:{sill:.42,belt:1.24,nose:1.13,cowl:1.27,tail:1.24,screen:1.22,roofFront:.52,roofRear:-.86,rearGlass:-1.02,roof:.80,pinchFront:.06,pinchRear:.03,blunt:.14,pillars:[-.05,-.80],cladding:true,arch:1.16,lampWrap:.16,tailWrap:0},detail(s,k){
    const L=k.halfLength;s.box(0,.76,L-.01,1.12,.36,.06,part.black);s.box(0,.93,L+.02,1.0,.045,.05,part.chrome);s.box(0,.46,L+.06,1.84,.22,.22,part.black);s.both(.45,.58,L+.17,.10,.06,.05,part.chrome);s.box(0,1.262,-1.92,1.62,.012,1.42,part.black);s.both(.90,1.25,-1.92,.12,.09,1.50,part.black);s.tube([-.78,1.3,-1.18],[-.72,1.92,-1.12],.045,.045,part.black);s.tube([.78,1.3,-1.18],[.72,1.92,-1.12],.045,.045,part.black);s.tube([-.72,1.92,-1.12],[.72,1.92,-1.12],.045,.045,part.black);for(let i=-2;i<=2;i++)s.box(i*.23,1.99,.40,.19,.09,.07,part.lamp);s.both(.91,.78,-L+.02,.14,.34,.06,part.tail);s.box(0,.50,-L-.05,1.75,.14,.16,part.chrome);s.both(1.0,.40,-.05,.17,.06,1.9,part.black);s.both(k.halfWidth-.02,.92,1.62,.12,.07,1.02,part.black);s.both(k.halfWidth-.02,.92,-1.62,.12,.07,1.02,part.black);plates(s,k,.62,.66);mirrors(s,k,.92,1.32,1.35)}},
  coupe:{lines:{sill:.13,belt:.89,nose:.64,cowl:.93,tail:.99,screen:.92,roofFront:.12,roofRear:-.72,rearGlass:-1.74,roof:.66,pinchFront:.16,pinchRear:.09,blunt:.36,pillars:[-.72],lampWrap:.46,tailWrap:0},detail(s,k){
    const L=k.halfLength;s.box(0,.30,L-.03,1.18,.24,.08,part.black);s.box(0,.13,L-.02,1.55,.04,.20,part.black);for(const x of [-.72,-.50,.50,.72])s.tube([x,.80,-L+.10],[x,.80,-L-.005],.082,.082,part.tail,14);s.both(.62,.99,-L+.22,.05,.20,.14,part.black);s.box(0,1.19,-L+.20,1.62,.035,.28,part.paint);s.both(.55,.22,-L+.02,.10,.10,.10,part.chrome);s.box(0,.14,-L+.06,1.3,.10,.16,part.black);plates(s,k,.40,.52);mirrors(s,k,.62,.92)}},
  supercar:{lines:{sill:.11,belt:.80,nose:.52,cowl:.80,tail:.94,screen:1.10,roofFront:.18,roofRear:-.42,rearGlass:-1.62,roof:.60,pinchFront:.12,pinchRear:.05,blunt:.42,pillars:[-.42],lampWrap:.55,tailWrap:.12},detail(s,k){
    const L=k.halfLength;s.both(.55,.18,L-.04,.62,.20,.12,part.black);s.box(0,.10,L-.03,1.7,.04,.26,part.black);s.both(k.halfWidth-.05,.42,-.72,.10,.30,.55,part.black);s.box(0,.62,-L+.02,1.5,.11,.05,part.black);s.both(.17,.56,-L-.01,.13,.13,.08,part.chrome);s.box(0,.13,-L+.05,1.55,.18,.20,part.black);for(let i=0;i<4;i++)s.box(0,.985-.03*i,-.98-.22*i,.95,.02,.13,part.black);s.box(0,1.03,-L+.18,1.7,.03,.24,part.black);s.both(.6,.93,-L+.20,.04,.12,.16,part.black);plates(s,k,.24,.40);mirrors(s,k,.66,.84)}},
  redclassic:{lines:{sill:.105,belt:.74,nose:.54,cowl:.76,tail:.86,screen:1.02,roofFront:.20,roofRear:-.30,rearGlass:-1.04,roof:.58,pinchFront:.17,pinchRear:.03,blunt:.30,pillars:[-.36],lampWrap:0,tailWrap:0,arch:1.06},detail(s,k){
    const L=k.halfLength,W=k.halfWidth;
    // Full, rounded wings over the wheels, highest behind the doors.
    for(const x of [-1,1]){s.ball(x*(W-.17),.735,-1.20,.165,.135,.64,part.paint,18);s.ball(x*(W-.19),.665,1.26,.165,.085,.50,part.paint,16);s.ball(x*(W-.36),.635,L-.50,.13,.045,.17,part.glass,12);s.ball(x*(W-.36),.640,L-.47,.07,.045,.10,part.lamp,10)}
    // Big intakes ahead of the rear wheels, and a crease that runs into them.
    s.both(W-.035,.34,-.52,.11,.34,.50,part.black,.05);s.both(W-.01,.44,-.20,.05,.035,.95,part.paint);s.both(W-.05,.11,.05,.10,.10,1.7,part.black);
    // The engine shows under a glass cover: two rows of red cylinder heads between black pipes.
    s.box(0,.80,-1.16,.98,.075,.88,part.black);for(const e of [-.49,.49])s.box(e,.80,-1.16,.05,.145,.92,part.paint);for(const e of [-.45,.45])s.box(0,.80,-1.16+e,1.0,.145,.05,part.paint);s.both(.20,.885,-1.16,.17,.055,.66,part.tail);for(let i=0;i<5;i++)s.both(.20,.94,-.90-i*.13,.13,.012,.03,part.chrome);s.box(0,.885,-1.16,.13,.05,.70,part.chrome);
    // A flat tail with a sharp edge, never a wing. Round lamps, two a side, and four round pipes.
    s.box(0,.79,-L+.20,1.72,.07,.42,part.paint,.01);s.box(0,.50,-L-.002,1.62,.30,.03,part.black);for(const x of [-.70,-.47,.47,.70]){s.tube([x,.665,-L+.06],[x,.665,-L-.035],.098,.098,part.chrome,18);s.tube([x,.665,-L-.03],[x,.665,-L-.045],.082,.082,part.tail,18)}
    for(const x of [-.25,-.10,.10,.25])s.tube([x,.255,-L+.16],[x,.255,-L-.05],.058,.058,part.chrome,14);for(let i=-3;i<=3;i++)s.box(i*.20,.10,-L+.12,.022,.16,.34,part.black);s.box(0,.10,-L+.10,1.5,.05,.38,part.black);
    s.box(0,.17,L-.03,1.15,.13,.08,part.black);s.box(0,.10,L-.17,1.60,.026,.32,part.black);s.box(0,named.front,L+.005,named.wide,named.high,.02,part.named);s.box(0,named.rear,-L-.022,named.wide,named.high,.02,part.named);mirrors(s,k,.62,.80,.8)}},
  keivan:{lines:{sill:.17,belt:1.02,nose:.98,cowl:1.05,tail:1.04,screen:1.46,roofFront:.86,roofRear:-1.48,rearGlass:-1.67,roof:.88,pinchFront:.05,pinchRear:.02,blunt:.14,pillars:[.18,-.72]},detail(s,k){
    const L=k.halfLength;s.box(0,.32,L-.01,1.0,.15,.05,part.black);s.box(0,.80,L+.0,.40,.04,.03,part.chrome);plates(s,k,.40,.46);mirrors(s,k,1.18,1.06)}},
  minivan:{lines:{sill:.17,belt:1.06,nose:.94,cowl:1.12,tail:1.10,screen:1.62,roofFront:.62,roofRear:-2.18,rearGlass:-2.36,roof:.83,pinchFront:.09,pinchRear:.04,blunt:.22,pillars:[.12,-1.06]},detail(s,k){
    const L=k.halfLength;s.box(0,.34,L-.01,1.22,.42,.05,part.black);for(let i=0;i<5;i++)s.box(0,.38+i*.08,L+.015,1.18,.022,.03,part.chrome);s.both(.84,1.02,-L+.09,.07,.44,.10,part.tail);plates(s,k,.30,.62);mirrors(s,k,1.22,1.10,1.15)}},
  taxi:{lines:{sill:.165,belt:.96,nose:.76,cowl:1.0,tail:1.04,screen:1.06,roofFront:.42,roofRear:-1.02,rearGlass:-1.56,roof:.75,pinchFront:.13,pinchRear:.10,blunt:.26,pillars:[-.18,-1.14]},detail(s,k){
    const L=k.halfLength;s.box(0,.60,L-.02,.72,.17,.05,part.chrome);s.box(0,1.50,-.25,.42,.15,.17,part.sign,.12);plates(s,k,.38,.52);mirrors(s,k,.74,1.0)}},
};
/** Upright cab of a lorry, with its front face at `z`. */
function cab(s:Shape,W:number,z:number,floor:number,roof:number,length:number){
  const belt=floor+(roof-floor)*.47;s.box(0,floor,z-length/2,W*2,belt-floor,length,part.paint,.01);
  s.box(0,belt,z-length/2-.02,W*2-.03,roof-belt-.10,length-.04,part.glass,.03,-.07);s.box(0,roof-.12,z-length/2-.09,W*2-.10,.14,length-.10,part.paint,.05);
  s.both(W-.05,belt,z-length+.14,.10,roof-belt-.1,.26,part.paint,.0,-.03);s.both(W-.06,belt,z-.09,.07,roof-belt-.1,.07,part.black,0,-.07);
  s.box(0,floor+.10,z+.01,W*1.45,.42,.05,part.black);s.box(0,belt-.10,z+.02,W*1.5,.05,.04,part.black);s.both(W-.30,floor+.02,z+.02,.40,.19,.07,part.lamp);s.box(0,floor-.20,z-.02,W*2,.24,.26,part.black);s.both(W+.16,belt+.12,z-.18,.14,.42,.10,part.black);s.box(0,floor-.13,z+.13,.33,.165,.02,part.plate);
  s.both(W+.0,floor+.05,z-length*.55,.03,.03,length*.5,part.black);
}
const lorryRear=(s:Shape,k:FleetKind,y:number)=>{const L=k.halfLength;s.box(0,y-.42,-L+.04,k.halfWidth*1.9,.12,.08,part.black);s.both(k.halfWidth-.24,y-.28,-L+.0,.36,.13,.05,part.tail);s.box(0,y-.30,-L-.0,.33,.165,.03,part.plate)};
const chassis=(s:Shape,k:FleetKind,from:number,to:number,y:number)=>{s.both(.42,y-.24,(from+to)/2,.09,.24,from-to,part.black);for(const a of k.axles)s.both(k.halfWidth-.17,k.wheel*2+.05,a,.36,.03,k.wheel*2.1,part.black);s.both(k.halfWidth-.20,.46,(k.axles[0]+k.axles[1])/2,.30,.44,.95,part.chrome)};
const heavies:Record<string,(s:Shape,k:FleetKind,fine:boolean)=>void>={
  boxtruck(s,k,fine){const L=k.halfLength,W=k.halfWidth;chassis(s,k,L-.6,-L,.92);cab(s,W-.08,L,.62,2.32,1.62);s.box(0,.94,-.86,W*2,k.height-.94,L*2-1.80,part.white);if(fine){for(let i=0;i<9;i++)s.both(W+.005,1.0,L-2.2-i*.70,.02,k.height-1.1,.035,part.chrome);s.box(0,1.0,-L-.0,W*1.85,k.height-1.12,.02,part.chrome);s.box(0,1.0,-L-.015,.03,k.height-1.12,.02,part.black);s.both(W+.004,1.55,-.86,.012,.62,L*1.15,part.paint)}lorryRear(s,k,.94)},
  tipper(s,k,fine){const L=k.halfLength,W=k.halfWidth;chassis(s,k,L-.6,-L,1.05);cab(s,W-.05,L,.82,2.72,1.70);const y=1.12,h=1.22,z=-1.02,l=L*2-2.05;s.box(0,y,z,W*2,h,l,part.paint,-.03);s.box(0,y+h-.10,z,W*2-.22,.12,l-.22,part.black);s.both(W+.05,y+h-.10,z,.10,.12,l,part.paint);if(fine)for(let i=0;i<6;i++)s.both(W+.05,y,z+l/2-.25-i*(l-.5)/5,.09,h,.11,part.paint);s.box(0,y+h,z+l/2-.16,W*2,.42,.10,part.paint);s.box(0,y+h+.32,z+l/2+.45,W*1.9,.05,1.2,part.paint);lorryRear(s,k,1.10)},
  hauler(s,k,fine){const L=k.halfLength,W=k.halfWidth;chassis(s,k,L-.6,-L,1.18);cab(s,W-.02,L,.92,3.30,2.15);s.box(0,3.28,L-1.35,W*1.7,.42,1.35,part.paint,.16,-.12);const y=1.24,h=k.height-1.24,z=-1.12,l=L*2-2.55;s.box(0,y,z,W*2,h,l,part.paint);if(fine){const n=26;for(let i=0;i<n;i++)s.both(W+.008,y+.12,z+l/2-.2-i*(l-.4)/(n-1),.03,h-.24,.10,part.paint);for(const x of [-.75,-.25,.25,.75])s.tube([x,y+.08,-L-.03],[x,y+h-.08,-L-.03],.022,.022,part.chrome,5)}s.both(W-.02,y-.22,z,.05,.10,l,part.black);s.both(W-.03,.62,-1.35,.04,.42,2.2,part.chrome);lorryRear(s,k,1.22)},
  citybus(s,k,fine){bus(s,k,fine,.34,1.12,2.62,1.32,true)},
  doubledecker(s,k,fine){
    const L=k.halfLength,W=k.halfWidth,H=k.height,floor=.34,belt=1.06,glass=1.94,upper=2.50,top=3.58;
    s.box(0,floor,0,W*2,belt-floor,L*2,part.paint);s.box(0,belt,-.05,W*2-.02,glass-belt,L*2-.14,part.glass,.012);s.box(0,glass,0,W*2,upper-glass,L*2,part.paint);
    s.box(0,upper,0,W*2-.02,top-upper,L*2-.05,part.glass,.02);s.box(0,top,0,W*2,H-top,L*2-.04,part.paint,.07);s.box(0,glass+.03,0,W*2+.012,.035,L*2+.012,part.black);s.box(0,upper-.06,0,W*2+.012,.03,L*2+.012,part.black);
    s.box(0,floor-.10,0,W*1.96,.12,L*2-.3,part.black);for(const a of k.axles)s.both(W-.02,floor-.02,a,.06,k.wheel*1.55,k.wheel*2.5,part.black);
    if(fine){for(let z=L-1.25;z>-L+.3;z-=1.38){s.both(W-.004,belt,z,.03,glass-belt,.09,part.black);s.both(W-.004,upper,z,.03,top-upper,.07,part.black)}for(const x of [-.42,.42])s.box(x,upper,L-.02,.05,top-upper,.03,part.black)}
    // Front: a deep windscreen below, the route between the decks, a wide window above.
    s.box(0,.86,L+.0,W*1.88,glass-.86,.03,part.glass);s.box(0,glass+.10,L+.008,W*1.30,.34,.03,part.sign);s.box(0,floor+.02,L+.004,W*1.5,.16,.03,part.black);
    s.both(W-.30,floor+.24,L+.008,.38,.17,.05,part.lamp);s.both(W-.14,floor+.40,-L-.004,.16,.56,.05,part.tail);s.both(W-.14,top+.06,-L-.004,.20,.08,.05,part.tail);s.both(W+.20,glass-.52,L+.10,.16,.48,.12,part.black);s.both(W+.10,glass-.04,L+.02,.24,.05,.10,part.black);
    s.box(0,floor+.12,-L-.005,W*1.55,belt-floor-.16,.03,part.black);s.box(0,glass+.08,-L-.008,W*.9,.30,.03,part.sign);
    for(const z of [L-.74,-.30,-L+1.5]){s.box(-W-.004,floor+.05,z,.03,glass-floor-.12,1.10,part.glass);s.box(-W-.012,floor+.05,z,.03,glass-floor-.12,.05,part.black)}
    // A light stripe along both sides, as an advert would be.
    s.both(W+.006,glass+.12,-.6,.012,.34,L*1.15,part.white);
    s.box(0,floor+.02,L+.02,.52,.115,.02,part.plate);s.box(0,floor+.0,-L-.012,.52,.115,.02,part.plate);
  },
  coach(s,k,fine){bus(s,k,fine,.42,1.72,3.10,1.55,false)},
};
function bus(s:Shape,k:FleetKind,fine:boolean,floor:number,belt:number,glassTop:number,bay:number,doors:boolean){
  const L=k.halfLength,W=k.halfWidth,H=k.height;
  s.box(0,floor,0,W*2,belt-floor,L*2,part.paint);s.box(0,belt,0,W*2-.02,glassTop-belt,L*2-.04,part.glass,.012);s.box(0,glassTop,0,W*2,H-glassTop,L*2,part.paint,.05);
  s.box(0,floor-.10,0,W*1.96,.12,L*2-.3,part.black);for(const a of k.axles)s.both(W-.02,floor-.02,a,.06,k.wheel*1.55,k.wheel*2.5,part.black);
  if(fine)for(let z=L-1.0;z>-L+.3;z-=bay)s.both(W-.004,belt,z,.03,glassTop-belt,.09,part.black);
  // The windscreen drops lower than the side glass.
  s.box(0,belt-.32,L+.0,W*1.86,.34,.03,part.glass);s.box(0,glassTop+.02,L+.005,W*1.35,.28,.03,part.sign);s.box(0,glassTop-.02,-L+.0,W*1.86,.05,.02,part.paint);s.box(0,floor+.1,-L-.005,W*1.6,belt-floor-.25,.03,part.black);
  s.both(W-.28,floor+.18,L+.005,.40,.18,.05,part.lamp);s.both(W-.12,floor+.35,-L-.0,.14,.52,.05,part.tail);s.both(W+.20,glassTop-.50,L+.10,.16,.48,.12,part.black);s.both(W+.10,glassTop-.02,L+.02,.24,.05,.10,part.black);
  if(doors)for(const z of [L-.72,-.35]){s.box(-W-.004,floor+.05,z,.03,glassTop-floor-.15,1.05,part.glass);s.box(-W-.012,floor+.05,z,.03,glassTop-floor-.15,.05,part.black)}
  else{s.both(W+.003,floor+.35,-.4,.012,.24,L*1.5,part.chrome);s.box(0,H,-1.4,W*1.4,.18,2.2,part.white,.12)}
  if(doors)s.box(0,H,-.8,W*1.3,.20,1.9,part.white,.10);
  s.box(0,floor+.02,L+.01,.33,.165,.02,part.plate);s.box(0,floor+.02,-L-.01,.33,.165,.02,part.plate);
}
/** What sets one kind of motorbike apart: heights and places in metres. */
type Ride={seat:number;tank:number;hip:number;neck:readonly [number,number];bar:P3;
  /** Foot peg, as height and distance ahead of the hip; the knee's the same way from the seat. */
  foot:readonly [number,number];knee:readonly [number,number];
  jacket?:Part;legs?:Part;helmet?:"full"|"open"|"peak"};
const rides:Record<string,Ride>={
  sportbike:{seat:.80,tank:.86,hip:-.34,neck:[.50,.14],bar:[.31,.90,.42],foot:[.40,.02],knee:[-.06,.44],jacket:part.paint,helmet:"full"},
  tourer:{seat:.88,tank:.98,hip:-.24,neck:[.62,-.08],bar:[.36,1.14,.40],foot:[.34,.16],knee:[-.06,.44],helmet:"peak"},
  scooter:{seat:.76,tank:.98,hip:-.30,neck:[.62,-.20],bar:[.31,1.02,.34],foot:[.42,.52],knee:[-.06,.42],helmet:"open"},
  courier:{seat:.76,tank:.98,hip:-.26,neck:[.62,-.16],bar:[.31,1.02,.34],foot:[.42,.50],knee:[-.06,.40],jacket:part.paint,helmet:"open"},
  cruiser:{seat:.66,tank:.80,hip:-.34,neck:[.64,-.30],bar:[.40,1.10,.22],foot:[.34,.86],knee:[.02,.50],helmet:"open"},
  caferacer:{seat:.79,tank:.86,hip:-.34,neck:[.56,.04],bar:[.31,.93,.38],foot:[.38,.06],knee:[-.05,.44],legs:part.black,helmet:"open"},
  enduro:{seat:.94,tank:.98,hip:-.22,neck:[.63,-.04],bar:[.40,1.18,.34],foot:[.40,.14],knee:[-.10,.44],jacket:part.paint,legs:part.paint,helmet:"peak"},
  naked:{seat:.82,tank:.90,hip:-.32,neck:[.57,.02],bar:[.36,1.00,.38],foot:[.40,.06],knee:[-.06,.44],helmet:"full"},
};
/** A motorbike and the person riding it. */
function bike(s:Shape,k:FleetKind,fine:boolean){
  const q=rides[k.id]??rides.sportbike,id=k.id,[f,r]=k.axles,w=k.wheel,n=fine?12:7,step=id==="scooter"||id==="courier",{seat,tank}=q;
  const hip:P3=[0,seat+.12,q.hip],neck:P3=[0,seat+q.neck[0],q.neck[1]],[wide,barY,barZ]=q.bar;
  // A mudguard follows its wheel: an arc with turned-down edges. Angles count from straight ahead, upwards.
  const guard=(z:number,from:number,to:number,half:number,k:Part,gap=.035)=>{const R=w+gap,m=fine?7:3;
    for(let i=0;i<m;i++){const a=from+(to-from)*i/m,b=from+(to-from)*(i+1)/m,p=(x:number,t:number,e:number):P3=>[x,w+sin(t)*(R-e),z+cos(t)*(R-e)];
      for(const [x0,e0,x1,e1] of [[-half,.045,-half*.72,0],[-half*.72,0,half*.72,0],[half*.72,0,half,.045]] as const){s.quad(p(x0,a,e0),p(x1,a,e1),p(x1,b,e1),p(x0,b,e0),k);s.quad(p(x0,b,e0),p(x1,b,e1),p(x1,a,e1),p(x0,a,e0),k)}}};
  // Fork and swing arm.
  const fat=id==="cruiser"||id==="naked"?1.25:1;
  for(const x of [-.085,.085]){s.tube([x,w,f],[x*.9,barY-.06,barZ],.026*fat,.03*fat,id==="enduro"||id==="sportbike"?part.black:part.chrome,6);s.tube([x,w,r],[x*.8,w+.16,-.12],.03,.035,part.black,6)}
  if(step){
    s.box(0,.34,0,.34,.10,.62,part.paint);s.box(0,.42,.34,.40,.52,.10,part.paint,.1,.03);s.ball(0,.62,-.40,.19,.24,.42,part.paint,n);s.ball(0,.94,.36,.16,.14,.14,part.paint,n);s.box(0,seat-.02,-.36,.26,.09,.62,part.black,.15);
    guard(f,.35,2.5,.075,part.paint,.05);
    if(id==="courier"){s.box(0,seat+.10,-.74,.44,.44,.42,part.paint,.03);s.box(0,seat+.54,-.74,.45,.03,.43,part.black);s.both(.222,seat+.22,-.74,.006,.18,.28,part.white)}
  }else if(id==="cruiser"){
    // Long and low: a V engine in chrome, a drop-shaped tank, full fenders and two long pipes.
    s.ball(0,.34,.02,.15,.15,.24,part.black,n);for(const lean of [.16,-.14]){s.tube([0,.36,.02],[0,.66,.04+lean],.085,.075,part.chrome,10);s.box(0,.64,.04+lean,.19,.05,.16,part.black)}s.ball(.13,.40,.04,.05,.10,.11,part.chrome,n);
    s.ball(0,tank,.16,.15,.12,.30,part.paint,n);s.ball(0,tank+.10,.14,.045,.03,.08,part.chrome,8);s.box(0,seat-.07,-.34,.30,.10,.42,part.black,.25);s.box(0,seat+.02,-.66,.22,.07,.26,part.black,.25);
    guard(r,.75,3.05,.115,part.paint,.06);guard(f,.55,2.95,.10,part.paint,.05);
    for(const y of [.25,.36])s.tube([.17,y+.05,.14],[.19,y,r-.20],.036,.044,part.chrome,8);
    s.both(.23,.56,-.66,.13,.28,.40,part.black,.08);s.tube([-.10,seat+.04,-.78],[0,seat+.46,-.86],.011,.011,part.chrome,5);s.tube([.10,seat+.04,-.78],[0,seat+.46,-.86],.011,.011,part.chrome,5);
  }else if(id==="caferacer"){
    // A long flat tank, one hump behind a thin saddle, an air cooled twin and a megaphone.
    s.ball(0,.40,.03,.15,.16,.22,part.chrome,n);for(let i=0;i<4;i++)s.box(0,.50+i*.045,.07,.26,.022,.22,part.chrome);s.tube([-.03,.44,.02],[-.05,.68,.06],.06,.06,part.black,8);
    s.ball(0,tank,.12,.135,.115,.31,part.paint,n);s.both(.118,tank-.05,.02,.02,.09,.20,part.chrome);s.box(0,seat-.045,-.36,.22,.06,.48,part.black,.15);s.ball(0,seat+.03,-.62,.11,.09,.17,part.paint,n);
    s.tube([.14,.40,.12],[.17,.33,-.28],.026,.028,part.chrome,8);s.tube([.17,.33,-.28],[.19,.40,r-.12],.030,.058,part.chrome,8);
    guard(f,.75,2.5,.065,part.chrome);guard(r,1.0,2.6,.065,part.chrome);s.both(.14,seat-.24,-.20,.03,.16,.20,part.paint,.1);
  }else if(id==="enduro"){
    // All legs: a beak of a fender high over the wheel, slim shrouds, a tail that kicks up.
    s.ball(0,.52,.04,.13,.20,.20,part.black,n);s.box(0,.30,.06,.24,.04,.34,part.chrome);s.box(0,seat-.06,-.26,.17,.07,.72,part.black,.2);s.ball(0,tank-.05,.18,.11,.12,.18,part.paint,n);
    s.quad([.16,.66,.36],[.10,.60,.02],[.07,1.00,.02],[.13,1.02,.34],part.paint);s.quad([.13,1.02,.34],[.07,1.00,.02],[.10,.60,.02],[.16,.66,.36],part.black);s.quad([-.13,1.02,.34],[-.07,1.00,.02],[-.10,.60,.02],[-.16,.66,.36],part.paint);s.quad([-.16,.66,.36],[-.10,.60,.02],[-.07,1.00,.02],[-.13,1.02,.34],part.black);
    s.box(0,w*2+.14,f+.06,.15,.025,.62,part.paint,.35,.02);s.box(0,seat+.02,-.66,.15,.03,.46,part.paint,.3,-.05);s.box(0,1.00,.50,.20,.24,.05,part.white,.25,-.05);
    s.tube([.13,.60,.02],[.15,.84,r+.02],.024,.056,part.chrome,8);s.both(wide-.03,barY-.03,barZ+.04,.14,.10,.03,part.paint,.1);
  }else{
    s.ball(0,.46,.02,.17,.22,.30,part.black,n);s.ball(0,tank,.12,.16,.13,.27,part.paint,n);s.box(0,seat-.04,-.38,.24,.08,.46,part.black,.2);s.ball(0,seat+.03,-.66,.10,.07,.24,part.paint,n);
    if(id==="naked"){
      // Nothing hides the trellis frame and the engine.
      for(const x of [-.14,.14]){s.tube([x*.7,.86,.34],[x,.50,-.14],.020,.020,part.paint,6);s.tube([x*.8,.70,.34],[x,.74,-.16],.016,.016,part.paint,6);s.tube([x*.7,.86,.34],[x,.74,-.16],.016,.016,part.paint,6)}
      s.box(0,.26,.08,.28,.14,.44,part.paint,-.10,.03);s.both(.17,.80,.22,.05,.13,.22,part.black,.1);s.box(0,1.00,.47,.19,.13,.06,part.glass,.3,-.05);s.tube([.13,.34,.02],[.18,.42,-.34],.05,.075,part.black,8);
    }else s.tube([.15,.36,-.05],[.17,.50,r-.08],.045,.062,part.chrome,8);
    if(id==="sportbike"){s.ball(0,.80,.50,.20,.19,.30,part.paint,n);s.ball(0,.52,.30,.20,.22,.32,part.paint,n);s.box(0,.93,.52,.22,.16,.05,part.glass,.3,-.12)}
    if(id==="tourer"){s.ball(0,.98,.46,.15,.15,.17,part.paint,n);s.box(0,1.08,.50,.30,.32,.03,part.glass,.2,-.10);s.both(.33,.62,-.62,.22,.34,.42,part.black,.05);s.box(0,seat+.10,-.80,.38,.30,.34,part.black,.08);s.both(.20,.60,.30,.03,.03,.50,part.chrome)}
    guard(f,.55,2.35,k.tyre*.5,part.paint);
  }
  // Bars, mirrors, lamps and plate.
  s.tube([-wide-.05,barY,barZ-.02],[wide+.05,barY,barZ-.02],.018,.018,id==="cruiser"||id==="caferacer"?part.chrome:part.black,6);
  const nose=id==="sportbike"?.34:id==="enduro"?.20:.15,round=id==="cruiser"||id==="caferacer"||step;
  if(round)s.ball(0,barY-.13,barZ+nose-.05,.105,.105,.075,part.chrome,n);
  s.ball(0,barY-(id==="enduro"?.06:.13),barZ+nose,.085,round?.085:.06,.06,part.lamp,n);
  s.box(0,seat-.04,r-.16,.13,.06,.05,part.tail);s.box(0,seat-.26,r-.22,.17,.13,.02,part.plate);
  if(id!=="enduro"){if(id==="caferacer")s.both(wide+.05,barY-.03,barZ-.04,.03,.09,.08,part.black);else s.both(wide+.03,barY+.10,barZ-.02,.12,.08,.03,part.black)}
  // Rider: jacket, trousers, gloves, boots and a helmet.
  const jacket=q.jacket??part.black,legs=q.legs??part.skin;
  s.tube([hip[0],hip[1]-.03,hip[2]],[neck[0],neck[1]-.05,neck[2]],.155,.185,jacket,n);s.ball(neck[0],neck[1]-.08,neck[2]-.02,.225,.12,.15,jacket,n);
  const head=neck[2]+(id==="sportbike"?.09:.05);
  s.ball(0,neck[1]+.17,head,.135,.155,.165,(u,a)=>a>.45&&abs(u)<.42?part.glass:q.helmet==="open"?part.black:part.paint,n+2);
  if(q.helmet==="peak")s.box(0,neck[1]+.27,head+.15,.20,.02,.16,part.black,.2);
  for(const x of [-1,1]){
    const elbow:P3=[x*(wide+.02),(neck[1]+barY)/2-.04,(neck[2]+barZ)/2-.02],hand:P3=[x*wide,barY+.02,barZ-.03],knee:P3=[x*.21,seat+q.knee[0],hip[2]+q.knee[1]],foot:P3=[x*.19,q.foot[0],hip[2]+q.foot[1]];
    s.tube([x*.19,neck[1]-.06,neck[2]],elbow,.066,.052,jacket,n-3);s.tube(elbow,hand,.052,.040,jacket,n-3);s.ball(...hand,.045,.04,.06,part.rubber,6);
    s.tube([x*.10,hip[1]-.03,hip[2]],knee,.092,.072,legs,n-3);s.tube(knee,foot,.070,.050,legs,n-3);s.box(foot[0],foot[1]-.08,foot[2]+.05,.10,.10,.27,part.rubber,.1);
  }
}
/** One vehicle, middle at the origin and wheels on y = 0, without its wheels. */
export function fleetGeometry(kind:FleetKind,fine:boolean){
  const s=new Shape(),look=looks[kind.id];
  if(look){body(s,kind,look.lines,fine);look.detail(s,kind)}
  else if(heavies[kind.id])heavies[kind.id](s,kind,fine);
  else bike(s,kind,fine);
  // Far away the wheels no longer need to turn.
  if(!fine)for(const z of kind.axles)for(const x of kind.track?[-kind.track,kind.track]:[0])s.tube([x-kind.tyre/2,kind.wheel,z],[x+kind.tyre/2,kind.wheel,z],kind.wheel,kind.wheel,part.rubber,8);
  return s.geometry();
}
/** A wheel of radius 1 and width 1 about the x axis, five double spokes. */
export function wheelGeometry(fine:boolean){
  const s=new Shape(),n=fine?22:12,ring=(r:number,x:number,j:number):P3=>[x,cos(2*PI*j/n)*r,sin(2*PI*j/n)*r];
  const steps:[number,number,number,number,Part][]=[[1,-.40,1,.40,part.rubber],[1,.40,.93,.5,part.rubber],[.93,.5,.70,.46,part.rubber],[.70,.46,.66,.30,part.chrome],[1,-.40,.93,-.5,part.rubber],[.93,-.5,.70,-.46,part.rubber],[.70,-.46,.66,-.30,part.chrome]];
  for(let j=0;j<n;j++){
    for(const [ra,xa,rb,xb,k] of steps){const a=ring(ra,xa,j),b=ring(ra,xa,j+1),c=ring(rb,xb,j+1),d=ring(rb,xb,j);xa<0&&xb<0||xb<xa&&xa>0?s.quad(d,c,b,a,k):s.quad(a,b,c,d,k)}
    for(const x of [.16,-.16]){const a=ring(.67,x,j),b=ring(.67,x,j+1);s.tri([x,0,0],x>0?a:b,x>0?b:a,undefined,part.black)}
  }
  if(fine)for(let i=0;i<5;i++)for(const x of [.27,-.27])for(const o of [-.10,.10]){const a=2*PI*i/5+o;s.tube([x,cos(a-o*.6)*.10,sin(a-o*.6)*.10],[x*1.25,cos(a)*.68,sin(a)*.68],.062,.05,part.chrome,4)}
  s.tube([-.36,0,0],[.36,0,0],.15,.15,part.chrome,10);return s.geometry();
}
/** Where a vehicle's lamps are, read from the model itself: [x, y, z, size]. */
export function fleetLamps(g:T.BufferGeometry){
  const p=g.attributes.position,k=g.attributes.kind,found=(want:number,ahead:number)=>[-1,1].flatMap(side=>{
    let x=0,y=0,z=0,n=0;const box=new T.Box3(),q=new T.Vector3();
    for(let i=0;i<p.count;i++)if(k.getX(i)===want&&p.getZ(i)*ahead>0&&p.getX(i)*side>=-.001&&p.getY(i)<1.35){q.fromBufferAttribute(p,i);x+=q.x;y+=q.y;z+=q.z;n++;box.expandByPoint(q)}
    if(!n)return [];
    // A lamp shines from its foremost face, not from inside the wing.
    return [[x/n,y/n,ahead>0?box.max.z:box.min.z,Math.min(.5,Math.max(.12,box.max.x-box.min.x))]];
  });
  const front=found(part.lamp,1),rear=found(part.tail,-1);
  // A motorbike's single lamp is found once from each side.
  const single=(list:number[][])=>list.length===2&&Math.abs(list[0][0]-list[1][0])<.2?[[0,(list[0][1]+list[1][1])/2,list[0][2],list[0][3]]]:list;
  return {front:single(front),rear:single(rear)};
}
/** The writing on the plate of the red supercar: black on white, with the blue band at its left end. */
let plateText:T.Texture|undefined;
function plateMap(){
  if(plateText||typeof document==="undefined")return plateText??null;
  const c=document.createElement("canvas");c.width=512;c.height=112;const x=c.getContext("2d")!;x.fillStyle="#f4f4ef";x.fillRect(0,0,512,112);x.fillStyle="#123a9c";x.fillRect(0,0,46,112);x.fillStyle="#fff";x.textAlign="center";x.font="700 30px Arial,sans-serif";x.fillText("D",23,96);
  x.fillStyle="#f6c90e";for(let i=0;i<12;i++){x.beginPath();x.arc(23+Math.cos(i*PI/6)*14,34+Math.sin(i*PI/6)*14,2.3,0,7);x.fill()}
  x.fillStyle="#101010";x.font="700 88px 'DIN Alternate','Bahnschrift','Arial Narrow',Arial,sans-serif";x.textBaseline="middle";x.fillText(named.text,280,60,430);x.strokeStyle="#101010";x.lineWidth=5;x.strokeRect(3,3,506,106);
  plateText=new T.CanvasTexture(c);plateText.colorSpace=T.SRGBColorSpace;plateText.anisotropy=8;return plateText;
}
/** Paint, glass, rubber, chrome and lamps in one shader. */
export function fleetMaterial(night:{value:number},brake=true){
  // The lacquer is worked out here. The library's clear-coat material, changed per part and
  // drawn in instances, crashed the graphics process on Intel chips, and it costs more.
  const material=new T.MeshStandardMaterial({roughness:.3,metalness:.2,envMapIntensity:1.15,side:T.DoubleSide});
  material.customProgramCacheKey=()=>"fleet"+brake;
  material.onBeforeCompile=s=>{
    s.uniforms.fleetNight=night;s.uniforms.fleetPlate={value:plateMap()};
    s.vertexShader=s.vertexShader.replace("#include <common>","#include <common>\nattribute float kind;attribute float slowing;attribute vec3 bent;varying float vKind,vSlow;varying vec3 vBody;").replace("#include <begin_vertex>",`#include <begin_vertex>
      vKind=kind;vSlow=slowing;vBody=position;
      if(bent.z>.01){
        // Bodywork gives way where the blow landed: pushed in, and creased at the edge of the dent.
        vec2 from=position.xz-bent.xy;float near=1.-smoothstep(.2,1.75,length(from)),crease=sin(position.x*9.+position.y*13.+position.z*7.);
        vec2 inward=-normalize(bent.xy+vec2(1e-4));transformed.xz+=inward*near*bent.z*(.85+.22*crease);transformed.y-=near*bent.z*.22*smoothstep(.5,1.3,position.y);
      }`);
    s.fragmentShader=s.fragmentShader.replace("#include <common>","#include <common>\nuniform float fleetNight;uniform sampler2D fleetPlate;varying float vKind,vSlow;varying vec3 vBody;")
      .replace("#include <color_fragment>",`#include <color_fragment>
        float k=floor(vKind+.5);bool painted=k<.5;vec3 coat=diffuseColor.rgb*.80;
        if(k==1.)coat=vec3(.014,.020,.024)+vec3(.030,.030,.028)*smoothstep(.55,.05,abs(vBody.x))*smoothstep(.7,1.15,vBody.y);else if(k==2.)coat=vec3(.016,.017,.018);else if(k==3.)coat=vec3(.46,.47,.48);
        else if(k==4.)coat=vec3(.72,.75,.78);else if(k==5.)coat=vec3(.30,.008,.008);else if(k==6.)coat=vec3(.012);else if(k==7.)coat=vec3(.60,.61,.60);
        else if(k==9.)coat=vec3(.035,.045,.07);else if(k==10.)coat=vec3(.62,.62,.55);else if(k==11.)coat=vec3(.75,.62,.28);
        else if(k==12.){bool front_=vBody.z>0.;coat=texture2D(fleetPlate,clamp(vec2(.5+(front_?vBody.x:-vBody.x)/${named.wide.toFixed(3)},(vBody.y-(front_?${named.front.toFixed(3)}:${named.rear.toFixed(3)}))/${named.high.toFixed(3)}),0.,1.)).rgb*.72;}
        // Road dirt climbs the lower panels.
        if(painted){
          coat=mix(coat*.72+vec3(.020,.018,.015),coat,smoothstep(.20,.62,vBody.y));
          // Shut lines, handles and a sill crease, a few millimetres wide, drawn only where they can be seen.
          float fine_=1.-smoothstep(.004,.016,max(length(dFdx(vBody)),length(dFdy(vBody))));
          float crease=smoothstep(.030,.0,abs(vBody.y-.60))*.10;coat*=1.-crease*fine_;
        }
        diffuseColor.rgb=coat;`)
      .replace("#include <roughnessmap_fragment>","float roughnessFactor=painted?.34:k==1.?.05:k==3.?.16:k==4.?.08:k==5.?.10:k==6.?.86:k==9.?.85:.55;")
      .replace("#include <metalnessmap_fragment>","float metalnessFactor=painted?.46*(1.-smoothstep(.45,.8,min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b)))):k==1.?.0:k==3.?.94:k==4.?.55:.03;")
      // Lacquer on paint, lamps and glass only. Rubber, cloth and plastic stay dull.
      .replace("#include <opaque_fragment>",`{
          float coat_=painted||k==1.||k==4.||k==5.?1.:k==2.?.25:0.;
          if(coat_>0.){
            vec3 eye_=normalize(vViewPosition);float facing_=clamp(dot(normal,eye_),0.,1.),shine_=coat_*(.045+.955*pow(1.-facing_,5.));
            outgoingLight*=1.-shine_;
            #ifdef USE_ENVMAP
              outgoingLight+=getIBLRadiance(eye_,normal,.04)*shine_;
            #endif
            #if NUM_DIR_LIGHTS>0
              float spark_=max(0.,dot(normal,normalize(eye_+directionalLights[0].direction)));outgoingLight+=directionalLights[0].color*shine_*(pow(spark_,900.)*26.+pow(spark_,70.)*.35);
            #endif
          }
        }
        #include <opaque_fragment>`)
      .replace("#include <lights_physical_fragment>",`#include <lights_physical_fragment>
        {float graze_=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.2);if(painted)material.diffuseColor*=1.-.30*graze_;}`)
      .replace("#include <emissivemap_fragment>",`#include <emissivemap_fragment>
        // Lamps have depth: projectors and light strips behind a clear cover.
        if(k==4.){vec2 cell_=fract(vBody.xy*vec2(9.,13.))-.5;float core_=exp(-dot(cell_,cell_)*16.),strip_=smoothstep(.10,.0,abs(fract(vBody.y*7.)-.72));diffuseColor.rgb*=.35+.65*core_;totalEmissiveRadiance+=vec3(1.,.97,.90)*((.10+.55*strip_)+fleetNight*(.5+2.6*core_));}
        else if(k==5.){float rows_=smoothstep(.34,.10,abs(fract(vBody.y*16.)-.5));totalEmissiveRadiance+=vec3(1.,.018,.010)*(.05+.10*rows_+fleetNight*(.45+1.1*rows_)+vSlow*(1.2+3.2*rows_));}
        else if(k==11.)totalEmissiveRadiance+=vec3(1.,.72,.25)*(.10+fleetNight*1.8);`);
  };
  return material;
}
