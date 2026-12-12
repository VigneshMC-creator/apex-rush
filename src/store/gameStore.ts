import {create} from 'zustand';
export type CarId='porsche'|'amg';
export type CameraMode='chase'|'cockpit';
type State={vehicle:CarId,camera:CameraMode,speed:number,quality:'medium'|'high',setVehicle:(v:CarId)=>void,toggleCamera:()=>void,setSpeed:(v:number)=>void};
export const useGameStore=create<State>(set=>({vehicle:'porsche',camera:'chase',speed:0,quality:'high',setVehicle:vehicle=>set({vehicle,speed:0}),toggleCamera:()=>set(s=>({camera:s.camera==='chase'?'cockpit':'chase'})),setSpeed:speed=>set({speed})}));
