/** The house on the highest hill: where everything stands. Plain numbers only, so that the land,
 * the walls, the picture and the tests all work from the same plan. In the comments east is +x and south +z. */
const {abs,atan2,cos,hypot,log,max,min,PI,sin,exp}=Math;
export const homeHill={x:-800,z:-360,top:440,flat:84,foot:662};
const {x:X,z:Z}=homeHill;
export type Area={x:number;z:number;halfX:number;halfZ:number};
const area=(u0:number,u1:number,v0:number,v1:number):Area=>({x:X+(u0+u1)/2,z:Z+(v0+v1)/2,halfX:(u1-u0)/2,halfZ:(v1-v0)/2});

/** How high the hill stands at a distance from its middle: a level top, then even sides. */
export const homeSlope=(r:number)=>{const d=max(0,r-homeHill.flat);return homeHill.top-.56*d*d/(d+15)};
/** Distance from the middle as the land sees it. In the south the edge lies right behind the terrace, for the view. */
export const homeReach=(x:number,z:number)=>hypot(x-X,z>Z?(z-Z)*1.13:z-Z);
/** From the hairpin of the pass about twice round the hill. It reaches the top in the east, and only
 * there, level with the yard, so that it never cuts into the ground beside the house. */
export function homeRoad(){
  const from:[number,number]=[-172,-150],dx=from[0]-X,dz=from[1]-Z,r0=hypot(dx,dz),a0=atan2(dz,dx),whole=4*PI-.10-a0,pull=log(r0/88)/whole,out:[number,number][]=[from];
  for(let t=.16;t<whole;){const r=r0*exp(-pull*t);out.push([X+cos(a0+t)*r,Z+sin(a0+t)*r]);t+=max(.10,min(.34,52/r))}
  out.push([X+87,Z-6],[X+83,Z+12],[X+72,Z+24],[X+57,Z+27.5],[X+42,Z+28]);return out;
}
/** The yard the road leads into, the house, and what lies around it. */
export const yard=area(-22,41,7,43.7),garage=area(0,16,44,56),living=area(-28,0,44,56),terrace=area(-29,11,56,74),pool=area(-24,-5,66.2,72.4),court=area(-56,-40,-36,-6),lounge={x:X+22,z:Z+62,r:7.2},fountain={x:X+8,z:Z-30,r:3.4},grill=area(0,10,57,62);
/** Paths through the garden, as strips between two points with half a width. */
export const paths:{from:[number,number];to:[number,number];half:number}[]=[[[8,7],[8,-24],1.3],[[8,-36],[8,-62],1.3],[[2,-30],[-38,-22],1.1],[[14,-30],[40,-30],1.1],[[-28,26],[-22,26],1.2],[[-28,26],[-34,-6],1.2],[[11,62],[16,62],1.1]].map(([a,b,half])=>({from:[X+(a as number[])[0],Z+(a as number[])[1]],to:[X+(b as number[])[0],Z+(b as number[])[1]],half:half as number}));
export const pavilion={x:X+44,z:Z-30,r:3.6};
const inside=(a:Area,x:number,z:number,room=0)=>abs(x-a.x)<a.halfX+room&&abs(z-a.z)<a.halfZ+room;
const along=(p:typeof paths[number],x:number,z:number)=>{const dx=p.to[0]-p.from[0],dz=p.to[1]-p.from[1],l=dx*dx+dz*dz,t=max(0,min(1,((x-p.from[0])*dx+(z-p.from[1])*dz)/l));return hypot(x-p.from[0]-dx*t,z-p.from[1]-dz*t)-p.half};
/** On something hard: paving, deck, court or path. Nothing grows here and a car rolls as on concrete. */
export function atHome(x:number,z:number){
  if(hypot(x-X,z-Z)>homeHill.flat+2)return false;
  return [yard,garage,living,terrace,court].some(a=>inside(a,x,z))||hypot(x-lounge.x,z-lounge.z)<lounge.r||hypot(x-fountain.x,z-fountain.z)<fountain.r+1.6||hypot(x-pavilion.x,z-pavilion.z)<pavilion.r||paths.some(p=>along(p,x,z)<0);
}
/** The mown lawn between the trees. */
export const homeLawn=(x:number,z:number)=>hypot(x-X,z-Z)<homeHill.flat-1;

