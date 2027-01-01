import {dither} from "./SafeShading";
import * as T from "three";
import {seededRandom} from "./LookoutCorridor";

type Shader=Parameters<T.Material["onBeforeCompile"]>[0];
type Picture=CanvasImageSource&{width:number;height:number};
type Fringe=[number,number,number];

/** Copy a scan to a texture and give transparent texels a leafy colour, so
 * mipmaps never pull black fringes into the canopy. */
export function foliageTexture(image:Picture,fringe:(x:number,y:number)=>Fringe){
  const {width,height}=image,canvas=document.createElement("canvas");canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext("2d",{willReadFrequently:true})!;ctx.drawImage(image,0,0);
  const source=new Uint32Array(ctx.getImageData(0,0,width,height).data.buffer),data=new Uint32Array(source.length);
  const pack=([r,g,b]:Fringe)=>b<<16|g<<8|r,left=[0,.75].map(y=>pack(fringe(0,y))),right=[0,.75].map(y=>pack(fringe(.75,y)));
  for(let y=0;y<height;y++){
    const half=y*2<height?0:1,from=y*width,to=(height-1-y)*width;
    for(let x=0;x<width;x++){const c=source[from+x];data[to+x]=c>>>24<8?(x*2<width?left:right)[half]:c}
  }
  canvas.width=canvas.height=0;
  const texture=new T.DataTexture(new Uint8Array(data.buffer),width,height);
  texture.colorSpace=T.SRGBColorSpace;texture.generateMipmaps=true;
  texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter;texture.anisotropy=4;
  texture.needsUpdate=true;return texture;
}

/** The scan holds single twigs. A real branch carries dozens of them, so build
 * whole branches from small copies, the ones underneath lying in shade. */
function leafyBranches(image:Picture){
  const size=image.width,cell=size/2,canvas=document.createElement("canvas");canvas.width=canvas.height=size;
  const x=canvas.getContext("2d",{willReadFrequently:true})!,random=seededRandom(4127);
  x.drawImage(image,cell,cell,cell,cell,cell,cell,cell,cell);
  /** One twig at four depths, from shaded to sunlit. */
  const twigs=(col:number,row:number,small:number)=>[.66,.46,.24,0].map(dark=>{
    const c=document.createElement("canvas");c.width=c.height=small;const q=c.getContext("2d")!;
    q.drawImage(image,col*cell,row*cell,cell,cell,0,0,small,small);q.globalCompositeOperation="source-atop";q.fillStyle=`rgba(9,12,8,${dark})`;q.fillRect(0,0,small,small);return c;
  });
  const put=(set:HTMLCanvasElement[],depth:number,px:number,py:number,angle:number,scale:number,pivotX:number,pivotY:number)=>{
    const c=set[Math.max(0,Math.min(3,Math.floor(depth*4)))],s=c.width*scale;
    x.save();x.translate(px,py);x.rotate(angle);if(random()<.5)x.scale(1,-1);x.drawImage(c,-s*pivotX,-s*pivotY,s,s);x.restore();
  };
  const inside=(col:number,row:number,draw:()=>void)=>{x.save();x.beginPath();x.rect(col*cell+3,row*cell+3,cell-6,cell-6);x.clip();draw();x.restore()};
  // Cedar: twigs along side shoots that shorten towards the tip.
  inside(0,0,()=>{
    const set=twigs(0,0,Math.round(cell*.30)),mid=cell*.5;
    for(let layer=0;layer<3;layer++){
      if(layer===1){x.strokeStyle="#2c2118";x.lineWidth=cell*.011;x.beginPath();x.moveTo(0,mid);x.quadraticCurveTo(cell*.5,mid+cell*.02,cell*.86,mid);x.stroke()}
      for(let k=0;k<7;k++)for(const side of [-1,1]){
        // Uneven shoots leave gaps between them and a ragged outline.
        const t=(k+random())/7,span=cell*.40*Math.pow(1-t,.6)*Math.min(1,.3+t*4)*(.45+random()*.75),lean=(1.0-t*.6)*side;
        for(let q=0;q<2;q++){
          const out=span*(q*.5+.12)*(.8+random()*.5);
          put(set,layer*.3+random()*.3+q*.12,cell*(.03+t*.76)+out*Math.cos(lean),mid+out*Math.sin(lean),lean*(.8+random()*.5),.55+random()*.45,.06,.5);
        }
      }
    }
  });
  // Broadleaf: an uneven cluster with sky showing through its edge.
  inside(1,0,()=>{
    const set=twigs(1,0,Math.round(cell*.34));
    x.strokeStyle="#33291f";
    for(let k=0;k<30;k++){
      const t=k/30,a=k*2.39996+random(),r=cell*.42*Math.sqrt((k%10+random())/10)*(.55+.45*Math.abs(Math.sin(a*1.5+1)));
      const px=cell*1.5+Math.cos(a)*r,py=cell*.5+Math.sin(a)*r;
      if(k%2===0){x.lineWidth=cell*.004;x.beginPath();x.moveTo(cell*1.5,cell*.5);x.lineTo(px,py);x.stroke()}
      put(set,t*.95+random()*.15,px,py,random()*6.28,.34+random()*.36,.5,.5);
    }
  });
  // Pine: tufts of needles on shoots that rise from the foot of the card.
  inside(0,1,()=>{
    const set=twigs(0,1,Math.round(cell*.5)),foot=[cell*.5,cell*1.97];
    for(let layer=0;layer<3;layer++)for(let k=0;k<7;k++){
      const a=-Math.PI/2+(k/6-.5)*2.2+(random()-.5)*.3,far=cell*(.30+.44*random())*(1-.22*Math.abs(k/6-.5));
      const px=foot[0]+Math.cos(a)*far*1.02,py=foot[1]+Math.sin(a)*far*1.08;
      if(layer===0){x.strokeStyle="#33261c";x.lineWidth=cell*.006;x.beginPath();x.moveTo(foot[0],foot[1]);x.lineTo(px,py);x.stroke()}
      put(set,layer*.3+random()*.35,px,py,a+Math.PI/2+(random()-.5)*.6,.38+random()*.30,.5,.62);
    }
  });
  return canvas;
}

