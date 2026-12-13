import {useRef} from 'react';
import {useFrame} from '@react-three/fiber';
import * as T from 'three';
export function Cabin({motion}:{motion:{current:{steer:number,speed:number}}}){const wheel=useRef<T.Group>(null);useFrame(()=>{if(wheel.current)wheel.current.rotation.z=motion.current.steer*2.8});return <group>
<mesh position={[0,.25,-.85]}><boxGeometry args={[1.75,.28,.65]}/><meshStandardMaterial color="#202329" roughness={.85}/></mesh>
<mesh position={[0,.39,-.88]}><boxGeometry args={[1.68,.035,.55]}/><meshStandardMaterial color="#343940" roughness={.8}/></mesh>
<mesh position={[-.38,.42,-.68]}><boxGeometry args={[.48,.18,.08]}/><meshStandardMaterial color="#101c27" emissive="#183a52" emissiveIntensity={.5}/></mesh>
<group ref={wheel} position={[-.38,.34,-.39]} rotation={[-.28,0,0]}><mesh><torusGeometry args={[.17,.025,12,48]}/><meshStandardMaterial color="#15171a" roughness={.85}/></mesh><mesh><boxGeometry args={[.31,.045,.045]}/><meshStandardMaterial color="#34373b"/></mesh><mesh position={[0,-.075,0]}><boxGeometry args={[.05,.16,.045]}/><meshStandardMaterial color="#34373b"/></mesh><mesh><sphereGeometry args={[.065,16,12]}/><meshStandardMaterial color="#24262a"/></mesh></group>
{[-1,1].map(side=><group key={side}><mesh position={[side*.86,.68,-.91]} rotation={[-.4,0,side*.18]}><boxGeometry args={[.075,.75,.09]}/><meshStandardMaterial color="#25282c"/></mesh><mesh position={[side*.88,.19,.05]}><boxGeometry args={[.12,.5,1.5]}/><meshStandardMaterial color="#24272c"/></mesh></group>)}
<mesh position={[0,1.02,-.18]}><boxGeometry args={[1.72,.08,1.55]}/><meshStandardMaterial color="#25282c"/></mesh>
<mesh position={[0,.85,-.8]}><boxGeometry args={[.25,.09,.035]}/><meshStandardMaterial color="#68747b" metalness={.8} roughness={.12}/></mesh>
<mesh position={[.13,.32,-.65]}><boxGeometry args={[.32,.17,.05]}/><meshStandardMaterial color="#101820" emissive="#183044" emissiveIntensity={.35}/></mesh>
</group>}
