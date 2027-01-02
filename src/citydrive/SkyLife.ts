import * as T from "three";
import {Merge} from "./OpenWorldBuild";
import {terrainAt} from "./OpenWorldMap";

type Shader={uniforms:Record<string,{value:unknown}>;vertexShader:string;fragmentShader:string};
const {cos,floor,hypot,max,min,PI,sin}=Math;
/** Flocks over the land: geese in a wedge, starlings that wheel as one, and birds of prey that circle. */
type Flock={kind:"geese"|"starlings"|"hawks";from:number;count:number;x:number;y:number;z:number;yaw:number;bend:number;speed:number;up:number;fresh:boolean};
const kinds={geese:{size:1.55,beat:5.6,speed:15,low:55,tone:"#4a423b"},starlings:{size:.42,beat:15,speed:17,low:26,tone:"#1d1c22"},hawks:{size:1.25,beat:1.1,speed:9,low:62,tone:"#3d2d20"}} as const;
const order:[Flock["kind"],number][]=[["geese",11],["geese",9],["starlings",70],["starlings",54],["hawks",3]];
const hash=(a:number,b=0)=>{const v=sin(a*127.1+b*311.7)*43758.5453;return v-floor(v)};

/** One bird, wings spread along x and its beak towards +z. `flex` says how far out on the wing a point lies. */
function birdShape(){
  const p:number[]=[],flex:number[]=[],tri=(...v:[number,number,number][])=>{for(const q of v){p.push(...q);flex.push(Math.abs(q[0])>.07?Math.abs(q[0]):0)}};
  // A spindle of a body, a fanned tail, and wings in two parts.
  const ring=(z:number,r:number)=>[0,1,2,3].map(i=>[cos(i*PI/2)*r,sin(i*PI/2)*r*.9,z] as [number,number,number]),rows=[[.50,.012],[.40,.045],[.22,.085],[-.05,.095],[-.30,.045]].map(([z,r])=>ring(z,r));
  for(let i=0;i<rows.length-1;i++)for(let k=0;k<4;k++){const a=rows[i][k],b=rows[i][(k+1)%4],c=rows[i+1][(k+1)%4],d=rows[i+1][k];tri(a,c,b);tri(a,d,c)}
  tri([0,0,-.26],[-.13,.01,-.56],[.13,.01,-.56]);
  for(const s of [-1,1]){tri([s*.06,.02,.16],[s*.06,.02,-.14],[s*.48,.03,.12]);tri([s*.06,.02,-.14],[s*.46,.03,-.12],[s*.48,.03,.12]);tri([s*.48,.03,.12],[s*.46,.03,-.12],[s*1,.02,-.16]);tri([s*.48,.03,.12],[s*1,.02,-.16],[s*.92,.02,-.02])}
  const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(p,3));g.setAttribute("flex",new T.Float32BufferAttribute(flex,1));g.computeVertexNormals();return g;
}
/** A small jet for two, nose towards +z. */
function jetShape(body:string,stripe:string){
  const m=new Merge(),n=10,rows:[number,number,number][]=[[6.4,.05,.0],[5.2,.34,.05],[3.4,.62,.12],[1.2,.78,.16],[-2.4,.80,.10],[-4.6,.60,.10],[-5.8,.42,.12]];
  const ring=([z,r,y]:[number,number,number])=>Array.from({length:n},(_,i)=>{const a=i/n*2*PI;return [cos(a)*r,y+sin(a)*r*1.08,z]});
  for(let i=0;i<rows.length-1;i++){const a=ring(rows[i]),b=ring(rows[i+1]);for(let k=0;k<n;k++){const j=(k+1)%n;m.quad(a[j],a[k],b[k],b[j],k>=5&&k<=9?stripe:body)}}
  const end=ring(rows[rows.length-1]);for(let k=1;k<n-1;k++)m.quad(end[0],end[k+1],end[k],end[k],"#1b1c1e");
  // Canopy, swept wings, tail planes and fin. Thin plates, seen from both sides.
  const plate=(a:number[],b:number[],c:number[],d:number[],color:string)=>{m.quad(a,b,c,d,color);m.quad([d[0],d[1]-.07,d[2]],[c[0],c[1]-.07,c[2]],[b[0],b[1]-.07,b[2]],[a[0],a[1]-.07,a[2]],color)};
  const hood=[[3.3,.10,.62],[2.5,.34,1.02],[1.0,.36,1.12],[-.6,.16,.90]];for(let i=0;i<3;i++){const [z0,w0,y0]=hood[i],[z1,w1,y1]=hood[i+1];m.quad([-w0,y0,z0],[w0,y0,z0],[w1,y1,z1],[-w1,y1,z1],"#1c3344");for(const s of [-1,1]){const a=[s*w0,y0,z0],b=[s*w1,y1,z1],c=[s*(w1+.22),y1-.42,z1],d=[s*(w0+.18),y0-.32,z0];if(s>0)m.quad(a,d,c,b,"#1c3344");else m.quad(a,b,c,d,"#1c3344")}}
  for(const s of [-1,1]){const q=(...v:number[][])=>s>0?v:v.reverse();let w=q([s*.6,-.05,1.6],[s*.6,-.05,-2.6],[s*4.9,-.12,-3.2],[s*4.9,-.12,-2.0]);plate(w[0],w[1],w[2],w[3],body);w=q([s*4.1,-.10,-1.45],[s*4.1,-.10,-3.05],[s*4.9,-.10,-3.2],[s*4.9,-.10,-2.0]);plate(w[0],w[1],w[2],w[3],stripe);w=q([s*.4,.2,-4.2],[s*.4,.2,-5.7],[s*2.2,.25,-6.3],[s*2.2,.25,-5.6]);plate(w[0],w[1],w[2],w[3],body)}
  for(const o of [-.05,.05]){const v=[[o,.6,-3.2],[o,.6,-5.6],[o,2.5,-6.5],[o,2.5,-5.5]];if(o>0)m.quad(v[0],v[1],v[2],v[3],stripe);else m.quad(v[3],v[2],v[1],v[0],stripe)}
  return m.geometry();
}