type Mesher={position:number[];normal:number[];uv:number[];color:number[]};
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
/** Atlas cells: 0 cedar bough, 1 broadleaf sprigs, 2 pine needles. */
type Leaf=0|1|2;
const corner=(m:Mesher,p:T.Vector3,n:T.Vector3,which:Leaf,u:number,v:number,shade:number)=>{
  m.position.push(p.x,p.y,p.z);m.normal.push(n.x,n.y,n.z);
  m.uv.push((which===1?.5:0)+.003+u*.494,(which===2?0:.5)+.003+v*.494);m.color.push(shade,shade,shade);
};
/** A leafy card, optionally bent along its length by its own weight. */
function spray(m:Mesher,origin:T.Vector3,along:T.Vector3,across:T.Vector3,which:Leaf,center:T.Vector3,shade:(p:T.Vector3)=>number,droop=0,parts=1){
  const face=V().crossVectors(along,across).normalize(),at=(u:number,v:number)=>{
    const p=origin.clone().addScaledVector(along,u).addScaledVector(across,v);p.y-=droop*u*u;return p;
  };
  const normal=(p:T.Vector3)=>{
    // Mostly the crown's rounded volume, with some of each spray's own plane.
    const n=p.clone().sub(center).normalize();n.y+=.35;n.normalize();
    return n.addScaledVector(face,(n.dot(face)<0?-1:1)*.72).normalize();
  };
  for(let k=0;k<parts;k++){
    const a=k/parts,b=(k+1)/parts;
    for(const [u,v] of [[a,0],[b,0],[b,1],[a,0],[b,1],[a,1]]){const p=at(u,v);corner(m,p,normal(p),which,u,v,shade(p))}
  }
}
function trunk(m:Mesher,a:T.Vector3,b:T.Vector3,ra:number,rb:number,sides:number,tone:Fringe,turns=1){
  const axis=b.clone().sub(a).normalize(),x=V(axis.y,-axis.x,.01).normalize(),z=V().crossVectors(axis,x);
  const ring=(k:number,o:T.Vector3,r:number)=>{const t=k/sides*Math.PI*2,n=x.clone().multiplyScalar(Math.cos(t)).addScaledVector(z,Math.sin(t));return {p:n.clone().multiplyScalar(r).add(o),n}};
  for(let k=0;k<sides;k++){
    const c=[ring(k,a,ra),ring(k+1,a,ra),ring(k+1,b,rb),ring(k,b,rb)];
    for(const i of [0,2,1,0,3,2]){
      const v=c[i];m.position.push(v.p.x,v.p.y,v.p.z);m.normal.push(v.n.x,v.n.y,v.n.z);
      m.uv.push(.504+(i===1||i===2?k+1:k)/sides*.49*turns,i>1?.495:.005);m.color.push(...tone);
    }
  }
}
/** Earth, needles or snow banked up round the foot of a trunk. It reaches well below the
 * ground, so that a tree on a slope never ends in the air. */
