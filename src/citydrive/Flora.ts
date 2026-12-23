import * as T from "three";
import type {Controls} from "./DriveScene";
import type {ForestOptions} from "./Forest";
import {createGrass,type Tuft} from "./Grass";
import type {Drive} from "./physics";
import type {Scans} from "./Scans";
import {skyDirection} from "./SkyDirection";
import {createWoods} from "./Woods";

/** Trees and grass for one region, with one update a frame. */
export function createFlora(gl:T.WebGLRenderer,scans:Pick<Scans,"foliage"|"grass">,options:ForestOptions&{
  tint?:T.Color;
  /** 1 for bleached, dead stalks: the tint alone then gives the colour. */
  dead?:number;grass?:(x:number,z:number,tone:number,out:Tuft)=>void;
}={}){
  const woods=createWoods(gl,scans.foliage,options),car={value:new T.Vector4()},group=new T.Group();group.name="Flora";group.add(woods.group);
  const grass=options.grass&&createGrass(scans.grass,woods.time,car,options.grass,options.tint,options.dead);if(grass)group.add(grass.mesh);
  return {
    group,plant:woods.plant,fell:woods.fell,
    /** Returns true when the trees that cast shadows have changed. */
    update(s:Drive,c:Controls,now:number){
      car.value.set(s.x+Math.sin(s.yaw)*2.2,s.z+Math.cos(s.yaw)*2.2,s.yaw,0);
      woods.sun.value.set(...skyDirection(c.time)).normalize();
      if(grass){grass.mesh.visible=c.quality!=="low";if(grass.mesh.visible)grass.update(s.x,s.z)}
      return woods.update(s.x,s.z,c.quality,now);
    },
    dispose(){woods.dispose();grass?.dispose()},
  };
}
