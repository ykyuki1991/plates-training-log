// 8-week bench program. Run with ENGINE=webkit or ENGINE=chromium, using Playwright. BROWSER_PATH overrides the executable.
// Everything is served in memory on a fresh origin. No personal history or clock changes on the device.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {webkit, chromium} = require('playwright');

// Independent expected weights, reps, set counts and RPE bounds for a 125 kg starting max.
const weeks = [
  [5,7, [85,8,2],   [92.5,6,2],  [97.5,4,2]],
  [6,8, [85,8,3],   [92.5,6,3],  [97.5,4,3]],
  [6,8, [87.5,8,3], [95,6,3],    [102.5,4,3]],
  [7,9, [92.5,7,3], [97.5,5,3],  [105,3,3]],
  [7,9, [95,7,3],   [102.5,5,3], [107.5,3,3]],
  [8,10,[97.5,6,3], [105,4,3],   [112.5,2,3]],
  [8,10,[100,6,3],  [107.5,4,3], [112.5,2,3]],
  [6,8, [97.5,4,2], [102.5,3,2], null]
];
const days = weeks.flatMap(([lo,hi,...work],i) =>
  work.map((set,j) => ({lo,hi,set,offset:i*7+j*2,label:'W'+(i+1)+'D'+(j+1)})));
const ladder = [[20,10],[60,5],[80,3],[100,2],[115,1]];
const attempts = [122.5,125,127.5,130,132.5,135];
const date = (days=0) => new Date(Date.parse('2027-01-03T10:00:00+09:00')+days*86400000);
const ymd = offset => date(offset).toISOString().slice(0,10);