function mound(m:Mesher,wide:number,tone:Fringe){
  const sides=9,rings=[[.10,.016],[.52,.009],[1,-.042]] as const,at=(k:number,r:number,y:number)=>{const a=k/sides*Math.PI*2,w=wide*r*(1+.16*Math.sin(a*2+1)+.10*Math.sin(a*3));return V(Math.cos(a)*w,y,Math.sin(a)*w)};
  for(let j=0;j<2;j++)for(let k=0;k<sides;k++){
    const [ra,ya]=rings[j],[rb,yb]=rings[j+1],c=[at(k,ra,ya),at(k+1,ra,ya),at(k+1,rb,yb),at(k,rb,yb)];
    for(const i of [0,1,2,0,2,3]){const p=c[i],n=V(p.x,wide*(i>1?.9:2.4),p.z).normalize();m.position.push(p.x,p.y,p.z);m.normal.push(n.x,n.y,n.z);m.uv.push(.51+(i===1||i===2?k+1:k)/sides*.47,(i>1?.4:.1)+j*.05);m.color.push(...tone)}
  }
}
/** A palm frond: a drooping stem with two rows of narrow, hanging leaflets.
 * Its fibres come from the bark scan, turned green by the vertex colours. */
function frond(m:Mesher,crown:T.Vector3,turn:number,rise:number,length:number,age:number,random:()=>number){
  const out=V(Math.cos(turn),0,Math.sin(turn)),side=V(-Math.sin(turn),0,Math.cos(turn)),parts=22;
  const at=(t:number)=>crown.clone().addScaledVector(out,length*Math.cos(rise)*t).add(V(0,length*(Math.sin(rise)*t-(.42+.30*Math.cos(rise))*t*t),0));
  const push=(points:T.Vector3[],n:T.Vector3,tone:Fringe,v0:number)=>points.forEach((p,k)=>{
    m.position.push(p.x,p.y,p.z);m.normal.push(n.x,n.y,n.z);m.uv.push(.52+(k===1?.05:0)+v0*.4,.03+(k===2?.4:0));m.color.push(...tone);
  });
  const green:Fringe=age>.86?[2.5,1.75,.75]:[.62+.75*age,1.72-.15*age,.30+.1*age];
  for(let k=1;k<=parts;k++){
    const t=k/parts,p=at(t),q=at(t-1/parts),along=p.clone().sub(q).normalize();
    const w=.0042*(1.15-t);push([q.clone().addScaledVector(side,-w),q.clone().addScaledVector(side,w),p],V(0,1,0),[1.5,1.7,.7],.1);
    if(t<.14)continue;
    for(const s of [-1,1]){
      const reach=length*.34*Math.pow(Math.sin(Math.PI*(.10+.84*t)),.7)*(.85+random()*.3);
      const way=side.clone().multiplyScalar(s*.86).addScaledVector(along,.55).add(V(0,-.30-.35*t-random()*.2,0)).normalize();
      const tip=p.clone().addScaledVector(way,reach),wide=along.clone().multiplyScalar(.0068);
      const n=V().crossVectors(along,way).normalize();if(n.y<0)n.negate();n.addScaledVector(out,.25).normalize();
      const light=(.62+.38*t)*(.84+random()*.32);
      push([p.clone().sub(wide),p.clone().add(wide),tip],n,[green[0]*light,green[1]*light,green[2]*light],random()*.8);
    }
  }
}
/** Blossom is marked by a blue twice as strong as its green, and coloured in the shader. */
const blossomGlsl=`#include <color_fragment>
  {float petal_=step(vColor.g*1.6,vColor.b),lum_=dot(diffuseColor.rgb/max(vColor,vec3(.001)),vec3(.30,.58,.12));
  diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.80,.36,.50),vec3(.95,.70,.78),smoothstep(.04,.20,lum_))*(.50+2.9*lum_)*vColor.g,petal_);}`;
