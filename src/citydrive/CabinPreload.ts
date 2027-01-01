import {useEffect,type RefObject} from "react";
import {cabinPath,mayPreload,type Link} from "./CabinLayout";
import {modelReady,prepareCabin} from "./PorscheFiles";
import {partReady,shadersWarming,viewPrepared} from "./ShaderWarmup";
import {outside} from "./Vehicles";
import type {Controls} from "./DriveScene";
import type {Car} from "./physics";

const pause=(ms:number)=>new Promise<void>(done=>setTimeout(done,ms));
/** The next moment when a dropped frame is hardly seen: slow, or going straight at a steady pace. */
async function calmMoment(controls:RefObject<Controls>,stop:()=>boolean,longest=9000){
  const until=performance.now()+longest;
  while(!stop()&&performance.now()<until){
    const s=controls.current.here as unknown as {speed:number;yawRate:number;drift:number}|undefined;
    if(!shadersWarming()&&(!s||s.speed<12||Math.abs(s.yawRate)<.02&&!s.drift))return;
    await pause(120);
  }
}
/** Fetches, unpacks and prepares this car's cockpit during the drive, so the views from
 * inside open at once. `mount` puts it, unseen, into the scene. */
export function useCabinPreload(controls:RefObject<Controls>,ready:boolean,car:Car,mounted:RefObject<string|null>,mount:(path:string)=>void){
  useEffect(()=>{
    const path=cabinPath(car);if(!ready||!path)return;
    let gone=false;const stop=()=>gone;
    const device=navigator as Navigator&{connection?:Link;deviceMemory?:number};
    void (async()=>{
      // Let the first seconds of the drive settle before anything else is asked of the computer.
      await pause(1800);
      while(!gone&&shadersWarming())await pause(200);
      if(gone)return;
      if(!modelReady(path)){
        if(!mayPreload(path,device.connection,device.deviceMemory)||controls.current.quality==="low")return;
        await prepareCabin(car);
      }
      await calmMoment(controls,stop);if(gone)return;
      if(mounted.current!==path)mount(path);
      // New light, weather or quality needs new shaders, so keep the unseen side prepared as well.
      while(!gone){
        if(!shadersWarming()&&mounted.current===path&&!viewPrepared(outside(controls.current.mode)))await partReady("Cabin");
        await pause(1200);
      }
    })().catch(()=>{/* The view itself asks again, and says so if it cannot load. */});
    return ()=>{gone=true};
  },[controls,ready,car,mounted,mount]);
}
