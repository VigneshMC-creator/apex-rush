/** Sees to it that the game starts on every device, and never in an endless loop.
 *
 * A phone that runs out of memory closes the page without a word and opens it again. So each start leaves a note
 * that is only taken away once the game runs. Whoever finds the note of a start that never got that far begins one
 * step lighter, and after a few of them asks before trying again. */
export type Note={level:number;at:number;open:boolean;
  /** When it last had to become lighter. After three days the full version gets another chance. */
  since?:number};
/** 0 is the full game, 1 is for phones, 2 is the lightest there is. From 3 on nothing starts by itself. */
export const lightest=2,givesUp=3;
const key="apex.boot.v1",recent=6*60e3,forget=3*864e5;
type Store=Pick<Storage,"getItem"|"setItem">;
const store=():Store|undefined=>{try{return localStorage}catch{return undefined}};
const read=(s?:Store):Note|undefined=>{try{const n=JSON.parse(s?.getItem(key)??"null") as Note|null;return n&&Number.isFinite(n.level)&&Number.isFinite(n.at)?n:undefined}catch{return undefined}};
const write=(n:Note,s?:Store)=>{try{s?.setItem(key,JSON.stringify(n))}catch{/* Private window: it starts as if for the first time. */}};
/** Works out how light this start has to be, and leaves the note for it. */
export function nextLevel(phone:boolean,now=Date.now(),s:Store|undefined=store()):number{
  const least=phone?1:0,was=read(s);let level=least,since=was?.since??now;
  if(was&&now>=was.at){
    const failed=was.open&&now-was.at<recent;if(failed||now-since<forget)level=Math.max(least,was.level+(failed?1:0));
    if(failed||level===least)since=now;
  }else since=now;
  level=Math.min(level,givesUp);write({level,at:now,open:level<givesUp,since},s);return level;
}
let level=0;
export const lightness=()=>level;
/** True for phones and tablets, whatever they call themselves. */
export const isPhone=()=>matchMedia("(pointer:coarse)").matches;
export function beginBoot(){
  level=nextLevel(isPhone());
  // Leaving the page while it loads is no failure. A phone that closes the page says nothing at all.
  const away=()=>{const n=read(store());if(n?.open&&!failing)write({...n,open:false},store())};
  addEventListener("pagehide",away);document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden")away();else if(!done){const n=read(store());if(n&&n.level<givesUp)write({...n,open:true,at:Date.now()},store())}});
  return level;
}
let failing=false,done=false;
/** The game has been running for a while: this start was a good one. */
export function bootDone(){done=true;const s=store(),n=read(s);if(n)write({...n,open:false,at:Date.now()},s)}
/** The graphics chip has thrown everything away. Starts afresh, one step lighter. */
export function bootFailed(){failing=true;const s=store(),n=read(s);write({...n,level:n?.level??level,at:Date.now(),open:true},s);location.reload()}
/** Someone wants to try once more, as light as it gets. */
export function tryLightest(){write({level:lightest,at:Date.now(),open:false,since:Date.now()},store());failing=true;location.reload()}
