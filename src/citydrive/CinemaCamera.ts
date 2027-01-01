import {beside,nearestRoad,terrainAt} from "./OpenWorldMap.ts";
import {inWild} from "./WildMap.ts";

/** Exterior views that stand still beside the road and follow the car past, like a broadcast. */
export type CinemaSpot={x:number;y:number;z:number};
export type CinemaCar={x:number;y:number;z:number;yaw:number;vx:number;vz:number};
const {atan,cos,hypot,max,min,sin}=Math;
/** Height above the road for each shot in turn: at the kerb, at eye level, from a crane. */
const heights=[1.05,1.8,6.2,1.25,3.4];

/** Critically damped follower: reaches its goal without ever swinging past it. */
export function spring(now:number,speed:number,goal:number,omega:number,dt:number):[number,number]{
  const gap=now-goal,push=(speed+omega*gap)*dt,fade=Math.exp(-omega*dt);
  return [goal+(gap+push)*fade,(speed-omega*push)*fade];
}
/** The lens that keeps a car the same size in the picture, in degrees. */
export const zoomFor=(away:number,share=.30,wide=4.7,aspect=16/9)=>
  max(11,min(58,2*atan(wide/share/aspect/2/max(2,away))*180/Math.PI));

export function createCinema(kaido:()=>boolean){
  let spot:CinemaSpot|null=null,shot=0,closest=1e9,held=0,fov=40,fovRate=0;
  const aim={x:0,y:0,z:0,vx:0,vy:0,vz:0};
  function choose(car:CinemaCar){
    const speed=hypot(car.vx,car.vz),rolling=speed>2,dx=rolling?car.vx/speed:-sin(car.yaw),dz=rolling?car.vz/speed:-cos(car.yaw);
    const ahead=max(16,min(78,speed*1.9)),side=shot%2?1:-1,up=heights[shot%heights.length];shot++;closest=1e9;held=0;
    const px=car.x+dx*ahead,pz=car.z+dz*ahead,hit=kaido()&&!inWild(px,pz)?nearestRoad(px,pz,car.y):undefined;
    if(hit){
      // Stand at the kerb, on whichever side of this road the shot asks for.
      const deck=hit.road.deck[hit.index]===1,p=beside(hit.road,hit.index,side,deck||hit.road.rail[hit.index]?.35:1.5),ground=deck?hit.y:max(hit.y-.4,terrainAt(p.x,p.z));
      spot={x:p.x,y:ground+(deck?max(1.5,up):up),z:p.z};
    }else spot={x:px-dz*side*6,y:car.y+up,z:pz+dx*side*6};
  }
  return {
    cut(){spot=null},
    /** Returns where the lens stands, what it looks at and its field of view. */
    update(car:CinemaCar,aspect:number,dt:number){
      held+=dt;let fresh=false;
      const away=spot?hypot(spot.x-car.x,spot.z-car.z):1e9;closest=min(closest,away);
      // Cut once the car has gone by, or when nothing happens for a while.
      if(!spot||away>closest+32||away>130||held>9&&away>26){choose(car);fresh=true}
      const at=spot!,lead=.03,step=min(dt,.05),goal=[car.x+car.vx*lead,car.y+.62,car.z+car.vz*lead];
      if(fresh){aim.x=goal[0];aim.y=goal[1];aim.z=goal[2];aim.vx=car.vx;aim.vy=0;aim.vz=car.vz}
      // A camera operator keeps up, a touch late. Tight enough never to lose the car.
      const omega=24;[aim.x,aim.vx]=spring(aim.x-goal[0],aim.vx-car.vx,0,omega,step);aim.x+=goal[0];aim.vx+=car.vx;
      [aim.z,aim.vz]=spring(aim.z-goal[2],aim.vz-car.vz,0,omega,step);aim.z+=goal[2];aim.vz+=car.vz;[aim.y,aim.vy]=spring(aim.y,aim.vy,goal[1],6,step);
      // Zooming out takes a moment, so it begins before the car is close.
      const near=min(hypot(at.x-car.x,at.y-car.y,at.z-car.z),hypot(at.x-car.x-car.vx*.22,at.y-car.y,at.z-car.z-car.vz*.22)),wanted=zoomFor(near,.34,4.7,aspect);
      if(fresh){fov=wanted;fovRate=0}else [fov,fovRate]=spring(fov,fovRate,wanted,12,step);
      return {spot:at,aim,fov,fresh};
    },
  };
}
