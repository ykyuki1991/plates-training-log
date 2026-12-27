// Warm-ups on normal days and the RPE-aware suggestion: isolated browser tests, synthetic records only.
// ENGINE=webkit|chromium node tests/warmup.cjs   (Playwright on NODE_PATH)
const fs=require('fs'),path=require('path'),assert=require('assert'),{chromium,webkit}=require('playwright');
(async()=>{
const source=process.env.PLATES_SOURCE||path.join(__dirname,'../index.html'),engine=process.env.ENGINE||'webkit',shots=process.env.SHOTS;
let html=fs.readFileSync(source,'utf8');if(!shots)html=html.replace(/<link[^>]+fonts\.(googleapis|gstatic)\.com[^>]*>/g,'');
html=html.replace(/\}\)\(\);\s*<\/script>\s*<\/body>/,"window.TEST={get S(){return S},set S(v){S=norm(v)},A,U,seed,renderAll,buildSession,buildItem,buildRoutineItem,suggest,maxItem,lastPerf,bestBefore,exStats,vol,setCount,life,recalcPR,work,openSheet,save};})();</script></body>");
const b=await (engine==='webkit'?webkit:chromium).launch({executablePath:engine==='webkit'?'/Users/yuki/Library/Caches/ms-playwright/webkit-2359/pw_run.sh':'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const c=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,acceptDownloads:true}),p=await c.newPage();
await p.route('http://plates.test/**',r=>r.fulfill({contentType:'text/html',body:html}));
let errors=[],results=[];p.on('pageerror',e=>errors.push(e.message));const sh=()=>p.locator('.sheet-wrap.in .sheet').last();
async function run(name,fn){errors=[];await p.goto('http://plates.test/',{waitUntil:'domcontentloaded'});await p.evaluate(()=>{localStorage.clear();const T=TEST;T.S=T.seed();Object.assign(T.S.settings,{sound:0,fx:0,hint:1});Object.assign(T.U,{boot:false,workoutOpen:false,summary:null,pick:null});T.renderAll();T.save();});
try{await fn();assert.deepEqual(errors,[]);results.push({name,ok:true});}catch(e){results.push({name,ok:false,error:e.message});}console.error(name,results.at(-1).ok,results.at(-1).error||'');await p.evaluate(()=>localStorage.clear());}
/* one earlier chest day: bench w × r, with an optional RPE per set and optional warm-ups */
const past=(w,r,rpes=[],wu=[])=>p.evaluate(({w,r,rpes,wu})=>{const T=TEST;T.S.sessions=[{id:'old',rid:'r1',name:'CHEST',color:'red',start:Date.now()-7*864e5,end:Date.now()-7*864e5+36e5,items:[{ex:'bench',reps:8,sets:[...wu.map(([w,r])=>({w,r,wu:1})),...Array.from({length:4},(_,i)=>Object.assign({w,r},rpes[i]?{rpe:rpes[i]}:{}))]}]}];T.save();T.renderAll();},{w,r,rpes,wu});
const start=()=>p.locator('[data-a=start]').click(),W=s=>p.locator('#workout '+s),bench=()=>p.evaluate(()=>TEST.S.active.items[0]);
const shot=async n=>{if(!shots)return;await p.waitForTimeout(500);await p.screenshot({path:path.join(shots,n+'.png')});};

await run('Warm-ups are added ahead of the work, one per tap, and the day can still be raised',async()=>{
 await past(80,8);await start();assert.equal(await W('[data-a=sug]').count(),1);
 for(let i=0;i<3;i++)await W('[data-a=warmup]').click();
 assert.deepEqual((await bench()).sets.map(t=>[t.w,t.r,t.wu||0]),[[40,8,1],[55,5,1],[67.5,3,1],[80,8,0],[80,8,0],[80,8,0],[80,8,0]]);
 assert(/WARM-UP\s*1\s*\/\s*3/i.test(await W('.live-head').innerText()));assert.equal(await W('.rpe').count(),0);
 await shot('warmup-live');
 for(let i=0;i<3;i++)await W('[data-a=done]').click();
 assert.equal(await W('.rpe').count(),1);assert(/SET\s*1\s*\/\s*4/i.test(await W('.live-head').innerText()));assert.equal(await W('.match').count(),0);
 await W('[data-a=rest-min]').click();await W('[data-a=sug]').click();assert.deepEqual((await bench()).sets.map(t=>t.w),[40,55,67.5,82.5,82.5,82.5,82.5]);
 await shot('work-after-warmup');
 await W('[data-a=done]').click();assert.equal(await W('[data-a=warmup]').count(),0);assert.equal(await W('[data-a=sug]').count(),0);
});
await run('Warm-ups never count as work: records, volume, sets, charts and the next plan',async()=>{
 await past(80,8);await start();
 /* a long light set has a higher estimated 1RM than the log, but a warm-up is not a record */
 await W('[data-a=warmup]').click();await p.evaluate(()=>{const t=TEST.S.active.items[0].sets[0];t.w=70;t.r=20;TEST.renderAll();});
 await W('[data-a=done]').click();assert.equal((await bench()).sets[0].pr,undefined);
 for(let i=0;i<4;i++)await W('[data-a=done]').click();
 await p.evaluate(()=>TEST.A.finish());await p.locator('#summary.open').waitFor();
 const v=await p.evaluate(()=>{const T=TEST,s=T.S.sessions.at(-1);T.recalcPR();const o=T.exStats().find(x=>x.ex==='bench').pts.at(-1),n=T.buildItem('bench',4,8);return {sets:s.items[0].sets.map(t=>[t.w,t.r,t.wu||0,t.pr||0]),vol:T.vol(s),count:T.setCount(s),best:T.bestBefore('bench').e,pt:[o.w,o.r,o.v,o.k],next:n.sets.map(t=>t.w),sug:n.sug};});
 assert.deepEqual(v.sets,[[70,20,1,0],...Array(4).fill([80,8,0,0])]);assert.equal(v.vol,2560);assert.equal(v.count,4);assert(Math.abs(v.best-80*(1+8/30))<1e-9);
 assert.deepEqual(v.pt,[80,8,2560,4]);assert.deepEqual(v.next,[80,80,80,80]);assert.equal(v.sug,2.5);
 assert(/4 sets\s*·\s*1 warm-up/i.test((await p.locator('#summary').innerText()).replace(/ /g,' ')));await shot('summary-warmup');
});
await run('The next session offers last time’s own warm-ups',async()=>{
 await past(80,8,[],[[20,10],[50,6]]);await start();assert.equal((await bench()).sets.length,4);
 for(let i=0;i<3;i++)await W('[data-a=warmup]').click();assert.deepEqual((await bench()).sets.slice(0,3).map(t=>[t.w,t.r]),[[20,10],[50,6],[67.5,3]]);
 assert(!/20\s*×/.test(await W('.w-prev').innerText()));
});
await run('A logged or planned set can be marked as a warm-up and back',async()=>{
 await past(60,8);await start();await W('[data-a=done]').click();await p.evaluate(()=>{const t=TEST.S.active.items[0].sets[1];t.w=70;TEST.renderAll();});await W('[data-a=done]').click();
 assert.equal((await bench()).sets[1].pr,1);await W('[data-a=rest-min]').click();await W('[data-a=edit-sets]').click();await shot('edit-sets');
 await W('[data-a=set-wu][data-i="1"]').click();let x=await bench();assert.equal(x.sets[1].wu,1);assert.equal(x.sets[1].pr,undefined);assert.equal(await W('[data-a=set-wu][data-i="1"]').getAttribute('aria-pressed'),'true');
 await W('[data-a=set-wu][data-i="1"]').click();x=await bench();assert.equal(x.sets[1].wu,undefined);assert.equal(x.sets[1].pr,1);
 await W('[data-a=set-wu][data-i="3"]').click();await W('[data-a=edit-sets]').click();assert.deepEqual(await W('.rail .wu .l').allInnerTexts().then(a=>a.map(t=>t.trim()).filter(Boolean)),['W1']);
});
await run('History can mark warm-ups, and Back to workout keeps them',async()=>{
 await past(80,8,[],[]);await start();await W('[data-a=warmup]').click();for(let i=0;i<5;i++)await W('[data-a=done]').click();await p.evaluate(()=>TEST.A.finish());
 await p.locator('#summary [data-a=reopen]').click();assert.deepEqual((await bench()).sets.map(t=>t.wu||0),[1,0,0,0,0]);await p.evaluate(()=>TEST.A.finish());await p.locator('#summary [data-a=sum-close]').last().click();
 const id=await p.evaluate(()=>TEST.S.sessions.at(-1).id);await p.evaluate(id=>TEST.openSheet({type:'sess',id,full:true}),id);await sh().locator('[data-a=se-edit]').click();
 await sh().locator('[data-a=se-wu][data-i="1"]').first().click();await shot('history-edit');
 assert.deepEqual(await sh().locator('.eset .num').allInnerTexts(),['W1','W2','1','2','3']);await sh().locator('[data-a=se-done]').click();
 assert.equal(await p.evaluate(()=>TEST.setCount(TEST.S.sessions.at(-1))),3);await p.evaluate(()=>TEST.A.reopen({dataset:{id:TEST.S.sessions.at(-1).id}}));assert.deepEqual((await bench()).sets.map(t=>t.wu||0),[1,1,0,0,0]);
});
await run('A lift with warm-ups only leaves past weights, records and rotation of the main lift alone',async()=>{
 await p.evaluate(()=>{const T=TEST,S=T.S;S.routines[1].items[0]={ex:'deadlift',sets:3,reps:5,alternate:{ex:'rack-pull',sets:3,reps:5}};S.sessions=[{id:'a',rid:'r2',name:'BACK',color:'blue',start:1e12,end:1e12+36e5,items:[{ex:'deadlift',reps:5,sets:[{w:140,r:5}]}]}];S.nextId='r2';T.U.pick=null;T.save();T.renderAll();});
 await start();await W('[data-a=warmup]').click();await W('[data-a=done]').click();await p.evaluate(()=>TEST.A.finish());await p.locator('#summary.open').waitFor();
 const v=await p.evaluate(()=>{const T=TEST,s=T.S.sessions.at(-1);T.openSheet({type:'sess',id:s.id,full:true});T.openSheet({type:'ex',ex:'deadlift',full:true});T.U.tab='growth';for(const k of ['lifts','body','records','goals']){T.U.gtab=k;T.renderAll();}return {main:T.S.routines[1].items[0].ex,next:T.buildItem('deadlift',3,5).sets[0].w,n:T.bestBefore('deadlift').n,vol:T.vol(s),html:document.body.innerText};});
 assert.equal(v.main,'deadlift');assert.equal(v.next,140);assert.equal(v.n,1);assert.equal(v.vol,0);assert(!/NaN|Infinity|undefined/.test(v.html));
});
await run('Bodyweight and very light lifts get usable warm-ups',async()=>{
 const v=await p.evaluate(()=>{const T=TEST,out={};for(const [ex,w,r] of [['chinup',0,8],['side-raise',4,15],['bb-curl',20,10],['bench',100,5]]){T.S.active={id:'x'+ex,rid:'custom',kind:'custom',name:'X',color:'red',start:Date.now(),cur:0,rest:null,items:[{ex,reps:r,sets:[{w,r,done:false,pw:w}]}]};for(let i=0;i<5;i++)T.A.warmup();out[ex]=T.S.active.items[0].sets.map(t=>[t.w,t.r]);}return out;});
 assert.deepEqual(v.chinup,[...Array(5).fill([0,4]),[0,8]]);for(const k of ['side-raise','bb-curl','bench']){const top=v[k].at(-1)[0];v[k].forEach(([w],i)=>{assert(w>0&&w<=top,k+w);assert(i===0||w>=v[k][i-1][0]);});}
});
await run('MAX challenges and their past numbers are unchanged',async()=>{
 const v=await p.evaluate(()=>{const T=TEST;T.S.sessions=[{id:'m',kind:'max',rid:'max',name:'MAX CHALLENGE',color:'orange',start:1e12,end:1e12+36e5,items:[{ex:'bench',max:1,reps:1,sets:[{w:40,r:5,wu:1},{w:90,r:1,wu:1},{w:100,r:1,at:1}]}]}];const s=T.S.sessions[0];T.S.active=null;T.A['max-start']({dataset:{ex:'bench'},getBoundingClientRect:()=>({left:0,top:0,width:9,height:9})});const x=T.S.active.items[0],before=x.sets.length;T.A.warmup();T.A['set-wu']({dataset:{i:0}});return {vol:T.vol(s),n:T.setCount(s),same:x.sets.length===before&&x.sets[0].wu===1,btn:document.querySelectorAll('#workout [data-a=warmup]').length};});
 assert.deepEqual(v,{vol:390,n:3,same:true,btn:0});await W('[data-a=edit-sets]').click();assert.equal(await W('[data-a=set-wu]').count(),0);
});
await run('RPE decides between adding weight and holding',async()=>{
 for(const [rpes,sug,by] of [[[],2.5,undefined],[[8,8,8,8],2.5,8],[[8,8.5,9,9],2.5,9],[[8,8.5,9,9.5],null,9.5],[[null,null,null,10],null,10]]){
  await past(80,8,rpes);const v=await p.evaluate(()=>{const T=TEST,x=T.buildItem('bench',4,8),s=T.suggest(T.S.sessions[0].items[0],8,4);return {sug:x.sug,by:x.sugRpe,w:x.sets.map(t=>t.w),up:s.up,txt:s.txt,note:s.note};});
  assert.equal(v.sug,sug);assert.equal(v.by,by);assert.deepEqual(v.w,[80,80,80,80]);assert.equal(v.up,sug?1:0);assert.equal(v.txt,sug?'82.5':'80');assert.equal(v.note,(sug?'Suggest +2.5 KG':'Hold')+(by?' · RPE '+by:''));}
 await past(80,7,[10,10,10,10]);assert.deepEqual(await p.evaluate(()=>{const T=TEST,x=T.buildItem('bench',4,8);return [x.sug,x.sugRpe||0,T.suggest(T.S.sessions[0].items[0],8,4).note];}),[null,0,'Hold · 8 reps']);
});
await run('The workout shows the reason, and a planned weight still wins',async()=>{
 await past(80,8,[8,8,8.5,9]);await start();assert(/SUGGESTED · RPE 9/i.test(await W('.hint').innerText()));await shot('suggest-rpe9');await W('.hint').click();assert(/APPLIED/i.test(await W('.hint').innerText()));assert.equal((await bench()).sets[0].w,82.5);
 await p.evaluate(()=>TEST.A.discard());await past(80,8,[8,9,9.5,10]);await start();assert.equal(await W('.hint').count(),0);assert(/HOLD · LAST RPE 10/i.test(await W('.hold').innerText()));await shot('hold-rpe10');
 await W('[data-a=done]').click();assert.equal(await W('.hold').count(),0);
 await p.evaluate(()=>{TEST.A.discard();TEST.S.routines[0].items[0].weight=85;TEST.renderAll();});await start();assert.equal(await W('.hold,.hint').count(),0);assert.equal((await bench()).sets[0].w,85);
});
await run('A warm-up’s RPE and reps do not steer the suggestion',async()=>{
 const v=await p.evaluate(()=>{const T=TEST;T.S.sessions=[{id:'o',start:1e12,end:1e12+1,items:[{ex:'bench',reps:8,sets:[{w:40,r:3,wu:1,rpe:10},{w:80,r:8},{w:80,r:8}]}]}];return [T.buildItem('bench',2,8).sug,T.suggest(T.S.sessions[0].items[0],8,2).txt];});assert.deepEqual(v,[2.5,'82.5']);
});
await run('Warm-ups survive reload, backup and CSV',async()=>{
 await start();await W('[data-a=warmup]').click();await W('[data-a=done]').click();await p.reload();assert.equal((await bench()).sets[0].wu,1);for(let i=0;i<4;i++)await W('[data-a=done]').click();await p.evaluate(()=>TEST.A.finish());
 const get=async a=>{const w=p.waitForEvent('download');await p.evaluate(a=>void TEST.A[a](),a);return fs.readFileSync(await (await w).path());},json=await get('export'),csv=String(await get('export-csv')).split('\n');
 assert(csv[0].endsWith(',pain,set_type'));assert(csv[1].endsWith(',warmup'));assert(csv[2].endsWith(',work'));
 await p.evaluate(()=>{TEST.S=TEST.seed();TEST.U.summary=null;TEST.renderAll();TEST.A.settings();});await sh().locator('#imp').setInputFiles({name:'b.json',mimeType:'application/json',buffer:json});await p.waitForTimeout(150);assert.deepEqual(await p.evaluate(()=>TEST.S.sessions[0].items[0].sets.map(t=>t.wu||0)),[1,0,0,0,0]);
});
await run('The workout tools fit on one line at 320, 375, 390 and 430 px',async()=>{
 /* widths only mean something in the app's own typeface, which comes from the network */
 const face=await p.evaluate(async()=>{if(![...document.fonts].some(f=>f.family.includes('Archivo'))){const l=document.createElement('link');l.rel='stylesheet';l.href='https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,100..900&display=swap';await new Promise(r=>{l.onload=l.onerror=r;document.head.append(l);});}await document.fonts.load('700 20px Archivo').catch(()=>{});await document.fonts.ready;return [...document.fonts].some(f=>f.status==='loaded');});if(!face){console.error('  typeface unavailable: widths not checked');return;}
 await past(102.5,8,[9,9,9,9]);await start();await W('[data-a=warmup]').click();await p.evaluate(()=>{const x=TEST.S.active.items[0];x.sets[2].skip=true;x.sets[1].w=102.5;TEST.renderAll();});
 for(const width of [320,375,390,430]){await p.setViewportSize({width,height:844});await p.waitForTimeout(80);
  const m=await p.evaluate(()=>{const r=[...document.querySelectorAll('#workout .set-tools button')].map(b=>b.getBoundingClientRect()),w=document.querySelector('#workout .w-body');return {gap:Math.min(...r.slice(1).map((q,i)=>q.left-r[i].right)),top:new Set(r.map(q=>Math.round(q.top))).size,tall:Math.max(...[...document.querySelectorAll('#workout .set-tools button')].map(b=>{const g=document.createRange();g.selectNodeContents(b);return g.getClientRects().length;})),over:w.scrollWidth-w.clientWidth,n:r.length};});
  assert.equal(m.n,4);assert(m.gap>=8&&m.top===1&&m.tall===1&&m.over<=0,JSON.stringify({width,m}));await shot('tools-'+width);
  await W('[data-a=edit-sets]').click();const e=await p.evaluate(()=>{const w=document.querySelector('#workout .w-body');return w.scrollWidth-w.clientWidth;});assert(e<=0,'edit '+width+' '+e);await shot('edit-'+width);await W('[data-a=edit-sets]').click();}
 await p.setViewportSize({width:390,height:844});
});
await run('RPE is an input of the set on the button, never of the one before',async()=>{
 const one=()=>p.locator('#workout .rpe'),sets=()=>p.evaluate(()=>TEST.S.active.items[0].sets.map(t=>[t.rpe||0,t.done?1:0])),wait=()=>p.waitForTimeout(450),pick=v=>one().locator(`[data-v="${v}"]`).click(),log=async()=>{await p.locator('#workout [data-a=done]').click();await wait();};
 /* whatever the screen: one row, named after the same set as the button under it, with only that set's own choice pressed */
 const on=async(n,v)=>{assert.equal(await one().count(),1);assert.equal(await one().getAttribute('aria-label'),`Set ${n} RPE`);assert(/^RPE\s+8\s/i.test(await one().innerText())&&!/SET/i.test(await one().innerText()));assert(new RegExp('SET '+n+' DONE','i').test(await p.locator('.w-dock').innerText()));
  assert.deepEqual(await one().locator('[aria-pressed=true]').allInnerTexts(),v?[String(v)]:[]);const r=await one().boundingBox(),d=await p.locator('.w-dock [data-a=done]').boundingBox();assert(r.y+r.height<=d.y&&d.y-r.y-r.height<40);};
 await p.locator('[data-a=start]').click();await wait();await on(1);await pick(9);await on(1,9);assert.deepEqual((await sets()).slice(0,2),[[9,0],[0,0]]);assert(/RPE 9/.test(await p.locator('.rail .set').nth(0).innerText()));
 await p.reload();await wait();await p.evaluate(()=>{TEST.U.workoutOpen=true;TEST.renderAll();});await on(1,9);
 await log();await on(2);assert(!/SET\s*1\b/i.test(await p.locator('#rest-next').innerText()));assert(/^SET\s*2\b/i.test(await p.locator('#rest-next .nx').innerText()));
 await pick(8.5);await on(2,8.5);await log();await on(3);assert.deepEqual((await sets()).slice(0,3),[[9,1],[8.5,1],[0,0]]);
 await p.locator('#rest-next .nx').click();await wait();await on(3);
 /* a finished set opens again with its own weight, reps and RPE */
 await p.locator('.rail [data-a=undo][data-i="0"]').click();await wait();await on(1,9);await pick(10);await log();await on(3);assert.deepEqual((await sets()).slice(0,3),[[10,1],[8.5,1],[0,0]]);
 await p.locator('#rest-next .nx').click();await wait();await pick(8);await pick(8);await on(3);await pick(8);await p.locator('[data-a=skip]').click();await wait();assert.deepEqual((await sets())[2],[0,0]);await on(4);
 /* a set turned into a warm-up keeps no RPE */
 await pick(9);await p.evaluate(()=>{TEST.S.active.items[0].sets[3].wu=1;TEST.renderAll();});assert.equal(await one().count(),0);await log();assert.deepEqual((await sets())[3],[0,1]);
});
await run('RPE row stays above the button on every size',async()=>{
 for(const [width,height] of [[402,874],[402,778],[402,690],[375,728],[375,647],[320,693]])for(const extra of [0,1]){await p.setViewportSize({width,height});
  await past(80,8,[8,8,8,8]);await p.evaluate(e=>{if(e)TEST.S.sessions[0].items[0].note='Seat 4, elbows in';TEST.renderAll();},extra);await start();await p.waitForTimeout(500);assert.equal(await W('.hint').count(),1);
  const m=await p.evaluate(()=>{const b=document.querySelector('.w-body'),r=b.querySelector('.rpe').getBoundingClientRect(),d=document.querySelector('.w-dock [data-a=done]').getBoundingClientRect();const l=b.querySelector('.rpe>.lbl').getBoundingClientRect(),c=[...b.querySelectorAll('.rpe button')].map(e=>{const q=e.getBoundingClientRect();return q.left+q.width/2;});return {name:c[0]-l.right,centre:Math.abs(c[2]-innerWidth/2),over:b.scrollHeight-b.clientHeight,gap:d.top-r.bottom,moved:getComputedStyle(document.querySelector('#live')).transform.replace(/^matrix\(1, 0, 0, 1, 0, 0\)$/,'none')};});assert(m.name>=3&&m.centre<1&&m.over<=0&&m.gap>=7&&m.moved==='none',JSON.stringify({width,height,extra,m}));
  await p.evaluate(()=>TEST.A.discard());}
 await p.setViewportSize({width:390,height:844});
});
console.log(JSON.stringify({engine,results},null,2));await b.close();if(results.some(r=>!r.ok))process.exitCode=1;
})().catch(e=>{console.error(e);process.exit(1)});