export function createSkyLife(world:T.Group,keep:<V extends {dispose():void}>(v:V)=>V,time:{value:number}){
  const total=order.reduce((a,[,n])=>a+n,0),shape=keep(birdShape()),g=keep(new T.InstancedBufferGeometry());g.setAttribute("position",shape.attributes.position);g.setAttribute("normal",shape.attributes.normal);g.setAttribute("flex",shape.attributes.flex);
  const at=new T.InstancedBufferAttribute(new Float32Array(total*4),4),way=new T.InstancedBufferAttribute(new Float32Array(total*4),4),tone=new Float32Array(total*3),c=new T.Color();at.setUsage(T.DynamicDrawUsage);way.setUsage(T.DynamicDrawUsage);
  const flocks:Flock[]=[];let from=0;for(const [kind,count] of order){c.set(kinds[kind].tone);for(let i=0;i<count;i++)tone.set([c.r,c.g,c.b],(from+i)*3);flocks.push({kind,from,count,x:0,y:0,z:0,yaw:0,bend:0,speed:kinds[kind].speed,up:0,fresh:true});from+=count}
  g.setAttribute("birdAt",at);g.setAttribute("birdWay",way);g.setAttribute("birdTone",new T.InstancedBufferAttribute(tone,3));g.instanceCount=total;
  const material=keep(new T.MeshLambertMaterial({side:T.DoubleSide}));material.name="Birds";
  material.onBeforeCompile=(s:Shader)=>{s.uniforms.birdTime=time;
    s.vertexShader=s.vertexShader.replace("#include <common>","#include <common>\nattribute float flex;attribute vec4 birdAt,birdWay;attribute vec3 birdTone;uniform float birdTime;varying vec3 vBird;")
      .replace("#include <begin_vertex>",`// The wing beats from the shoulder, and its tip follows a little later. Gliding in between.
        float beat=birdTime*birdWay.y+birdWay.z,power=mix(.25,1.,smoothstep(-.35,.35,sin(birdTime*.55+birdWay.z*.37)));
        float lift_=sin(beat)*.42*power+.10,tip=sin(beat-.95)*.34*power;
        vec3 b=position;b.y+=flex*lift_+max(0.,flex-.46)*tip;b.x*=1.-.10*abs(lift_)*step(.07,flex);
        float ca=cos(birdWay.x),sa=sin(birdWay.x),cr=cos(birdWay.w),sr=sin(birdWay.w);b.xy=vec2(b.x*cr-b.y*sr,b.x*sr+b.y*cr);
        vec3 transformed=birdAt.xyz+birdAt.w*vec3(b.x*ca+b.z*sa,b.y,-b.x*sa+b.z*ca);vBird=birdTone;`);
    s.fragmentShader=s.fragmentShader.replace("#include <common>","#include <common>\nvarying vec3 vBird;").replace("#include <color_fragment>","#include <color_fragment>\ndiffuseColor.rgb*=vBird;")};
  const birds=new T.Mesh(g,material);birds.frustumCulled=false;birds.name="Flocks";world.add(birds);
  // Three small jets in close formation, each with a thin trail.
  const jets=new T.Group();jets.name="Small jets";jets.visible=false;world.add(jets);
  const paint=keep(new T.MeshStandardMaterial({vertexColors:true,roughness:.28,metalness:.25})),smoke=keep(new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{dim:{value:new T.Color(1,1,1)}},
    vertexShader:"varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",fragmentShader:"varying vec2 v;uniform vec3 dim;void main(){float t=v.y,x=abs(v.x-.5)*2./(.16+.84*sqrt(t));gl_FragColor=vec4(dim,exp(-x*x*3.2)*.82*smoothstep(0.,.004,t)*pow(1.-t,.85));}"}));
  const trail=keep(new T.PlaneGeometry(1,1).rotateX(-PI/2));
  ([["#f1f3f4","#c5242a",0,0,0],["#f1f3f4","#1f56a8",-13,-2,-15],["#f1f3f4","#1f56a8",13,-2,-15]] as const).forEach(([a,b,x,y,z])=>{const one=new T.Group();one.add(new T.Mesh(keep(jetShape(a,b)),paint));const t=new T.Mesh(trail,smoke);t.scale.set(11,1,2400);t.position.set(0,.1,-1206);t.renderOrder=903;one.add(t);one.position.set(x,y,z);jets.add(one)});
  jets.traverse(o=>{o.frustumCulled=false});
  const fly={x:0,y:0,z:0,yaw:0,left:0,wait:14,pass:0};let last=NaN;
  const settle=(f:Flock,eye:T.Vector3,n:number)=>{const a=hash(n,f.from)*2*PI,d=f.fresh?180+hash(n,f.from+1)*420:760+hash(n,f.from+2)*160;f.x=eye.x+sin(a)*d;f.z=eye.z+cos(a)*d;f.yaw=a+PI+(hash(n,f.from+3)-.5)*1.1;f.bend=hash(n,f.from+4)*20;f.y=max(terrainAt(f.x,f.z),0)+kinds[f.kind].low+hash(n,f.from+5)*34;f.fresh=false};
  let round=1;
  return {
    flocks,jets,
    update(camera:T.Camera,dark:boolean,wet:boolean,evening:boolean){
      const now=time.value,dt=Number.isNaN(last)?0:max(0,min(.1,now-last));last=now;const eye=camera.position;
      birds.visible=!dark&&!wet;
      if(birds.visible){
        for(const f of flocks){
          const k=kinds[f.kind];if(f.fresh||hypot(f.x-eye.x,f.z-eye.z)>980)settle(f,eye,round++);
          f.yaw+=dt*(f.kind==="hawks"?.34:f.kind==="starlings"?.32*sin(now*.41+f.bend)+.16*sin(now*.93+f.bend):.035*sin(now*.09+f.bend));
          f.x+=sin(f.yaw)*f.speed*dt;f.z+=cos(f.yaw)*f.speed*dt;const want=max(terrainAt(f.x,f.z),0)+k.low+6*sin(now*.17+f.bend);f.y+=(want-f.y)*min(1,dt*.35);
          const ca=cos(f.yaw),sa=sin(f.yaw);
          for(let i=0;i<f.count;i++){
            const n=f.from+i,r=hash(n,7),q=hash(n,8),w=hash(n,9);let x=0,y=0,z=0,yaw=f.yaw,roll=0;
            if(f.kind==="geese"){const side=i%2?1:-1,rank=(i+1)>>1;x=side*rank*2.3+.35*sin(now*.7+n);z=-rank*2.5+.5*sin(now*.5+n*2);y=.35*sin(now*.9+n*1.3)}
            else if(f.kind==="starlings"){const a=now*(.55+.35*r)+n,wide=9+6*sin(now*.37+f.bend);x=cos(a+q*6)*wide*(.35+r)+3*sin(now*1.3+n);z=sin(a*.83+w*6)*wide*1.5*(.35+q);y=(w-.5)*9+4*sin(now*.9+x*.16);yaw+=.5*sin(a);roll=.5*sin(a*1.1)}
            else{const a=now*.34+i*2.1;x=cos(a)*(20+i*9);z=-sin(a)*(20+i*9);y=i*7+2*sin(now*.2+i);yaw=a+PI;roll=.34}
            if(f.kind==="hawks"){at.setXYZW(n,f.x+x,f.y+y,f.z+z,k.size)}else at.setXYZW(n,f.x+x*ca+z*sa,f.y+y,f.z-x*sa+z*ca,k.size*(.9+.2*r));
            way.setXYZW(n,yaw,k.beat*(.92+.16*q),n*1.9+r*6,roll);
          }
        }
        at.needsUpdate=way.needsUpdate=true;
      }
      if(fly.left<=0){fly.wait-=dt;jets.visible=false;if(fly.wait<=0&&dt>0){
        // They come in from one side, low enough to be recognised, and are gone within half a minute.
        const a=hash(++fly.pass,3)*2*PI,off=(hash(fly.pass,4)-.5)*380;fly.yaw=a+PI;fly.x=eye.x+sin(a)*1900+cos(a)*off;fly.z=eye.z+cos(a)*1900-sin(a)*off;fly.y=max(terrainAt(eye.x,eye.z),eye.y)+150+hash(fly.pass,5)*120;fly.left=6400;fly.wait=38+hash(fly.pass,6)*45}}
      else{const go=150*dt;fly.left-=go;fly.x+=sin(fly.yaw)*go;fly.z+=cos(fly.yaw)*go;jets.visible=!wet;jets.position.set(fly.x,fly.y+7*sin(now*.5),fly.z);jets.rotation.set(-.014*cos(now*.5),fly.yaw,.05*sin(now*.43),"YXZ");smoke.uniforms.dim.value.setRGB(...((dark?[.10,.12,.17]:evening?[1.05,.66,.50]:[.95,.97,1]) as [number,number,number]))}
    },
  };
}
