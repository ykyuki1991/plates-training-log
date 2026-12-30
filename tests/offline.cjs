// Offline start: serves the repository on localhost, then takes the server away. Synthetic records only.
// ENGINE=webkit|chromium node tests/offline.cjs   (Playwright on NODE_PATH; the typeface check needs the internet)
const fs=require('fs'),os=require('os'),path=require('path'),http=require('http'),assert=require('assert'),{chromium,webkit}=require('playwright');
(async()=>{
const root=path.join(__dirname,'..'),engine=process.env.ENGINE||'chromium',BASE='/plates-training-log/',types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.png':'image/png'};
let mode='ok',build='',hits=0,sockets=new Set();
const server=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');if(mode==='hang')return;if(mode==='broken'){r.writeHead(503,{'content-type':'text/html'});r.end('<h1>busy</h1>');return;}
 const f=u.pathname===BASE?'index.html':u.pathname.slice(BASE.length);if(!['index.html','sw.js','favicon.png','apple-touch-icon.png'].includes(f)){r.writeHead(404);r.end();return;}
 hits++;let body=fs.readFileSync(path.join(root,f));if(f==='index.html'&&build)body=Buffer.from(String(body).replace('<title>PLATES Training Log','<title>'+build));
 r.writeHead(200,{'content-type':types[path.extname(f)],'cache-control':'no-cache'});r.end(body);});
server.on('connection',s=>{sockets.add(s);s.on('close',()=>sockets.delete(s));});
const up=port=>new Promise(ok=>server.listen(port||0,'127.0.0.1',()=>ok(server.address().port))),down=()=>new Promise(ok=>{server.close(ok);sockets.forEach(s=>s.destroy());});
const port=await up(),url='http://localhost:'+port+BASE,dir=fs.mkdtempSync(path.join(os.tmpdir(),'plates-offline-'));
const browser=engine==='webkit'?webkit:chromium;
const local=engine==='webkit'?path.join(os.homedir(),'Library/Caches/ms-playwright/webkit-2359/pw_run.sh'):'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const executablePath=process.env.BROWSER_PATH||(fs.existsSync(local)?local:browser.executablePath());
const c=await browser.launchPersistentContext(dir,{executablePath,headless:true,viewport:{width:390,height:844}});
await c.addInitScript(()=>{
  for(const key of ['AudioContext','webkitAudioContext'])Object.defineProperty(window,key,{value:undefined});
});
let p=await c.newPage();const results=[],errors=[];const watch=q=>q.on('pageerror',e=>errors.push(e.message));watch(p);
async function run(name,fn){try{const info=await fn();assert.deepEqual(errors,[]);results.push(Object.assign({name,ok:true},info?{info}:{}));}catch(e){results.push({name,ok:false,error:e.message});}console.error(name,results.at(-1).ok,results.at(-1).error||results.at(-1).info||'');}
const ready=()=>p.locator('[data-a=start],[data-a=resume]').first().waitFor({timeout:15000});

