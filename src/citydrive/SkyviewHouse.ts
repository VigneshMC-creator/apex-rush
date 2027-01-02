import * as T from "three";
import {Merge} from "./OpenWorldBuild";
import {homeHill,homeYard} from "./OpenWorldMap";

type Shader={uniforms:Record<string,{value:unknown}>;vertexShader:string;fragmentShader:string};
/** A modern house on the edge of the hill: a long base of concrete and glass, a second floor that
 * reaches out over the terrace, wooden louvres, a pool that seems to run over the edge. */
export function createHouse(world:T.Group,keep:<V extends {dispose():void}>(v:V)=>V,props:T.Material,night:{value:number},time:{value:number}){
  const m=new Merge(),lit=new Merge(),glass=new Merge(),y=homeHill.top,concrete="#c9c6bf",dark="#33363a",white="#eeece7",wood="#8a5f3c",stone="#9b968c";
  const b=(x:number,h:number,z:number,w:number,t:number,d:number,c:string,into=m)=>into.box(x,y+h,z,w,t,d,c);
  // Yard of large slabs, with a planted strip and low lamps along it.
  b(homeYard.x,-.35,homeYard.z,homeYard.halfX*2,.39,homeYard.halfZ*2,stone);for(let i=0;i<10;i++)b(homeYard.x-homeYard.halfX+2+i*4,.04,homeYard.z,.05,.006,homeYard.halfZ*2,"#6f6b63");for(let k=-2;k<=2;k++)b(homeYard.x,.04,homeYard.z+k*4.2,homeYard.halfX*2,.006,.05,"#6f6b63");
  for(let i=0;i<7;i++){const x=homeYard.x-15+i*5;b(x,.04,homeYard.z-homeYard.halfZ+.5,.14,.6,.14,dark);b(x,.5,homeYard.z-homeYard.halfZ+.5,.16,.10,.16,"#ffe2ad",lit)}
  for(let i=0;i<11;i++)m.bush(homeYard.x-18+i*3.6,y,homeYard.z-homeYard.halfZ-.7,2.6,.9+.3*(i%3),1.3,["#4f7a3f","#5c8a48","#456c38"][i%3],0,i%2?"#e9dfe6":"",i);
  // Ground floor: 26 by 11 metres, the garage on the left and glass towards the view.
  const gx=-796,gz=-327;b(gx,0,gz,26,.18,11,white);b(gx,3.45,gz,26.4,.34,11.4,white);b(-805,.18,gz,8,3.27,11,concrete);b(-783.2,.18,gz,.4,3.27,11,concrete);b(-792,.18,-332.3,18,3.27,.35,concrete);
  for(let i=0;i<4;i++)b(-805,.2+i*.72,-332.56,6.6,.66,.08,"#4a4e52");for(let i=0;i<9;i++)b(-805-3.1+i*.775,.2,-332.62,.03,2.85,.03,"#3a3d40");b(-795.4,.18,-332.55,1.5,2.5,.10,wood);b(-794.78,1.1,-332.64,.05,.9,.05,"#d9dcdd");b(-797.2,.9,-332.52,.5,.34,.05,"#ffe2ad",lit);
  for(let i=0;i<22;i++)b(-792.6+i*.42,.18,-332.6,.12,3.27,.16,wood);
  for(let i=0;i<=6;i++)b(-800.8+i*2.9,.18,-321.55,.09,3.27,.14,dark);b(-792.1,1.8,-321.5,17.4,3.2,.05,"#9fc0cf",glass);
  // What can be seen through the glass: a lit room with a long sofa, a table and a kitchen.
  b(-792,.19,-327,17,.02,10,"#b08a5e");b(-792,3.38,-327,16.6,.05,9.6,"#fff1d6",lit);b(-797,.2,-325.5,4.2,.45,1.1,"#6f7478");b(-797,.6,-326,4.2,.5,.25,"#6f7478");b(-791,.2,-326,2.6,.72,1.1,"#5b4632");for(const x of [-792.1,-791.3,-790.5,-789.9])for(const z of [-327,-325])b(x,.2,z,.42,.85,.42,"#2c2f32");b(-786,.2,-328.5,.8,.95,4.6,white);b(-786,1.15,-328.5,.9,.05,4.7,dark);b(-792,1.2,-332.05,3.4,1.5,.06,"#31566b");
  // Upper floor: shifted to the east and out over the terrace.
  const ux=-790,uz=-323.6;b(ux,3.95,uz,24,.30,9.6,white);b(ux,7.3,uz,25.4,.36,11,white);b(ux,7.66,uz,24.6,.10,10.2,"#7d7f7f");b(-801.8,4.25,uz,.4,3.05,9.6,white);b(ux,4.25,-328.25,24,3.05,.3,concrete);for(let i=0;i<30;i++)b(-800.6+i*.36,4.25,-328.5,.10,3.05,.18,wood);
  for(let i=0;i<=8;i++)b(-801.6+i*2.95,4.25,-318.95,.08,3.05,.12,dark);b(ux,5.75,-318.9,23.6,3.0,.05,"#9fc0cf",glass);b(-778.1,5.75,uz,.05,3.0,9.2,"#9fc0cf",glass);b(ux,7.2,uz,23,.05,8.6,"#ffeccb",lit);b(ux,4.26,uz,23.4,.02,9,"#a98258");
  b(-797,4.28,-324,2.1,.5,2.2,"#e6e2da");b(-797,4.7,-325.1,2.1,.8,.12,"#5b4632");b(-786,4.28,-322.6,2.6,.42,1,"#8b3b32");b(-786,4.6,-323.1,2.6,.5,.2,"#8b3b32");b(-779.6,4.28,-326,1.2,2.2,.4,wood);
  // Two slender columns, and a stair without risers.
  for(const x of [-800.6,-779.2])b(x,.1,-318.3,.24,3.85,.24,dark);for(let i=0;i<12;i++)b(-782+.0,.25+i*.31,-331+i*.42,1.3,.07,.36,"#d9d5cc");
  // Terrace with deck boards, pool, loungers, fire bowl and a parapet of glass.
  b(-795,-.45,-317.4,34,.53,8.4,"#bdb6a8");for(let i=0;i<28;i++)b(-795,.08,-321.3+i*.28,33.6,.014,.24,i%2?"#a47a50":"#9a7048");b(-788,.02,-315.6,15,.075,4.2,"#d8d4cb");
  b(-804.6,.1,-317,.9,.35,.9,dark);b(-804.6,.42,-317,.5,.12,.5,"#ffb25e",lit);for(const x of [-808.8,-800.6]){b(x,.1,-316.8,.8,.30,2,"#dcd8ce");b(x,.38,-317.7,.8,.5,.14,"#dcd8ce")}
  for(let i=0;i<=11;i++)b(-811.9+i*3.07,.1,-313.35,.05,1.05,.05,"#c9cdd0");b(-795,.62,-313.35,33.8,1.0,.03,"#b9d3dd",glass);for(const x of [-811.9,-778.1])b(x,.62,-317.4,.03,1.0,8.1,"#b9d3dd",glass);
  for(const [x,z] of [[-814.5,-324],[-814.2,-329],[-776,-329],[-775.4,-322]] as const){b(x,-.1,z,1.3,.7,1.3,white);m.bush(x,y+.55,z,1.5,2.2,1.5,"#50743f",.4,"",x|0)}
  const solid=new T.Mesh(keep(m.geometry()),props);solid.castShadow=solid.receiveShadow=true;
  const lamps=keep(new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}));lamps.name="House lights";lamps.onBeforeCompile=(s:Shader)=>{s.uniforms.lampNight=night;s.fragmentShader=s.fragmentShader.replace("#include <common>","#include <common>\nuniform float lampNight;").replace("#include <color_fragment>","#include <color_fragment>\ndiffuseColor.rgb*=mix(.55,1.5,lampNight);")};
  const panes=keep(new T.MeshStandardMaterial({color:"#a9c4d0",roughness:.04,metalness:.35,transparent:true,opacity:.30,depthWrite:false,envMapIntensity:1.5}));panes.name="House glass";
  // The pool: clear water with slow light moving over its floor.
  const water=keep(new T.MeshStandardMaterial({color:"#1f8fa6",roughness:.05,metalness:.1,envMapIntensity:1.4}));water.name="Pool";
  water.onBeforeCompile=(s:Shader)=>{s.uniforms.poolTime=time;s.uniforms.poolNight=night;s.vertexShader=s.vertexShader.replace("#include <common>","#include <common>\nvarying vec3 poolAt;").replace("#include <begin_vertex>","#include <begin_vertex>\npoolAt=position;");
    s.fragmentShader=s.fragmentShader.replace("#include <common>","#include <common>\nuniform float poolTime,poolNight;varying vec3 poolAt;\nfloat ripple(vec2 p){float a=0.;for(int i=0;i<3;i++){float k=float(i);p+=.35*sin(p.yx*1.7+poolTime*(.5+.2*k)+k*2.1);a+=abs(sin(p.x*1.3+p.y*.9+k));}return a/3.;}")
      .replace("#include <color_fragment>","#include <color_fragment>\nfloat net_=pow(1.-ripple(poolAt.xz*1.6),5.);diffuseColor.rgb+=vec3(.35,.55,.55)*net_;")
      .replace("#include <emissivemap_fragment>","#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(.05,.42,.50)*poolNight*(.55+net_);")
      .replace("#include <normal_fragment_maps>","#include <normal_fragment_maps>\nnormal=normalize(normal+(viewMatrix*vec4(.035*sin(poolAt.x*5.+poolTime*1.3),0.,.035*sin(poolAt.z*6.-poolTime*1.1),0.)).xyz);")};
  const pool=new T.Mesh(keep(new T.PlaneGeometry(14.2,3.5).rotateX(-Math.PI/2).translate(-788,y+.115,-315.6)),water);pool.receiveShadow=true;
  const windows=new T.Mesh(keep(glass.geometry()),panes);windows.renderOrder=870;
  const all=new T.Group();all.name="Skyview House";all.add(solid,new T.Mesh(keep(lit.geometry()),lamps),pool,windows);world.add(all);
  return {update(camera:T.Camera){const d=Math.hypot(camera.position.x+800,camera.position.z+340);all.visible=d<2600;pool.visible=windows.visible=d<700}};
}