/** Unit-height trees: 0 cedar, 1 broadleaf, 2 red pine, 3 shrub, 4 palm, 5 cherry in blossom. */
function treeGeometry(kind:0|1|2|3|4|5){
  const m:Mesher={position:[],normal:[],uv:[],color:[]},random=seededRandom(71+kind*19);
  /** Sprays over an uneven shell. Inner and lower leaves sit in shade. */
  const mass=(center:T.Vector3,r:T.Vector3,count:number,size:number,which:Leaf,crown:T.Vector3,light:number)=>{
    for(let i=0;i<count;i++){
      const y=1-2*(i+.5)/count,ring=Math.sqrt(1-y*y),a=i*2.39996+random()*.5,shell=.5+.5*Math.sqrt(random());
      const d=V(Math.cos(a)*ring,y,Math.sin(a)*ring),p=d.clone().multiply(r).multiplyScalar(shell).add(center),s=size*(.75+random()*.5);
      const u=V(-d.z,(random()-.5)*.8,d.x).normalize(),v=V().crossVectors(d,u).normalize().applyAxisAngle(u,(random()-.5)*1.5);
      if(v.y<0){v.negate();u.negate()}
      const tone=light*(.24+.76*shell)*(.62+.38*(y+1)/2)*(.84+random()*.32);
      spray(m,p.addScaledVector(u,-s/2).addScaledVector(v,-s/2),u.multiplyScalar(s),v.multiplyScalar(s),which,crown,()=>tone);
    }
  };
  if(kind===4){
    // A slender, slightly leaning trunk with a swollen foot and leaf scars.
    const bend=(y:number)=>V(.055*y*y,y,.012*Math.sin(y*3)),rings=14;
    for(let k=0;k<rings;k++){const a=k/rings,b=(k+1)/rings,r=(t:number)=>.0135+.011*Math.pow(1-t,5)-.0025*t,tone=k%2?1.75:2.05;trunk(m,bend(-.02+a*.80),bend(-.02+b*.80),r(a)*1.05,r(b),8,[tone,tone*.95,tone*.88])}
    const crown=bend(.785);
    for(let k=0;k<26;k++){const age=k/25;frond(m,crown,k*2.39996+random()*.3,1.32-age*1.75,.30*(.82+random()*.3),age,random)}
  }else if(kind===0){
    const bark:Fringe=[1.5,1.34,1.22];
    mound(m,.050,[1.05,.80,.56]);trunk(m,V(0,-.05,0),V(.003,.5,0),.0185,.0115,9,bark);trunk(m,V(.003,.5,0),V(0,.985,0),.0115,.0015,6,bark);
    // Dead lower branches, then drooping boughs up to a narrow crown.
    for(let k=0;k<7;k++){const y=.12+k*.024,a=k*2.4;trunk(m,V(0,y,0),V(Math.cos(a)*.05,y+.004,Math.sin(a)*.05),.0022,.0006,3,[1.1,1,.95])}
    const levels=34;
    for(let level=0;level<levels;level++)for(let k=0;k<6;k++){
      if(random()<(level<9?.36:.12))continue;
      const t=(level+random()*.7)/levels,y=.235+t*.745,wide=(.150*Math.pow(1-t,.72)+.016)*(t<.12?.72+t*2.3:1)*(.55+random()*.75);
      const a=level*1.13+k*Math.PI/3+random()*.6,out=V(Math.cos(a),.16-t*.1+t*t*.75,Math.sin(a)).normalize();
      const side=V(-Math.sin(a),0,Math.cos(a)).applyAxisAngle(out,(random()-.5)*1.5),w=wide*.92+.014;
      const light=.92+.3*t;
      spray(m,V(0,y,0).addScaledVector(side,-w/2),out.multiplyScalar(wide*1.18),side.multiplyScalar(w),0,V(0,y-.07,0),
        p=>light*(.17+.83*Math.pow(Math.min(1,Math.hypot(p.x,p.z)/(wide+.02)),1.25)),wide*.60,2);
    }
  }else if(kind===1){
    const bark:Fringe=[1.75,1.95,2.2],crown=V(0,.56,0);
    mound(m,.070,[1.0,.86,.60]);trunk(m,V(0,-.06,0),V(.015,.36,.01),.024,.016,8,bark);
    const limbs=[[.24,.64,.05],[-.18,.70,.17],[-.15,.60,-.21],[.13,.74,-.17],[.02,.87,.03],[.14,.57,.23],[-.28,.54,.02],[-.05,.79,-.12],[.10,.80,.13],[.27,.50,-.14]];
    for(const [x,y,z] of limbs){
      trunk(m,V(.013,.3+random()*.08,.01),V(x,y,z),.011,.003,5,bark);
      const r=.118+random()*.06;mass(V(x,y,z),V(r,r*.70,r),38,.094,1,crown,1.25);
      // Thin twigs carry single sprays beyond the crown, so its outline is ragged.
      for(let q=0;q<5;q++){const a=random()*6.28,e=V(x+Math.cos(a)*r*1.25,y+(random()-.35)*r,z+Math.sin(a)*r*1.25);trunk(m,V(x,y,z),e,.0028,.0007,3,bark);mass(e,V(.034,.03,.034),4,.078,1,crown,1.3)}
    }
    mass(V(0,.60,0),V(.25,.19,.25),36,.115,1,crown,.66);
    // Roots flare where the trunk meets the ground.
    for(let k=0;k<5;k++){const a=k*1.2566+random()*.4;trunk(m,V(0,.045,0),V(Math.cos(a)*.052,-.02,Math.sin(a)*.052),.013,.006,5,bark)}
  }else if(kind===2){
    const bark:Fringe=[2.2,1.62,1.3],crown=V(.01,.66,0);
    mound(m,.058,[1.15,.84,.58]);trunk(m,V(0,-.05,0),V(.05,.5,.02),.0175,.0125,8,bark);trunk(m,V(.05,.5,.02),V(.012,.93,0),.0125,.003,6,bark);
    for(const [x,y,z,r] of [[.015,.93,0,.12],[.15,.8,.06,.13],[-.14,.77,.07,.135],[.06,.68,-.17,.13],[-.07,.6,.16,.12],[.19,.62,-.05,.11],[-.17,.63,-.1,.115],[.03,.82,.1,.11]]){
      trunk(m,V(.035,y-.08,.01),V(x,y-.01,z),.006,.0015,4,bark);
      mass(V(x,y,z),V(r,r*.38,r),29,.088,2,crown,1.25);
    }
  }else if(kind===5){
    // A short, dark, forked trunk below a wide and airy cloud of flowers.
    const bark:Fringe=[1.15,1.0,1.0],crown=V(0,.42,0),from=m.color.length;void from;
    trunk(m,V(0,-.03,0),V(.02,.20,.01),.038,.027,9,bark);
    const arms:[number,number,number,number][]=[];
    for(let k=0;k<9;k++){const a=k*2.39996+random()*.5,far=.24+.24*((k%3)/2)+random()*.07,y=.60+.24*random()-.16*((k%3)/2);arms.push([Math.cos(a)*far,y,Math.sin(a)*far,.17+random()*.05])}
    arms.push([.03,.86,.02,.19],[-.10,.80,.11,.17],[.12,.78,-.10,.17]);
    for(const [x,y,z,r] of arms){
      const fork=V(x*.42,.34+random()*.07,z*.42);trunk(m,V(.02,.19,.01),fork,.017,.010,5,bark);trunk(m,fork,V(x,y-.02,z),.010,.0022,5,bark);
      const start=m.color.length;mass(V(x,y,z),V(r,r*.62,r),46,.084,1,crown,1.14);
      for(let q=0;q<5;q++){const a=random()*6.28,e=V(x+Math.cos(a)*r*1.3,y+(random()-.3)*r*.9,z+Math.sin(a)*r*1.3);mass(e,V(.036,.03,.036),5,.062,1,crown,1.2)}
      for(let i=start;i<m.color.length;i+=3)m.color[i+2]*=2;
    }
  }else for(const [x,y,z,r] of [[0,.5,0,.42],[.32,.36,.1,.33],[-.3,.33,.16,.34],[.04,.34,-.34,.33]])mass(V(x,y,z),V(r,r*.9,r),36,.205,1,V(0,.1,0),1.1);
  const g=new T.BufferGeometry();
  for(const [name,size] of [["position",3],["normal",3],["uv",2],["color",3]] as const)g.setAttribute(name,new T.Float32BufferAttribute(m[name],size));
  g.computeBoundingSphere();return g;
}

