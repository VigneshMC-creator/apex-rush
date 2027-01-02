/** What the game has found out about this computer: the drawing size and the effects it can keep up with.
 * It is remembered for the session, so that the next start is smooth at once instead of searching again. */
export type Tune={scale:number;strain:number;tight:boolean};
const key="apex.tune.v1";
type Store=Pick<Storage,"getItem"|"setItem">;
const store=():Store|undefined=>{try{return sessionStorage}catch{return undefined}};
const good=(t:unknown):t is Tune=>{const q=t as Tune;return !!q&&q.scale>=.4&&q.scale<=1&&[0,1,2,3].includes(q.strain)&&typeof q.tight==="boolean"};
function all(s?:Store):Record<string,Tune>{try{const v=JSON.parse(s?.getItem(key)??"{}");return v&&typeof v==="object"&&!Array.isArray(v)?v:{}}catch{return {}}}
export function knownTune(setup:string,s=store()):Tune|undefined{const t=all(s)[setup];return good(t)?t:undefined}
let last="";
export function rememberTune(setup:string,t:Tune,s=store()){
  const mine={scale:Math.round(t.scale*100)/100,strain:t.strain,tight:t.tight},now=setup+JSON.stringify(mine);if(now===last||!good(mine))return;last=now;
  try{s?.setItem(key,JSON.stringify({...all(s),[setup]:mine}))}catch{/* Private window: it searches again next time. */}
}