await run('First visit online stores the page',async()=>{
 await p.goto(url);await ready();await p.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));
 const keys=await p.evaluate(async()=>{for(let i=0;i<80;i++){const o=[];for(const k of await caches.keys())for(const r of await (await caches.open(k)).keys())o.push(r.url);if(o.filter(u=>u.includes('gstatic')).length&&o.some(u=>u.endsWith('favicon.png')))return o;await new Promise(r=>setTimeout(r,200));}return Promise.all((await caches.keys()).map(async k=>(await (await caches.open(k)).keys()).map(r=>r.url))).then(a=>a.flat());});
 assert(keys.includes(url));assert(keys.some(u=>u.endsWith('/favicon.png')));return {typeface:keys.filter(u=>u.includes('gstatic')).length+' files'};
});
await run('With no connection the app opens, keeps its log and records a set',async()=>{
 await p.locator('[data-a=start]').click();await p.locator('#workout [data-a=done]').click();await down();await p.close();p=await c.newPage();watch(p);
 const t=Date.now();await p.goto(url);await p.locator('#workout.open').waitFor({timeout:15000});const ms=Date.now()-t;
 await p.locator('#workout [data-a=done]').click();const n=await p.evaluate(()=>JSON.parse(localStorage.getItem('plates-training-log.v1')).active.items[0].sets.filter(t=>t.done).length);assert.equal(n,2);
 const face=await p.evaluate(async()=>{await document.fonts.ready;return [...document.fonts].filter(f=>f.family.includes('Archivo')&&f.status==='loaded').length;});return {ms,typefaceLoaded:face>0};
});
await run('Links with a version query and index.html open offline too',async()=>{for(const q of ['?v=b7b2786','index.html']){await p.goto(url+q);await p.locator('#workout.open').waitFor({timeout:15000});}});
await run('Back online, a new build is shown at once and then kept for offline',async()=>{
 build='PLATES NEXT';await up(port);await p.goto(url);assert.equal(await p.title(),'PLATES NEXT');await p.waitForTimeout(400);await down();await p.reload();assert.equal(await p.title(),'PLATES NEXT');await p.locator('#workout.open').waitFor({timeout:15000});
});
await run('A signal too weak to answer falls back within seconds',async()=>{await up(port);mode='hang';const t=Date.now();await p.reload({waitUntil:'domcontentloaded'});await p.locator('#workout.open').waitFor({timeout:15000});const ms=Date.now()-t;assert(ms<7000,String(ms));return {ms};});
await run('A server error shows the kept build and never replaces it',async()=>{mode='broken';await p.reload();assert.equal(await p.title(),'PLATES NEXT');await p.waitForTimeout(300);await down();await p.reload();assert.equal(await p.title(),'PLATES NEXT');});
await run('Other caches on the same origin are left alone',async()=>{mode='ok';await up(port);await p.goto(url);const left=await p.evaluate(async()=>{await caches.open('someone-else');await caches.open('plates-offline-0');const r=await navigator.serviceWorker.getRegistration();await r.unregister();location.reload();}).catch(()=>{});await p.waitForTimeout(500);await ready().catch(()=>{});await p.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));await p.waitForFunction(async()=>!(await caches.keys()).includes('plates-offline-0'),null,{timeout:20000});assert((await p.evaluate(()=>caches.keys())).includes('someone-else'));});
await run('DUP: the program, effort and next working set survive an offline restart',async()=>{
 // This server and browser profile are unique to this run. Start on Wednesday after the prior offline checks.
 await p.evaluate(()=>localStorage.removeItem('plates-training-log.v1'));
 await p.clock.setFixedTime(new Date('2026-12-30T12:00:00+09:00'));
 await p.reload({waitUntil:'domcontentloaded'});await ready();
 const load=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('plates-training-log.v1')));
 const click=s=>p.locator(s).last().click({timeout:6000});
 await click('[data-tab=menus]');await click('[data-a=tpl]');
 await click('.sheet-wrap.in [data-a=dup]');await click('.sheet-wrap.in [data-a=dup-save]');
 await click('[data-a=pick][data-id=r2]');
 await click('[data-a=dup-mode][data-m=solo]');await click('[data-a=start]');
 await click('#workout [data-a=rpe][data-v="6.5"]');await click('#workout [data-a=done]');
 const first=await load();assert(first.dup);assert.equal(first.active.rest.signal,300);
 await down();
 try{
  await p.reload({waitUntil:'domcontentloaded'});
  await p.locator('#workout.open').waitFor({timeout:10000});
  const resumed=await load();
  assert.equal(resumed.dup.id,first.dup.id);
  assert.equal(resumed.active.id,first.active.id);
  assert.deepEqual(resumed.active.items[0].sets.map(t=>[t.w,t.r,!!t.done,t.rpe||0]),[[85,8,true,6.5],[85,8,false,0]]);
  if(await p.locator('[data-a=rest-close]:visible').count())await click('[data-a=rest-close]:visible');
  await click('#workout [data-a=done]');await click('#workout [data-a=finish]');
  const saved=await load();
  assert.equal(saved.sessions.at(-1).items[0].dup.ok,1);
  assert.equal(saved.nextId,first.nextId);
  await p.reload({waitUntil:'domcontentloaded'});
  await p.locator('[data-a=pick][aria-pressed=true]').waitFor();
  assert.deepEqual(await p.locator('[data-a=pick]').evaluateAll(bs=>bs.map(b=>b.dataset.id)),['r1','r2','r3','r4']);
  assert.equal(await p.locator('[data-a=pick][aria-pressed=true]').getAttribute('data-id'),'r1');
  assert.equal(await p.locator('#view .tl li').count(),1);
  assert.match(await p.locator('#view .tl .dp').innerText(),/day 2/i);
  assert.deepEqual((await load()).routines,first.routines);
  await click('[data-tab=menus]');await click('#view [data-a=dup]');
  await p.locator('.sheet-wrap.in .pgm .cur[data-n="1"]').waitFor({timeout:6000});
  await p.clock.setFixedTime(new Date('2026-12-31T12:00:00+09:00'));
  await p.reload({waitUntil:'domcontentloaded'});
  await click('[data-a=pick][data-id=r4]');await click('[data-a=start]');
  const legs=(await load()).active;
  assert.equal(legs.rid,'r4');
  assert.deepEqual(legs.items[0].sets.map(t=>[t.w,t.r]),[[75,6],[75,6]]);
  assert.equal(legs.items[0].dup.hi,6);
  assert.deepEqual(legs.items.slice(1).map(x=>x.ex),first.routines[3].items.map(x=>x.ex));
 }finally{await up(port);}
});
console.log(JSON.stringify({engine,results},null,2));await c.close();await down().catch(()=>{});fs.rmSync(dir,{recursive:true,force:true});if(results.some(r=>!r.ok))process.exitCode=1;process.exit();
})().catch(e=>{console.error(e);process.exit(1)});
