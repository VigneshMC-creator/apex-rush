import {useEffect,useMemo} from "react";
import {useFrame} from "@react-three/fiber";
import * as T from "three";
import type {Controls} from "./DriveScene";
import {townScans,useScans} from "./Scans";
import {frontMaterial,shopMaterial,shopSigns,townGeometry,weathered,type TownBuilding} from "./Townscape";

const shops:[string,string,string,string][]=[
  ["#f4f1e8","#1d2a24","CHAI POINT","TEA & SNACKS"],["#a8261d","#fff4dc","BIRYANI HOUSE","FAMILY DINING"],
  ["#17406f","#ffffff","CITY PHARMACY","OPEN 24 HOURS"],["#20231f","#e8c77a","ROYAL TAILORS","SINCE 1974"],
  ["#e9e3d3","#7a2f1c","SWEET CORNER","BAKERY"],["#0f6a4a","#ffffff","FRESH MART","GROCERIES"],
  ["#2b2b2f","#f2f2f2","BOOK DEPOT","BOOKS & PENS"],["#efb233","#2a1d0c","DOSA CORNER","SOUTH INDIAN"],
];
/** Scanned building fronts over shops you can see into, for any list of plots. */
export function Town({list,controls}:{list:readonly TownBuilding[];controls:{current:Controls}}){
  const scans=useScans(townScans);
  const town=useMemo(()=>{
    const group=new T.Group(),trash:{dispose():void}[]=[],night={value:0},dark={value:0},built=townGeometry(list);group.name="Town";
    const keep=<V extends {dispose():void}>(v:V)=>{trash.push(v);return v};
    const add=(g:T.BufferGeometry,m:T.Material,shade=true)=>{keep(g);if(!g.attributes.position.count)return;const mesh=new T.Mesh(g,m);mesh.castShadow=shade;mesh.receiveShadow=true;group.add(mesh)};
    const trim=keep(weathered(new T.MeshStandardMaterial({vertexColors:true,roughness:.78,metalness:.02}),dark));
    built.walls.forEach((g,i)=>{const k=i as 0|1|2|3;add(g,keep(frontMaterial(i,scans[`facade-${k}`],scans[`facade-${k}-relief`],night)))});
    add(built.shops,keep(shopMaterial(keep(shopSigns(shops)),night)));add(built.roofs,trim);
    for(const g of built.trim)add(g,trim);
    const pane=keep(new T.MeshStandardMaterial({vertexColors:true,roughness:.07,metalness:.55,envMapIntensity:1.2}));
    for(const g of built.glass)add(g,pane,false);
    return {group,night,dispose(){for(const t of trash)t.dispose()}};
  },[list,scans]);
  useEffect(()=>()=>town.dispose(),[town]);
  useFrame(()=>{const {time}=controls.current;town.night.value=time==="night"?1.15:time==="evening"?.42:0});
  return <primitive object={town.group} dispose={null}/>;
}
