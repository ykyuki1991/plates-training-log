// Exercise plans and settings: isolated browser tests, synthetic records only.
const fs=require('fs'),path=require('path'),assert=require('assert'),{chromium,webkit}=require('playwright');
(async()=>{
const source=process.env.PLATES_SOURCE||path.join(__dirname,'../index.html'),engine=process.env.ENGINE||'webkit';
let html=fs.readFileSync(source,'utf8').replace(/<link[^>]+fonts\.(googleapis|gstatic)\.com[^>]*>/g,'');
html=html.replace(/\}\)\(\);\s*<\/script>\s*<\/body>/,"window.TEST={get S(){return S},set S(v){S=norm(v)},A,U,seed,renderAll,buildSession,buildRoutineItem,buildItem,save,exSetting,updateRest,suggest,maxItem,metaDoc,openSheet};})();</script></body>");
const b=await (engine==='webkit'?webkit:chromium).launch({executablePath:engine==='webkit'?'/Users/yuki/Library/Caches/ms-playwright/webkit-2359/pw_run.sh':'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const c=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,acceptDownloads:true}),p=await c.newPage();
await p.route('http://plates.test/**',r=>r.fulfill({contentType:'text/html',body:html}));await p.route('https://fonts.googleapis.com/**',r=>r.abort());
let errors=[],results=[];p.on('pageerror',e=>errors.push(e.message));const sh=()=>p.locator('.sheet-wrap.in .sheet').last();
async function run(name,fn){if(process.env.TEST_FILTER&&!name.includes(process.env.TEST_FILTER))return;errors=[];await p.goto('http://plates.test/',{waitUntil:'domcontentloaded'});await p.evaluate(()=>{localStorage.clear();TEST.S=TEST.seed();TEST.S.settings.sound=0;TEST.S.settings.fx=0;TEST.U.boot=false;TEST.U.workoutOpen=false;TEST.U.summary=null;TEST.U.pick=null;TEST.renderAll();TEST.save();});
try{await fn();assert.deepEqual(errors,[]);results.push({name,ok:true});}catch(e){results.push({name,ok:false,error:e.message});}console.error(name,results.at(-1).ok,results.at(-1).error||'');await p.evaluate(()=>localStorage.clear());}
async function keypad(value){for(const k of String(value))await sh().locator('[data-a="pad-k"][data-k="'+k+'"]').click();await sh().locator('[data-a="pad-ok"]').click();}
async function plan(field,value){await sh().locator('[data-a="plan-value"][data-f="'+field+'"]').click();await keypad(value);}
async function openPlan(rid='r1',i=0){await p.locator('[data-tab=menus]').click();await p.locator('[data-a=edit-routine][data-id="'+rid+'"]').click();await sh().locator('[data-a=plan-edit][data-i="'+i+'"]').click();}
await run('Failed-only MAX can finish, reopen, and later record a success',async()=>{
 await p.evaluate(()=>{TEST.S.maxes.bench=[{t:1,w:100}];TEST.renderAll();});
 await p.locator('[data-a=other]').click();await sh().locator('[data-a=lib][data-kind=max]').click();await p.locator('[data-a=lib-pick][data-ex=bench]').click();
 const n=await p.evaluate(()=>TEST.S.active.items[0].sets.filter(t=>t.wu).length);
 for(let i=0;i<n;i++)await p.locator('#workout [data-a=skip]').click();
 await p.locator('#workout [data-a=miss]').click();await p.locator('#workout [data-a=end]').click();
 await p.locator('#summary.open').waitFor();assert((await p.locator('#summary .kv.max').innerText()).includes('KG'));assert((await p.locator('#summary').innerText()).toLowerCase().includes('no completed sets'));
 assert.equal(await p.evaluate(()=>TEST.S.sessions.at(-1).items[0].miss.length),1);assert.equal(await p.evaluate(()=>TEST.S.maxes.bench.length),1);
 await p.evaluate(()=>{TEST.S.sessions.unshift({id:'prior-normal',start:1,end:2,items:[{ex:'bench',sets:[{w:60,r:8}]}]});TEST.openSheet({type:'sess',id:TEST.S.sessions.at(-1).id,full:true});});assert(!/Infinity|NaN/.test(await sh().textContent()));await sh().locator('[data-a=sheet-close]').click();await p.evaluate(()=>{TEST.S.sessions=TEST.S.sessions.filter(s=>s.id!=='prior-normal');});
 await p.locator('#summary [data-a=reopen]').click();assert.equal(await p.evaluate(()=>TEST.S.sessions.length),0);
 await p.locator('#workout [data-a=unskip]').last().click();await p.locator('#workout [data-a=done]').click();await p.locator('#workout [data-a=finish]').click();
 assert.equal(await p.evaluate(()=>TEST.S.maxes.bench.length),2);assert.equal(await p.evaluate(()=>TEST.S.sessions.length),1);
});
await run('Partly unfinished MAX with a miss offers Save & finish',async()=>{
 await p.evaluate(()=>{TEST.S.active={id:'fail',rid:'max',kind:'max',name:'MAX CHALLENGE',color:'orange',start:Date.now(),cur:0,items:[{ex:'bench',reps:1,max:1,sets:[{w:100,r:1,at:1,skip:1,miss:1},{w:100,r:1,at:1}]}]};TEST.U.workoutOpen=true;TEST.renderAll();});
 await p.locator('#workout [data-a=end]').click();await sh().locator('[data-a=finish]').click();await p.locator('#summary.open').waitFor();
});
await run('Home keeps the title and START in place and lists every exercise for 0, 2, 5 and 7 exercises at three widths',async()=>{
 for(const width of [320,390,430]){await p.setViewportSize({width,height:844});for(const n of [0,2,5,7]){
 const rows=await p.evaluate(n=>{const T=TEST;T.S.routines=['CHEST','BACK','SHOULDERS & ARMS','LEGS'].map((name,i)=>({id:'r'+i,name,color:['red','blue','violet','green'][i],items:Array.from({length:n},()=>({ex:'bench',sets:3,reps:8}))}));if(n)T.S.routines[1].items[0]={ex:'deadlift',sets:3,reps:5,alternate:{ex:'rack-pull',sets:4,reps:6}};
 return T.S.routines.map(r=>{T.U.pick=r.id;T.renderAll(false);const q=s=>document.querySelector(s)?.getBoundingClientRect(),hero=q('.hero'),start=q('.hero-go'),title=q('.hero-name'),choice=q('.tl .alt-seg'),load=q('.tl li .w');return {height:hero.height,start:start.y,title:title.bottom,count:document.querySelectorAll('.tl li').length,clear:!choice||choice.right<=load.left+.1,seen:start.bottom<=innerHeight};});},n);
 assert(rows.every(r=>Math.abs(r.height-rows[0].height)<1&&Math.abs(r.start-rows[0].start)<1&&Math.abs(r.title-rows[0].title)<1),JSON.stringify({width,n,rows}));assert(rows.every(r=>r.count===n&&r.clear&&r.seen),JSON.stringify({width,n,rows}));
 }}await p.setViewportSize({width:390,height:844});
});
await run('Plan editor saves exact weight, reps and sets, without changing other routines',async()=>{
 await openPlan();await plan('weight',72.5);await plan('sets',4);await plan('reps',6);
 await sh().locator('[data-a=ex-setting][data-k=step][data-v="1.25"]').click();await sh().locator('[data-a=ex-setting][data-k=rest][data-v="180"]').click();
 await p.reload();const data=await p.evaluate(()=>({plan:TEST.S.routines[0].items[0],prefs:TEST.S.exerciseSettings.bench}));assert.equal(data.plan.weight,72.5);assert.equal(data.plan.reps,6);assert.equal(data.plan.sets,4);assert.deepEqual(data.prefs,{step:1.25,rest:180});
 await p.locator('[data-a=start]').click();assert.deepEqual(await p.evaluate(()=>TEST.S.active.items[0].sets.map(t=>[t.w,t.r])),Array(4).fill([72.5,6]));assert.equal(await p.evaluate(()=>TEST.S.active.items[0].sug),null);
 await p.locator('#workout [data-a=step][data-f=w][data-d="1"]').click();await p.locator('#workout [data-a=done]').click();
 assert.equal(await p.evaluate(()=>TEST.S.active.items[0].sets[0].w),73.75);assert.equal(await p.evaluate(()=>TEST.S.active.rest.signal),180);
 await p.locator('#workout [data-a=rest-min]').click();await p.locator('#workout [data-a=go][data-d="1"]').click();assert.equal(await p.evaluate(()=>TEST.S.active.rest.signal),180);
 const w=await p.evaluate(()=>TEST.S.active.items[1].sets[0].w);await p.locator('#workout [data-a=step][data-f=w][data-d="1"]').click();assert.equal(await p.evaluate(()=>TEST.S.active.items[1].sets[0].w),w+2.5);
 await p.locator('#workout [data-a=done]').click();assert.equal(await p.evaluate(()=>TEST.S.active.rest.signal),120);
 await p.reload();assert.equal(await p.evaluate(()=>TEST.S.active.items[0].sets[0].w),73.75);
 await p.evaluate(()=>TEST.A.finish());assert.equal(await p.evaluate(()=>TEST.buildSession(TEST.S.routines[0]).items[0].sets[0].w),72.5);
});
await run('Unset weight uses previous performance; zero is an explicit planned weight',async()=>{
 await p.evaluate(()=>{TEST.S.sessions=[{id:'normal',rid:'r1',name:'CHEST',color:'red',start:1,end:2,items:[{ex:'bench',sets:[{w:65,r:8}]}]}];TEST.S.routines[0].items[0].weight=75;TEST.S.routines[0].items[0].initialWeight=80;TEST.renderAll();});
 await openPlan();await sh().locator('[data-a=plan-last]').click();assert.equal(await p.evaluate(()=>TEST.buildSession(TEST.S.routines[0]).items[0].sets[0].w),65);assert.equal(await p.evaluate(()=>TEST.S.routines[0].items[0].initialWeight),undefined);
 await plan('weight',0);assert.equal(await p.evaluate(()=>TEST.buildSession(TEST.S.routines[0]).items[0].sets[0].w),0);
});
await run('Floor and half plans are independent and survive rotation and undo',async()=>{
 await p.evaluate(()=>{TEST.S.routines[1].items[0]={ex:'deadlift',sets:3,reps:5,alternate:{ex:'rack-pull',sets:3,reps:5}};TEST.renderAll();});
 await openPlan('r2');await plan('weight',110);await sh().locator('[data-a=plan-variant][data-ex=rack-pull]').click();await plan('weight',130);await plan('sets',4);await plan('reps',6);
 await p.reload();await p.locator('[data-a=pick][data-id=r2]').click();await p.locator('.tl [data-a=alt-plan][data-ex=rack-pull]').click();await p.locator('[data-a=start]').click();
 assert.deepEqual(await p.evaluate(()=>TEST.S.active.items[0].sets.map(t=>[t.w,t.r])),Array(4).fill([130,6]));
 await p.locator('#workout [data-a=alt-now][data-ex=deadlift]').click();assert.deepEqual(await p.evaluate(()=>TEST.S.active.items[0].sets.map(t=>[t.w,t.r])),Array(3).fill([110,5]));
 await p.locator('#workout [data-a=done]').click();await p.evaluate(()=>TEST.A.finish());const info=await p.evaluate(()=>{const r=TEST.S.routines[1].items[0];return [r.ex,r.weight,r.alternate.weight];});assert.deepEqual(info,['rack-pull',130,110]);
 await p.locator('#summary [data-a=reopen]').click();assert.equal(await p.evaluate(()=>TEST.S.active.items[0].sets[0].w),110);
});
await run('Editing next plan leaves the active session and prior history untouched',async()=>{
 const before=await p.evaluate(()=>{TEST.S.sessions=[{id:'old',start:1,end:2,items:[{ex:'bench',sets:[{w:60,r:8}]}]}];TEST.S.active=TEST.buildSession(TEST.S.routines[0]);TEST.renderAll();return {active:TEST.S.active,history:TEST.S.sessions};});
 await openPlan();await plan('weight',90);await plan('reps',5);const after=await p.evaluate(()=>({active:TEST.S.active,history:TEST.S.sessions}));assert.deepEqual(after,before);
});
await run('Exercise defaults, OFF, suggestions and MAX increments use the right lift',async()=>{
 const result=await p.evaluate(()=>{const T=TEST,S=T.S;S.exerciseSettings={bench:{step:1.25,rest:0}};S.sessions=[{id:'old',start:1,end:2,items:[{ex:'bench',sets:Array.from({length:3},()=>({w:60,r:8}))}]}];S.active=T.buildSession(S.routines[0]);S.active.rest={start:Date.now()-200000,ex:'bench',signal:0};T.U.workoutOpen=true;T.renderAll();const noSignal=document.querySelector('#rest-mark').style.display==='none';T.A['ex-default']({dataset:{ex:'bench',k:'rest'}});S.settings.rest=90;S.settings.step=5;const suggestion=T.buildItem('bench',3,8).sug,summary=T.suggest(S.sessions[0].items[0],8,3),step=T.exSetting('incline-db','step'),rest=T.exSetting('bench','rest');
 S.active={id:'max',rid:'max',kind:'max',start:Date.now(),name:'MAX CHALLENGE',color:'orange',cur:0,items:[{ex:'bench',max:1,reps:1,sets:[{w:80,r:1,at:1,done:true}]}]};T.A.attempt();const attempt=S.active.items[0].sets.at(-1).w;T.A['ex-default']({dataset:{ex:'bench',k:'step'}});return {noSignal,suggestion,summary:summary.note,step,rest,attempt,reset:T.exSetting('bench','step')};});
 assert.deepEqual(result,{noSignal:true,suggestion:1.25,summary:'Suggest +1.25 KG',step:5,rest:90,attempt:81.25,reset:5});
});
await run('Plans and exercise settings survive backup/restore and cloud metadata',async()=>{
 await p.evaluate(()=>{TEST.S.routines[0].items[0].weight=72.5;TEST.S.exerciseSettings.bench={step:1.25,rest:0};TEST.save();});
 const wait=p.waitForEvent('download');await p.evaluate(()=>void TEST.A.export());const dl=await wait,bytes=fs.readFileSync(await dl.path());
 await p.evaluate(()=>{TEST.S=TEST.seed();TEST.renderAll();TEST.A.settings();});await sh().locator('#imp').setInputFiles({name:'backup.json',mimeType:'application/json',buffer:bytes});await p.waitForTimeout(150);
 assert.deepEqual(await p.evaluate(()=>TEST.S.exerciseSettings.bench),{step:1.25,rest:0});assert.equal(await p.evaluate(()=>TEST.S.routines[0].items[0].weight),72.5);assert.deepEqual(await p.evaluate(()=>TEST.metaDoc().exerciseSettings.bench),{step:1.25,rest:0});
});
await run('Malformed new plan/settings fields cannot replace existing records',async()=>{
 for(const kind of ['weight','step','rest']){const backup=await p.evaluate(kind=>{const s=TEST.seed();if(kind==='weight')s.routines[0].items[0].weight=-5;else s.exerciseSettings.bench={[kind]:kind==='step'?0:601};return s;},kind);
 const before=await p.evaluate(()=>JSON.stringify(TEST.S));await p.evaluate(()=>TEST.A.settings());await sh().locator('#imp').setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))});await p.waitForTimeout(100);assert.equal(await p.evaluate(()=>JSON.stringify(TEST.S)),before);await sh().locator('[data-a=sheet-close]').click();}
});
await run('Imported starting weights and old backups retain their behavior',async()=>{
 const data=await p.evaluate(()=>{const T=TEST,S=T.S,plan={ex:'bench',sets:3,reps:5,initialWeight:70};S.sessions=[{id:'liftlog-1',start:1,end:2,items:[{ex:'bench',sets:[{w:65,r:5}]}]}];const imported=T.buildRoutineItem(plan).sets[0].w;S.sessions.push({id:'normal',start:3,end:4,items:[{ex:'bench',sets:[{w:67.5,r:5}]}]});const later=T.buildRoutineItem(plan).sets[0].w;plan.weight=80;const explicit=T.buildRoutineItem(plan).sets[0].w;delete S.exerciseSettings;T.S=S;return {imported,later,explicit,defaults:T.exSetting('bench','step')};});assert.deepEqual(data,{imported:70,later:67.5,explicit:80,defaults:2.5});
});
console.log(JSON.stringify({engine,results},null,2));await b.close();if(results.some(r=>!r.ok))process.exitCode=1;
})().catch(e=>{console.error(e);process.exit(1)});
