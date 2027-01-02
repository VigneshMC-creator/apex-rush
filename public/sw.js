// Keeps the game's files on this device. Every file is known by the fingerprint of its contents, which the build
// writes in below: what has not changed is never fetched twice, and after an update only the changed files are.
const RELEASE='dev',FILES={};
const SHELL='apex-shell-'+RELEASE,STORE='apex-assets',PAGES=['./','./index.html','./favicon.svg','./manifest.webmanifest'];
const scope=()=>self.registration.scope;
const nameOf=url=>{const u=new URL(url),s=scope();return (u.origin+u.pathname).startsWith(s)?decodeURIComponent((u.origin+u.pathname).slice(s.length)):null};
const keyOf=name=>scope()+name+'?print='+FILES[name];
const print=async data=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',data))].slice(0,8).map(b=>b.toString(16).padStart(2,'0')).join('');
// A server may still hand out the old file for a few minutes after an update. Only the right one is kept.
async function keep(name,answer){try{const data=await answer.arrayBuffer();if(await print(data)!==FILES[name])return false;const head=new Headers({'content-type':answer.headers.get('content-type')||'application/octet-stream','content-length':String(data.byteLength)});await (await caches.open(STORE)).put(keyOf(name),new Response(data,{headers:head}));return true}catch{return false}}
async function asset(event,name){
  const kept=await (await caches.open(STORE)).match(keyOf(name)).catch(()=>undefined);if(kept)return kept;
  const answer=await fetch(event.request);if(answer.status===200)event.waitUntil(keep(name,answer.clone()));return answer;
}
async function page(request){
  const shell=await caches.open(SHELL);
  try{const answer=await fetch(request);if(answer.status===200)await shell.put(request,answer.clone()).catch(()=>{});return answer}
  catch{return await shell.match(request,{ignoreSearch:true})||(request.mode==='navigate'?await shell.match('./index.html'):null)||Response.error()}
}
self.addEventListener('install',e=>e.waitUntil(caches.open(SHELL).then(c=>c.addAll(PAGES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const k of await caches.keys())if(k.startsWith('apex-')&&k!==SHELL&&k!==STORE)await caches.delete(k);
  const store=await caches.open(STORE),wanted=new Set(Object.keys(FILES).map(keyOf));for(const r of await store.keys())if(!wanted.has(r.url))await store.delete(r);
  await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET')return;const name=nameOf(r.url);if(name===null)return;
  // Films are asked for in pieces. The browser handles those best by itself.
  if(r.headers.has('range')||/\.(mp4|zip)$/.test(name))return;
  e.respondWith(FILES[name]?asset(e,name):page(r));
});