(async()=>{
  const engine=process.env.ENGINE||'webkit';
  const source=process.env.PLATES_SOURCE||path.join(__dirname,'../index.html');
  const html=fs.readFileSync(source,'utf8')
    .replace(/<link[^>]+fonts\.(googleapis|gstatic)\.com[^>]*>/g,'')
    .replace(/\}\)\(\);\s*<\/script>\s*<\/body>/,
      'window.TEST={get S(){return S},set S(v){S=norm(v)},A,U,LS,seed,topSheet,renderAll,buildSession,buildItem,save,closeSheet,metaDoc,work,exStats,maxOf,validateBackup,dupNow,dupAhead,dupItem,dupStep,dupAdvice,buildToday,todayOf,dupSession,dupTarget,dupRx,dupDays,dupEnd,dayAfter,dk};})();</script></body>');
  assert.ok(html.includes('window.TEST='));
  const opt={headless:true};
  if(process.env.BROWSER_PATH) opt.executablePath=process.env.BROWSER_PATH;
  else if(engine==='chromium'&&process.platform==='darwin') opt.channel='chrome';
  else if(engine==='webkit'&&process.platform==='darwin'&&!fs.existsSync(webkit.executablePath())){
    const local=path.join(require('node:os').homedir(),'Library/Caches/ms-playwright/webkit-2359/pw_run.sh');
    if(fs.existsSync(local))opt.executablePath=local;
  }
  const browser=await (engine==='webkit'?webkit:chromium).launch(opt);
  const errors=[],results=[];
  const ctx=await browser.newContext({viewport:{width:390,height:844},timezoneId:'Asia/Tokyo',isMobile:true,hasTouch:true,acceptDownloads:true});
  await ctx.addInitScript(()=>{
    for(const key of ['AudioContext','webkitAudioContext'])Object.defineProperty(window,key,{value:undefined});
  });
  const p=await ctx.newPage();
  p.setDefaultTimeout(4000);
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>r.request().url()==='http://plates.test/'?r.fulfill({contentType:'text/html',body:html}):r.abort());
  const clock=offset=>p.clock.setFixedTime(date(offset));
  const state=()=>p.evaluate(()=>JSON.parse(localStorage.getItem(TEST.LS)));
  const act=(a,extra='')=>'[data-a="'+a+'"]'+extra;
  const top=()=>p.locator('.sheet-wrap.in .sheet').last();
  const tap=(a,extra='')=>p.locator(act(a,extra)+':visible').last().tap();
  const shot=async name=>{if(process.env.SHOTS){await p.waitForTimeout(620);await p.screenshot({path:path.join(process.env.SHOTS,name+'.png')});}};
  // For the full cycle use the real DOM handlers without waiting through each decorative animation.
  const clicks=(...names)=>p.evaluate(list=>{
    for(const a of list){
      const candidates=[...document.querySelectorAll('[data-a="'+a+'"]')].filter(el=>!el.disabled&&el.getClientRects().length&&!el.closest('.sheet-wrap:not(.in)'));
      if(!candidates.length)throw Error('Missing '+a+' on '+document.body.innerText.slice(-200));
      candidates.at(-1).click();
    }
  },names);
  const seed=async()=>p.evaluate(()=>{
    const T=TEST;
    localStorage.clear();
    T.S=T.seed();
    Object.assign(T.S.settings,{sound:0,fx:0,hint:1});
    Object.assign(T.U,{tab:'home',boot:false,workoutOpen:false,summary:null,pick:null});
    T.renderAll(false); T.save();
  });
  const run=async(name,fn)=>{
    if(process.env.TEST_FILTER&&!name.includes(process.env.TEST_FILTER))return;
    errors.length=0;
    try{
      await clock(0);
      await p.goto('http://plates.test/',{waitUntil:'domcontentloaded'});
      await seed();
      await fn();
      assert.deepEqual(errors,[]);
      results.push({name,ok:true});
    }catch(error){
      const message=error.stack.split('\n').slice(0,9).join('\n').slice(0,650);
      results.push({name,ok:false,error:message});
      await shot('failed-'+results.length);
    }
    console.error(name,results.at(-1).ok,results.at(-1).error||'');
    await p.evaluate(()=>localStorage.clear());
  };
  const snapshots={};
  const cursor=()=>p.evaluate(()=>TEST.dupNow()?.n);
  const choices=()=>p.locator('#view [data-a="pick"]').evaluateAll(bs=>bs.map(b=>b.dataset.id));
  const selected=()=>p.locator('#view [data-a="pick"][aria-pressed="true"]').getAttribute('data-id');
  const programIds=()=>p.locator('#view [data-sort="routines"] [data-a="edit-routine"]').evaluateAll(bs=>bs.map(b=>b.dataset.id));
  const programNext=()=>p.locator('#view [data-sort="routines"] [data-a="edit-routine"]:has(b .lbl)').getAttribute('data-id');
  const home=()=>p.evaluate(()=>{TEST.U.tab='home';TEST.U.pick=null;TEST.renderAll(false);});
  const closeRest=()=>p.evaluate(()=>{if(TEST.S.active?.rest)TEST.A['rest-close']();});
  const finish=()=>p.evaluate(()=>TEST.A.finish());
  const restoreState=async data=>p.evaluate(saved=>{
    const T=TEST; T.S=saved;Object.assign(T.U,{tab:'home',boot:false,workoutOpen:false,summary:null,pick:null});T.renderAll(false);T.save();
  },data);
  const seedPlan=(args={})=>p.evaluate(o=>{
    const T=TEST;
    T.S.dup={id:'cycle',cadence:2,days:[0,2,4],base:125,base0:125,goal:130,start:'2027-01-03',rest:300,...o};
    T.renderAll(false);T.save();
  },args);
  const snapshot=async i=>{
    await clock(days[i].offset);
    if(!snapshots[i]){
      await seedPlan();
      snapshots[i]=await p.evaluate(seq=>{
        const {S,dupItem}=TEST;
        seq.forEach(({offset},n)=>{
          const item=dupItem(S.dup,n);
          item.dup.ok=1;
          const start=Date.parse('2027-01-03T10:00:00+09:00')+offset*86400000;
          S.sessions.push({id:'dup-'+n,rid:'dup',kind:'dup',name:'BENCH PRESS',color:'red',start,end:start+60000,items:[item]});
        });
        return S;
      },days.slice(0,i));
    }
    return snapshots[i];
  };
  const activate=async(start=ymd(0),custom=false)=>{
    await p.locator('[data-tab=menus]').tap();
    await tap('tpl');
    await top().locator(act('dup')).tap();
    await top().locator(act('dup-save')).waitFor();
    if(custom){
      await tap('dup-day','[data-v="3"]');
      await tap('dup-day','[data-v="2"]');
    }
    await shot('setup');
    await top().locator(act('dup-save')).tap();
    const s=await state();
    assert.ok(s.dup);
    assert.deepEqual([s.dup.base,s.dup.goal,s.dup.rest,s.dup.days,s.dup.start],[125,130,300,custom?[0,2,4]:[0,3,4],start]);
    assert.equal(s.active,null);
    await shot('today');
  };
  const solo=async()=>{
    // Explicit bench-only training leaves the underlying rotation alone.
    if(!await p.locator('[data-a="dup-mode"][data-m="solo"]').count())await p.evaluate(()=>document.querySelector('[data-a=pick][data-id=r2]').click());
    await p.evaluate(()=>{
      const b=document.querySelector('[data-a="dup-mode"][data-m="solo"]');
      if(!b)throw Error('Missing solo mode');
      if(b.getAttribute('aria-pressed')!=='true')b.click();
    });
    await clicks('start');
  };
  const levels=()=>p.evaluate(()=>{
    const row=[...document.querySelectorAll('#workout .rpe')].find(e=>e.offsetHeight);
    if(!row)return [];
    const {left,right}=(row.querySelector('.trk')||row).getBoundingClientRect();
    return [...row.querySelectorAll('[data-a=rpe]')].filter(e=>{
      const rect=e.getBoundingClientRect(),mid=rect.x+rect.width/2;
      return mid>left&&mid<right;
    }).map(e=>+e.dataset.v);
  });
  const choose=v=>p.evaluate(value=>{
    const choice=[...document.querySelectorAll('#workout [data-a="rpe"]')].find(e=>+e.dataset.v===value&&e.offsetHeight);
    if(!choice)throw Error('Missing effort '+value);
    const track=choice.closest('.trk');
    if(track){
      const rc=choice.getBoundingClientRect(),tr=track.getBoundingClientRect();
      if(rc.left<tr.left||rc.right>tr.right)track.scrollLeft+=rc.x+rc.width/2-tr.x-tr.width/2;
    }
    choice.click();
  },v);
  const adjustment=()=>p.evaluate(()=>document.querySelector('#rest-next [data-a=adj]')?.textContent||'');
  const apply=()=>clicks('adj');
  await run('Independent program table and every scheduled date including the final Thursday',async()=>{
    await seedPlan();
    const actual=await p.evaluate(()=>{
      const T=TEST;
      const steps=Array.from({length:24},(_,i)=>T.dupStep(i,125));
      return {steps,ahead:T.dupAhead(T.dupNow()),final:T.dupItem(T.S.dup,23)};
    });
    assert.deepEqual(actual.ahead,days.map(d=>ymd(d.offset)));
    for(const [i,{set,lo,hi,label}] of days.entries()){
      const x=actual.steps[i];
      assert.equal('W'+x.week+'D'+x.day,label);
      if(set)assert.deepEqual([x.lo,x.hi,x.w,x.r,x.sets],[lo,hi,...set],label);
      else assert.ok(x.max);
    }
    assert.deepEqual(actual.final.sets.filter(t=>t.wu).map(t=>[t.w,t.r]),ladder);
    assert.deepEqual(actual.final.dup.tries,attempts.slice(0,4));
  });
  await run('Different baseline, custom weekdays, rest override and the bar floor',async()=>{
    await seedPlan({days:[1,3,5],start:ymd(1),rest:225,base:100,base0:100,goal:105});
    const old=await state();
    assert.equal(await p.evaluate(()=>TEST.dupNow().now),false);
    await clock(1);
    const result=await p.evaluate(()=>{
      const T=TEST;
      return {days:T.dupAhead(T.dupNow()),sets:Array.from({length:23},(_,i)=>T.dupItem(T.S.dup,i).sets[0]),low:T.dupItem({...T.S.dup,base:20},23)};
    });
    assert.deepEqual(result.days,days.map(d=>ymd(1+d.offset)));
    for(const [i,{w,r}] of result.sets.entries()){
      const [weight,reps]=days[i].set;
      assert.deepEqual([w,r],[Math.round(weight*100/125/2.5)*2.5,reps]);
    }
    assert.ok(result.low.sets.every(t=>t.w>=20));
    await home();await clicks('start','done');
    const s=await state();
    assert.equal(s.active.rest.signal,225);
    assert.deepEqual(s.settings,old.settings);
    assert.deepEqual(s.exerciseSettings,old.exerciseSettings);
  });
  await run('A missed week never consumes a workout, and a make-up session has a rest day',async()=>{
    await seedPlan();
    await clock(15); // Monday, two weeks later
    await home();
    assert.equal(await cursor(),0);
    await clicks('start','done');await closeRest();
    assert.equal(await cursor(),0);
    await clicks('done');await finish();
    assert.equal(await cursor(),1);
    assert.equal(await p.evaluate(()=>TEST.dupNow().due),ymd(18));
    await clock(16);
    assert.equal(await p.evaluate(()=>TEST.dupNow().now),false);
    await clock(18);
    assert.equal(await p.evaluate(()=>TEST.dupNow().now),true);
  });
  await run('RPE table uses the actual completed weight and ignores warm-ups and unlogged effort',async()=>{
    await seedPlan();
    const out=await p.evaluate(()=>{
      const {S,dupItem,dupAdvice}=TEST;
      return [5,5.5,6,6.5,7,7.5,8,8.5,9,9.5,10,null].map(v=>{
        const x=dupItem(S.dup,8);
        const [a,b]=x.sets;
        a.done=true;a.rpe=v;
        const first=dupAdvice(x,1)?.to??b.w;
        a.w=100;
        const altered=dupAdvice(x,1)?.to??b.w;
        a.wu=1;
        return [first,altered,dupAdvice(x,1)];
      });
    });
    assert.deepEqual(out.map(x=>x[0]),[107.5,105,102.5,102.5,102.5,102.5,102.5,100,97.5,95,92.5,102.5]);
    assert.equal(out[9][1],92.5);
    assert.ok(out.every(x=>x[2]===null));
  });
  await run('No cursor advance on a partial workout, only warm-ups or discard',async()=>{
    await seedPlan();
    await clicks('start','done');await finish();
    assert.equal(await cursor(),0);
    assert.equal((await state()).sessions[0].items[0].dup.ok,0);
    await clicks('reopen');await clicks('done');await finish();
    assert.equal(await cursor(),1);
    await clicks('reopen');
    assert.equal(await cursor(),0);
    await p.evaluate(()=>TEST.A.discard());
    assert.equal(await cursor(),0);
    await home(); await clicks('start','warmup','done');await finish();
    assert.equal(await cursor(),0);
  });
  await run('DUP lifts count for stats but never replace the prior standard bench prescription',async()=>{
    await p.evaluate(()=>{
      const T=TEST;
      T.S.sessions=[{id:'old',rid:'r1',name:'CHEST',start:1,end:2,color:'red',items:[{ex:'bench',sets:[{w:77.5,r:6}]}]}];
      T.save();
    });
    await seedPlan();
    await clicks('start','done');await closeRest();await clicks('done');await finish();
    const result=await p.evaluate(()=>({normal:TEST.buildItem('bench',2,5).sets.map(t=>t.w),stats:TEST.exStats().find(x=>x.ex==='bench').pts.length}));
    assert.deepEqual(result,{normal:[77.5,77.5],stats:2});
  });
  await run('All 24 dates, weights, reps, set counts, target RPEs and final MAX ladder',async()=>{
    const old=await state();
    await activate(ymd(0),true);
    for(const [i,d] of days.entries()){
      await clock(d.offset);
      await home();
      assert.equal(await cursor(),i,d.label+' cursor');
      if(i===8 || i===23) snapshots[i]=await state();
      await solo();
      const before=await state(),a=before.active,x=a.items[0];
      assert.equal(a.items.length,1,d.label);
      assert.equal(x.ex,'bench');
      if(d.set){
        const [w,r,n]=d.set;
        assert.deepEqual(x.sets.filter(t=>!t.wu).map(t=>[t.w,t.r]),Array(n).fill([w,r]),d.label);
        assert.deepEqual(await levels(),[d.lo,d.lo+.5,d.lo+1,d.lo+1.5,d.hi],d.label+' RPE');
        assert.equal(await p.locator('#workout [data-a=sug]').count(),0);
        for(let j=0;j<n;j++){
          await choose((d.lo+d.hi)/2);
          await clicks('done');
          if(j<n-1){
            const resting=await state();
            assert.equal(resting.active.rest.signal,300,d.label+' rest');
            assert.equal(resting.active.items[0].sets[j+1].rpe,undefined);
            assert.equal(resting.active.items[0].sets[j+1].w,w);
            await closeRest();
          }
        }
      }else{
        assert.equal(a.kind,'max');
        assert.deepEqual(x.sets.filter(t=>t.wu).map(t=>[t.w,t.r]),ladder);
        for(const _ of ladder){await clicks('done');await closeRest();}
        for(const [j,w] of attempts.entries()){
          if(j)await clicks('attempt');
          const next=(await state()).active.items[0].sets.find(t=>!t.done&&!t.skip);
          assert.ok(next.at);assert.deepEqual([next.w,next.r],[w,1]);
          await clicks(j===attempts.length-1?'miss':'done');
          await closeRest();
        }
      }
      await finish();
      const after=await state();
      assert.equal(after.nextId,old.nextId,d.label+' separate training does not rotate');
      assert.deepEqual(after.routines,old.routines,d.label+' original plans');
      assert.equal(after.sessions.length,i+1);
      assert.equal(await cursor(),i+1,d.label+' recorded');
      assert.equal(after.active,null);
      if(i===0){
        await clicks('reopen');
        assert.equal(await cursor(),0);
        assert.equal((await state()).sessions.length,0);
        await finish();
        assert.equal(await cursor(),1);
      }
      if(i===23){
        assert.deepEqual(await choices(),['r1','r2','r3','r4']);
        assert.equal(await selected(),'r1');
        assert.equal(after.maxes.bench.at(-1).w,132.5);
        assert.deepEqual(after.sessions.at(-1).items[0].miss,[135]);
        const text=await p.locator('#summary').innerText();
        for(const s of ['125','132.5','7.5','130'])assert.ok(text.includes(s),text);
        await shot('max-result');
        await clicks('reopen');
        assert.equal(await cursor(),23);
        assert.ok(!(await state()).maxes.bench?.length);
        await clicks('minimize');
        await p.locator('[data-tab=menus]').tap();
        assert.deepEqual(await programIds(),['r1','r2','r3','r4']);
        await clicks('resume');
        await finish();
        assert.equal(await cursor(),24);
        assert.equal((await state()).maxes.bench.length,1);
      }
      await clicks('sum-close');
    }
    await clicks('start');
    const active=(await state()).active;
    assert.deepEqual(active.items.map(i=>i.ex),old.routines[0].items.map(i=>i.ex));
    assert.deepEqual(await levels(),[8,8.5,9,9.5,10]);
  });
  await run('RPE on the set just logged, optional adjustment of only the next work set',async()=>{
    const third=await snapshot(8);
    for(const [rpe,kg] of [[5,107.5],[5.5,105],[6,102.5],[6.5,102.5],[7,102.5],[7.5,102.5],[8,102.5],[8.5,100],[9,97.5],[9.5,95],[10,92.5],[null,102.5]]){
      await restoreState(third);
      await clicks('start');
      const weights=async()=>(await state()).active.items[0].sets.map(t=>t.w);
      assert.deepEqual(await weights(),[102.5,102.5,102.5]);
      if(rpe!=null)await choose(rpe);
      assert.equal((await state()).active.cur,0);
      assert.equal((await state()).active.items[0].sets[0].rpe,rpe??undefined);
      if(rpe===9.5)await shot('rpe-high');
      await clicks('done');
      assert.deepEqual(await weights(),[102.5,102.5,102.5]);
      const t=(await state()).active.items[0].sets;
      assert.equal(t[0].rpe,rpe??undefined);
      assert.equal(t[1].rpe,undefined);
      assert.ok(t[0].done);
      if(kg!==102.5){
        const row=await adjustment();
        assert.ok(row.includes(String(kg)),rpe+' -> '+row);
        if(rpe===9.5)await shot('rpe-proposal');
        await apply();
        assert.deepEqual(await weights(),[102.5,kg,102.5]);
        await apply();
        assert.deepEqual(await weights(),[102.5,102.5,102.5]);
        await apply();
        await closeRest();
        await clicks('done');
        assert.deepEqual(await weights(),[102.5,kg,102.5]);
      }else assert.equal(await adjustment(),'');
      await p.evaluate(()=>TEST.A.discard());
    }
  });
  const allIds=['r1','r2','r3','r4'];
  const upNext=async()=> (await p.locator('#summary .kv:has-text("Up next") .nm').textContent()).trim();
  const pair=async()=>{await clicks('done');await closeRest();await clicks('done');await closeRest();};
  await run('Program rotation: chest is the scheduled bench, other routines combine with it without losing lifts',async()=>{
    const original=await state();
    await activate();
    assert.deepEqual(await choices(),allIds);
    assert.equal(await selected(),'r1');
    for(const r of original.routines){
      await tap('pick','[data-id="'+r.id+'"]');
      const expected=r.id==='r1'?['bench']:['bench',...r.items.map(x=>x.ex)];
      await clicks('start');
      const a=(await state()).active;
      assert.equal(a.rid,r.id);
      assert.deepEqual(a.items.map(x=>x.ex),expected);
      assert.deepEqual(a.items[0].sets.map(t=>[t.w,t.r]),[[97.5,4],[97.5,4]]);
      assert.deepEqual((await state()).routines,original.routines);
      await p.evaluate(()=>TEST.A.discard());assert.equal(await cursor(),0);
    }
    await tap('pick','[data-id="r2"]');
    await clicks('start');await pair();await clicks('next-ex');
    assert.deepEqual(await levels(),[8,8.5,9,9.5,10]);
    await clicks('done');await closeRest();await finish();
    assert.equal((await state()).nextId,'r3');
    assert.equal(await cursor(),1);
    await clicks('sum-close');await clock(1);await home();
    assert.deepEqual(await choices(),allIds);assert.equal(await selected(),'r3');
    await clicks('start');
    assert.deepEqual((await state()).active.items.map(x=>x.ex),original.routines[2].items.map(i=>i.ex));
  });
  await run('Program rotation: Wednesday back and Day 1, Thursday legs and Day 2, Sunday chest and Day 3, Monday back',async()=>{
    // Same IDs as the four-day import, with made-up data.
    const base=await state(),ids=['chest','back','shoulder_arm','legs'];
    base.routines.forEach((r,i)=>{r.id=ids[i];});
    base.routines[0].items=['bench','pec-fly','decline-machine','incline-machine'].map(ex=>({ex,sets:3,reps:8,weight:40}));
    base.nextId='back';
    await clock(-4);await restoreState(base);await activate(ymd(-4));
    assert.deepEqual(await choices(),ids);
    assert.equal(await selected(),'back');
    await clicks('start');
    let a=(await state()).active;
    assert.equal(a.rid,'back');
    assert.deepEqual(a.items[0].sets.map(t=>[t.w,t.r]),[[85,8],[85,8]]);
    await clicks('done');await closeRest();await clicks('done');await closeRest();
    await clicks('next-ex','done');await finish();await clicks('sum-close');
    assert.equal(await selected(),'shoulder_arm');
    await clock(-3);await home();await tap('pick','[data-id="legs"]');
    await clicks('start');
    a=(await state()).active;
    assert.deepEqual(a.items[0].sets.map(t=>[t.w,t.r]),[[75,6],[75,6]]);
    assert.equal(a.items[0].dup.role,'light');
    assert.deepEqual(await levels(),[5,5.5,6,6.5,7]);
    await pair();await clicks('next-ex','done');await finish();
    const s=(await state()).sessions.at(-1);
    assert.equal(s.rid,'legs');
    assert.equal(s.items[0].dup.n,1);
    assert.equal(await cursor(),2);
    assert.equal(await upNext(),'CHEST');
    await clicks('sum-close');
    assert.equal(await selected(),'chest');
    await p.locator('[data-tab=menus]').tap();
    assert.deepEqual(await programIds(),ids);
    assert.equal(await programNext(),'chest');
    // No edits, custom choices or manual date changes over the weekend.
    await clock(0);await p.reload({waitUntil:'domcontentloaded'});
    assert.equal(await selected(),'chest');
    assert.equal(await p.locator('#view .tl li').count(),1);
    assert.match(await p.locator('#view .tl').innerText(),/DAY 3/i);
    await clicks('start');
    a=(await state()).active;
    assert.equal(a.rid,'chest');
    assert.deepEqual(a.items.map(x=>x.ex),['bench']);
    assert.equal(a.items[0].dup.n,2);
    assert.deepEqual(a.items[0].sets.map(t=>[t.w,t.r]),[[97.5,4],[97.5,4]]);
    await pair();await finish();assert.equal(await upNext(),'BACK');
    await clicks('sum-close');await clock(1);await p.reload({waitUntil:'domcontentloaded'});
    assert.equal(await cursor(),3);
    assert.equal(await selected(),'back');
    await clicks('start');
    a=(await state()).active;
    assert.equal(a.rid,'back');
    assert.deepEqual(a.items.map(x=>x.ex),base.routines[1].items.map(x=>x.ex));
    await clicks('done');await finish();await clicks('sum-close');
    await clock(3);await home();assert.equal(await selected(),'shoulder_arm');
    await clicks('start');
    a=(await state()).active;
    assert.equal(a.items[0].dup.n,3);
    assert.deepEqual(a.items[0].sets.map(t=>[t.w,t.r]),[[85,8],[85,8],[85,8]]);
    assert.deepEqual((await state()).routines,base.routines);
  });
  await run('Automatic rotation: a missed light day, a long gap and a deliberate postponement',async()=>{
    const base=await state();
    base.nextId='r2';
    await clock(-4);await restoreState(base);await activate(ymd(-4));  // Wednesday
    await clicks('start');await pair();await clicks('next-ex','done');await finish();await clicks('sum-close');
    await clock(-3);await home();
    assert.equal(await p.locator('#view .tl .dp').count(),1);
    await clock(-2);await home(); // Friday, after missing Thursday's light workout
    assert.equal(await selected(),'r3');
    assert.equal(await p.locator('#view .tl .dp').count(),1);
    await clicks('start');assert.equal((await state()).active.items[0].dup.n,1);
    await p.evaluate(()=>TEST.A.discard());
    await p.locator('[data-tab="menus"]').tap();await p.locator('#view [data-a=dup]').tap();
    await tap('dup-move','[data-d="1"]');
    assert.equal((await state()).dup.move.d,ymd(-1));
    await p.reload({waitUntil:'domcontentloaded'});
    await clicks('start');
    assert.ok(!(await state()).active.items.some(x=>x.dup));
    await clicks('done');await finish();await clicks('sum-close');
    assert.equal(await cursor(),1);
    await clock(28);await p.reload({waitUntil:'domcontentloaded'});
    assert.equal(await selected(),'r4');
    await clicks('start');
    const a=(await state()).active;
    assert.equal(a.rid,'r4');
    assert.equal(a.items.filter(x=>x.dup).length,1);
    assert.equal(a.items[0].dup.n,1);
    await pair();await clicks('next-ex','done');await finish();await clicks('sum-close');
    assert.equal(await selected(),'r1');
    assert.equal(await cursor(),2);
    // A chest turn is previewed, but never starts a second bench without confirmation.
    await clicks('start');assert.equal((await state()).active,null);
    assert.match(await top().locator(act('dup-start')).innerText(),/today/i);
    await tap('sheet-close');await clock(29);await home();await clicks('start');
    assert.equal((await state()).active,null);
    assert.match(await top().locator(act('dup-start')).innerText(),/yesterday/i);
    await tap('dup-start');
    const earlier=(await state()).active;
    assert.equal(earlier.rid,'r1');assert.equal(earlier.items[0].dup.n,2);
    await pair();await finish();
    assert.equal(await cursor(),3);assert.equal(await upNext(),'BACK');
  });
  await run('Automatic rotation: chest partial, count, repeat, reopen and delete move both pointers together',async()=>{
    await seedPlan();
    const count=v=>p.evaluate(v=>document.querySelector('#summary [data-a="dup-count"][data-v="'+v+'"]').click(),v);
    const check=async(n,id,up)=>{
      assert.equal(await cursor(),n);assert.equal((await state()).nextId,id);
      assert.equal(await upNext(),up);
    };
    await clicks('start','done');await finish();await check(0,'r1','CHEST');
    await count(1);await check(1,'r2','BACK');
    await count(0);await check(0,'r1','CHEST');
    await count(1);await clicks('reopen');assert.equal(await cursor(),0);
    assert.equal((await state()).nextId,'r1');
    await clicks('done');await finish();await check(1,'r2','BACK');await clicks('sum-close');
    await p.reload({waitUntil:'domcontentloaded'});
    await p.evaluate(()=>{
      TEST.A.sess({dataset:{id:TEST.S.sessions[0].id}});
      TEST.A['sess-del']();TEST.A['sess-del']();
    });
    assert.equal(await selected(),'r1');assert.equal(await cursor(),0);
    assert.equal((await state()).sessions.length,0);
    await clicks('start');
    assert.equal((await state()).active.items[0].dup.n,0);
  });
  await run('Automatic rotation: filling an edited gap never repeats later completed days',async()=>{
    const base=await snapshot(5);
    base.sessions.splice(1,1);
    await restoreState(base);
    assert.equal(await cursor(),1);
    assert.equal(await p.evaluate(()=>TEST.dupAhead(TEST.dupNow()).length),20);
    await clicks('start');await pair();await finish();await clicks('sum-close');
    assert.equal(await cursor(),5);
    assert.equal((await state()).sessions.length,5);
  });
  await run('Automatic rotation: all 24 sessions stay in order with skips, consecutive visits and missed weeks',async()=>{
    const base=await state();base.nextId='r2';await restoreState(base);await seedPlan();
    let n=0,last=-100,offset=0,expected='r2';
    const schedule=[1,3,1,2,1,4,1,2,15,1,2,1,2,3,1,1,2];
    for(let visit=0;n<24&&visit<60;visit++){
      if(visit)offset+=schedule[(visit-1)%schedule.length];
      await clock(offset);await home();
      const ready=offset-last>=2;
      assert.equal((await state()).nextId,expected,'underlying turn on visit '+visit);
      if(ready&&n===23&&expected!=='r1'){
        // A standalone MAX takes precedence on Today without consuming a body-part turn.
        assert.match(await p.locator('#view .hero-name').innerText(),/max\s*test/i);
        assert.equal(await p.locator('#view [data-a=pick][aria-pressed=true]').count(),0);
      }else assert.equal(await selected(),expected,'next part on visit '+visit);
      if(visit===1||(expected==='r1'&&!ready)){
        // Occasionally choose another body part, leaving the program untouched.
        expected=visit===1?'r4':'r2';
        await p.evaluate(id=>TEST.A.pick({dataset:{id}}),expected);
      }
      await clicks('start');
      const a=(await state()).active;
      assert.equal(a.items.filter(x=>x.dup).length,ready?1:0,'visit '+visit);
      const soloMax=ready&&n===23&&expected!=='r1';
      if(ready){
        const x=a.items[0];
        assert.deepEqual([x.ex,x.dup.n],['bench',n]);
        if(expected==='r1')assert.equal(a.items.length,1);
        if(n===23){
          for(const _ of ladder)await clicks('skip');
          await clicks('done');await closeRest();
        }else{
          const [w,r,sets]=days[n].set;
          assert.deepEqual(x.sets.map(t=>[t.w,t.r]),Array(sets).fill([w,r]));
          for(let i=0;i<sets;i++){await clicks('done');await closeRest();}
        }
        last=offset;n++;
      }
      if(!soloMax){
        assert.equal(a.rid,expected);
        if(expected!=='r1'){
          if(ready)await clicks('next-ex');
          await clicks('done');await closeRest();
        }
        expected=allIds[(allIds.indexOf(expected)+1)%allIds.length];
      }
      await finish();await clicks('sum-close');assert.equal(await cursor(),n);
      assert.equal((await state()).nextId,expected,'rotation after visit '+visit);
      if(visit%6===0)await p.reload({waitUntil:'domcontentloaded'});
    }
    const saved=await state();
    assert.deepEqual(saved.sessions.flatMap(s=>s.items.filter(x=>x.dup).map(x=>x.dup.n)),days.map((_,i)=>i));
    assert.equal(await p.evaluate(()=>TEST.dupNow().over),true);
    assert.deepEqual(saved.routines,base.routines);
    await tap('pick','[data-id="r1"]');await clicks('start');
    assert.deepEqual((await state()).active.items.map(x=>x.ex),base.routines[0].items.map(x=>x.ex));
  });
  await run('Program rotation: active in a long gap, pause, resume, end and reload keep the original chest plan',async()=>{
    const base=await state();
    base.routines[0].items[0].weight=67.5;
    await restoreState(base);
    await seedPlan();await solo();await clicks('done');await closeRest();await clicks('done');
    await finish();await clicks('sum-close');
    const all=base.routines.map(r=>r.id);
    assert.deepEqual(await choices(),all);
    await clock(31);await p.reload({waitUntil:'domcontentloaded'});
    assert.deepEqual(await choices(),all);
    assert.equal(await selected(),'r1');assert.equal(await cursor(),1);
    await p.locator('[data-tab=menus]').tap();
    const manage=()=>p.locator('#view [data-a=dup]').tap();
    await manage();await tap('dup-pause');
    assert.deepEqual(await programIds(),all);assert.equal(await programNext(),'r1');
    await p.reload({waitUntil:'domcontentloaded'});
    assert.deepEqual(await choices(),all);
    assert.equal(await selected(),'r1');
    await clicks('start');assert.equal((await state()).active.items[0].sets[0].w,67.5);
    await p.evaluate(()=>TEST.A.discard());
    await p.locator('[data-tab=menus]').tap();await manage();await tap('dup-pause');
    assert.deepEqual(await programIds(),all);assert.equal(await programNext(),'r1');
    assert.equal(await cursor(),1);
    await tap('dup-end');await tap('dup-end');
    await p.reload({waitUntil:'domcontentloaded'});
    assert.deepEqual(await choices(),all);assert.equal(await selected(),'r1');
    assert.deepEqual((await state()).routines,base.routines);
    assert.equal((await state()).sessions.length,1);
  });
  await run('Program rotation: swipe and reorder use the visible rows, with chest saved in the middle',async()=>{
    const base=await state(),[chest,back,arms,legs]=base.routines;
    base.routines=[legs,chest,back,arms];base.nextId=chest.id;
    await restoreState(base);await seedPlan();
    assert.deepEqual(await choices(),['r4','r1','r2','r3']);assert.equal(await selected(),'r1');
    const swipe=async(left)=>p.evaluate(left=>{
      for(const [event,x] of [['touchstart',left?320:60],['touchend',left?60:320]]){
        const e=new Event(event,{bubbles:true}),point={clientX:x,clientY:140};
        Object.defineProperty(e,event==='touchend'?'changedTouches':'touches',{value:[point]});
        document.querySelector('#view .hero').dispatchEvent(e);
      }
    },left);
    await swipe(false);assert.equal(await selected(),'r4');
    await swipe(true);assert.equal(await selected(),'r1');
    await p.locator('[data-tab=menus]').tap();
    await tap('ord');await tap('mv','[data-l="routines"][data-i="0"][data-d="1"]');await tap('ord');
    assert.deepEqual(await programIds(),['r1','r4','r2','r3']);
    assert.deepEqual((await state()).routines,[chest,legs,back,arms]);
    await p.locator('#view .goal[data-a=dup]').tap();await tap('dup-pause');
    assert.deepEqual(await programIds(),['r1','r4','r2','r3']);
  });
  await run('Program rotation: mixed routines stay available and keep their non-bench work',async()=>{
    const base=await state(),mix=base.routines[0];
    mix.name='UPPER A';mix.ja='上半身 A';
    mix.items=[mix.items[0],base.routines[1].items[1],base.routines[2].items[0]];
    await restoreState(base);await seedPlan();
    assert.deepEqual(await choices(),['r1','r2','r3','r4']);
    await clicks('start');
    const a=(await state()).active;
    assert.equal(a.rid,'r1');assert.deepEqual(a.items.map(x=>x.ex),mix.items.map(x=>x.ex));
    assert.equal(a.items[0].dup.n,0);
    await clicks('done');await closeRest();await clicks('done');await finish();await clicks('sum-close');
    await clock(1);await home();await tap('pick','[data-id="r1"]');
    await clicks('start');
    assert.deepEqual((await state()).active.items.map(x=>x.ex),mix.items.slice(1).map(x=>x.ex));
    assert.deepEqual((await state()).routines,base.routines);
  });
  await run('Program rotation: only a chest day saved, with no other routine to select',async()=>{
    const base=await state();base.routines=base.routines.slice(0,1);
    base.routines[0].name='胸の日';base.routines[0].ja='';
    await restoreState(base);await seedPlan();
    await clicks('start');assert.equal((await state()).active.rid,'r1');assert.equal((await state()).active.items.length,1);
    await clicks('done');await closeRest();await clicks('done');await finish();await clicks('sum-close');
    assert.equal(await p.locator('#view .tl li').count(),1);
    assert.equal(await p.locator('#view .goal[data-a=dup]').count(),1);
    assert.doesNotMatch(await p.locator('#view').innerText(),/no routines yet/i);
    await p.locator('#view .goal[data-a=dup]').tap();await tap('dup-pause');
    await p.reload({waitUntil:'domcontentloaded'});await clicks('start');
    assert.equal((await state()).active.rid,'r1');
  });
  await run('A saved workout survives app reload and a completed program day survives a real backup and restore',async()=>{
    await activate(ymd(0),true);
    await clicks('start');
    await choose(6.5);
    await clicks('done');
    const logged=await state();
    await p.reload({waitUntil:'domcontentloaded'});
    await p.locator('#workout.open').waitFor();
    const resumed=await state();
    assert.equal(resumed.active.id,logged.active.id);
    assert.equal(resumed.active.items[0].sets[0].rpe,6.5);
    assert.equal(resumed.active.rest.signal,300);
    assert.equal(await cursor(),0);
    await closeRest();
    await clicks('done');
    await finish();
    await clicks('sum-close');
    const saved=await state();
    assert.equal(await cursor(),1);
    await p.evaluate(()=>TEST.A.settings());
    const download=p.waitForEvent('download');
    await tap('export');
    const file=await download;
    const bytes=fs.readFileSync(await file.path());
    const data=JSON.parse(bytes);
    assert.deepEqual(data.sessions,saved.sessions);
    assert.deepEqual(await p.evaluate(()=>TEST.metaDoc().dup),saved.dup);
    assert.deepEqual(data.dup,saved.dup);
    await p.reload({waitUntil:'domcontentloaded'});
    await seed();
    await p.evaluate(()=>TEST.A.settings());
    await p.locator('#imp').setInputFiles({name:'roundtrip.json',mimeType:'application/json',buffer:bytes});
    await p.waitForFunction(()=>TEST.S.sessions.length===1);
    const restored=await state();
    assert.equal(await cursor(),1);
    assert.deepEqual(restored.dup,saved.dup);
    assert.deepEqual(restored.routines,saved.routines);
    assert.deepEqual(await choices(),allIds);
    assert.deepEqual(restored.sessions[0].items,saved.sessions[0].items);
    await clock(2); await home();
    await clicks('start');
    assert.deepEqual((await state()).active.items[0].sets.map(t=>[t.w,t.r]),[[92.5,6],[92.5,6]]);
  });
  await run('Final day can end after one success or only a miss, without inventing a tested max',async()=>{
    const final=await snapshot(23);
    for(const action of ['miss','done']){
      await restoreState(final);
      await clicks('start');
      assert.equal((await state()).active.kind,'max');
      for(const _ of ladder)await clicks('skip');
      await clicks(action);await closeRest();
      await clicks('end');
      const s=await state();
      assert.equal(s.active,null);
      assert.equal(await cursor(),24);
      if(action==='miss'){
        assert.deepEqual(s.sessions.at(-1).items[0].miss,[122.5]);
        assert.ok(!s.maxes.bench?.length);
      }else{
        assert.equal(s.maxes.bench.at(-1).w,122.5);
      }
      assert.equal(s.nextId,'r2');
      assert.doesNotMatch(await p.locator('#summary').innerText(),/undefined|NaN/);
      await clicks('sum-close');
    }
  });
  await run('RPE disabled and rest alerts disabled are respected independently',async()=>{
    await seedPlan({rest:0});
    await p.evaluate(()=>{TEST.S.settings.rpe=0;TEST.save();});
    await clicks('start');
    assert.equal(await p.locator('#workout .rpe').count(),0);
    await clicks('done');
    assert.equal((await state()).active.rest.signal,0);
    assert.equal(await p.locator('#rest-next .rpe, #workout [data-a=adj]').count(),0);
    await closeRest();
    await clicks('done');await finish();
    assert.equal(await cursor(),1);
    assert.equal((await state()).settings.rpe,0);
  });
  await run('Corrupt schedules and invalid program day indices cannot replace a working backup',async()=>{
    await seedPlan();
    await clicks('start','done');await closeRest();await clicks('done');await finish();
    const saved=await state();
    for(const patch of [{days:[1,1,4]},{days:[0,1,7]},{days:[]},{base:0},{rest:999},{start:'2027-02-29'},{move:{n:0,d:'today'}}]){
      const data={...saved,dup:{...saved.dup,...patch}};
      assert.equal(await p.evaluate(x=>{try{TEST.validateBackup(x);return false;}catch{return true;}},data),true);
    }
    saved.sessions[0].items[0].dup.n=24;
    assert.equal(await p.evaluate(x=>{try{TEST.validateBackup(x);return false;}catch{return true;}},saved),true);
    assert.equal(await cursor(),1);
  });
  await run('Calendar changes are reflected when an iPhone wakes the next day',async()=>{
    await seedPlan({start:'2027-01-05'});
    assert.deepEqual(await choices(),['r1','r2','r3','r4']);
    assert.equal(await selected(),'r1');
    assert.equal(await p.locator('#view .tl .dp').count(),0);
    await clock(2);
    await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
    await p.waitForFunction(()=>!!document.querySelector('#view .tl .dp'),null,{timeout:1500});
    assert.deepEqual(await choices(),allIds);
    assert.equal(await selected(),'r1');
    await clicks('start');
    assert.deepEqual((await state()).active.items.map(x=>x.ex),['bench']);
  });
  await run('Old inactive or paused plans do not affect any of the standard day presets',async()=>{
    const base=await p.evaluate(()=>TEST.S.routines.map(r=>TEST.buildSession(r).items));
    for(const opts of [{start:'2027-02-28'},{paused:ymd(0)}]){
      await seedPlan(opts);
      const next=await p.evaluate(()=>TEST.S.routines.map(r=>TEST.buildToday(r).items));
      assert.deepEqual(next,base);
    }
  });
  await run('Changing time zones or crossing daylight saving preserves local dates',async()=>{
    const a=await browser.newContext({timezoneId:'America/New_York',isMobile:true,hasTouch:true});
    try{
      const page=await a.newPage();
      await page.route('**/*',r=>r.request().url()==='http://plates.test/'?r.fulfill({body:html,contentType:'text/html'}):r.abort());
      await page.clock.setFixedTime(new Date('2027-03-07T10:00:00-05:00'));
      await page.goto('http://plates.test/',{waitUntil:'domcontentloaded'});
      const actual=await page.evaluate(()=>{
        TEST.S.dup={id:'dst',cadence:2,days:[0,2,4],base:125,base0:125,goal:130,start:'2027-03-07',rest:300};
        return TEST.dupAhead(TEST.dupNow());
      });
      assert.deepEqual(actual,days.map(({offset})=>new Date(Date.parse('2027-03-07T12:00:00Z')+offset*86400000).toISOString().slice(0,10)));
    }finally{await a.close();}
  });
  await run('Editing a completed DUP set can record RPE 5.5 and removing a work set reopens that date',async()=>{
    await seedPlan();
    await clicks('start','done');await closeRest();await clicks('done');await finish();
    assert.equal(await cursor(),1);
    await clicks('sum-close');
    await p.evaluate(()=>{TEST.A.sess({dataset:{id:TEST.S.sessions[0].id}});TEST.A['se-edit']();});
    const edit=(a,i)=>p.evaluate(([action,index])=>TEST.A[action]({dataset:{x:'0',i:String(index)}}),[a,i]);
    await edit('se-rpe',0);await edit('se-rpe',0);
    const rpe=(await state()).sessions[0].items[0].sets[0].rpe;
    await edit('se-sdel',1);
    await p.evaluate(()=>TEST.A['se-done']());
    assert.deepEqual({rpe,next:await cursor()},{rpe:5.5,next:0});
  });
  await run('Program screen: reschedule, pause, reload, resume and end with confirmation',async()=>{
    const original=await state();
    await activate();
    await p.locator('[data-tab="menus"]').tap();
    await p.locator('#view [data-a="dup"]').tap();
    const panel=()=>top().locator('.pgm .ce');
    await panel().first().waitFor();
    assert.equal(await panel().count(),24);
    assert.equal(await top().locator('.ce.cur').getAttribute('data-n'),'0');
    await shot('manage');
    await tap('dup-move','[data-d="1"]');
    assert.equal((await state()).dup.move.d,ymd(1));
    assert.equal(await p.evaluate(()=>TEST.dupNow().now),false);
    await tap('dup-pause');
    assert.ok((await state()).dup.paused);
    await clock(5);await p.reload({waitUntil:'domcontentloaded'});
    await p.locator('[data-tab="menus"]').tap();
    await p.locator('#view [data-a="dup"]').tap();
    await tap('dup-pause');
    assert.ok(!(await state()).dup.paused);
    assert.equal(await cursor(),0);
    assert.equal(await p.evaluate(()=>TEST.dupNow().due),ymd(5));
    await tap('dup-edit');
    await tap('dup-rest','[data-v="240"]');
    await tap('dup-day','[data-v="0"]');
    assert.equal(await top().locator(act('dup-save')).isDisabled(),true);
    await tap('dup-day','[data-v="1"]');
    await tap('dup-save');
    const after=await state();
    assert.equal(after.dup.rest,240);
    assert.deepEqual(after.dup.days,[1,3,4]);
    assert.equal(after.settings.rest,original.settings.rest);
    await tap('dup-end');
    assert.ok((await state()).dup);
    await tap('dup-end');
    const closed=await state();
    assert.equal(closed.dup,null);
    assert.deepEqual(closed.routines,original.routines);
    assert.equal(closed.nextId,original.nextId);
  });
  await run('Starting a program while already lifting cannot overwrite or detach the active session',async()=>{
    await seedPlan();await clicks('start','done');await closeRest();
    const before=await state();
    await p.evaluate(()=>{TEST.A.minimize();TEST.A.tab({dataset:{tab:'menus'}});});
    await clicks('dup');
    await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const actionIfOffered=action=>p.evaluate(a=>{
      const e=document.querySelector('.sheet-wrap.in:last-child [data-a="'+a+'"]');
      if(e&&!e.disabled)e.click();
    },action);
    await actionIfOffered('dup-start');
    assert.equal((await state()).active.id,before.active.id);
    await actionIfOffered('dup-end');await actionIfOffered('dup-end');
    const after=await state();
    assert.equal(after.dup?.id,before.dup.id);
    assert.deepEqual(after.active.items,before.active.items);
  });
  await run('Routine only is the untouched plan and never advances the bench cycle',async()=>{
    await seedPlan();
    const before=await state();
    await tap('pick','[data-id="r2"]');
    await tap('dup-mode','[data-m="off"]');
    await tap('start');
    const a=(await state()).active;
    assert.equal(a.items[0].dup,undefined);
    assert.equal(a.rid,'r2');
    assert.deepEqual(a.items.map(x=>x.ex),before.routines[1].items.map(y=>y.ex));
    assert.deepEqual(await levels(),[8,8.5,9,9.5,10]);
    await clicks('done');await finish();
    assert.equal(await cursor(),0);
    assert.equal((await state()).nextId,'r3');
  });
  await run('A partial day can be counted by choice, retried and reopened without duplicate progress',async()=>{
    await seedPlan();await solo();
    await clicks('done');await finish();
    assert.equal(await cursor(),0);
    const count=v=>p.evaluate(v=>document.querySelector('#summary [data-a="dup-count"][data-v="'+v+'"]').click(),v);
    await count(1);assert.equal(await cursor(),1);
    await count(0);assert.equal(await cursor(),0);
    await count(1);assert.equal(await cursor(),1);
    await clicks('reopen');assert.equal(await cursor(),0);
    await clicks('done');await finish();
    assert.equal(await cursor(),1);
    assert.equal((await state()).sessions.length,1);
  });
  const swipeRPE=direction=>p.evaluate(d=>{
    const row=[...document.querySelectorAll('#workout .rpe')].find(e=>e.offsetWidth&&e.offsetHeight);
    if(!row)throw new Error('no RPE row');
    const box=row.getBoundingClientRect();
    const origin=box.left+box.width/2,dy=box.top+box.height/2,child=row.querySelector('button:nth-of-type(3)')||row;
    for(const [type,x] of [['touchstart',origin],['touchmove',origin+d*44],['touchend',origin+d*101]]){
      const e=new Event(type,{bubbles:true,cancelable:true});
      const touch={identifier:0,clientX:x,clientY:dy,pageX:x,pageY:dy,target:child};
      Object.defineProperties(e,{touches:{value:type==='touchend'?[]:[touch]},changedTouches:{value:[touch]}});
      child.dispatchEvent(e);
    }
  },direction);
  await run('Mobile RPE rail scrolls without switching lifts, Apply is reachable and long press never submits',async()=>{
    await seedPlan();
    await tap('start');
    const rail=p.locator('#workout .rpe .trk').first();
    await rail.waitFor();
    await p.waitForTimeout(450);
    assert.deepEqual(await levels(),[5,5.5,6,6.5,7]);
    const label=p.locator('#workout [data-a="rpe"][data-v="5.5"]').first();
    const b=await label.boundingBox();
    await p.mouse.move(b.x+b.width/2,b.y+b.height/2);
    await p.mouse.down();
    try{
      await p.locator('#peek.on').waitFor({state:'attached'});
      assert.match(await p.locator('#peek').textContent(),/5\.5.*回/);
    } finally{await p.mouse.up();}
    assert.equal((await state()).active.items[0].sets[0].rpe,undefined);
    await swipeRPE(-1);
    await rail.evaluate(el=>el.scrollLeft=el.scrollWidth);
    await p.waitForTimeout(350);
    assert.equal((await state()).active.cur,0);
    assert.deepEqual(await levels(),[8,8.5,9,9.5,10]);
    await tap('rpe','[data-v="8.5"]');
    assert.equal((await state()).active.items[0].sets[0].rpe,8.5);
    await tap('done');
    await p.locator('#rest-next [data-a=adj]').waitFor();
    await shot('rest-adjustment');
    await tap('adj');
    assert.deepEqual((await state()).active.items[0].sets.map(t=>t.w),[85,77.5]);
    await tap('rest-close');
    await p.locator('#w-inner .rail [data-a=undo]').first().tap();
    const undone=(await state()).active.items[0].sets;
    assert.equal(undone[0].done,false);
    assert.equal(undone[1].w,85);
    assert.equal(undone[0].rpe,8.5);
  });
  await run('Phone widths fit the established five marks, DONE and each program mode',async()=>{
    try{
      for(const [width,height] of [[320,693],[375,647],[390,844],[402,778],[430,932]]){
        await p.setViewportSize({width,height});await seed();await seedPlan();
        await tap('pick','[data-id="r2"]');
        assert.equal(await p.locator('#view .dup-seg button').count(),3);
        const modeWidths=await p.locator('#view .dup-seg button').evaluateAll(bs=>bs.map(b=>b.scrollWidth-b.clientWidth));
        assert.ok(modeWidths.every(n=>n<=1),width+' '+modeWidths);
        await clicks('start');
        await p.waitForTimeout(400);
        assert.deepEqual(await levels(),[5,5.5,6,6.5,7],String(width));
        const info=await p.evaluate(()=>{
          const done=document.querySelector('#workout [data-a="done"]').getBoundingClientRect();
          const r=document.querySelector('#workout .rpe').getBoundingClientRect();
          const body=document.querySelector('#workout .w-body');
          return {horizontal:document.documentElement.scrollWidth-innerWidth,inner:body.scrollWidth-body.clientWidth,covered:r.bottom>done.top+1,cut:done.bottom>innerHeight+1};
        });
        assert.deepEqual(info,{horizontal:0,inner:0,covered:false,cut:false},String(width));
        if(width===390||width===320)await shot('workout-'+width);
        await p.evaluate(()=>TEST.A.discard());
      }
    }finally{await p.setViewportSize({width:390,height:844});}
  });
  await run('A manual decision about a partial day survives unrelated edits',async()=>{
    await seedPlan();await solo();
    await clicks('done');await finish();
    await p.evaluate(()=>{
      const b=document.querySelector('#summary [data-a="dup-count"][data-v="1"]');b.click();
      TEST.A['sum-close']();
      TEST.A.sess({dataset:{id:TEST.S.sessions[0].id}});
      TEST.A['se-edit']();
      TEST.A['se-rpe']({dataset:{x:'0',i:'0'}});
      TEST.A['se-done']();
    });
    assert.equal(await cursor(),1);
    await p.reload({waitUntil:'domcontentloaded'});
    assert.equal(await cursor(),1);
  });
  await run('Changing a logged set to a warm-up and back updates the cursor both ways',async()=>{
    await seedPlan();await solo();await clicks('done');await closeRest();await clicks('done');await finish();await clicks('sum-close');
    const flip=()=>p.evaluate(()=>{
      const T=TEST;
      T.A.sess({dataset:{id:T.S.sessions[0].id}});
      T.A['se-edit']();T.A['se-wu']({dataset:{x:'0',i:'0'}});T.A['se-done']();T.closeSheet();
    });
    await flip();assert.equal(await cursor(),0);
    await flip();assert.equal(await cursor(),1);
  });
  await run('A missed MAX can be repeated without losing the miss, then counted again',async()=>{
    const final=await snapshot(23);
    await restoreState(final);await clicks('start');
    for(const _ of ladder)await clicks('skip');
    await clicks('miss');await closeRest();await clicks('end');
    assert.equal(await cursor(),24);
    const count=v=>p.evaluate(v=>document.querySelector('#summary [data-a="dup-count"][data-v="'+v+'"]').click(),v);
    await count(0);
    assert.equal(await cursor(),23);
    assert.match(await p.locator('#summary').innerText(),/23\s*\/\s*24/);
    const saved=await state();
    assert.deepEqual(saved.sessions.at(-1).items[0].miss,[122.5]);
    assert.ok(!saved.maxes.bench?.length);
    await count(1);
    assert.equal(await cursor(),24);
  });
  await run('MAX result shows the completed count, with the tested max and the original estimate',async()=>{
    const final=await snapshot(23);
    await restoreState(final);await clicks('start');
    for(const _ of ladder)await clicks('skip');
    await clicks('done');await closeRest();await clicks('end');
    const result=await p.locator('#summary').innerText();
    assert.match(result,/24\s*\/\s*24/);
    assert.ok(result.includes('122.5')&&result.includes('125'));
  });
  await run('Start date, estimate, goal and bench timer are editable without replacing the rotation',async()=>{
    const before=await state();
    await p.locator('[data-tab="menus"]').tap();
    await tap('tpl');
    await top().locator(act('dup')).tap();
    const number=async(field,value)=>{
      await top().locator(act('dup-num','[data-f="'+field+'"]')).tap();
      for(const k of String(value))await top().locator(act('pad-k','[data-k="'+k+'"]')).tap();
      await top().locator(act('pad-ok')).tap();
    };
    await number('base',100);await number('goal',112.5);
    await tap('dup-rest','[data-v="240"]');
    await tap('dup-date','[data-d="1"]');
    await tap('dup-save');
    const saved=await state();
    assert.deepEqual([saved.dup.base,saved.dup.base0,saved.dup.goal,saved.dup.rest,saved.dup.start],[100,100,112.5,240,ymd(3)]);
    assert.deepEqual(saved.routines,before.routines);
    assert.equal((await p.locator('#view .tl .dp').count()),0);
    await p.locator('[data-tab="menus"]').tap();
    await p.locator('#view [data-a=dup]').tap();
    await tap('dup-start');
    const a=(await state()).active;
    assert.equal(a.items.length,1);
    assert.deepEqual(a.items[0].sets.map(t=>[t.w,t.r]),[[67.5,8],[67.5,8]]);
    await clicks('done');
    assert.equal((await state()).active.rest.signal,240);
    await closeRest();await clicks('done');await finish();
    assert.equal((await state()).nextId,before.nextId);
    await clicks('sum-close');
    await p.locator('[data-tab="menus"]').tap();
    await p.locator('#view [data-a=dup]').tap();
    await tap('dup-edit');await number('base',105);await tap('dup-save');
    const updated=await state();
    assert.equal(updated.dup.base,105);
    assert.equal(updated.dup.base0,100);
    assert.equal(updated.sessions[0].items[0].sets[0].w,67.5);
  });
  // Each block of seven calendar days must actually yield all three visits.
  // Verify the same data as Today, the settings sheet and the completed log.
  const cycle=(goal=135)=>seedPlan({start:ymd(-4),days:[0,3,4],goal});
  const simulate=async(start,goal,shifted=false)=>p.evaluate(({start,goal,shifted})=>{
    const T=TEST,{A,U}=T,orig=Date.now;
    let now=start;
    Date.now=()=>now;
    try{
      if(window.AudioContext||window.webkitAudioContext)throw Error('Test audio must be disabled');
      T.S=T.seed();
      const {S}=T;
      const ids=['r1','r2','','r3','r4','',''];
      S.nextId=shifted?'r2':ids[new Date(now).getDay()]||'r2';
      Object.assign(S.settings,{sound:0,fx:0,hint:1});
      Object.assign(U,{pick:null,summary:null,workoutOpen:false,tab:'home',boot:false});
      T.renderAll(false);
      const click=a=>{
        const b=document.querySelector('[data-a="'+a+'"]');
        if(!b)throw Error('Missing action '+a);b.click();
      };
      A.dup();
      const setup=()=>T.topSheet().el.querySelector('.sheet');
      const preview=setup().querySelector('[data-end]').dataset.end;
      setup().querySelector('[data-a=dup-num][data-f=goal]').click();
      for(const d of String(goal))setup().querySelector('[data-a=pad-k][data-k="'+d+'"]').click();
      setup().querySelector('[data-a=pad-ok]').click();
      const targets=[...setup().querySelectorAll('.pgm [data-n] .v b')].map(x=>x.textContent);
      setup().querySelector('[data-a=dup-save]').click();
      if(S.dup?.goal!==goal)throw Error('Goal not saved');
      const plan=JSON.stringify(S.routines),log=[],regular=[],weeks=Array(8).fill(0);
      const calendar=T.dupAhead(T.dupNow());
      let next=S.nextId;
      for(let offset=0;offset<56&&!T.dupNow().over;offset++){
        now=start+offset*86400000;
        const day=new Date(now).getDay();
        if(offset&&!ids[day])continue;
        if(shifted&&offset===1)U.pick='r4';
        T.renderAll(false);
        const q=T.dupNow();
        const expected=U.pick||next;
        const view=document.querySelector('#view .tl .dp')?.parentNode;
        click('start');
        const a=S.active;
        if(!a)throw Error('Did not open '+T.dk(now)+' '+expected+' '+q.due);
        const bench=a.items.find(x=>x.dup);
        if(a.rid!==expected&&a.kind!=='max')throw Error('Unexpected turn '+a.rid+' instead of '+expected);
        const item=S.routines.find(r=>r.id===expected);
        if(bench){
          const d=bench.dup,w=bench.sets.find(t=>!t.wu).w;
          if(a.items[0]!==bench||!view||parseFloat(view.querySelector('.w').textContent)!==w)throw Error('Preview differs from active workout');
          if(!bench.max&&d.kg!==q.st.w)throw Error('Plan differs from active workout');
          if(expected==='r1'&&a.items.length!==1)throw Error('Original chest lifts were duplicated');
          weeks[Math.floor(offset/7)]++;
          log.push({n:d.n,role:d.role,offset,day,w,r:bench.reps,hi:d.hi,lo:d.lo,tries:d.tries});
        }else regular.push([offset,a.rid]);
        if(a.kind!=='max'&&expected!=='r1'&&item.items.length!==a.items.filter(x=>!x.dup).length)throw Error('Routine lost original exercises');
        for(const x of a.items)for(const t of x.sets){
          t.done=true;
          if(x.dup&&!t.wu&&!x.max)t.rpe=(x.dup.lo+x.dup.hi)/2;
        }
        A.finish();A['sum-close']();
        next=S.nextId;
        if(T.dupNow().n!==log.length)throw Error('Cursor skipped a day');
      }
      if(JSON.stringify(S.routines)!==plan)throw Error('Normal routines were rewritten');
      return {log,regular,targets,weeks,preview,calendar,last:T.dk(now),over:!!T.dupNow().over};
    }finally{Date.now=orig;}
  },{start:date(start).getTime(),goal,shifted});
  const assertFull=z=>{
    assert.ok(z.over);
    assert.deepEqual(z.weeks,Array(8).fill(3));
    assert.deepEqual(z.log.map(d=>d.n),days.map((_,i)=>i));
    assert.equal(z.preview,z.last);
    assert.equal(z.calendar.length,24);assert.equal(z.calendar[23],z.last);
    assert.equal(z.log[23].role,'max');
    assert.ok(z.log[23].offset-z.log[22].offset>=2);
    for(let i=1;i<z.log.length;i++){
      const a=z.log[i-1],b=z.log[i];
      if(b.offset-a.offset===1)assert.deepEqual([a.role,b.role,b.hi],['medium','light',6]);
    }
  };
  for(const goal of [130,135]){
    await run('Adaptive: Wednesday back, skip arms, then 24 completed sessions in 8 weeks at '+goal+' kg',async()=>{
      const z=await simulate(-4,goal,true);
      assertFull(z);
      assert.equal(z.last,'2027-02-21');
      const heavy=goal===130?[97.5,97.5,102.5,105,107.5,112.5,112.5]:[97.5,97.5,105,107.5,110,117.5,117.5];
      assert.deepEqual(z.log.map(d=>d.day),Array(8).fill([3,4,0]).flat());
      assert.deepEqual(z.log.filter(d=>d.role==='heavy').map(d=>d.w),heavy);
      assert.deepEqual(z.log.filter(d=>d.role==='light').map(d=>d.w),[75,75,77.5,77.5,80,80,82.5,75]);
      assert.deepEqual(z.log.slice(0,3).map(d=>[d.role,d.w,d.r]),[['medium',85,8],['light',75,6],['heavy',97.5,4]]);
      assert.deepEqual(z.log.slice(0,23).map(d=>d.w),z.targets.slice(0,23).map(Number));
      assert.deepEqual(z.log[23].tries,goal===130?attempts.slice(0,4):attempts);
      assert.deepEqual(z.regular,Array.from({length:7},(_,i)=>[5+7*i,'r2']));
    });
  }
  await run('Adaptive: normal Sunday start also ends in eight weeks, with a rest day before MAX',async()=>{
    const z=await simulate(0,135);
    assertFull(z);
    for(let i=0;i<7;i++)assert.deepEqual(z.log.slice(i*3,i*3+3).map(d=>[d.day,d.role]),[[0,'heavy'],[3,'medium'],[4,'light']]);
  });
  await run('Adaptive: eight blocks of three from every start weekday, without synthetic calendar progress',async()=>{
    const data=await p.evaluate(()=>{
      const T=TEST,out=[],orig=Date.now;
      let now=orig();Date.now=()=>now;
      try{
        for(let i=0;i<7;i++){
          now=Date.parse('2027-01-03T10:00:00+09:00')+i*86400000;
          const S=T.seed();T.S=S;
          const start=now;
          S.dup={id:'actual',start:T.dk(start),days:[0,3,4],rest:300,base0:125,base:125,goal:135,cadence:2};
          const forecast=T.dupAhead(T.dupNow()).at(-1);
          const weeks=Array(8).fill(0),tests=[],roles=[];
          for(let d=0;d<56&&!T.dupNow().over;d++){
            now=start+86400000*d;
            if(d&&![0,1,3,4].includes(new Date(now).getDay()))continue;
            const q=T.dupNow();
            if(!q.now)continue;
            const x=T.dupItem(q.p,q.n,q.st);
            if(x.max)tests.push(q.n);
            roles.push(x.dup.role);
            x.dup.ok=1;
            S.sessions.push({start:now,items:[x]});weeks[Math.floor(d/7)]++;
          }
          out.push({i,weeks,tests,roles,forecast,actual:T.dk(now)});
        }
        return out;
      }finally{Date.now=orig;}
    });
    for(const c of data){
      assert.deepEqual(c.weeks,Array(8).fill(3),String(c.i));assert.equal(c.actual,c.forecast,String(c.i));
      assert.deepEqual(c.tests,[23],'only the final workout is a MAX test, start day '+c.i);
      for(let n=0;n<21;n+=3)assert.deepEqual(c.roles.slice(n,n+3).sort(),['heavy','light','medium']);
      assert.deepEqual(c.roles.slice(21).sort(),['light','max','medium']);
    }
  });
  // Populate real prescriptions and log entries, then vary only the previous
  // effort. Tests below use the same forecast, settings and Start handler.
  const loggedCycle=async(n,goal=135)=>{
    const offset=i=>-4+7*Math.floor(i/3)+[0,1,4][i%3];
    await clock(offset(n));await cycle(goal);
    await p.evaluate(dates=>{
      const T=TEST,{S}=T;
      S.sessions=dates.map((start,i)=>{
        const x=T.dupItem(S.dup,i);
        x.dup.ok=1;
        for(const t of x.sets){t.done=true;t.rpe=(x.dup.lo+x.dup.hi)/2;}
        return {id:'lift-'+i,rid:'dup',kind:'dup',name:'BENCH PRESS',color:'red',start,end:start+60000,items:[x]};
      });
      T.renderAll(false);T.save();
    },Array.from({length:n},(_,i)=>date(offset(i)).getTime()));
  };
  await run('Adaptive: W3 heavy uses achieved reps, RPE, actual weight and goal, and holds at RPE 10',async()=>{
    await loggedCycle(8);
    const values=await p.evaluate(()=>{
      const T=TEST,{S}=T,prev=S.sessions[5].items[0],last=S.sessions[7].items[0];
      const next=()=>T.dupNow().st.w;
      const t=prev.sets[0],out=[next()];
      t.rpe=9;out.push(next());t.rpe=10;out.push(next());t.rpe=7;
      t.r--;out.push(next());t.r++;
      t.w=95;out.push(next());t.w=97.5;
      delete t.rpe;out.push(next());t.rpe=7;
      last.sets[0].rpe=8;out.push(next());last.sets[0].rpe=6;
      S.dup.goal=130;out.push(next());
      prev.sets.forEach(t=>t.rpe=5);out.push(next());
      S.dup.goal=300;out.push(next());
      return out;
    });
    assert.deepEqual(values,[105,97.5,97.5,95,95,102.5,100,102.5,105,105]);
    await loggedCycle(17);
    const late=await p.evaluate(()=>{
      const T=TEST,x=T.S.sessions[14].items[0];
      const high=T.dupNow().st.w;
      x.sets[0].rpe=10;
      return [high,x.dup.kg,T.dupNow().st.w,T.buildToday(T.S.routines[0]).items[0].sets[0].w];
    });
    assert.deepEqual(late,[117.5,110,110,110]);
  });
  await run('Adaptive: changing Goal recalculates future visits only, from preview through reload and Start',async()=>{
    await loggedCycle(8,130);
    const before=await state();
    await p.locator('[data-tab="menus"]').tap();await p.locator('#view [data-a=dup]').tap();
    const weights=async()=>{
      const cells=top().locator('.pgm .ce .v b');
      await cells.nth(23).waitFor({state:'attached'});
      return cells.allTextContents();
    };
    const old=await weights();assert.equal(old[8],'102.5');
    await tap('dup-edit');await tap('dup-num','[data-f=goal]');
    for(const k of '135')await top().locator(act('pad-k','[data-k="'+k+'"]')).tap();
    await top().locator(act('pad-ok')).tap();
    const next=await weights();
    assert.equal(next[8],'105');assert.equal(next[17],'117.5');
    assert.deepEqual(next.slice(0,8),old.slice(0,8));assert.equal((await state()).dup.goal,130);
    await tap('dup-save');assert.equal((await state()).dup.goal,135);
    await p.reload({waitUntil:'domcontentloaded'});await home();
    assert.deepEqual((await state()).sessions,before.sessions);
    assert.deepEqual((await state()).routines,before.routines);
    await tap('start');
    const current=(await state()).active.items[0];
    assert.equal(current.dup.n,8);assert.equal(current.dup.role,'heavy');
    assert.deepEqual(current.sets.map(t=>[t.w,t.r]),[[105,4],[105,4],[105,4]]);
  });
  await run('Adaptive: fatigue and pain affect the next session without consuming it or disabling legs',async()=>{
    await loggedCycle(1);
    const results=await p.evaluate(()=>{
      const T=TEST,{S}=T,day=S.sessions[0],out=[];
      for(const cond of [{},{feel:1},{fatigue:4},{fatigue:5},{pain:['shoulder']},{}]){
        day.cond=cond;
        const q=T.dupNow(),legs=T.buildToday(S.routines[3]);
        out.push([q.n,q.now,q.hold,q.st.w,legs.items.some(x=>!!x.dup),legs.items.at(-1).ex===S.routines[3].items.at(-1).ex]);
      }
      day.cond={pain:['shoulder']};T.save();return out;
    });
    assert.deepEqual(results,[
      [1,true,false,75,true,true],[1,true,false,72.5,true,true],[1,true,false,72.5,true,true],
      [1,false,true,72.5,false,true],[1,false,true,72.5,false,true],[1,true,false,75,true,true]
    ]);
    await p.reload({waitUntil:'domcontentloaded'});await home();
    await tap('pick','[data-id=r1]');await tap('start');
    assert.equal(await top().locator(act('dup-start')).isDisabled(),true);
    assert.match(await top().locator(act('dup-start')).innerText(),/rest today/i);
    assert.ok(!(await state()).active);assert.equal(await cursor(),1);
    await clock(10);await home();
    const after=await p.evaluate(()=>{const q=TEST.dupNow();return [q.n,q.now,q.st.w,q.st.role];});
    assert.deepEqual(after,[1,true,75,'light']);
  });
  await run('Adaptive: an old Wednesday log migrates in place to a light Thursday and heavy Sunday',async()=>{
    await loggedCycle(1);
    const old=await state();delete old.dup.cadence;old.dup.days=[0,2,4];
    const x=old.sessions[0].items[0];
    x.dup={id:old.dup.id,n:0,rest:300,ok:1};
    await restoreState(old);await p.reload({waitUntil:'domcontentloaded'});await home();
    const q=await p.evaluate(()=>{
      const t=TEST.dupNow();
      return [TEST.dupDays(t.p),t.n,t.now,t.st.role,t.st.hi,TEST.dupAhead(t).slice(0,2)];
    });
    assert.deepEqual(q,[[0,3,4],1,true,'light',6,['2026-12-31','2027-01-03']]);
    assert.deepEqual((await state()).sessions,old.sessions);
    assert.deepEqual((await state()).dup.days,[0,2,4]);
    await tap('pick','[data-id=r4]');await tap('start');
    const a=(await state()).active;
    assert.equal(a.rid,'r4');assert.deepEqual(a.items[0].sets.map(t=>[t.w,t.r]),[[75,6],[75,6]]);
    assert.deepEqual(a.items.slice(1).map(x=>x.ex),old.routines[3].items.map(x=>x.ex));
  });
  await run('Adaptive: delayed Sunday lift on Monday returns to Sunday the next week without a fourth visit',async()=>{
    await loggedCycle(2);
    const status=await p.evaluate(()=>{
      const T=TEST,{S}=T,out=[],orig=Date.now;
      let now=orig();Date.now=()=>now;
      try{
        for(const offset of [1,3,4,7,8]){
          now=Date.parse('2027-01-03T10:00:00+09:00')+offset*86400000;
          const q=T.dupNow();
          out.push([q.n,q.now,q.st.role,T.dupAhead(q)[0]]);
          if(!q.now)continue;
          const x=T.dupItem(q.p,q.n,q.st);x.dup.ok=1;
          S.sessions.push({start:now,items:[x]});
        }
        return out;
      }finally{Date.now=orig;}
    });
    assert.deepEqual(status,[
      [2,true,'heavy','2027-01-04'],[3,true,'medium','2027-01-06'],[4,true,'light','2027-01-07'],
      [5,true,'heavy','2027-01-10'],[6,false,'medium','2027-01-13']
    ]);
  });
  await run('Adaptive: changing Goal after postponing the first workout retains its actual phase',async()=>{
    await clock(-4);await cycle(130);
    await clock(0);await home();await clicks('start');
    const x=(await state()).active.items[0];
    assert.deepEqual([x.dup.role,x.dup.kg],['heavy',97.5]);
    await pair();await finish();await clicks('sum-close');
    await p.reload({waitUntil:'domcontentloaded'});
    await p.locator('[data-tab=menus]').tap();await p.locator('#view [data-a=dup]').tap();
    await tap('dup-edit');
    const preview=await top().locator('.pgm .ce .v b').allTextContents();
    assert.deepEqual(preview.slice(0,3),['97.5','85','75']);
    await tap('dup-num','[data-f=goal]');
    for(const k of '135')await top().locator(act('pad-k','[data-k="'+k+'"]')).tap();
    await top().locator(act('pad-ok')).tap();await tap('dup-save');
    const q=await p.evaluate(()=>{const t=TEST.dupNow();return [t.n,t.st.role,t.st.w,t.due,t.p.goal];});
    assert.deepEqual(q,[1,'medium',85,'2027-01-06',135]);
  });
  await run('Adaptive: missing one visit or two weeks cannot skip a lift, crowd the taper or repeat MAX',async()=>{
    const runs=await p.evaluate(()=>{
      const T=TEST,orig=Date.now,day=86400000;
      let now=orig(),count=0;Date.now=()=>now;
      try{
        // Miss each of the next 31 visits in turn. Case zero skips weeks 2 and 3.
        for(let weekday=0;weekday<7;weekday++)for(let gap=0;gap<=31;gap++){
          const start=Date.parse('2027-01-03T10:00:00+09:00')+weekday*day;
          const S=T.seed();T.S=S;
          S.dup={id:'shifted',start:T.dk(start),days:[0,3,4],rest:300,base0:125,base:125,goal:135,cadence:2};
          let next=0,last=-10,role='',visit=0;
          const weeks=Array(20).fill(0),check=msg=>{throw Error([msg,weekday,gap,next,T.dk(now)].join(' '));};
          for(let d=0;d<140&&next<24;d++){
            now=start+d*day;
            if(d&&![0,1,3,4].includes(new Date(now).getDay()))continue;
            if(gap===0?d>=7&&d<21:d&&++visit===gap)continue;
            const q=T.dupNow();
            if(!q.now)continue;
            const x=T.dupItem(q.p,q.n,q.st);
            if(q.n!==next||!!x.max!==(next===23))check('Wrong slot');
            if(++weeks[Math.floor(d/7)]>3)check('More than three visits');
            if(d===last+1&&(role!=='medium'||x.dup.role!=='light'||x.dup.hi>6))check('Unexpected back-to-back lift');
            if(T.dupAhead(q).length!==24-next)check('Forecast omitted a visit');
            last=d;role=x.dup.role;next++;x.dup.ok=1;
            S.sessions.push({start:now,items:[x]});
          }
          if(!T.dupNow().over||next!==24)check('Incomplete cycle');
          count++;
        }
        return count;
      }finally{Date.now=orig;}
    });
    assert.equal(runs,224);
  });
  await run('A new cycle has a fresh cursor and retains the prior MAX and 24 sessions',async()=>{
    const final=await snapshot(23);
    await restoreState(final);await clicks('start');
    for(const _ of ladder)await clicks('skip');
    await clicks('done');await closeRest();await clicks('end');await clicks('sum-close');
    await p.locator('[data-tab="menus"]').tap();
    await p.locator('#view [data-a=dup]').tap();
    await tap('dup-new');await tap('dup-save');
    const after=await state();
    assert.notEqual(after.dup.id,final.dup.id);
    assert.equal(await cursor(),0);
    assert.equal(after.sessions.length,24);
    assert.equal(after.maxes.bench.at(-1).w,122.5);
    assert.equal(after.dup.base,122.5);
  });
  await browser.close();
  console.log(JSON.stringify({engine,results},null,2));
  if(!results.length||results.some(r=>!r.ok))process.exitCode=1;
})().catch(e=>{console.error(e);process.exit(1);});