/** Three garage doors towards the yard. A closed one is a wall, an open one is not. */
export const doorWide=4.5,doorHigh=2.75;
export const garageDoors=[2.75,8,13.25].map(u=>({x:X+u,z:Z+44.1,halfX:doorWide/2,halfZ:.12,wide:doorWide/2}));
/** The gate across the road. Its two leaves slide apart. */
export const gate={x:X+58,z:Z+27.4,halfX:.14,halfZ:6,wide:6};
/** What stops a car. Doors and gate are in the list as well and change their size when they move. */
export const homeWalls:Area[]=[
  area(-28,0,44,44.4),area(-28,-27.6,44,56),area(-28,0,55.6,56),area(0,.35,44,56),area(15.65,16,44,56),area(0,16,55.65,56),area(5.2,5.55,44,44.4),area(10.45,10.8,44,44.4),area(0,.5,44,44.4),area(15.5,16,44,44.4),
  area(-29,11,73.9,74.1),area(-29.1,-28.9,56,74),area(10.9,11.1,56,60.6),area(10.9,11.1,63.4,74),
  {x:fountain.x,z:fountain.z,halfX:2.5,halfZ:2.5},area(-48.6,-47.4,-37.4,-36.4),area(-48.6,-47.4,-5.6,-4.6),{x:pavilion.x,z:pavilion.z,halfX:2.6,halfZ:2.6},
  {x:gate.x,z:gate.z-7.2,halfX:.6,halfZ:.9},{x:gate.x,z:gate.z+7.2,halfX:.6,halfZ:.9},...garageDoors,gate,
];
/** Where the owner's cars stand, nose towards the house. `yaw` is that of a driven car. */
export const homeSlots=[-15,-9.2,-3.4,2.4].map(u=>({x:X+u,z:Z+14.5,yaw:PI}));
export const homeCarSolids:Area[]=homeSlots.map(s=>({x:s.x,z:s.z,halfX:.98,halfZ:2.25}));

/** Trees and shrubs, as kind (1 broadleaf, 2 pine, 3 shrub, 4 cherry), place and height. */
export const homeTrees:{kind:0|1|2|3|4;x:number;z:number;height:number}[]=[];
{
  const put=(kind:0|1|2|3|4,u:number,v:number,height:number)=>{if(!atHome(X+u,Z+v))homeTrees.push({kind,x:X+u,z:Z+v,height})};
  for(const [u,v,h] of [[-4,-20,6.4],[20,-20,6.8],[-6,-42,7.2],[22,-42,6.6],[2,-52,6.2],[15,-54,6.9],[30,-22,6.0],[-24,-8,6.6],[-30,16,5.8]])put(4,u,v,h);
  for(const [u,v,h] of [[-22,-58,10],[34,-58,11],[52,-46,10],[64,-22,9.5],[-66,-12,10],[-64,10,9.5],[-60,30,9],[54,-6,8.5]])put(1,u,v,h);
  for(const [u,v,h] of [[-38,-62,13],[-52,-50,12],[-8,-72,13],[18,-74,12.5],[44,-66,12],[68,-38,11]])put(2,u,v,h);
  // A hedge follows the rim on three sides and leaves the south open to the view.
  for(let a=-3.45;a<.10;a+=.052){const q=a>-.95?72:79,u=cos(a)*q,v=sin(a)*q;if(v<34&&a<-.02)put(3,u,v,1.5+.35*abs(sin(a*17)))}
  for(let v=-34;v<=-8;v+=3.2)put(3,-58.4,v,1.5);for(let u=-20;u<=38;u+=2.9)if(abs(u-8)>2.6)put(3,u,5,1.1);
  for(let k=0;k<14;k++){const a=k/14*2*PI;put(3,8+cos(a)*8.6,-30+sin(a)*8.6,.9)}for(const [u,v] of [[18.6,47],[18.8,50],[19,53],[-31,47],[-31,51],[-31,55]])put(3,u,v,1.7);
}

/** What the driver can do here right now. */
export type HomeOffer={id:string;title:string;text:string};
export function homeOffer(x:number,z:number,speed:number,doors:readonly boolean[],cars:readonly string[]):HomeOffer|undefined{
  if(abs(x-X)>90||abs(z-Z)>90||speed>14)return;
  let best=-1,near=4.6;homeSlots.forEach((s,i)=>{const d=max(0,hypot(x-s.x,(z-s.z)*.62));if(d<near){near=d;best=i}});
  if(best>=0)return {id:"car"+best,title:cars[best],text:"Press K or tap to drive this car"};
  const k=garageDoors.findIndex(d=>abs(x-d.x)<d.wide+.4&&abs(z-d.z)<12);
  if(k>=0)return {id:"door"+k,title:"GARAGE DOOR "+(k+1),text:doors[k]?"Press K or tap to close":"Press K or tap to open"};
}
const towards=(at:number,goal:number,up:number,down:number)=>at<goal?min(goal,at+up):max(goal,at-down);
/** Doors and gate move at the pace of a motor, and are only a wall while they are shut. */
export class HomeDoors{
  readonly want=[false,false,false];readonly at=[0,0,0];gate=0;
  toggle(k:number){this.want[k]=!this.want[k]}
  step(dt:number,x:number,z:number){
    if(!(dt>0))return;dt=min(dt,.1);
    garageDoors.forEach((d,k)=>{
      // A door never comes down on a car that stands under it.
      const under=abs(x-d.x)<d.wide+1&&abs(z-d.z)<3.2,goal=this.want[k]||under&&this.at[k]>.3?1:0;this.at[k]=towards(this.at[k],goal,dt*.42,dt*.36);d.halfX=this.at[k]>.72?0:d.wide;d.halfZ=this.at[k]>.72?0:.12;
    });
    const open=hypot(x-gate.x,z-gate.z)<24?1:0;this.gate=towards(this.gate,open,dt*.55,dt*.40);const shut=this.gate<.62;gate.halfX=shut?.14:0;gate.halfZ=shut?gate.wide:0;
  }
}
/** The doors and the gate in the world. What moves them, what they look like and what they stop is one and the same. */
export const homeDoors=new HomeDoors();
