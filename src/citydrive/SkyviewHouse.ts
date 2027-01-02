import * as T from "three";
import {court,fountain,garageDoors,doorHigh,garage,gate,homeDoors,homeHill,homeSlots,living,lounge,paths,pavilion,pool,terrace,yard,type Area} from "./HomeHill";

type Shader={uniforms:Record<string,{value:unknown}>;vertexShader:string;fragmentShader:string};
type P3=[number,number,number];
const {abs,atan2,cos,hypot,max,min,PI,sin}=Math,{x:X,z:Z,top:Y}=homeHill;
/** What a surface is made of. The shader draws its pattern, so nothing has to be downloaded. */
const of={paint:0,render:1,stone:2,wood:3,metal:4,deck:5,paver:6,cloth:7,oak:8,court:9,light:10,room:11,brick:12,leaf:13,lawn:14} as const;
type Kind=typeof of[keyof typeof of];

/** Solids with every side closed, in metres from the middle of the hill: east, up, south. */
class Build{
  p:number[]=[];n:number[]=[];c:number[]=[];k:number[]=[];private tone=new T.Color();private known=new Map<string,P3>();
  private rgb(color:string){let v=this.known.get(color);if(!v){this.tone.set(color);this.known.set(color,v=[this.tone.r,this.tone.g,this.tone.b])}return v}
  quad(a:P3,b:P3,c:P3,d:P3,color:string,kind:Kind,smooth?:[P3,P3,P3,P3]){
    const u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[c[0]-a[0],c[1]-a[1],c[2]-a[2]],w=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=hypot(w[0],w[1],w[2])||1,flat:P3=[w[0]/l,w[1]/l,w[2]/l],q=[a,b,c,d],t=this.rgb(color);
    for(const i of [0,1,2,0,2,3]){this.p.push(X+q[i][0],Y+q[i][1],Z+q[i][2]);this.n.push(...(smooth?smooth[i]:flat));this.c.push(...t);this.k.push(kind)}
  }
  /** Middle of the foot at u,h,v. Width, height and depth follow. */
  box(u:number,h:number,v:number,w:number,t:number,d:number,color:string,kind:Kind=of.paint,yaw=0){
    const c=cos(yaw),s=sin(yaw),p=(i:number,j:number,k:number):P3=>{const a=i*w/2,b=k*d/2;return [u+a*c+b*s,h+j*t,v-a*s+b*c]};
    const a=p(-1,0,1),b=p(1,0,1),e=p(1,0,-1),f=p(-1,0,-1),i=p(-1,1,1),j=p(1,1,1),k=p(1,1,-1),l=p(-1,1,-1);
    this.quad(a,b,j,i,color,kind);this.quad(e,f,l,k,color,kind);this.quad(b,e,k,j,color,kind);this.quad(f,a,i,l,color,kind);this.quad(i,j,k,l,color,kind);this.quad(f,e,b,a,color,kind);
  }
  /** From u0 to u1, v0 to v1 and h0 to h1. */
  span(u0:number,u1:number,v0:number,v1:number,h0:number,h1:number,color:string,kind:Kind=of.paint){this.box((u0+u1)/2,h0,(v0+v1)/2,u1-u0,h1-h0,v1-v0,color,kind)}
  /** A round body between two heights. */
  drum(u:number,h:number,v:number,r:number,t:number,color:string,kind:Kind=of.paint,r1=r,n=20,lid=true){
    for(let i=0;i<n;i++){const a=i/n*2*PI,b=(i+1)/n*2*PI,at=(q:number,m:number,y:number):P3=>[u+cos(q)*m,y,v+sin(q)*m],na:P3=[cos(a),0,sin(a)],nb:P3=[cos(b),0,sin(b)];this.quad(at(b,r,h),at(a,r,h),at(a,r1,h+t),at(b,r1,h+t),color,kind,[nb,na,na,nb]);if(lid)this.quad([u,h+t,v],at(b,r1,h+t),at(a,r1,h+t),at(a,r1,h+t),color,kind)}
  }
  /** A bar of four sides between two points. */
  bar(a:P3,b:P3,w:number,color:string,kind:Kind=of.metal){
    const d=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],l=hypot(d[0],d[1],d[2])||1,f=[d[0]/l,d[1]/l,d[2]/l],s:P3=abs(f[1])>.9?[1,0,0]:[0,1,0],x=[f[1]*s[2]-f[2]*s[1],f[2]*s[0]-f[0]*s[2],f[0]*s[1]-f[1]*s[0]],m=hypot(x[0],x[1],x[2])||1,e=x.map(q=>q/m*w/2),g=[f[1]*e[2]-f[2]*e[1],f[2]*e[0]-f[0]*e[2],f[0]*e[1]-f[1]*e[0]];
    const p=(o:P3,i:number,j:number):P3=>[o[0]+e[0]*i+g[0]*j,o[1]+e[1]*i+g[1]*j,o[2]+e[2]*i+g[2]*j];for(const [i,j,q,r] of [[-1,-1,1,-1],[1,-1,1,1],[1,1,-1,1],[-1,1,-1,-1]] as const)this.quad(p(a,i,j),p(a,q,r),p(b,q,r),p(b,i,j),color,kind);
  }
  geometry(){const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(this.p,3));g.setAttribute("normal",new T.Float32BufferAttribute(this.n,3));g.setAttribute("color",new T.Float32BufferAttribute(this.c,3));g.setAttribute("stuff",new T.Float32BufferAttribute(this.k,1));g.computeBoundingSphere();return g}
}
const rel=(a:Area)=>({u0:a.x-a.halfX-X,u1:a.x+a.halfX-X,v0:a.z-a.halfZ-Z,v1:a.z+a.halfZ-Z});

