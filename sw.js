/* PLATES offline start.
   Online, the page always comes from the network, so a new build is shown at once.
   With no signal, or one too weak to answer in time, the last build that loaded opens instead.
   Only the app's own files and its typeface are kept here. The training log stays in localStorage and is never touched. */
const PREFIX='plates-offline-',CACHE=PREFIX+'1';
const ROOT=new URL('./',self.location).href;
const ICONS=['apple-touch-icon.png','favicon.png'].map(f=>ROOT+f);
const FONT_CSS='https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,100..900&display=swap';
const WAIT=3000;

const within=(p,ms)=>Promise.race([p,new Promise((_,no)=>setTimeout(no,ms,new Error('timeout')))]);
const isPage=r=>r.ok&&!r.redirected&&(r.headers.get('content-type')||'').includes('text/html');
const plain=url=>fetch(new Request(url,{mode:'cors',credentials:'omit'}));
const find=async(key)=>(await caches.open(CACHE)).match(key,{ignoreVary:true});
const keep=async(key,res)=>(await caches.open(CACHE)).put(key,res);

/* the stylesheet names the font files, so both are kept together */
async function keepFonts(){
  const res=await plain(FONT_CSS);if(!res.ok)return;
  const css=await res.clone().text(),files=[...new Set(css.match(/https:\/\/fonts\.gstatic\.com\/[^)'"\s]+/g)||[])];
  await Promise.all(files.map(async f=>{if(await find(f))return;const r=await plain(f);if(r.ok)await keep(f,r);}));
  await keep(FONT_CSS,res);
}

self.addEventListener('install',e=>{
  self.skipWaiting();
  e.waitUntil((async()=>{
    const page=await fetch(new Request(ROOT,{cache:'reload'}));
    if(!isPage(page))throw new Error('page not available');
    await keep(ROOT,page);
    /* icons and typeface are welcome but never hold the page back */
    await within(Promise.allSettled([keepFonts(),...ICONS.map(async u=>{const r=await fetch(u);if(r.ok)await keep(u,r);})]),15000).catch(()=>{});
  })());
});

/* this origin is shared with other pages, so only PLATES' own older caches are removed */
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const k of await caches.keys())if(k.startsWith(PREFIX)&&k!==CACHE)await caches.delete(k);
  await self.clients.claim();
})()));

async function openPage(live){
  const saved=await find(ROOT);if(!saved)return live;
  try{const r=await within(live,WAIT);return r.ok||r.type==='opaqueredirect'?r:saved;}catch(err){return saved;}
}
async function openFont(url){
  const saved=await find(url);if(saved)return saved;
  /* a stylesheet that never answers would hold the first paint, so it gives up and the system face is used */
  const r=await within(plain(url),WAIT*2);if(r.ok)await keep(url,r.clone());return r;
}
async function openFile(req){
  try{const r=await within(fetch(req),WAIT);if(r.ok)await keep(req.url,r.clone());return r;}
  catch(err){const saved=await find(req.url);if(saved)return saved;throw err;}
}

self.addEventListener('fetch',e=>{
  const req=e.request;if(req.method!=='GET')return;
  const url=new URL(req.url),path=url.origin+url.pathname;
  if(req.mode==='navigate'){
    if(path!==ROOT&&path!==ROOT+'index.html')return;
    const live=fetch(req),copy=live.then(r=>isPage(r)?keep(ROOT,r.clone()):null);
    e.waitUntil(copy.catch(()=>{}));
    e.respondWith(openPage(live));
  }else if(req.url===FONT_CSS||url.origin==='https://fonts.gstatic.com')e.respondWith(openFont(req.url).catch(()=>Response.error()));
  else if(ICONS.includes(path))e.respondWith(openFile(req));
});
