/** Keeps the cars, pictures and sounds on this device, in the browser's store for large files. Local storage
 * holds five megabytes of text at most, so it only remembers small things: paint, wheels, the cars in the yard. */
export function keepAssets(){
  if(import.meta.env.DEV||!("serviceWorker" in navigator))return;
  const start=()=>{navigator.serviceWorker.register("./sw.js").catch(()=>{/* Private windows and old browsers play without it. */});void navigator.storage?.persist?.().catch(()=>false)};
  // After the first picture, so that it never competes with the start of the game.
  if(document.readyState==="complete")start();else addEventListener("load",start,{once:true});
}
