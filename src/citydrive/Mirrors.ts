import type {Car} from "./physics.ts";
/** Where each car carries its mirrors, in metres from the car's own origin: x to the right,
 * y up, z backwards. `glass` cars have a mirror surface in their model, which then shows the
 * road behind in its exact shape. The others get a pane laid over the plain one. */
export type Mirror={x:number;y:number;z:number;wide:number;high:number;face:readonly [number,number,number];housing?:boolean};
export type Mirrors={glass:boolean;middle?:Mirror;door?:Mirror};
const M=(x:number,y:number,z:number,wide:number,high:number,face:readonly [number,number,number],housing=false):Mirror=>({x,y,z,wide,high,face,housing});
// Door mirrors are given for the right-hand side and look back in towards the driver.
export const mirrorsOf:Partial<Record<Car,Mirrors>>={
  "evo-ix":{glass:true,middle:M(-.024,.463,-.356,.192,.060,[.192,-.165,.967]),door:M(.932,.197,-.664,.185,.112,[-.450,.066,.890])},
  raptor:{glass:true,middle:M(-.012,1.014,-1.030,.280,.067,[-.330,0,.944]),door:M(1.110,.721,-1.077,.190,.200,[-.308,.036,.950])},
  challenger:{glass:true,middle:M(.010,.446,-.390,.275,.054,[-.223,0,.975]),door:M(1.005,.261,-.372,.150,.120,[-.500,0,.866])},
  "bmw-m4":{glass:false,middle:M(0,.455,-.315,.220,.047,[0,-.021,1]),door:M(.955,.269,-.428,.170,.092,[-.325,.044,.945])},
  "bmw-x5m":{glass:false,door:M(1.034,.508,-.604,.184,.114,[-.335,.003,.942])},
  "audi-r8":{glass:true,door:M(.930,.172,-.548,.184,.115,[-.281,0,.960])},
  huracan:{glass:true,door:M(1.022,.052,-.498,.125,.125,[-.458,.045,.888])},
  defender:{glass:false,door:M(.977,.690,-.545,.138,.158,[-.422,0,.907])},
  // Its borrowed cabin came without a mirror, so this one hangs from the roof on a stalk.
  "bmw-m2":{glass:false,middle:M(0,.470,-.300,.212,.050,[-.16,-.03,.987],true),door:M(.886,.291,-.439,.178,.118,[-.283,0,.959])},
  "mercedes-e":{glass:false,door:M(.968,.299,-.595,.170,.092,[-.324,.165,.931])},
};
/** The mirror of the other side is the same, seen from the other side. */
export const otherSide=(m:Mirror):Mirror=>({...m,x:-m.x,face:[-m.face[0],m.face[1],m.face[2]]});