/** Leaf normals describe the crown, so back faces must not flip them. Sunlight
 * also shines through thin leaves when the camera looks towards the sun. */
export function leafLighting(shader:Shader,through=.5,tone="vec3(1.05,1.06,.94)"){
  shader.fragmentShader=shader.fragmentShader
    .replace("#include <normal_fragment_begin>","float faceDirection=1.;vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;")
    .replace("#include <map_fragment>",`#include <map_fragment>
      vec2 leafTexel=vMapUv*vec2(textureSize(map,0));
      float leafMip=.5*log2(max(1.,max(dot(dFdx(leafTexel),dFdx(leafTexel)),dot(dFdy(leafTexel),dFdy(leafTexel)))));
      diffuseColor.a*=1.+leafMip*.25;
      // Summer leaves are far less vivid than a lit studio scan of them.
      diffuseColor.rgb=mix(vec3(dot(diffuseColor.rgb,vec3(.30,.58,.12))),diffuseColor.rgb,.80);
      // The scan was lit flat. Deepen the shade between its leaves.
      diffuseColor.rgb*=${tone}*(.50+1.02*smoothstep(.0,.13,dot(diffuseColor.rgb,vec3(.30,.58,.12))));`)
    .replace("#include <opaque_fragment>",`#if NUM_DIR_LIGHTS>0
        vec3 leafSun=directionalLights[0].direction,leafEye=normalize(vViewPosition);
        float leafGlow=.26*max(0.,-dot(normal,leafSun))+.34*pow(max(0.,-dot(leafEye,leafSun)),4.)+.05;
        outgoingLight+=diffuseColor.rgb*vec3(1.,1.02,.60)*directionalLights[0].color*leafGlow*${(through*.318).toFixed(3)};
      #endif
      #include <opaque_fragment>`);
}
/** No two trees share a green: some lean to olive, some to blue, and now and
 * then a broadleaf has begun to turn. Must match `leafHue` in the shader. */