/** Lamps that wash up the walls, and some that shine down. East, up, south, and which way: 1 up, -1 down. */
const lamps:[number,number,number,number][]=[
  ...[-26.4,-22.2,-18,-13.8,-10].map(u=>[u,.05,43.55,1] as [number,number,number,number]),...[.25,5.38,10.62,15.75].map(u=>[u,.05,43.55,1] as [number,number,number,number]),
  ...[-18.2,-14.6,-11,-7.4,-3.8].map(u=>[u,3.84,45.5,1] as [number,number,number,number]),[16.5,.05,47.5,1],[16.5,.05,52.5,1],[-28.5,.05,46,1],[-6.8,3.35,43.2,-1],[-23,3.3,60.2,-1],[-15,3.3,60.2,-1],[-7,3.3,60.2,-1],[1,3.3,60.2,-1],
];
/** One material for everything solid around the house. */
function houseMaterial(night:{value:number},lawn:T.Texture,keep:<V extends {dispose():void}>(v:V)=>V){
  const m=keep(new T.MeshStandardMaterial({vertexColors:true,roughness:.8,metalness:0,side:T.FrontSide}));m.name="Skyview house";
  const glows={value:lamps.map(([u,h,v,w])=>new T.Vector4(X+u,Y+h,Z+v,w))};
  m.onBeforeCompile=(s:Shader)=>{
    s.uniforms.houseNight=night;s.uniforms.houseLamps=glows;s.uniforms.houseLawn={value:lawn};
    s.vertexShader=s.vertexShader.replace("#include <common>","#include <common>\nattribute float stuff;varying float vStuff;varying vec3 vAt,vWay;").replace("#include <begin_vertex>",`#include <begin_vertex>
      vStuff=stuff;
      #ifdef USE_INSTANCING
        vAt=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;vWay=mat3(modelMatrix)*mat3(instanceMatrix)*normal;
      #else
        vAt=(modelMatrix*vec4(position,1.)).xyz;vWay=mat3(modelMatrix)*normal;
      #endif`);
    s.fragmentShader=s.fragmentShader.replace("#include <common>",`#include <common>
      varying float vStuff;varying vec3 vAt,vWay;uniform float houseNight;uniform sampler2D houseLawn;uniform vec4 houseLamps[${lamps.length}];
      float hh(vec2 p){p=fract(p*vec2(127.1,311.7));p+=dot(p,p+37.3);return fract(p.x*p.y*17.);}
      float hn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y);}
      // A joint stays as dark as it should when it gets thinner than a pixel.
      float joint(float d,float w,float px){return (1.-smoothstep(w*.5,w*.5+px,d))*min(1.,w/max(px,.0005));}
      float hi_,rough_,metal_;`)
      .replace("#include <color_fragment>",`#include <color_fragment>
      vec3 way=normalize(vWay),aw=abs(way),at=vAt-vec3(${X.toFixed(1)},${Y.toFixed(1)},${Z.toFixed(1)});float k=floor(vStuff+.5);
      vec2 s=aw.y>.6?at.xz:aw.x>aw.z?vec2(at.z,at.y):vec2(at.x,at.y);float px=max(length(dFdx(s)),length(dFdy(s))),near_=1.-smoothstep(.004,.03,px);hi_=.5;rough_=.82;metal_=0.;vec3 col=diffuseColor.rgb;
      if(k==1.){float n=hn(s*.5)*.6+hn(s*2.1)*.4,g=hn(s*46.);col*=.95+.08*n;col*=1.+(g-.5)*.07*near_;hi_=g*near_;rough_=.9;}
      else if(k==2.){
        vec2 size=vec2(1.6,.48),q=s/size;q.x+=.5*mod(floor(q.y),2.);vec2 id=floor(q),f=abs(fract(q)-.5)*size;float tone=hh(id),line=max(joint(size.x*.5-f.x,.006,px),joint(size.y*.5-f.y,.006,px));
        float vein=hn(vec2(s.x*.9+id.x*7.3+tone*40.,s.y*17.+hn(s*vec2(1.1,3.))*3.)),pit=smoothstep(.70,.88,hn(vec2(s.x*7.+tone*9.,s.y*64.)))*near_;
        col*=(.86+.20*tone)*(.84+.30*vein);col=mix(col,col*vec3(1.05,.96,.84),smoothstep(.45,.8,hn(vec2(s.x*.7+tone*20.,s.y*5.))));col*=1.-.34*pit;col*=1.-.55*line;hi_=.6-.5*pit-.5*line;rough_=.58+.25*pit;}
      else if(k==3.){
        float w=.15,id=floor(s.x/w),f=abs(fract(s.x/w)-.5)*w,t=hh(vec2(id,3.)),g=hn(vec2(s.x*70.+id*9.,s.y*1.7+t*30.))*.55+hn(vec2(s.x*180.,s.y*5.+t*9.))*.45,knot=smoothstep(.86,.97,hn(vec2(s.x*9.+id*3.,s.y*1.1+t*50.)));
        col*=(.72+.36*t)*(.70+.58*mix(.5,g,near_*.8+.2));col*=1.-.4*knot;float gap=joint(w*.5-f,.012,px);col*=1.-.75*gap;hi_=.5+.4*(g-.5)-.7*gap;rough_=.55;}
      else if(k==4.){col*=.94+.10*hn(vec2(s.x*160.,s.y*2.));rough_=.34;metal_=.72;
        // Roofs are matt zinc sheets with standing seams, not mirrors.
        if(way.y>.8&&at.y>3.5){float seam=abs(fract(at.x/.55)-.5)*.55,t=hh(vec2(floor(at.x/.55),5.));col*=.88+.20*t;col*=.94+.12*hn(at.xz*.7);col*=1.-.45*joint(.275-seam,.030,px);hi_=.5-.4*joint(.275-seam,.05,px);rough_=.78;metal_=.18;}}
      else if(k==5.){
        float w=.145,id=floor(s.y/w),f=abs(fract(s.y/w)-.5)*w,t=hh(vec2(id,11.)),g=hn(vec2(s.x*1.6+t*31.,s.y*80.))*.6+hn(vec2(s.x*5.+t*7.,s.y*190.))*.4,end=abs(fract(s.x/3.2+t)-.5)*3.2;
        col*=(.74+.38*t)*(.72+.54*mix(.5,g,near_*.8+.2));float gap=max(joint(w*.5-f,.010,px),joint(1.6-end,.006,px));col*=1.-.72*gap;hi_=.5+.3*(g-.5)-.8*gap;rough_=.66;}
      else if(k==6.){
        vec2 size=vec2(1.2,.6),q=s/size;q.x+=.33*mod(floor(q.y),3.);vec2 id=floor(q),f=abs(fract(q)-.5)*size;float t=hh(id+5.),line=max(joint(size.x*.5-f.x,.010,px),joint(size.y*.5-f.y,.010,px)),fleck=hn(s*85.)*.5+hn(s*37.)*.5;
        col*=.88+.16*t;col*=1.+(fleck-.5)*.34*near_;col*=.94+.10*hn(s*.35);col*=1.-.58*line;hi_=.5+.25*(fleck-.5)*near_-.7*line;rough_=.74;}
      else if(k==7.){vec2 w=abs(fract(s*150.)-.5);float weave=mix(.5,w.x+w.y,near_);col*=.90+.18*weave;hi_=weave;rough_=.95;}
      else if(k==8.){float w=.19,id=floor(s.y/w),f=abs(fract(s.y/w)-.5)*w,t=hh(vec2(id,21.)),g=hn(vec2(s.x*2.+t*17.,s.y*90.));col*=(.82+.26*t)*(.84+.28*g);col*=1.-.5*joint(w*.5-f,.005,px);rough_=.32;}
      else if(k==9.){
        // A sports floor of two blues, with the lines of a real court.
        vec2 p=at.xz-vec2(${(court.x-X).toFixed(2)},${(court.z-Z).toFixed(2)});float ay=abs(p.y),half_=14.,wide=7.5,e=.05,L=0.;
        vec3 outer=vec3(.018,.045,.085),inner=vec3(.026,.085,.150),key=vec3(.30,.085,.026);col=abs(p.x)<wide&&ay<half_?inner:outer;if(abs(p.x)<2.45&&ay>half_-5.8&&ay<half_||length(p)<1.8)col=key;
        #define ln(d) L=max(L,joint(abs(d),e,px))
        if(abs(p.x)<wide+e&&ay<half_+e){ln(abs(p.x)-wide);ln(ay-half_);ln(p.y);ln(length(p)-1.8);if(ay>half_-5.8){ln(abs(p.x)-2.45);}if(abs(p.x)<2.45)ln(ay-(half_-5.8));vec2 c=vec2(p.x,ay-(half_-5.8));if(ay<half_-5.8)ln(length(c)-1.8);vec2 b=vec2(p.x,ay-(half_-1.575));if(ay<half_-2.99){ln(length(b)-6.75);}else ln(abs(p.x)-6.6);if(b.y<.0)ln(length(b)-1.25);}
        col=mix(col,vec3(.62),L);float g=hn(s*120.);col*=1.+(g-.5)*.16*near_;hi_=g*near_;rough_=.78;}
      else if(k==11.){col*=.96+.06*hn(s*1.3);rough_=.8;}
      else if(k==12.){vec2 size=vec2(.24,.075),q=s/size;q.x+=.5*mod(floor(q.y),2.);vec2 id=floor(q),f=abs(fract(q)-.5)*size;float line=max(joint(size.x*.5-f.x,.010,px),joint(size.y*.5-f.y,.010,px));col*=.72+.5*hh(id);col=mix(col,vec3(.55,.52,.47),line*.8);hi_=.6-.5*line;rough_=.88;}
      else if(k==13.){float a=hn(s*19.),b=hn(s*41.+7.);col*=.45+.9*a*.6+.5*b*.6;hi_=a;rough_=.9;}
      else if(k==14.){
        // A mown lawn in two directions, with the real picture of grass close by.
        float turn=step(.5,fract((at.x*.94+at.z*.34)/4.4));vec3 g=texture2D(houseLawn,s*.42).rgb*.55+texture2D(houseLawn,s.yx*.13+.3).rgb*.45;float lush=hn(s*.11)*.6+hn(s*.43)*.4;
        float blade=clamp(dot(g,vec3(.33))*3.2,0.,1.);col=mix(vec3(.026,.082,.013),vec3(.105,.245,.038),blade)*(.80+.34*turn)*(.78+.44*lush);hi_=dot(g,vec3(.33))*near_;rough_=.96;}
      diffuseColor.rgb=col;`)
      .replace("#include <roughnessmap_fragment>","float roughnessFactor=rough_;").replace("#include <metalnessmap_fragment>","float metalnessFactor=metal_;")
      .replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>
      {vec3 e1=dFdx(-vViewPosition),e2=dFdy(-vViewPosition);float d1=dFdx(hi_),d2=dFdy(hi_),d=dot(cross(normal,e1),e2)*1.;vec3 r1=cross(e2,normal),r2=cross(normal,e1);float det=dot(e1,r1);if(abs(det)>1e-9)normal=normalize(normal-clamp(sign(det)*(d1*r1+d2*r2)*.006/max(abs(det),1e-7),-.55,.55));}`)
      .replace("#include <emissivemap_fragment>",`#include <emissivemap_fragment>
      if(k==10.)totalEmissiveRadiance+=diffuseColor.rgb*mix(.35,2.4,houseNight);
      else{
        // Rooms are lit from within: faintly by day, warmly in the evening.
        bool low=at.y>.12&&at.y<3.46&&at.x>-27.7&&at.x<15.7&&at.z>44.3&&at.z<55.9,up_=at.y>3.82&&at.y<6.92&&at.x>-24.8&&at.x<2.8&&at.z>46.3&&at.z<61.;
        if(low||up_)totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.80,.56)*(.10+.62*houseNight);
        if(houseNight>.02){float g=0.;for(int i=0;i<${lamps.length};i++){vec3 d=at+vec3(${X.toFixed(1)},${Y.toFixed(1)},${Z.toFixed(1)})-houseLamps[i].xyz;float h=d.y*houseLamps[i].w;if(h<-.06||h>7.5)continue;float r=length(d.xz),w=.20+.27*h;g+=exp(-r*r/(w*w))*exp(-h*.30)*smoothstep(-.06,.30,h);}
          totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.74,.45)*g*houseNight*2.1;
          // The yard and the deck catch a little of all that light.
          if(aw.y>.6&&at.y<.4)totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.76,.50)*houseNight*.34*exp(-max(0.,abs(at.z-50.)-8.)*.09)*(1.-smoothstep(22.,44.,abs(at.x+5.)));}
      }`);
  };
  return m;
}

/** Everything that stands still. */
function solids(){
  const b=new Build(),clear=new Build(),white="#cfcbc1",stone="#a3967f",dark="#2b2e31",walnut="#7a4f2f",warm="#ffd9a0",l=rel(living),g=rel(garage),t=rel(terrace),y=rel(yard),q=rel(pool),c=rel(court);
  {const ring=(a:number,r:number):P3=>[cos(a)*r,.03,sin(a)*r/(sin(a)>0?1.13:1)],radii=[0,14,28,42,56,70,82.5],n=48;for(let k=0;k<radii.length-1;k++)for(let i=0;i<n;i++){const a=i/n*2*PI,d=(i+1)/n*2*PI;b.quad(ring(a,radii[k]),ring(d,radii[k]),ring(d,radii[k+1]),ring(a,radii[k+1]),"#ffffff",of.lawn)}}
  // ---- Yard, paths, court ----
  b.span(y.u0,y.u1,y.v0,y.v1,-.5,.065,"#6f6c66",of.paver);b.span(y.u0-.12,y.u0,y.v0,y.v1,-.5,.10,"#4f4c47",of.stone);b.span(y.u0,y.u1,y.v0-.12,y.v0,-.5,.10,"#4f4c47",of.stone);
  for(const s of homeSlots){const u=s.x-X,v=s.z-Z;for(const e of [-1,1])b.box(u+e*2.55,.066,v,.10,.006,5.6,"#34322f",of.paver);b.box(u,.036,v-3.1,.18,.95,.18,dark,of.metal);b.box(u,.95,v-3.04,.14,.05,.10,"#8fe6c0",of.light)}
  for(const p of paths){const du=p.to[0]-p.from[0],dv=p.to[1]-p.from[1],len=hypot(du,dv);b.box((p.from[0]+p.to[0])/2-X,-.3,(p.from[1]+p.to[1])/2-Z,p.half*2,.36,len,"#7b7364",of.paver,atan2(du,dv));
    for(let d=3;d<len-1;d+=7.5)for(const e of [-1,1]){const u=p.from[0]-X+du*d/len+dv/len*e*(p.half+.28),v=p.from[1]-Z+dv*d/len-du/len*e*(p.half+.28);b.drum(u,0,v,.055,.62,dark,of.metal,.055,8);b.drum(u,.50,v,.058,.10,warm,of.light,.058,8)}}
  b.span(c.u0,c.u1,c.v0,c.v1,-.5,.07,"#1d3c56",of.court);
  for(const e of [-1,1]){const v=(c.v0+c.v1)/2+e*14.6,u=(c.u0+c.u1)/2;b.box(u,0,v+e*.35,.20,3.3,.20,dark,of.metal);b.bar([u,3.2,v+e*.35],[u,3.35,v-e*1.25],.14,dark);b.box(u,2.90,v-e*1.40,1.8,1.05,.04,"#eef2f4",of.paint);for(const [w,h,o] of [[1.8,.05,2.9],[1.8,.05,3.9],[.59,.04,3.05],[.59,.04,3.47]])b.box(u,o,v-e*1.43,w,h,.045,"#c9371f");for(const s of [-1,1]){b.box(u+s*.88,2.9,v-e*1.43,.05,1.05,.045,"#c9371f");b.box(u+s*.28,3.05,v-e*1.43,.04,.45,.045,"#c9371f")}
    const rv=v-e*1.80;for(let i=0;i<18;i++){const a=i/18*2*PI,d=(i+1)/18*2*PI;b.bar([u+cos(a)*.225,3.05,rv+sin(a)*.225],[u+cos(d)*.225,3.05,rv+sin(d)*.225],.022,"#e4571c");if(i%2===0){b.bar([u+cos(a)*.225,3.04,rv+sin(a)*.225],[u+cos(d)*.15,2.66,rv+sin(d)*.15],.010,"#f4f4f0",of.paint);b.bar([u+cos(d)*.225,3.04,rv+sin(d)*.225],[u+cos(a)*.15,2.66,rv+sin(a)*.15],.010,"#f4f4f0",of.paint)}}}
  for(const u of [c.u0-.5,c.u1+.5])for(const v of [c.v0+4,c.v1-4]){b.box(u,0,v,.14,6,.14,dark,of.metal);b.box(u+(u<-48?.5:-.5),5.95,v,1,.10,.5,dark,of.metal);b.box(u+(u<-48?.5:-.5),5.92,v,.9,.03,.4,"#eaf4ff",of.light)}
  b.drum(-43,.04,-12,.12,.24,"#d4641f",of.cloth,.12,14);
  // ---- Ground floor ----
  b.span(l.u0-.3,-.02,l.v0-.28,l.v1+.05,-.6,.15,"#a59d8d",of.stone);b.span(-.02,g.u1+.3,44.45,l.v1+.05,-.6,.03,"#a59d8d",of.stone);b.span(l.u0+.4,l.u1,l.v0+.35,l.v1,.15,.17,"#b08c60",of.oak);
  const wall=(u0:number,u1:number,v0:number,v1:number,h0:number,h1:number,k:Kind=of.stone,color=stone)=>b.span(u0,u1,v0,v1,h0,h1,color,k);
  wall(-28,-9.2,44,44.35,.15,3.45);wall(-4.4,0,44,44.35,.15,3.45);wall(-28,-27.65,44.35,50.2,.15,3.45);wall(-9.2,-4.4,44,44.35,3.05,3.45);
  // A deep entrance: a tall walnut door between two lights of glass, under a thin canopy.
  b.span(-7.7,-6.1,44.1,44.2,.15,3.05,walnut,of.wood);b.box(-6.35,.95,44.05,.05,1.2,.05,"#d9dcdd",of.metal);clear.span(-9.2,-7.72,44.12,44.16,.15,3.05,"#a9c4d0");clear.span(-6.08,-4.4,44.12,44.16,.15,3.05,"#a9c4d0");b.span(-10,-3.6,42.2,44.1,3.05,3.17,dark,of.metal);b.span(-9.6,-4,42.5,44,3.03,3.05,warm,of.light);b.span(-9.6,-4,42.4,44,.035,.15,"#c7c0b2",of.stone);
  for(let i=0;i<4;i++)b.span(-25.2+i*4,-24.8+i*4,43.96,44.02,.6,3.0,"#20262b",of.metal);
  for(let i=0;i<=8;i++)b.box(-27.6+i*3.42,.15,55.82,.07,3.30,.12,dark,of.metal);b.span(-27.7,-.2,55.76,55.88,3.36,3.45,dark,of.metal);clear.span(-27.6,-.25,55.80,55.84,.17,3.38,"#a9c4d0");clear.span(-27.84,-27.80,50.2,55.8,.17,3.38,"#a9c4d0");for(const v of [50.25,53,55.7])b.box(-27.82,.15,v,.12,3.3,.07,dark,of.metal);
  // Living: fireplace, sofas, dining table, kitchen with an island, a picture and a stair to the upper floor.
  b.span(-27.6,-.1,44.36,44.40,.17,3.44,"#e6ddcd",of.room);b.span(-.12,-.02,44.4,55.7,.17,3.44,"#e9e2d5",of.room);b.span(-27.6,-.1,44.4,55.7,3.40,3.44,"#f1ece2",of.room);for(let i=0;i<6;i++)b.span(-25.6+i*4.4,-22.4+i*4.4,49.9,50.1,3.37,3.40,warm,of.light);
  b.span(-22.5,-18.5,44.4,45.1,.17,3.4,"#3a3835",of.stone);b.span(-21.7,-19.3,45.06,45.12,.5,1.0,"#ff9a3c",of.light);b.box(-20.5,1.5,45.12,1.9,1.1,.05,"#101417",of.metal);
  const sofa=(u:number,v:number,w:number,yaw:number,color:string,h=.17)=>{const o=(a:number,d:number):[number,number]=>[u+a*cos(yaw)+d*sin(yaw),v-a*sin(yaw)+d*cos(yaw)],s=(a:number,h0:number,d:number,x:number,t:number,z:number,col=color)=>{const [p,r]=o(a,d);b.box(p,h+h0,r,x,t,z,col,of.cloth,yaw)};s(0,.10,0,w,.28,.95);s(0,.38,-.38,w,.42,.20);for(const e of [-1,1])s(e*(w/2-.10),.38,0,.2,.22,.95);const n=Math.round(w/.85);for(let i=0;i<n;i++)s((i-(n-1)/2)*(w-.45)/n,.38,.05,(w-.5)/n,.13,.72,i%3===1?"#c8b79b":color);for(const e of [-1,1]){const [p,r]=o(e*(w/2-.15),0);b.box(p,h,r,.06,.10,.7,dark,of.metal,yaw)}};
  sofa(-20.5,49.6,3.6,PI,"#8d8a84");sofa(-23.8,47.6,2.4,PI/2,"#8d8a84");b.box(-20.5,.17,47.7,1.5,.36,.8,"#4b3626",of.wood);b.span(-24.5,-17,46,50.6,.172,.19,"#cfc6b6",of.cloth);
  b.box(-12.5,.85,50.4,2.9,.06,1.1,"#5a3d28",of.wood);for(const e of [-1,1])b.box(-12.5+e*1.2,.17,50.4,.08,.68,.8,dark,of.metal);for(let i=0;i<4;i++)for(const e of [-1,1]){const u=-13.6+i*.74,v=50.4+e*.86;b.box(u,.55,v,.46,.06,.46,"#3c4246",of.cloth);b.box(u,.61,v+e*.21,.46,.42,.05,"#3c4246",of.cloth);for(const a of [-.19,.19])for(const d of [-.19,.19])b.box(u+a,.17,v+d,.03,.38,.03,dark,of.metal)}for(const u of [-13.4,-12.5,-11.6]){b.box(u,2.5,50.4,.02,.9,.02,dark,of.metal);b.drum(u,2.3,50.4,.14,.2,warm,of.light,.06,12)}
  b.span(-5.6,-2.4,49.8,50.9,.17,1.08,"#e8e4db",of.stone);b.span(-5.7,-2.3,49.7,51,1.08,1.13,"#2a2c2e",of.stone);b.span(-7.5,-.4,44.5,45.15,.17,1.08,walnut,of.wood);b.span(-7.5,-.4,44.5,45.2,1.08,1.12,"#2a2c2e",of.stone);b.span(-4,-.4,44.5,44.9,1.75,2.75,walnut,of.wood);b.span(-1.3,-.4,44.5,45.2,.17,2.6,"#b9bdc0",of.metal);for(const u of [-5,-4,-3])b.drum(u,.17,51.5,.17,.66,"#6b4a31",of.cloth,.17,12);
  for(let i=0;i<14;i++)b.box(-15.6+i*.27,.28+i*.24,45.3,.28,.05,1.1,"#6b4a31",of.wood);b.box(-25.6,1.3,44.43,1.9,1.3,.04,"#31566b",of.cloth);b.box(-25.6,1.42,44.46,1.2,.9,.02,"#d08a3e",of.cloth);
  // Garage: three doors, piers clad in walnut, a clean workshop inside.
  for(const [a,d] of [[0,.5],[5.0,5.75],[10.25,11.0],[15.5,16]])wall(a,d,44,44.4,.035,3.45,of.wood,walnut);wall(0,16,44,44.4,doorHigh+.05,3.45,of.wood,walnut);wall(15.65,16,44.4,56,.035,3.45,of.wood,walnut);wall(0,.35,44.4,56,.15,3.45,of.render,white);wall(0,16,55.65,56,.035,3.45,of.render,white);
  b.span(0,16,43.68,55.65,-.3,.067,"#6e7072",of.room);b.span(.35,15.65,44.4,55.65,3.40,3.44,"#e9eaea",of.room);for(const u of [2.75,8,13.25]){b.span(u-.08,u+.08,45.5,55,3.36,3.40,"#eef6ff",of.light);b.span(u-1.6,u+1.6,45.5,45.6,3.36,3.40,"#eef6ff",of.light)}
  b.span(1,7,55,55.6,.045,.95,"#a42a22",of.metal);b.span(1,7,55,55.62,.95,1.0,"#c9ccce",of.metal);b.span(1,7,55.55,55.62,1.25,2.4,"#4a4e52",of.metal);for(let i=0;i<14;i++)b.box(1.4+i*.4,1.5+.2*((i*7)%4),55.52,.05,.34,.03,["#c9ccce","#d8a021","#b23a2c"][i%3],of.metal);b.span(9.5,15,55,55.6,.045,2.5,"#5a5f63",of.metal);for(let i=0;i<9;i++)b.box(10+i*.56,.5+.65*(i%3),55.2,.42,.38,.42,["#3b6e8e","#b98d4f","#7a7f83"][i%3],of.cloth);for(let i=0;i<4;i++)b.drum(14.7,.045+i*.25,46.3,.34,.24,"#17181a",of.cloth,.34,16);
  // ---- The slab between the floors and the white upper floor ----
  b.span(-28.4,16.3,43.6,56.4,3.45,3.82,white,of.render);b.span(-25.4,3.4,56.4,62.9,3.45,3.82,white,of.render);b.span(-25,3,56.3,62.5,3.435,3.45,"#8a5f3c",of.wood);for(let i=0;i<7;i++)b.drum(-23+i*4,3.42,60.2,.09,.02,warm,of.light,.09,12);b.span(3.4,15.9,44,56,3.82,3.90,"#8d8f8e",of.paver);b.span(3.3,16.3,43.6,43.8,3.82,4.15,white,of.render);b.span(16.1,16.3,43.8,56.4,3.82,4.15,white,of.render);b.span(3.3,16.1,56.2,56.4,3.82,4.15,white,of.render);
  wall(-25,3,46,46.3,3.82,6.92,of.render,white);wall(2.7,3,46.3,61,3.82,6.92,of.render,white);wall(-25,-24.7,46.3,52,3.82,6.92,of.render,white);b.span(2.98,3.02,50,53,4.7,6.1,"#20262b",of.metal);
  for(let i=0;i<46;i++)b.box(-19.6+i*.385,3.84,45.74,.09,3.06,.26,walnut,of.wood);b.span(-19.8,-1.9,45.60,45.88,3.82,3.90,dark,of.metal);b.span(-19.8,-1.9,45.60,45.88,6.84,6.92,dark,of.metal);
  for(let i=0;i<=8;i++)b.box(-24.9+i*3.46,3.82,60.9,.07,3.1,.12,dark,of.metal);clear.span(-24.9,2.8,60.88,60.92,3.84,6.9,"#a9c4d0");clear.span(-24.87,-24.83,52,60.9,3.84,6.9,"#a9c4d0");for(const v of [52.05,55,58,60.8])b.box(-24.85,3.82,v,.12,3.1,.07,dark,of.metal);
  clear.span(-25.2,3.2,62.66,62.70,3.86,4.86,"#b9d3dd");clear.span(-25.24,-25.20,61,62.7,3.86,4.86,"#b9d3dd");clear.span(3.2,3.24,61,62.7,3.86,4.86,"#b9d3dd");b.span(-25.25,3.25,62.64,62.72,4.86,4.90,"#c9cdd0",of.metal);
  b.span(-24.7,2.7,46.3,60.9,3.82,3.84,"#b08c60",of.oak);b.span(-24.7,2.7,46.32,46.36,3.84,6.9,"#e9e2d5",of.room);b.span(-24.7,2.7,46.36,60.8,6.86,6.9,"#f3eee4",of.room);b.span(-9,-8.85,46.4,57,3.84,6.86,"#e6ddcd",of.room);for(const u of [-20,-14,-4])b.drum(u,6.83,54,.55,.03,warm,of.light,.55,24);
  b.box(-18,3.84,50.2,2.3,.42,2.3,"#5a3d28",of.wood);b.box(-18,4.26,50.3,2.1,.22,2.1,"#efeae0",of.cloth);b.box(-18,4.26,48.95,2.5,1.1,.14,"#8b7a63",of.cloth);for(const e of [-1,1]){b.box(-18+e*.5,4.48,49.45,.8,.16,.45,"#ffffff",of.cloth);b.box(-18+e*1.6,3.84,49.3,.55,.5,.5,walnut,of.wood);b.drum(-18+e*1.6,4.5,49.3,.13,.26,warm,of.light,.10,12)}b.box(-18,4.40,51.1,2.14,.09,.7,"#55707a",of.cloth);sofa(-3.2,55,3,PI,"#a9826a",3.84);b.box(-3.2,3.84,52.9,1.3,.34,.7,"#4b3626",of.wood);b.box(-3.2,4.6,46.40,3.2,1.5,.04,"#3a4a3c",of.cloth);
  // Roof: a thin white plane with a dark edge, a glazed lantern, and solar panels behind it.
  b.span(-26.4,4.4,44.9,63.1,6.92,7.20,white,of.render);b.span(-26.45,4.45,44.85,63.15,7.20,7.27,dark,of.metal);b.span(-26,4,45.3,62.7,6.905,6.92,"#8a5f3c",of.wood);b.span(-16.4,-6.6,49.6,55.4,7.27,7.35,dark,of.metal);clear.span(-16.2,-6.8,49.8,55.2,7.35,7.95,"#a9c4d0");b.span(-16.8,-6.2,49.2,55.8,7.95,8.07,white,of.render);for(let i=0;i<5;i++)for(const v of [47.2,58.2])b.box(-4.6+i*1.75,7.34,v,1.6,.05,1.05,"#16233c",of.metal);b.span(-22,-20.8,48,49.2,7.27,8.5,"#3a3835",of.stone);
  for(const u of [-23,1])b.drum(u,.1,60.6,.13,3.35,dark,of.metal,.13,16);
  // ---- Terrace ----
  const deck=(u0:number,u1:number,v0:number,v1:number)=>b.span(u0,u1,v0,v1,-.3,.12,"#7d5a3a",of.deck);
  b.span(t.u0,t.u1,t.v0+.05,t.v1,-3.4,-.28,stone,of.stone);deck(t.u0,t.u1,t.v0+.05,q.v0-.5);deck(t.u0,q.u0-.5,q.v0-.5,t.v1);deck(q.u1+.5,t.u1,q.v0-.5,t.v1);b.span(q.u0-.5,q.u1+.5,q.v1+.35,t.v1,-.3,.12,"#a59d8d",of.stone);
  b.span(q.u0-.5,q.u1+.5,q.v0-.5,q.v0,-.3,.135,"#a59d8d",of.stone);b.span(q.u0-.5,q.u0,q.v0,q.v1+.35,-.3,.135,"#a59d8d",of.stone);b.span(q.u1,q.u1+.5,q.v0,q.v1+.35,-.3,.135,"#a59d8d",of.stone);b.span(q.u0,q.u1,q.v1,q.v1+.35,-.3,.085,"#a59d8d",of.stone);
  clear.span(t.u0,t.u1,t.v1-.06,t.v1-.03,.12,1.15,"#b9d3dd");clear.span(t.u0+.03,t.u0+.06,t.v0+.5,t.v1,.12,1.15,"#b9d3dd");b.span(t.u0,t.u1,t.v1-.09,t.v1,1.15,1.19,"#c9cdd0",of.metal);b.span(t.u0,t.u0+.09,t.v0+.5,t.v1,1.15,1.19,"#c9cdd0",of.metal);b.span(t.u0,t.u1,t.v1-.02,t.v1+.02,-.20,-.15,warm,of.light);
  for(let i=0;i<4;i++){const u=-22.4+i*4.3,v=64.1;b.box(u,.12,v,.74,.24,1.95,"#8a5f3c",of.wood);b.box(u,.36,v+.1,.68,.10,1.5,"#f2eee4",of.cloth);b.box(u,.40,v-.78,.68,.46,.12,"#f2eee4",of.cloth);b.box(u,.46,v-.5,.5,.10,.28,"#3f7f8c",of.cloth);if(i%2===0){b.drum(u+2.15,.12,v,.24,.42,"#4b3626",of.wood,.24,14);b.drum(u+2.15,.12,v-.6,.035,2.5,"#e8e4db",of.metal,.035,8);b.drum(u+2.15,2.25,v-.6,1.7,.46,"#efe7d6",of.cloth,.05,8,false)}}
  // Outdoor kitchen with a real grill under a pergola, and a long table for eight.
  for(const u of [.4,10.2])for(const v of [57.2,63.4])b.box(u,.12,v,.14,2.75,.14,dark,of.metal);for(const v of [57.2,63.4])b.span(.3,10.3,v-.07,v+.07,2.87,3.02,dark,of.metal);for(let i=0;i<17;i++)b.box(.5+i*.6,3.02,60.3,.10,.14,6.6,walnut,of.wood);
  b.span(2.2,10.3,57,57.8,.12,.98,stone,of.stone);b.span(2.1,10.4,56.95,57.9,.98,1.04,"#26282a",of.stone);b.box(6.2,1.04,57.4,1.25,.10,.66,"#5b6064",of.metal);for(let i=0;i<9;i++)b.box(5.68+i*.13,1.145,57.4,.018,.014,.60,"#a9adb0",of.metal);b.span(5.66,6.74,57.16,57.66,1.115,1.13,"#ff6a22",of.light);for(const e of [-.625,.625])b.box(6.2+e,1.04,57.4,.03,.34,.66,"#8d9296",of.metal);b.box(6.2,1.38,57.12,1.27,.42,.05,"#8d9296",of.metal);b.box(6.2,1.52,57.20,.9,.03,.03,"#d9dcdd",of.metal);for(const [u,w,tint] of [[5.9,.20,"#7a3a22"],[6.15,.16,"#8a4526"],[6.42,.20,"#6d3320"]] as const)b.box(u,1.15,57.42,w,.04,.26,tint,of.cloth);
  b.box(8.6,1.04,57.4,.62,.02,.42,"#b9bdc0",of.metal);b.bar([8.6,1.04,57.15],[8.6,1.38,57.15],.03,"#d9dcdd");b.bar([8.6,1.38,57.15],[8.6,1.34,57.38],.03,"#d9dcdd");b.span(3,4.4,57.78,57.81,.2,.9,"#b9bdc0",of.metal);b.box(3.4,1.04,57.4,.5,.05,.34,"#a97b4b",of.wood);b.drum(3.9,1.04,57.35,.10,.16,"#e9e4d8",of.paint,.13,12);
  for(const u of [4.2,5.4,7.2,8.4]){b.drum(u,.12,58.8,.17,.04,dark,of.metal,.17,14);b.drum(u,.16,58.8,.03,.62,dark,of.metal,.03,8);b.drum(u,.78,58.8,.19,.07,"#8a5f3c",of.cloth,.19,14)}
  b.span(1,8.4,66.9,68.1,.80,.87,"#7a5536",of.wood);for(const u of [1.7,7.7])for(const v of [67.1,67.9])b.box(u,.12,v,.09,.68,.09,dark,of.metal);const chair=(u:number,v:number,yaw:number,h=.12)=>{const o=(a:number,d:number):[number,number]=>[u+a*cos(yaw)+d*sin(yaw),v-a*sin(yaw)+d*cos(yaw)],s=(a:number,h0:number,d:number,x:number,tt:number,z:number,col:string,k:Kind)=>{const [p,r]=o(a,d);b.box(p,h+h0,r,x,tt,z,col,k,yaw)};s(0,.42,0,.52,.05,.50,"#7a5536",of.wood);s(0,.47,0,.48,.06,.46,"#ece5d6",of.cloth);for(const e of [-.22,-.11,0,.11,.22])s(e,.52,-.23,.05,.46,.03,"#7a5536",of.wood);s(0,.95,-.235,.52,.06,.04,"#7a5536",of.wood);for(const e of [-1,1]){s(e*.27,.64,0,.045,.04,.48,"#7a5536",of.wood);for(const d of [-.21,.21])s(e*.24,0,d,.045,.64,.045,"#7a5536",of.wood)}};
  for(let i=0;i<4;i++){chair(1.9+i*1.85,66.35,0+PI*0);chair(1.9+i*1.85,68.65,PI)}for(let i=0;i<5;i++){b.drum(1.9+i*1.4,.87,67.5+.18*(i%2?1:-1),.13,.012,"#f6f3ec",of.paint,.13,16)}b.drum(4.7,.87,67.5,.09,.22,"#3f7f8c",of.paint,.07,12);
  // ---- Round patio with a fire bowl, a curved bench and a string of lights ----
  {const u=lounge.x-X,v=lounge.z-Z,r=lounge.r;b.drum(u,-.5,v,r,.54,"#7b7364",of.paver,r,44);b.drum(u,.04,v,1.05,.42,"#4a4743",of.stone,1.15,26);b.drum(u,.40,v,.85,.04,"#1c1b1a",of.leaf,.85,22);for(let i=0;i<9;i++){const a=i*.7;b.bar([u+cos(a)*.55,.44,v+sin(a)*.55],[u-cos(a+.5)*.35,.58,v-sin(a+.5)*.35],.10,"#4b3222",of.wood)}
    for(let i=0;i<20;i++){const a=.35+i*.215;if(i===9||i===10)continue;const ring=(m:number,h0:number,hh_:number,w:number,d:number,col:string,k:Kind)=>b.box(u+cos(a)*m,h0,v+sin(a)*m,w,hh_,d,col,k,-a+PI/2);ring(4.1,.04,.36,.94,.85,stone,of.stone);ring(4.1,.40,.12,.92,.80,"#e6ddca",of.cloth);ring(4.58,.44,.42,.98,.16,i%4===2?"#3f7f8c":"#cbbfa8",of.cloth)}
    const poles=[0,1,2,3,4,5].map(i=>{const a=i/6*2*PI+.3;return [u+cos(a)*(r-.3),v+sin(a)*(r-.3)] as const});poles.forEach(([a,d],i)=>{b.box(a,.04,d,.08,3,.08,dark,of.metal);const [e,f]=poles[(i+1)%6];let last:P3=[a,3,d];for(let k=1;k<=10;k++){const w=k/10,at:P3=[a+(e-a)*w,3-.55*sin(w*PI),d+(f-d)*w];b.bar(last,at,.014,"#1c1d1e");last=at;if(k<10)b.drum(at[0],at[1]-.13,at[2],.045,.10,warm,of.light,.03,8)}})}
  // ---- Garden: fountain, pavilion, benches, flower beds, gate ----
  {const u=fountain.x-X,v=fountain.z-Z;b.drum(u,-.3,v,5,.325,"#7b7364",of.paver,5,44);b.drum(u,.02,v,2.5,.50,stone,of.stone,2.5,36,false);b.drum(u,.02,v,2.25,.50,stone,of.stone,2.25,36,false);for(let i=0;i<36;i++){const a=i/36*2*PI,d=(i+1)/36*2*PI,p=(q_:number,m:number):P3=>[u+cos(q_)*m,.52,v+sin(q_)*m];b.quad(p(d,2.56),p(a,2.56),p(a,2.2),p(d,2.2),"#e0d6c2",of.stone)}b.drum(u,.02,v,.35,1.15,stone,of.stone,.20,18);b.drum(u,1.10,v,.25,.22,stone,of.stone,1.05,26);b.drum(u,1.3,v,.14,.65,stone,of.stone,.10,14);b.drum(u,1.9,v,.12,.14,stone,of.stone,.46,20)}
  {const u=pavilion.x-X,v=pavilion.z-Z,r=pavilion.r;b.drum(u,-.3,v,r,.42,"#7d5a3a",of.deck,r,8);for(let i=0;i<8;i++){const a=(i+.5)/8*2*PI,d=(i+1.5)/8*2*PI,p=(q_:number,m:number,h:number):P3=>[u+cos(q_)*m,h,v+sin(q_)*m];b.box(u+cos(a)*(r-.4),.12,v+sin(a)*(r-.4),.14,2.6,.14,"#f0ece3",of.paint);b.quad(p(a,r+.35,2.66),p(a,.1,4.05),p(d,.1,4.05),p(d,r+.35,2.66),"#5f6a6c",of.metal);b.quad(p(d,r+.35,2.62),p(d,.1,4.0),p(a,.1,4.0),p(a,r+.35,2.62),"#8a5f3c",of.wood);if(i!==3){b.bar(p(a,r-.4,1.0),p(d,r-.4,1.0),.07,"#f0ece3",of.paint);for(let k=1;k<6;k++){const w=k/6,x=p(a,r-.4,0),z=p(d,r-.4,0);b.box(x[0]+(z[0]-x[0])*w,.12,x[2]+(z[2]-x[2])*w,.04,.88,.04,"#f0ece3",of.paint)}}}b.drum(u,2.5,v,.16,.22,warm,of.light,.10,12);b.drum(u,.12,v,.5,.62,"#7a5536",of.wood,.42,16);for(const a of [0,2.1,4.2])chair(u+cos(a)*1.15,v+sin(a)*1.15,atan2(-cos(a),-sin(a)))}
  for(const [u,v,yaw] of [[4.6,-16,PI/2],[11.4,-48,-PI/2],[-16,-29.2,PI],[28,-31.9,0],[-31.8,8,PI/2]] as const){const s=(a:number,h:number,d:number,x:number,tt:number,z:number,col:string,k:Kind)=>b.box(u+a*cos(yaw)+d*sin(yaw),h,v-a*sin(yaw)+d*cos(yaw),x,tt,z,col,k,yaw);for(const e of [-.75,.75])s(e,0,0,.07,.42,.46,dark,of.metal);for(let i=0;i<4;i++)s(0,.42,-.18+i*.12,1.8,.035,.10,"#8a5f3c",of.wood);for(let i=0;i<3;i++)s(0,.56+i*.13,-.25,1.8,.10,.03,"#8a5f3c",of.wood)}
  const bed=(u0:number,u1:number,v0:number,v1:number,seed:number)=>{b.span(u0,u1,v0,v1,-.2,.14,"#3a2c20",of.leaf);for(const [a,d,e,f] of [[u0-.08,u1+.08,v0-.08,v0],[u0-.08,u1+.08,v1,v1+.08],[u0-.08,u0,v0,v1],[u1,u1+.08,v0,v1]])b.span(a,d,e,f,-.2,.18,stone,of.stone);let n=seed*7.3;const r=()=>{n=(n*16807.1+.37)%1;return n};for(let i=0;i<(u1-u0)*(v1-v0)*9;i++){const u=u0+.1+r()*(u1-u0-.2),v=v0+.1+r()*(v1-v0-.2),h=.14+.16+r()*.28,w=.05+r()*.05,a=r()*3,col=["#e9e3ef","#d65a7c","#f0b93a","#8a5fc4","#f4f1ea","#e0703a"][Math.floor(r()*6)];b.bar([u,.12,v],[u+.03,h,v+.02],.012,"#3f6b34",of.leaf);for(const o of [0,1.05,2.1]){const c_=cos(a+o)*w,s_=sin(a+o)*w;b.quad([u-c_,h,v-s_],[u+s_*.6,h+.03,v-c_*.6],[u+c_,h,v+s_],[u-s_*.6,h+.03,v+c_*.6],col,of.paint);b.quad([u-s_*.6,h+.03,v+c_*.6],[u+c_,h,v+s_],[u+s_*.6,h+.03,v-c_*.6],[u-c_,h,v-s_],col,of.paint)}for(let k=0;k<3;k++){const q_=r()*6.28,m=.09+r()*.06;b.quad([u,.14,v],[u+cos(q_)*m-sin(q_)*.02,.24+r()*.1,v+sin(q_)*m+cos(q_)*.02],[u+cos(q_)*m*1.5,.20,v+sin(q_)*m*1.5],[u+cos(q_)*m+sin(q_)*.02,.24,v+sin(q_)*m-cos(q_)*.02],"#4c7f3c",of.leaf)}}};
  bed(-27.5,-11,42.4,43.4,.31);bed(-3.2,-.4,42.4,43.4,.57);bed(4.2,6.2,-22,-9,.43);bed(9.8,11.8,-22,-9,.71);bed(20,36,-34.5,-33,.23);bed(-14,-3,-34.5,-33,.87);
  for(const e of [-1,1]){const u=gate.x-X,v=gate.z-Z+e*7.2;b.box(u,-.4,v,1.2,2.9,1.2,stone,of.stone);b.box(u,2.5,v,1.36,.10,1.36,dark,of.metal);b.box(u,2.6,v,.34,.42,.34,warm,of.light);b.box(u,3.02,v,.44,.05,.44,dark,of.metal);b.span(u-.2,u+.2,min(v+e*.6,v+e*6.5),max(v+e*.6,v+e*6.5),-.4,1.5,stone,of.stone);b.span(u-.25,u+.25,min(v+e*.6,v+e*6.5),max(v+e*.6,v+e*6.5),1.5,1.57,dark,of.metal)}b.box(gate.x-X-.62,1.35,gate.z-Z-7.2,.03,.34,.9,"#20262b",of.metal);b.box(gate.x-X-.64,1.45,gate.z-Z-7.2,.03,.05,.6,warm,of.light);
  // A small gate at the side of the house, where the path leads to the court.
  for(const e of [-1,1]){b.box(-29.2,0,26+e*1.6,.6,1.9,.6,stone,of.stone);b.box(-29.2,1.9,26+e*1.6,.7,.08,.7,dark,of.metal);b.drum(-29.2,1.98,26+e*1.6,.12,.22,warm,of.light,.12,12)}for(let i=0;i<8;i++){b.box(-29.2-i*.155,.12,27.25,.03,1.35,.03,dark,of.metal)}b.bar([-29.2,1.47,27.25],[-30.3,1.47,27.25],.04,dark);b.bar([-29.2,.2,27.25],[-30.3,.2,27.25],.04,dark);
  return {solid:b.geometry(),glass:clear.geometry()};
}

export function createHouse(world:T.Group,keep:<V extends {dispose():void}>(v:V)=>V,lawn:T.Texture,night:{value:number},time:{value:number}){
  const material=houseMaterial(night,lawn,keep),{solid,glass}=solids(),all=new T.Group();all.name="Skyview House";world.add(all);
  const body=new T.Mesh(keep(solid),material);body.castShadow=body.receiveShadow=true;
  const panes=keep(new T.MeshStandardMaterial({color:"#9fb9c4",roughness:.03,metalness:.45,transparent:true,opacity:.24,depthWrite:false,envMapIntensity:1.7,side:T.DoubleSide}));panes.name="House glass";const windows=new T.Mesh(keep(glass),panes);windows.renderOrder=870;
  // Water in the pool and the fountain, with light that wanders over its floor.
  const water=keep(new T.MeshStandardMaterial({color:"#1b8ba3",roughness:.04,metalness:.1,envMapIntensity:1.4}));water.name="Pool";
  water.onBeforeCompile=(s:Shader)=>{s.uniforms.poolTime=time;s.uniforms.poolNight=night;s.vertexShader=s.vertexShader.replace("#include <common>","#include <common>\nvarying vec3 poolAt;").replace("#include <begin_vertex>","#include <begin_vertex>\npoolAt=position;");
    s.fragmentShader=s.fragmentShader.replace("#include <common>","#include <common>\nuniform float poolTime,poolNight;varying vec3 poolAt;\nfloat ripple(vec2 p){float a=0.;for(int i=0;i<3;i++){float k=float(i);p+=.35*sin(p.yx*1.7+poolTime*(.5+.2*k)+k*2.1);a+=abs(sin(p.x*1.3+p.y*.9+k));}return a/3.;}")
      .replace("#include <color_fragment>","#include <color_fragment>\nfloat net_=pow(1.-ripple(poolAt.xz*1.6),5.);vec2 tile_=abs(fract(poolAt.xz/.3)-.5);diffuseColor.rgb*=1.-.14*smoothstep(.46,.49,max(tile_.x,tile_.y));diffuseColor.rgb+=vec3(.35,.55,.55)*net_;")
      .replace("#include <emissivemap_fragment>","#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(.04,.44,.54)*poolNight*(.55+net_);")
      .replace("#include <normal_fragment_maps>","#include <normal_fragment_maps>\nvec2 w_=vec2(sin(dot(poolAt.xz,vec2(3.1,1.7))+poolTime*1.3)+.6*sin(dot(poolAt.xz,vec2(-5.3,7.9))+poolTime*1.9),sin(dot(poolAt.xz,vec2(-1.9,3.7))-poolTime*1.1)+.6*sin(dot(poolAt.xz,vec2(8.3,4.1))-poolTime*2.1));normal=normalize(normal+(viewMatrix*vec4(w_.x*.020,0.,w_.y*.020,0.)).xyz);")};
  const surface=new T.Mesh(keep(new T.PlaneGeometry(pool.halfX*2,pool.halfZ*2+.34).rotateX(-PI/2).translate(pool.x,Y+.095,pool.z+.17)),water),basin=new T.Mesh(keep(new T.CircleGeometry(2.26,36).rotateX(-PI/2).translate(fountain.x,Y+.42,fountain.z)),water),bowl=new T.Mesh(keep(new T.CircleGeometry(1.0,26).rotateX(-PI/2).translate(fountain.x,Y+1.30,fountain.z)),water);for(const m of [surface,basin,bowl])m.receiveShadow=true;
  // Jets of the fountain and the smoke of the grill: points on a path of their own.
  const n=150,seed=new Float32Array(n*3);for(let i=0;i<n;i++)seed.set([(i*.618)%1,(i*.382)%1,i<126?0:1],i*3);const dots=keep(new T.BufferGeometry());dots.setAttribute("position",new T.BufferAttribute(new Float32Array(n*3),3));dots.setAttribute("seed",new T.BufferAttribute(seed,3));
  const spray=keep(new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{time,night,tall:{value:720}},vertexShader:`attribute vec3 seed;uniform float time,tall;varying float a,kind;void main(){kind=seed.z;vec3 p;float size;
    if(kind<.5){float t=fract(time*.62+seed.y*7.31),w=seed.x*6.2832,v=mix(.55,1.05,fract(seed.y*13.7));p=vec3(${fountain.x.toFixed(2)},${(Y+2).toFixed(2)},${fountain.z.toFixed(2)})+vec3(cos(w)*v*t*1.1,2.5*t-3.9*t*t,sin(w)*v*t*1.1);a=.55*smoothstep(0.,.06,t)*(1.-smoothstep(.82,1.,t));size=.050;}
    else{float t=fract(time*.17+seed.x);p=vec3(${(X+6.2).toFixed(2)},${(Y+1.2).toFixed(2)},${(Z+57.4).toFixed(2)})+vec3(.5*t*t*sin(time*.5+seed.y*9.)+.7*t,2.6*t,.3*(seed.y-.5)+.25*sin(time*.4+seed.x*6.)*t);a=.15*smoothstep(0.,.10,t)*(1.-t);size=.22+.9*t;}
    vec4 q=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*q;gl_PointSize=clamp(size*projectionMatrix[1][1]*tall*.5/-q.z,1.,160.);}`,fragmentShader:`uniform float night;varying float a,kind;void main(){float r=length(gl_PointCoord-.5)*2.;if(r>1.)discard;vec3 c=kind<.5?mix(vec3(.80,.90,.96),vec3(.35,.60,.75),night*.7):mix(vec3(.72),vec3(.14,.12,.11),night*.8);gl_FragColor=vec4(c,a*(1.-r*r));}`}));const mist=new T.Points(dots,spray);mist.frustumCulled=false;mist.renderOrder=907;mist.onBeforeRender=gl=>{spray.uniforms.tall.value=gl.getCurrentViewport(view).w};
  // The fire in the bowl: a few tongues that lick upwards.
  const tongue=keep(new T.ConeGeometry(.20,.95,9,6,true).translate(0,.47,0)),blaze=keep(new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,uniforms:{time},vertexShader:"uniform float time;varying float h;void main(){h=position.y/.95;vec3 p=(instanceMatrix*vec4(position,1.)).xyz;float s=dot(instanceMatrix[3].xz,vec2(3.1,5.7));p.x+=h*h*.14*sin(time*7.+s);p.z+=h*h*.14*cos(time*6.1+s*1.3);p.y+=h*.12*sin(time*11.+s*2.);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}",fragmentShader:"varying float h;void main(){float a=(1.-h)*(1.-h)*.85+.10*(1.-h);gl_FragColor=vec4(mix(vec3(2.6,1.35,.35),vec3(1.5,.32,.05),h)*a,1.);}"})),fire=keep(new T.InstancedMesh(tongue,blaze,9)),o=new T.Object3D();for(let i=0;i<9;i++){const a=i*2.4;o.position.set(lounge.x+cos(a)*.16*Math.sqrt(i),Y+.46,lounge.z+sin(a)*.16*Math.sqrt(i));o.scale.set(.8+.3*((i*7)%3)/2,.55+.5*((i*5)%4)/3,.8);o.rotation.set(0,a,0);o.updateMatrix();fire.setMatrixAt(i,o.matrix)}fire.frustumCulled=false;fire.renderOrder=908;
  // Garage doors: four panels each, which run up the front and along under the ceiling.
  const panel=new Build(),tall=doorHigh/4;panel.box(0,-.01,0,garageDoors[0].wide*2+.1,tall+.02,.06,"#3a3e42",of.metal);for(const h of [0,tall*.5])panel.box(0,h-.008,-.033,garageDoors[0].wide*2+.1,.016,.012,"#15171a",of.metal);const sheet=keep(panel.geometry());sheet.translate(-X,-Y,-Z);const leaves=keep(new T.InstancedMesh(sheet,material,12));leaves.castShadow=leaves.receiveShadow=true;leaves.frustumCulled=false;leaves.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const wing=new Build();for(let i=0;i<=20;i++)wing.box(0,.12,-gate.wide/2+i*gate.wide/20,.04,1.85,.04,"#2b2e31",of.metal);for(const h of [.14,1.0,1.94])wing.box(0,h,0,.06,.07,gate.wide,"#2b2e31",of.metal);const half=keep(wing.geometry());half.translate(-X,-Y,-Z);const gates=[-1,1].map(()=>{const m=new T.Mesh(half,material);m.castShadow=true;return m});
  const lively=new T.Group();lively.add(windows,surface,basin,bowl,mist,fire,leaves,...gates);all.add(body,lively);const doors=homeDoors;let last=NaN,drawn="";
  return {doors,
    update(camera:T.Camera,x:number,z:number){
      const now=time.value,dt=Number.isNaN(last)?0:max(0,now-last);last=now;const far=hypot(camera.position.x-X,camera.position.z-Z);all.visible=far<3200;lively.visible=far<520;
      if(far>600)return;doors.step(dt,x,z);
      const state=doors.at.map(v=>v.toFixed(3)).join()+doors.gate.toFixed(3);if(state===drawn)return;drawn=state;
      garageDoors.forEach((d,k)=>{const run=doors.at[k]*(doorHigh+.1);for(let i=0;i<4;i++){const s=i*tall+run,up=min(s,doorHigh-.02),back=max(0,s-doorHigh),turn=min(1,max(0,(s+tall-doorHigh)/tall));o.position.set(d.x,Y+.045+up,d.z+.1+back);o.rotation.set(turn*PI/2,0,0);o.scale.setScalar(1);o.updateMatrix();leaves.setMatrixAt(k*4+i,o.matrix)}});leaves.instanceMatrix.needsUpdate=true;
      gates.forEach((m,i)=>{const e=i?1:-1;m.position.set(gate.x+.35,Y,gate.z+e*(gate.wide/2+doors.gate*(gate.wide-.25)))});
    }};
}
const view=new T.Vector4();
