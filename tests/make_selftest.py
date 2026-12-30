#!/usr/bin/env python3
"""Make a self-testing copy of a PLATES index.html.
usage: python3 make_selftest.py IN.html OUT.html
Run:   chrome --headless=new --no-first-run --user-data-dir=<fresh dir> --virtual-time-budget=120000 --dump-dom file://<OUT.html>
The dumped DOM ends with <pre id="selftest-out">{json}</pre>; title is "SELFTEST PASS" or "SELFTEST FAIL"."""
import re,sys,json
src,out=sys.argv[1],sys.argv[2]
h=open(src,encoding='utf-8').read()
m=re.search(r"const LS\s*=\s*'([^']+)'",h)
if not m: sys.exit('LS key not found')
KEY=m.group(1)
h=re.sub(r'<link[^>]+fonts\.(googleapis|gstatic)\.com[^>]*>','',h)
SEED=r'''function(){
  const day=864e5, now=Date.now();
  const mk=(id,rid,name,color,daysAgo,items)=>{const start=now-daysAgo*day-3*36e5;return {id,rid,name,color,start,end:start+ (52+Math.round(Math.random()*14))*6e4,at:start,items};};
  const S={v:1,metaAt:1,nextId:'r1',active:null,custom:[],deleted:[],settings:{step:2.5,rest:120,hint:1,sound:0},sessions:[],routines:null};
  const plan={r1:['胸','red',[['bench','ベンチプレス',72.5,8,4],['incline-db','インクラインダンベルプレス',26,10,3],['db-fly','ダンベルフライ',14,12,3],['dips','ディップス',0,10,3],['cable-cross','ケーブルクロスオーバー',15,15,3]]],
    r2:['背中','blue',[['deadlift','デッドリフト',110,5,3],['chinup','懸垂',0,8,3],['bent-row','ベントオーバーロウ',60,8,3],['lat-pull','ラットプルダウン',50,10,3],['seated-row','シーテッドロウ',45,12,3]]],
    r3:['肩と腕','yellow',[['ohp','オーバーヘッドプレス',40,8,4],['side-raise','サイドレイズ',8,15,4],['rear-raise','リアレイズ',6,15,3],['bb-curl','バーベルカール',30,10,3],['pushdown','プッシュダウン',25,12,3]]],
    r4:['脚','green',[['squat','スクワット',90,6,4],['rdl','ルーマニアンデッドリフト',80,8,3],['leg-press','レッグプレス',140,10,3],['leg-ext','レッグエクステンション',45,12,3],['leg-curl','レッグカール',40,12,3]]]};
  const order=['r1','r2','r3','r4']; let n=0;
  const days=[33,31,29,27,24,22,20,17,15,13,10,8,6,4,2];
  days.forEach((d,i)=>{const rid=order[i%4],[name,color,exs]=plan[rid],round=Math.floor(i/4);
    const items=exs.map(([ex,nm,w,r,sets])=>({ex,name:nm,sets:[...Array(sets)].map((_,k)=>({w:w?w+round*2.5:0,r:Math.max(1,r-(k===sets-1&&ex!=='ohp'?1:0)+(w?0:round))}))}));
    if(round>0)items[0].sets[0].pr=1;
    S.sessions.push(mk('t'+(n++),rid,name,color,d,items));});
  S.nextId=order[days.length%4];
  const tg={r1:[[4,8],[3,10],[3,12],[3,10],[3,15]],r2:[[3,5],[3,8],[3,8],[3,10],[3,12]],r3:[[4,8],[4,15],[3,15],[3,10],[3,12]],r4:[[4,6],[3,8],[3,10],[3,12],[3,12]]};
  S.routines=order.map(rid=>({id:rid,name:plan[rid][0],color:plan[rid][1],items:plan[rid][2].map((e,i)=>({ex:e[0],sets:tg[rid][i][0],reps:tg[rid][i][1]}))}));
  return S;
}'''
pre="<script>/*selftest seed*/(function(){try{localStorage.clear();var S=("+SEED+")();var r2=S.routines.find(function(r){return r.id==='r2'});r2.items[0]={ex:'deadlift',sets:3,reps:5,alternate:{ex:'rack-pull',sets:3,reps:5}};localStorage.setItem("+json.dumps(KEY)+",JSON.stringify(S));}catch(e){window.__seedErr=String(e)}window.__errs=[];window.addEventListener('error',function(e){window.__errs.push(String(e.message||e))});window.addEventListener('unhandledrejection',function(e){window.__errs.push('rej '+String(e.reason))});})();</script>"
DRIVER=r'''(async function(){
const R=[];let fails=0;
const ok=(n,c,info)=>{R.push({n,ok:!!c,info:info===undefined?'':String(info).slice(0,200)});if(!c)fails++;};
const note=(n,info)=>R.push({n,ok:null,info:String(info).slice(0,300)});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const $$=s=>document.querySelectorAll(s),q=s=>document.querySelector(s);
const tap=async(s,ms=250)=>{const e=typeof s==='string'?q(s):s;if(!e)throw new Error('missing '+s);e.click();await wait(ms);};
const type=async(s,v)=>{const e=q(s);e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));await wait(200);};
const st=()=>JSON.parse(localStorage.getItem(__KEY));
const top='.sheet-wrap:last-child .sheet ';
const closeTop=async()=>{await tap(top+'[data-a="sheet-close"]',450);};
const lw=()=>{const s=st();const x=s.active.items[s.active.cur];return x.sets.map(t=>t.w);};
const step=async(name,fn)=>{try{await fn();}catch(e){ok('STEP '+name,false,e&&e.message);}};
await wait(2500);
ok('speaker output disabled for self-test',st()?.settings.sound===0&&!window.AudioContext&&!window.webkitAudioContext);
ok('seed loaded',!window.__seedErr&&st()&&st().sessions.length===15,window.__seedErr||(st()&&st().sessions.length));
await step('library',async()=>{
  await tap('[data-tab="menus"]');await tap('[data-a="edit-routine"][data-id="r4"]',500);
  await tap(top+'[data-a="lib"][data-kind="routine"]',500);await tap('[data-a="lib-part"][data-p="LEGS"]');
  const ids=[...$$('#lib-list [data-a="lib-pick"]')].map(b=>b.dataset.ex);
  ok('1 LEGS lists Deadlift and Half Deadlift (rack-pull)',ids.includes('deadlift')&&ids.includes('rack-pull'),ids.slice(0,5));
  ok('1 rack-pull is labelled Half Deadlift',(q('#lib-list [data-a="lib-pick"][data-ex="rack-pull"] .nm')||{}).textContent==='Half Deadlift');
  await tap('[data-a="lib-part"][data-p="CHEST"]');await type('#lib-q','でっど');
  const f=[...$$('#lib-list [data-a="lib-pick"]')].map(b=>b.dataset.ex);
  ok('1 hiragana search falls back to all exercises',!!q('.lbl.wide')&&f.includes('deadlift')&&f.includes('rack-pull'),f.slice(0,4));
  await tap('#lib-list [data-a="lib-pick"][data-ex="rack-pull"]');await closeTop();
  ok('1 Half Deadlift added to a routine',st().routines.find(r=>r.id==='r4').items.some(x=>x.ex==='rack-pull'));
  await tap(top+'[data-a="r-ord"]');await tap(top+'[data-a="mv"][data-l="items"][data-i="0"][data-d="1"]');
  ok('5 routine editor arrows reorder',st().routines.find(r=>r.id==='r4').items[1].ex==='squat');
  await closeTop();
  await tap('[data-a="ord"]');await tap('[data-a="mv"][data-l="routines"][data-i="0"][data-d="1"]');
  ok('5 rotation arrows reorder',st().routines[0].id==='r2',st().routines.map(r=>r.id));
  await tap('[data-a="mv"][data-l="routines"][data-i="1"][data-d="-1"]');await tap('[data-a="ord"]');
});
await step('alternate',async()=>{
  await tap('[data-tab="home"]');await tap('[data-a="pick"][data-id="r2"]',400);
  ok('alt choice shown before start',$$('.tl [data-a="alt-plan"]').length===2,$$('.tl [data-a="alt-plan"]').length);
  await tap('.tl [data-a="alt-plan"][data-ex="rack-pull"]',300);
  const r2=st().routines.find(r=>r.id==='r2');ok('alt choosing half makes it the plan',r2.items[0].ex==='rack-pull'&&r2.items[0].alternate&&r2.items[0].alternate.ex==='deadlift',JSON.stringify(r2.items[0]).slice(0,120));
  await tap('[data-a="start"]',700);ok('alt workout starts with the half',st().active.items[0].ex==='rack-pull');
  ok('alt switch shown in workout',$$('#workout [data-a="alt-now"]').length===2);
  await tap('#workout [data-a="alt-now"][data-ex="deadlift"]',400);ok('alt switched to floor pull for today',st().active.items[0].ex==='deadlift'&&st().active.items[0].alt===1);
  await tap('#workout [data-a="done"]',300);ok('alt switch hidden after a set',$$('#workout [data-a="alt-now"]').length===0);
  await tap('[data-a="end"]',450);await tap('[data-a="finish"]',2000);
  const r=st().routines.find(x=>x.id==='r2');note('ALT after finishing a floor-pull session, plan main is',r.items[0].ex+' / alternate '+(r.items[0].alternate||{}).ex);
  await tap('[data-a="sum-close"]',500);
});
await step('suggest+match',async()=>{
  await tap('[data-a="pick"][data-id="r3"]',400);await tap('[data-a="start"]',700);
  let w=lw();ok('7 starts at last weights (no auto raise)',w.every(x=>x===w[0])&&w[0]===47.5,w);
  ok('7 suggestion offered',!!q('[data-a="sug"]')&&/Apply/i.test(q('[data-a="sug"]').textContent));
  await tap('[data-a="sug"]');w=lw();ok('7 apply raises open sets',w.every(x=>x===50),w);
  await tap('[data-a="sug"]');w=lw();ok('7 undo restores',w.every(x=>x===47.5),w);
  await tap('[data-a="step"][data-f="w"][data-d="1"]');await tap('#workout [data-a="done"]',400);w=lw();
  ok('7 changed set leaves later sets alone',w[0]===50&&w.slice(1).every(x=>x===47.5),w);
  ok('7 same-as-last-set offered',!!q('[data-a="match"]'));await tap('[data-a="match"]');w=lw();ok('7 match applies',w.every(x=>x===50),w);
});
await step('rest',async()=>{
  ok('3 rest counts up from 0',/^0:0\d$/.test(q('#rest-t').textContent)&&q('#rest-lbl').textContent==='REST',q('#rest-t').textContent);
  await wait(3200);ok('3 rest keeps counting up',/^0:0[3-9]$/.test(q('#rest-t').textContent),q('#rest-t').textContent);
  ok('3 signal mark and buttons present',!!q('#rest-mark')&&!!q('[data-a="rest-reset"]')&&!!q('[data-a="rest-close"]'));
  await tap('[data-a="rest-reset"]');ok('3 reset to 0',/^0:0[0-1]$/.test(q('#rest-t').textContent),q('#rest-t').textContent);
  await tap('[data-a="rest-close"]');ok('3 close hides',!q('#rest-dock').classList.contains('on'));
});
await step('edit sets',async()=>{
  await tap('[data-a="edit-sets"]');const n=st().active.items[0].sets.length;await tap('[data-a="set-del"][data-i="0"]');
  ok('4 delete a completed set',st().active.items[0].sets.length===n-1&&!st().active.items[0].sets[0].done);
  await tap('[data-a="set-del"][data-i="1"]');ok('4 delete a planned set',st().active.items[0].sets.length===n-2);await tap('[data-a="edit-sets"]');
});
await step('order',async()=>{
  await tap('.w-nav [data-a="ov"]',500);await tap(top+'[data-a="mv"][data-l="session"][data-i="1"][data-d="1"]');
  let a=st().active;ok('5 workout arrows reorder, current stays',a.items[2].ex==='side-raise'&&a.cur===0,a.items.map(x=>x.ex));
  await tap(top+'[data-a="mv"][data-l="session"][data-i="0"][data-d="1"]');a=st().active;ok('5 moving current keeps it current',a.items[1].ex==='ohp'&&a.cur===1);
  await closeTop();
});
await step('reopen',async()=>{
  await tap('#workout [data-a="done"]',300);const b=st(),n=b.sessions.length,nx=b.nextId,sig=JSON.stringify(b.active.items.map(x=>x.sets.map(t=>[t.done?1:t.skip?2:0,t.w])));
  await tap('[data-a="end"]',450);await tap('[data-a="finish"]',2000);const sid=st().sessions[st().sessions.length-1].id;
  ok('2 summary offers Back to workout',!!q('#summary [data-a="reopen"]'));
  await tap('#summary [data-a="reopen"]',800);const a=st();
  ok('2 back in the workout as it was',a.active&&JSON.stringify(a.active.items.map(x=>x.sets.map(t=>[t.done?1:t.skip?2:0,t.w])))===sig&&a.sessions.length===n&&a.deleted.includes(sid)&&a.nextId===nx);
  await tap('[data-a="end"]',450);await tap('[data-a="finish"]',2000);ok('2 finishing again saves one session',st().sessions.length===n+1);
  await tap('[data-a="sum-close"]',500);
});
await step('max',async()=>{
  const nx=st().nextId;await tap('[data-a="other"]',500);await tap(top+'[data-a="lib"][data-kind="max"]',500);await type('#lib-q','ベンチ');
  await tap('#lib-list [data-a="lib-pick"][data-ex="bench"]',800);const a=st().active,s=a.items[0].sets;
  ok('6 max challenge: warm-ups then an opener',a.kind==='max'&&s.filter(t=>t.wu).length>=3&&s[s.length-1].at===1,s.map(t=>(t.at?'A':'')+t.w+'x'+t.r).join(' '));
  for(let i=0;i<s.length-1;i++)await tap('#workout [data-a="done"]',150);
  ok('6 attempt has Missed / Made it',!!q('[data-a="miss"]'));await tap('#workout [data-a="done"]',500);
  ok('6 new max shows the band',q('#pr').classList.contains('on'));await wait(2500);
  await tap('[data-a="attempt"]',300);await tap('[data-a="miss"]',300);await tap('#workout [data-a="finish"]',2000);
  const z=st(),ms=z.sessions[z.sessions.length-1];ok('6 tested max saved',(z.maxes.bench||[]).some(m=>m.sid===ms.id)&&ms.kind==='max'&&(ms.items[0].miss||[]).length===1);
  ok('6 rotation unchanged',z.nextId===nx);ok('6 summary shows max',!!q('#summary .kv.max'));await tap('[data-a="sum-close"]',500);
});
await step('custom',async()=>{
  const nx=st().nextId,nr=st().routines.length;await tap('[data-a="other"]',500);await tap(top+'[data-a="custom"]',600);
  ok('8 start disabled until a pick',q('#custom-go').disabled);
  await type('#lib-q','ハーフ');await tap('#lib-list [data-a="lib-pick"][data-ex="rack-pull"]');await type('#lib-q','face');await tap('#lib-list [data-a="lib-pick"][data-ex="face-pull"]');
  await tap('#custom-go',800);const a=st().active;ok('8 custom day starts with picks',a.kind==='custom'&&a.items.map(x=>x.ex).join()==='rack-pull,face-pull');
  for(let g=0;g<20;g++){if(q('#workout [data-a="done"]'))await tap('#workout [data-a="done"]',80);else if(q('#workout [data-a="next-ex"]'))await tap('#workout [data-a="next-ex"]',80);else break;}
  await tap('#workout [data-a="finish"]',2000);ok('8 rotation unchanged',st().nextId===nx);
  await tap('[data-a="save-routine"]',700);ok('8 saved as routine',st().routines.length===nr+1);await closeTop();await tap('[data-a="sum-close"]',500);
});
await step('planned workout and exercise settings',async()=>{
  await tap('[data-tab="menus"]');await tap('[data-a="edit-routine"][data-id="r1"]',500);await tap(top+'[data-a="plan-edit"][data-i="0"]',500);
  const value=async(f,v)=>{await tap(top+'[data-a="plan-value"][data-f="'+f+'"]',450);for(const k of String(v))await tap(top+'[data-a="pad-k"][data-k="'+k+'"]',40);await tap(top+'[data-a="pad-ok"]',450);};
  await value('weight',80);await value('sets',3);await value('reps',5);
  await tap(top+'[data-a="ex-setting"][data-k="step"][data-v="1.25"]');await tap(top+'[data-a="ex-setting"][data-k="rest"][data-v="180"]');
  let r=st().routines.find(x=>x.id==='r1').items[0];ok('plans: saved weight, sets and reps',r.weight===80&&r.sets===3&&r.reps===5);
  ok('settings: saved per exercise',st().exerciseSettings.bench.step===1.25&&st().exerciseSettings.bench.rest===180);
  await closeTop();await closeTop();await tap('[data-tab="home"]');await tap('[data-a="pick"][data-id="r1"]',400);await tap('[data-a="start"]',700);
  let a=st().active;ok('plans: start uses exact planned sets',a.items[0].sets.length===3&&a.items[0].sets.every(t=>t.w===80&&t.r===5));ok('plans: no extra automatic suggestion',!a.items[0].sug);
  await tap('#workout [data-a="step"][data-f="w"][data-d="1"]');ok('settings: per-lift weight step',st().active.items[0].sets[0].w===81.25);
  await tap('#workout [data-a="done"]',350);ok('settings: per-lift rest signal',st().active.rest.signal===180);
  await tap('#workout [data-a="go"][data-d="1"]');ok('settings: navigating keeps previous rest signal',st().active.rest.signal===180);
  await tap('#workout [data-a="end"]',450);await tap(top+'[data-a="discard"]',500);
  await tap('[data-tab="menus"]');await tap('[data-a="edit-routine"][data-id="r1"]',500);await tap(top+'[data-a="plan-edit"][data-i="0"]',500);
  await tap(top+'[data-a="plan-last"]');ok('plans: can return to last weight',st().routines.find(r=>r.id==='r1').items[0].weight===undefined);
  await tap(top+'[data-a="ex-setting"][data-k="rest"][data-v="0"]');ok('settings: OFF is an explicit override',st().exerciseSettings.bench.rest===0);
  await tap(top+'[data-a="ex-default"][data-k="rest"]');await tap(top+'[data-a="ex-default"][data-k="step"]');ok('settings: can inherit common defaults',st().exerciseSettings.bench===undefined);await closeTop();await closeTop();
});
await step('failed-only MAX result',async()=>{
  await tap('[data-tab="home"]');await tap('[data-a="other"]',500);await tap(top+'[data-a="lib"][data-kind="max"]',500);await type('#lib-q','bench');await tap('#lib-list [data-a="lib-pick"][data-ex="bench"]',800);
  const n=st().active.items[0].sets.filter(t=>t.wu).length;for(let i=0;i<n;i++)await tap('#workout [data-a="skip"]',100);
  await tap('#workout [data-a="miss"]',250);await tap('#workout [data-a="end"]',1600);
  ok('MAX: failed-only session opens summary',q('#summary').classList.contains('open')&&q('#summary').textContent.includes('No completed sets'));
  ok('MAX: failed weight is still in KG',q('#summary .kv.max .v').textContent.includes('KG'));
  ok('MAX: failed attempt remains saved',st().sessions.at(-1).items[0].miss.length===1);
  const sid=st().sessions.at(-1).id;await tap('[data-a="sum-close"]',500);await tap('[data-tab="history"]',400);await tap('[data-a="sess"][data-id="'+sid+'"]',500);ok('MAX: failed-only history has no invalid comparison',!/Infinity|NaN/.test(q(top+'.sheet-body').textContent));await tap(top+'[data-a="reopen"]',600);
  await tap('#workout [data-a="finish"]',1600);
  await tap('#summary [data-a="reopen"]',600);ok('MAX: can reopen a failed attempt',!!st().active&&st().active.items[0].sets.some(t=>t.miss));
  await tap('#workout [data-a="finish"]',1600);await tap('[data-a="sum-close"]',500);
});
await step('warm-ups and RPE suggestion',async()=>{
  await tap('[data-tab="home"]');await tap('[data-a="pick"][data-id="r1"]',400);await tap('[data-a="start"]',700);
  const n=st().active.items[0].sets.length,top0=st().active.items[0].sets[0].w;await tap('#workout [data-a="warmup"]');await tap('#workout [data-a="warmup"]');
  let s=st().active.items[0].sets;ok('warm-up: two ahead of the work',s.length===n+2&&s[0].wu&&s[1].wu&&!s[2].wu&&s[0].w<=s[1].w&&s[1].w<top0,s.map(t=>t.w+'x'+t.r));
  ok('warm-up: labelled, without an RPE row',/Warm-up\s*1/i.test(q('#workout .live-head').textContent)&&!q('#workout .rpe'));
  await tap('#workout [data-a="done"]',300);await tap('#workout [data-a="done"]',300);ok('warm-up: work still starts at set 1',/Set\s*1/i.test(q('#workout .live-head').textContent));
  for(let i=0;i<n;i++){await tap('#workout [data-a="rpe"][data-v="10"]',60);await tap('#workout [data-a="done"]',200);if(i===1)ok('RPE: the resting screen asks only about the set on its button',document.querySelectorAll('#workout .rpe').length===1&&q('#workout .rpe').getAttribute('aria-label')==='Set 3 RPE'&&/Set\s*3\s*done/i.test(q('.w-dock').textContent)&&!q('#workout .rpe [aria-pressed="true"]')&&st().active.items[0].sets.filter(t=>t.rpe===10&&t.done).length===2,q('#rest-next').textContent.slice(0,60));}
  await tap('#workout [data-a="end"]',500);await tap(top+'[data-a="finish"]',1800);
  const z=st().sessions.at(-1);ok('warm-up: saved beside the work',z.items[0].sets.filter(t=>t.wu).length===2&&z.items[0].sets.length===n+2);
  ok('warm-up: summary counts work only',new RegExp(n+' sets').test(q('#summary').textContent)&&/2 warm-up/.test(q('#summary').textContent));
  ok('RPE: summary holds after RPE 10',/Hold · RPE 10/.test(q('#summary').textContent));await tap('[data-a="sum-close"]',500);
  await tap('[data-a="pick"][data-id="r1"]',400);await tap('[data-a="start"]',700);s=st().active.items[0];
  ok('RPE: next workout holds and says why',!s.sug&&!!q('#workout .hold')&&s.sets.length===n&&s.sets.every(t=>t.w===top0&&!t.wu),q('#workout .hold')&&q('#workout .hold').textContent);
  await tap('#workout [data-a="warmup"]');ok('warm-up: last time’s weight comes back',st().active.items[0].sets[0].w===z.items[0].sets[0].w);
  await tap('#workout [data-a="end"]',450);await tap(top+'[data-a="discard"]',500);
});
await step('home alignment with main lift selector',async()=>{
  const dims=[];for(const id of ['r1','r2','r3','r4']){await tap('[data-a="pick"][data-id="'+id+'"]',400);dims.push([q('.hero').getBoundingClientRect().height,q('.hero-go').getBoundingClientRect().y,q('.hero-name').getBoundingClientRect().bottom]);}
  ok('layout: title and START stay in place',dims.every(d=>d.every((v,i)=>Math.abs(v-dims[0][i])<1)),JSON.stringify(dims));
});
await step('8-week bench program',async()=>{
  // Use local calendar dates inside this isolated test page only.
  const realNow=Date.now;
  let now=new Date(2026,11,30,12).getTime();
  Date.now=()=>now;
  document.dispatchEvent(new Event('visibilitychange'));
  const before=st(),rotation=before.nextId,routines=JSON.stringify(before.routines);
  await tap('[data-tab="menus"]');await tap('[data-a="tpl"]',450);await tap(top+'[data-a="dup"]',450);
  ok('DUP: 8 by 3 sessions including MAX', $$(top+'.pgm .ce').length===24&&q(top+'[data-n="23"]').textContent.includes('MAX'));
  const weight=n=>Number(q(top+'.pgm [data-n="'+n+'"] .v b')?.textContent);
  ok('DUP: Wednesday start, Sunday test in week 8',q(top+'[data-end]')?.dataset.end==='2027-02-21');
  ok('DUP: week one and reference heavy days',[0,1,2,8,17].map(weight).join(',')==='85,75,97.5,102.5,112.5');
  await tap(top+'[data-a="dup-save"]',600);
  const p=st().dup;
  ok('DUP: default Sun Wed Thu',String(p.days)==='0,3,4');
  ok('DUP: preset 125 / 130 kg and 5 minute alert',p&&p.base===125&&p.goal===130&&p.rest===300);
  const visible=selector=>[...$$(selector)].map(e=>e.dataset.id).join(',');
  const today=()=>visible('#view [data-a="pick"]');
  const program=()=>visible('#view [data-sort="routines"] [data-a="edit-routine"]');
  // The earlier custom-day step also saved a fifth, dynamically named routine.
  const custom=before.routines[4].id,all=['r1','r2','r3','r4',custom].join(',');
  ok('DUP: all four routine slots and the custom day remain available',today()===all,today());
  await tap('[data-a="pick"][data-id="r1"]',400);
  ok('DUP: chest contains only the next program bench',$$('#view .tl li').length===1&&/day 1/i.test(q('.tl .dp')?.textContent));
  await tap('[data-a="start"]',500);
  const chest=st().active;
  ok('DUP: chest starts as chest with Day 1 loaded',chest.rid==='r1'&&chest.items.length===1&&chest.items[0].dup.n===0);
  await tap('#workout [data-a="end"]',400);await tap(top+'[data-a="discard"]',400);
  ok('DUP: discard consumes neither a turn nor a program day',st().nextId===rotation&&st().sessions.length===before.sessions.length);
  await tap('[data-a="pick"][data-id="r2"]',400);
  ok('DUP: today shows the first session',!!q('.tl .dp')&&!!q('[data-a="dup-mode"][data-m="solo"]'));
  await tap('[data-a="dup-mode"][data-m="solo"]',350);await tap('[data-a="start"]',600);
  const a=st().active,x=a.items[0];
  ok('DUP: bench only comes loaded',a.items.length===1&&x.ex==='bench'&&x.sets.length===2&&x.sets.every(t=>t.w===85&&t.r===8));
  const trk=q('#workout .rpe .trk');
  ok('DUP: 5 to 10 by halves',trk&&trk.querySelectorAll('button').length===11&&trk.scrollWidth>trk.clientWidth);
  trk.scrollLeft=trk.scrollWidth;await wait(250);
  await tap('#workout [data-a="rpe"][data-v="8.5"]');
  await tap('#workout [data-a="done"]',750);
  const first=st().active;
  ok('DUP: RPE on the first set and 300s rest',first.items[0].sets[0].rpe===8.5&&!first.items[0].sets[1].rpe&&first.rest.signal===300);
  ok('DUP: change waits for Apply',lw()[1]===85&&q('#rest-next [data-a="adj"]').textContent.includes('77.5'));
  await tap('#rest-next [data-a="adj"]');
  ok('DUP: next set only',lw()[0]===85&&lw()[1]===77.5);
  await tap('#rest-next [data-a="adj"]');
  ok('DUP: undo returns to 85',lw()[1]===85);
  await tap('#workout [data-a="rest-close"]',350);
  await tap('#workout [data-a="rpe"][data-v="5.5"]');
  await tap('#workout [data-a="done"]',550);
  await tap('#workout [data-a="finish"]',1300);
  const last=()=>st().sessions.find(s=>s.items.some(i=>i.dup&&i.dup.id===p.id));
  ok('DUP: completed day saved once, with effort 5.5',last()?.items[0].dup.ok===1&&last().items[0].sets[1].rpe===5.5);
  ok('DUP: rotation unchanged',st().nextId===rotation&&JSON.stringify(st().routines)===routines);
  await tap('#summary [data-a="reopen"]',500);
  ok('DUP: back to workout rolls back progress',!last()&&st().active.items[0].dup.n===0);
  await tap('#workout [data-a="finish"]',1200);await tap('#summary [data-a="sum-close"]',600);
  ok('DUP: same day does not add a second bench to back',today()===all&&!q('#view [data-a="dup-mode"]'),today());
  await tap('[data-a="pick"][data-id="r1"]',400);
  ok('DUP: chest now previews Day 2 only',$$('#view .tl li').length===1&&/day 2/i.test(q('.tl .dp')?.textContent));
  await tap('[data-a="start"]',450);
  ok('DUP: same-day chest needs confirmation, no new workout',!st().active&&/today/i.test(q(top+'[data-a="dup-start"]')?.textContent));
  await closeTop();
  await tap('[data-tab="menus"]');
  ok('DUP: Program matches Today',program()===all,program());
  await tap('#view [data-a="dup"]',500);
  ok('DUP: one complete, second is next', $$(top+'.pgm .ce.done').length===1&&q(top+'.pgm .ce.cur')?.dataset.n==='1');
  await tap(top+'[data-a="dup-pause"]');
  ok('DUP: pause keeps progress',!!st().dup.paused&&!!last());
  ok('DUP: pause retains all routines',program()===all,program());
  await tap(top+'[data-a="dup-pause"]');
  ok('DUP: resume keeps chest in the rotation',program()===all,program());
  await tap(top+'[data-a="dup-edit"]',400);
  await tap(top+'[data-a="dup-num"][data-f="goal"]',400);
  for(const k of '135')await tap(top+'[data-a="pad-k"][data-k="'+k+'"]');
  await tap(top+'[data-a="pad-ok"]',500);
  ok('DUP: goal 135 raises later heavy days only',weight(0)===85&&weight(8)===105&&weight(17)===117.5&&st().dup.goal===130);
  await tap(top+'[data-a="dup-save"]',400);
  ok('DUP: changed goal keeps the original log',st().dup.goal===135&&last().items[0].sets[0].w===85);
  await closeTop();
  now=new Date(2026,11,31,12).getTime();
  document.dispatchEvent(new Event('visibilitychange'));
  await tap('[data-tab="home"]',450);await tap('[data-a="pick"][data-id="r4"]',400);
  await tap('[data-a="start"]',500);
  const legs=st().active,light=legs.items[0];
  ok('DUP: Thursday light on top of legs',legs.rid==='r4'&&legs.items.length===1+before.routines[3].items.length&&light.dup.role==='light'&&light.dup.hi===6);
  ok('DUP: previous high RPE reduces the light session',light.sets.length===2&&light.sets.every(t=>t.w===72.5&&t.r===6));
  await tap('#workout [data-a="end"]',400);await tap(top+'[data-a="discard"]',400);
  await tap('[data-tab="menus"]');await tap('#view [data-a="dup"]',500);
  await tap(top+'[data-a="dup-end"]');
  ok('DUP: end is confirmed',!!st().dup);
  await tap(top+'[data-a="dup-end"]',500);
  ok('DUP: end keeps the log and original plans',!st().dup&&!!last()&&JSON.stringify(st().routines)===routines);
  ok('DUP: end keeps the original order',program()===all,program());
  Date.now=realNow;
});
ok('no page errors',!window.__errs.length,window.__errs.join(' | '));
document.title='SELFTEST '+(fails?'FAIL':'PASS');
const pre=document.createElement('pre');pre.id='selftest-out';pre.textContent=JSON.stringify({fails,results:R});document.body.appendChild(pre);
})();
'''
i=h.index('<script>')
silent="<script>for(const key of ['AudioContext','webkitAudioContext'])Object.defineProperty(window,key,{value:undefined});</script>"
h=h[:i]+silent+pre+h[i:]
j=h.rindex('</body>')
h=h[:j]+'<script>/*selftest driver*/var __KEY='+json.dumps(KEY)+';'+DRIVER+'</script>'+h[j:]
open(out,'w',encoding='utf-8').write(h)
print('selftest written',out,'key',KEY)