export function leafTint(tone:number,kind:number,out:T.Color){
  const h=(tone*7.31)%1;
  if(kind===4)return out.setRGB(tone*(1.02+.05*h),tone*(.93+.10*h),tone*(.97+.06*h));
  if(kind===1&&h>.87)return out.setRGB(tone*1.75,tone*.98,tone*.42);
  return out.setRGB(tone*(1.16-.30*h),tone*(.97+.03*h),tone*(.74+.32*h));
}
const hueGlsl=`
  vec3 leafHue(float tone,float kind){float h=fract(tone*7.31);
    if(kind>3.5)return tone*vec3(1.02+.05*h,.93+.10*h,.97+.06*h);
    return tone*(kind>.5&&kind<1.5&&h>.87?vec3(1.75,.98,.42):vec3(1.16-.30*h,.97+.03*h,.74+.32*h));}`;
/** Ordered noise that dissolves a near model into its distant picture. */
const dissolve=`float treeNoise=fract(52.9829189*fract(dot(gl_FragCoord.xy+treeBeat*5.588238,vec2(.06711056,.00583715))));`;

/** Leafy trees, with palms in place of cedars, snow on the boughs and a breeze. */
export type ForestOptions={palm?:boolean;snow?:boolean;/** Snow only where the world is cold. */north?:boolean;time?:{value:number}};
const pictureUv="vec2((leaf.x+.5+(uv.x-.5)*.99*leaf.w)*.2,(leaf.z+uv.y)*.5)";
/** Snow settles on whatever faces the sky, in the near models and the pictures. */
const frosted=`#include <emissivemap_fragment>
  {float frost=smoothstep(.02,.80,inverseTransformDirection(normal,viewMatrix).y)*(.30+.70*smoothstep(.015,.075,dot(diffuseColor.rgb,vec3(.333))));
  diffuseColor.rgb=mix(diffuseColor.rgb*vec3(.60,.66,.72),vec3(.66,.74,.83),frost*.90);}`;

const atlases=new WeakMap<object,T.DataTexture>();
const icy=frosted.replace("frost*.90","frost*.90*treeCold").replace("diffuseColor.rgb*vec3(.60,.66,.72)","diffuseColor.rgb*mix(vec3(1.),vec3(.60,.66,.72),treeCold)");
const coldGlsl=(at:string)=>`(smoothstep(2130.,2420.,-${at}.y)*(1.-smoothstep(2050.,2500.,${at}.x)))`;

