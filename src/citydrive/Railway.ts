export const railwayCrossings={
  dunes:{z:-5450,name:"Red Mesa Railway",offset:0},
  snow:{z:-14800,name:"Glacier Railway",offset:13}
} as const;
export type RailwayMap=keyof typeof railwayCrossings;
export function railwaySpec(map:string){
  return map==="dunes"||map==="snow"?railwayCrossings[map]:undefined;
}
const smooth=(t:number)=>{const v=Math.max(0,Math.min(1,t));return v*v*(3-2*v)};
export function railwayState(map:string,time:number){
  const spec=railwaySpec(map);
  if(!spec)return;
  const phase=((time+spec.offset)%36+36)%36;
  const closed=phase<10;
  const gate=closed?Math.min(smooth(phase/1.25),smooth((10-phase)/1.25)):0;
  const trainPhase=phase>=34?phase-36:phase;
  return {...spec,phase,closed,gate,wait:closed?Math.ceil(10-phase):0,
    trainActive:trainPhase<13,trainOffset:(trainPhase-5)*28};
}
export function crossingGrade(map:string,z:number,height:(z:number)=>number){
  const crossing=railwaySpec(map);
  if(!crossing||Math.abs(z-crossing.z)>=16)return height(z);
  const t=smooth((Math.abs(z-crossing.z)-4)/12);
  return height(crossing.z)*(1-t)+height(z)*t;
}
export function railwayLandBlend(map:string,z:number,offset:number){
  const crossing=railwaySpec(map);
  if(!crossing)return 0;
  return smooth((Math.abs(offset)-6)/8)*(1-smooth((Math.abs(z-crossing.z)-4)/16))*(1-smooth((Math.abs(offset)-275)/35));
}
