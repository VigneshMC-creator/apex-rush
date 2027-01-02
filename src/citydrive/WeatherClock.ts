import type {Weather} from "./settings";
/** Every twenty minutes of driving the weather turns by itself. */
export const weatherEvery=20*60;
/** What follows on what. Rain always clears up, and a clear sky mostly brings rain sooner or later. */
const after:Record<Weather,readonly (readonly [Weather,number])[]>={
  clear:[["rain",.78],["sandstorm",.22]],rain:[["clear",1]],"rain-4k":[["clear",1]],sandstorm:[["clear",.8],["rain",.2]],
};
export function nextWeather(now:Weather,chance:number,desert=true):Weather{
  // A sandstorm only blows up where there is sand.
  const list=after[now].filter(([w])=>desert||w!=="sandstorm"),all=list.reduce((a,[,p])=>a+p,0);let left=chance*all;
  for(const [w,p] of list){left-=p;if(left<=0)return w}return list[list.length-1][0];
}
export class WeatherClock{
  private gone=0;
  /** A choice made by hand also counts as a change, and holds for the next twenty minutes. */
  reset(){this.gone=0}
  get left(){return weatherEvery-this.gone}
  /** Call once a second or so with the time that has passed. True when it is time for a change. */
  tick(seconds:number,held:boolean){if(held||!(seconds>0))return false;this.gone+=Math.min(seconds,5);if(this.gone<weatherEvery)return false;this.gone=0;return true}
}