const albums=new WeakMap<T.WebGLRenderer,Map<boolean,{colour:T.WebGLRenderTarget;facing:T.WebGLRenderTarget;kinds:T.BufferGeometry[]}>>();
export function createForest(gl:T.WebGLRenderer,scan:Picture,hide:{value:number},sun:{value:T.Vector3},{palm=false,snow=false,north=false,time={value:0}}:ForestOptions={}){
  /** Picture width relative to tree height, by kind. */
  const widths=[palm?.78:.5,.98,.74,1.5,1.42];
  const widthGlsl=`(leaf.x<.5?${widths[0].toFixed(2)}:leaf.x<1.5?${widths[1].toFixed(2)}:leaf.x<2.5?${widths[2].toFixed(2)}:leaf.x<3.5?${widths[3].toFixed(2)}:${widths[4].toFixed(2)})`;
  const key=()=>"forest"+(palm?"-palm":"")+(snow?"-snow":north?"-north":""),still=matchMedia("(prefers-reduced-motion: reduce)").matches;
  // Every wood in the world shares these leaves, so they are drawn only once.
  let atlas=atlases.get(scan);if(!atlas)atlases.set(scan,atlas=foliageTexture(leafyBranches(scan),(x,y)=>x>.5?[44,58,28]:y>.5?[46,56,36]:[44,52,28]));
  let album=albums.get(gl);if(!album)albums.set(gl,album=new Map());const shared=album.get(palm),kinds=shared?.kinds??([palm?4:0,1,2,3,5] as const).map(treeGeometry);
  const material=new T.MeshLambertMaterial({map:atlas,vertexColors:true,side:T.DoubleSide,alphaTest:.42,alphaToCoverage:true});
  material.onBeforeCompile=s=>{
    leafLighting(s);s.uniforms.treeHide=hide;s.uniforms.treeBeat=dither;s.uniforms.treeTime=time;
    s.fragmentShader=s.fragmentShader.replace("#include <color_fragment>",blossomGlsl)
      // The bark scan also shapes the trunk: its dark cracks lie deeper than its plates.
      .replace("vec3 nonPerturbedNormal=normal;",`vec3 nonPerturbedNormal=normal;
        if(vMapUv.x>.502&&vMapUv.y<.498){float crack_=dot(texture2D(map,vMapUv).rgb,vec3(1.));vec3 px_=dFdx(-vViewPosition),py_=dFdy(-vViewPosition),rx_=cross(py_,normal),ry_=cross(normal,px_);float det_=dot(px_,rx_);
          normal=normalize(abs(det_)*normal-sign(det_)*(dFdx(crack_)*rx_+dFdy(crack_)*ry_)*.055);}`);
    if(snow||north)s.fragmentShader=s.fragmentShader.replace("#include <emissivemap_fragment>",north?icy:frosted).replace("#include <common>","#include <common>\nvarying float treeCold;");
    s.vertexShader=s.vertexShader.replace("#include <common>","#include <common>\nvarying float treeCold;varying float treeFar;uniform float treeTime;")
      .replace("#include <begin_vertex>","#include <begin_vertex>\n#ifdef USE_INSTANCING\ntreeFar=distance(cameraPosition.xz,instanceMatrix[3].xz);\ntreeCold="+coldGlsl("instanceMatrix[3].xz")+";\ntransformed.x+=position.y*position.y*"+(still?"0.":"(.0045*sin(treeTime*1.5+instanceMatrix[3].x*.13+instanceMatrix[3].z*.09)+.0016*sin(treeTime*4.1+position.z*30.))")+";\n#else\ntreeFar=0.;treeCold=0.;\n#endif");
    s.fragmentShader=s.fragmentShader.replace("#include <common>","#include <common>\nvarying float treeFar;uniform float treeHide,treeBeat;")
      .replace("#include <clipping_planes_fragment>",`#include <clipping_planes_fragment>\n${dissolve}\nif(treeNoise<max(smoothstep(treeHide-6.,treeHide,treeFar),1.-smoothstep(2.2,6.,length(vViewPosition))))discard; // Leaves never block the camera.`);
  };
  material.customProgramCacheKey=key;
  // Photograph every tree from two sides: colour, then surface direction.
  // Woods of the same kinds share one set of pictures, each as tall as a tree ever stands on a screen.
  const w=384,h=768,options={type:T.UnsignedByteType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,anisotropy:4} as const;
  const colour=shared?.colour??new T.WebGLRenderTarget(w*5,h*2,{...options,colorSpace:T.SRGBColorSpace}),facing=shared?.facing??new T.WebGLRenderTarget(w*5,h*2,options);
  if(!shared){
  album.set(palm,{colour,facing,kinds});
  // What lies in front only matters while the pictures are taken.
  const inFront=new T.DepthTexture(w*5,h*2);colour.depthTexture=facing.depthTexture=inFront;
  const flat=new T.MeshBasicMaterial({map:atlas,vertexColors:true,side:T.DoubleSide,alphaTest:.4,toneMapped:false,fog:false});
  flat.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace("#include <color_fragment>",blossomGlsl)};
  const relief=new T.ShaderMaterial({uniforms:{map:{value:atlas}},side:T.DoubleSide,
    vertexShader:"varying vec2 vUv;varying vec3 vN;void main(){vUv=uv;vN=mat3(modelMatrix)*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader:"varying vec2 vUv;varying vec3 vN;uniform sampler2D map;void main(){if(texture2D(map,vUv).a<.4)discard;gl_FragColor=vec4(normalize(vN)*.5+.5,1.);}"});
  const stage=new T.Scene(),view=new T.OrthographicCamera(-.5,.5,1,0,-5,5),model=new T.Mesh<T.BufferGeometry,T.Material>(kinds[0],flat);stage.add(model);
  const previous=gl.getRenderTarget(),clear=gl.getClearColor(new T.Color()).clone(),alpha=gl.getClearAlpha(),auto=gl.autoClear,shadows=gl.shadowMap.enabled;
  gl.shadowMap.enabled=false;
  try{
    for(const [target,paint,background] of [[colour,flat,"#2a3a18"],[facing,relief,"#8080ff"]] as const){
      model.material=paint;gl.setClearColor(new T.Color(background),0);gl.setRenderTarget(target);gl.autoClear=false;gl.clear();target.scissorTest=true;
      for(let k=0;k<5;k++)for(let v=0;v<2;v++){
        model.geometry=kinds[k];model.rotation.y=v*Math.PI/2;view.left=-widths[k]/2;view.right=widths[k]/2;view.updateProjectionMatrix();
        target.viewport.set(k*w,v*h,w,h);target.scissor.set(k*w,v*h,w,h);gl.setRenderTarget(target);gl.render(stage,view);
      }
      target.scissorTest=false;target.viewport.set(0,0,w*5,h*2);
    }
  }finally{gl.autoClear=auto;gl.setClearColor(clear,alpha);gl.setRenderTarget(previous);gl.shadowMap.enabled=shadows}
  flat.dispose();relief.dispose();colour.depthTexture=facing.depthTexture=null;inFront.dispose();
  }

  const cards=new T.MeshLambertMaterial({map:colour.texture,alphaTest:.4,alphaToCoverage:true});
  cards.customProgramCacheKey=key;
  cards.onBeforeCompile=s=>{
    leafLighting(s);if(snow||north)s.fragmentShader=s.fragmentShader.replace("#include <emissivemap_fragment>",north?icy:frosted).replace("#include <common>","#include <common>\nvarying float treeCold;");s.uniforms.treeHide=hide;s.uniforms.treeBeat=dither;s.uniforms.treeFacing={value:facing.texture};
    s.vertexShader=s.vertexShader.replace("#include <common>","#include <common>\nattribute vec4 tree,leaf;uniform float treeHide,treeBeat;varying float treeCold;varying float cardFar,cardMirror;varying vec3 cardTone;\n"+hueGlsl+"\nvarying vec3 cardRight,cardEye;")
      .replace("#include <uv_vertex>",`#include <uv_vertex>\nvMapUv=${pictureUv};cardTone=leafHue(leaf.y,leaf.x);cardMirror=leaf.w;`)
      .replace("#include <beginnormal_vertex>",`treeCold=${coldGlsl("tree.xz")};vec2 toEye=cameraPosition.xz-tree.xz;cardFar=length(toEye);toEye/=max(cardFar,.01);
        cardRight=vec3(toEye.y,0.,-toEye.x);cardEye=vec3(toEye.x,0.,toEye.y);vec3 objectNormal=cardEye;`)
      .replace("#include <begin_vertex>",`vec3 transformed=tree.xyz+(cardRight*position.x*${widthGlsl}+vec3(0.,position.y,0.))*tree.w*step(treeHide-6.,cardFar);`);
    s.fragmentShader=s.fragmentShader.replace("#include <common>","#include <common>\nuniform sampler2D treeFacing;uniform float treeHide,treeBeat;varying float cardFar,cardMirror;varying vec3 cardTone,cardRight,cardEye;")
      .replace("float faceDirection=1.;vec3 normal=normalize(vNormal);",`float faceDirection=1.;vec3 pictured=texture2D(treeFacing,vMapUv).xyz*2.-1.;
        vec3 normal=normalize((viewMatrix*vec4(cardRight*pictured.x*cardMirror+vec3(0.,pictured.y,0.)+cardEye*pictured.z,0.)).xyz);`)
      .replace("#include <clipping_planes_fragment>",`#include <clipping_planes_fragment>\n${dissolve}\nif(treeNoise>=smoothstep(treeHide-6.,treeHide,cardFar))discard;`)
      .replace("#include <color_fragment>","#include <color_fragment>\ndiffuseColor.rgb*=cardTone;");
  };
  // Shadow casters: the same pictures turned towards the sun, two triangles each.
  const unseen=new T.MeshBasicMaterial({map:colour.texture,alphaTest:.4,side:T.DoubleSide,colorWrite:false,depthWrite:false});
  unseen.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace("#include <project_vertex>","vec4 mvPosition=vec4(0.);gl_Position=vec4(2.,2.,2.,1.);")};
  const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,map:colour.texture,alphaTest:.4,side:T.DoubleSide});
  depth.customProgramCacheKey=key;
  depth.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace("#include <map_fragment>","diffuseColor.a*=textureLod(map,vMapUv,3.6).a*1.12;");
    s.uniforms.treeSun=sun;
    s.vertexShader=s.vertexShader.replace("#include <common>","#include <common>\nattribute vec4 tree,leaf;uniform vec3 treeSun;")
      .replace("#include <uv_vertex>",`#include <uv_vertex>\nvMapUv=${pictureUv};`)
      .replace("#include <begin_vertex>",`vec2 toSun=normalize(treeSun.xz);vec3 transformed=tree.xyz+(vec3(toSun.y,0.,-toSun.x)*position.x*${widthGlsl}+vec3(0.,position.y,0.))*tree.w;`);
  };
  return {kinds,material,cards,unseen,depth,dispose(){for(const d of [material,cards,unseen,depth])d.dispose()}};
}

/** Tall roadside grass from scanned tufts. */
export const grassTexture=(scan:Picture)=>foliageTexture(scan,()=>[92,108,46]);
