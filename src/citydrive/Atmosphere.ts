import type {RoadMap} from "./physics";
import type {Settings} from "./settings";

const openAirMaps:readonly RoadMap[]=["kaido","valley","alpine","dunes","snow"];
/** Maps with long views, scenic lighting and an exterior start camera. */
export const openAir=(map:RoadMap)=>openAirMaps.includes(map);

/** How brightly traffic lamps burn: full at night, dipped at dusk and in the rain. */
export const trafficLamps=(time:Settings["time"],weather:Settings["weather"])=>time==="night"?1:time==="evening"?.75:weather==="clear"?0:.6;

/** One place decides light, haze and view distance for every map. */
export function atmosphere(map:RoadMap,time:Settings["time"],weather:Settings["weather"]){
  const open=openAir(map),clear=weather==="clear",storm=map==="dunes"&&weather==="sandstorm",kaido=map==="kaido";
  const day=time==="day",evening=time==="evening",night=time==="night";
  const fog=storm?(night?"#251b13":"#b79a70"):!clear&&!night?"#a0b1bf":night?(open?"#111923":"#080a0e"):evening?(open?"#f8b48c":"#c79b79"):"#a9c8e6";
  let near=map==="snow"?35:map==="alpine"?14:clear?map==="valley"?90:38:32;
  let far=map==="snow"?(clear?425:230):map==="alpine"?(clear?275:165):clear?map==="dunes"?575:map==="valley"?675:315:235;
  // Crisp midday air carries much further than the old grey haze.
  if(day&&clear&&!kaido){near*=1.6;far*=1.35}
  if(storm){near=6;far=67}
  if(kaido){near=night?20:clear?150:40;far=night?1500:clear?(evening?3800:5200):900}
  return {
    fog,near,far,view:kaido?14000:open?900:540,
    sun:night?"#9fb8e6":evening?"#ffb477":"#fff4e4",
    sky:night?"#7f9bd0":evening?"#c7d6ff":day&&clear?"#cfdff2":"#e6f2ff",
    ground:night?"#3a4258":evening?"#886177":day&&clear?"#74705a":"#898278",
    sunLevel:night?(kaido?1.55:open?.4:.10):!clear?.80:evening?(open?3.65:2.1):4.6,
    ambient:night?(kaido?1.05:open?.43:.22):evening?(open?1.0:.78):clear?.82:1.12,
  };
}
