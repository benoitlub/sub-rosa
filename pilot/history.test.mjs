import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createGateway} from './worker.mjs';
import {execFileSync} from 'node:child_process';
const file=p=>readFileSync(new URL(p,import.meta.url),'utf8');
test('private studies, exhibition, real PNG/WAV, historical counters and repeatable baseline',async()=>{
 const sql=new DatabaseSync(':memory:');
 try{
  for(const name of ['schema.sql','../migrations/0003_mailbox.sql','../migrations/0004_creative_memory.sql','../migrations/0005_social.sql','../migrations/0007_sculpture.sql','../migrations/0008_motion.sql'])sql.exec(file(name));
  const setup=file('../migrations/0009_creative_history.sql');
  sql.exec("INSERT INTO club_events(actor,kind,payload,created) VALUES('Benoît','CREATE','{}',1700000000000)");
  assert.doesNotMatch(setup,/UNION ALL/i);
  sql.exec(setup);
  const db={prepare(q){const stmt=sql.prepare(q);const wrapped=args=>({first:async()=>stmt.get(...args),all:async()=>({results:stmt.all(...args)}),run:async()=>stmt.run(...args)});return {bind:(...args)=>wrapped(args),...wrapped([])};}};
  let t=Date.now();
  const gw=createGateway(async h=>({"Bearer C":"Clochette","Bearer A":"Aloisia"})[h]??null,()=>++t,h=>h==="Bearer V",undefined,undefined,undefined,h=>h==="Bearer B");
  const call=(path,user,body)=>gw.fetch(new Request("https://example.invalid"+path,{method:body?"POST":"GET",headers:{Authorization:"Bearer "+user,"Content-Type":"application/json"},body:body?JSON.stringify(body):undefined}),{DB:db});
  const weekly=createGateway(async(h,d,ok,mark)=>{if(!ok)return null;mark();return "Clochette";});
  const scheduled=(path,b)=>weekly.fetch(new Request("https://example.invalid"+path,{method:b?"POST":"GET",headers:{"Content-Type":"application/json"},body:b?JSON.stringify(b):undefined}),{DB:db});
  assert.equal((await scheduled('/atelier/studies')).status,403);
  assert.equal((await scheduled('/atelier/weekly',{enabled:true})).status,403);
  const base='/atelier/studies/',sample={medium:'painting',score:[3,42,37,8,90],title:'Private Test Title',previous:null};
  assert.equal((await call(base+'a','C',sample)).status,403);
  await call('/mailbox/messages/intronisation-v1-1/decision','C',{decision:'accept'});
  assert.equal((await call(base+'a','C',{...sample,score:['url']})).status,400);
  assert.equal((await call('/atelier/weekly','C',{enabled:true})).status,200);
  assert.equal((await scheduled('/atelier/studies')).status,200);
  assert.equal((await scheduled('/atelier/studies/x/display',{share:true})).status,403);
  assert.equal((await scheduled('/atelier/weekly',{enabled:false})).status,200);
  assert.equal((await scheduled('/atelier/studies')).status,403);
  for(const [id,medium] of [['a','painting'],['b','music'],['c','interactive']]){
   const body={...sample,medium};
   assert.equal((await call(base+id,'C',body)).status,201);
   assert.equal((await call(base+id,'C',body)).status,200);
   assert.equal((await call(base+id+'/file','A')).status,404);
   const asset=await call(base+id+'/file','C');
   const raw=Buffer.from(await asset.arrayBuffer());
   assert.equal(raw.subarray(0,4).toString('hex'),id==='b'?'52494646':'89504e47');
   execFileSync('ffmpeg',['-v','error','-xerror','-i','pipe:0','-f','null','-'],{input:raw});
  }
  assert.equal((await call('/owner/history','V')).status,401);
  assert.equal((await call('/owner/history','C')).status,401);
  assert.equal((await (await call('/viewer/exhibition','V')).json()).items.length,0);
  assert.equal((await call(base+'a/display','C',{share:true})).status,200);
  assert.equal((await call('/viewer/exhibition/a?owner=Clochette','V')).status,200);
  assert.equal((await call('/viewer/exhibition/a?owner=Clochette','X')).status,401);
  await call(base+'a/display','C',{share:false});
  assert.equal((await call('/viewer/exhibition/a?owner=Clochette','V')).status,404);
  const draft={expected:0,clientId:"first",title:"Un jardin",medium:"poem",intention:"Observer",content:"SECRET",reflection:"privé",state:"working"};
  await call('/atelier/drafts/poem','C',draft);await call('/atelier/drafts/poem','C',{...draft,expected:1,clientId:'second'});
  t+=3653*86400000;
  sql.exec(setup);
  const report=await (await call('/owner/history','B')).json();
  assert.equal(report.baseline.length,1);assert.equal(report.baseline[0].n,1);
  assert.equal(report.days.filter(x=>x.activity==='studio').length,3);
  assert.equal(report.days.filter(x=>x.activity==='revision').length,1);
  assert.equal(report.days.filter(x=>x.activity==='exhibit').length,1);
  assert.ok(report.days.every(x=>x.n===1));
  assert.doesNotMatch(JSON.stringify(report),/SECRET|Clochette|Private Test/);
 }finally{sql.close();}
});

test('both private workshops operate before joining, without changing club decisions or exposing work',async()=>{
 const sql=new DatabaseSync(':memory:');
 try{
  for(const name of ['schema.sql','../migrations/0003_mailbox.sql','../migrations/0004_creative_memory.sql','../migrations/0005_social.sql','../migrations/0007_sculpture.sql','../migrations/0008_motion.sql','../migrations/0009_creative_history.sql'])sql.exec(file(name));
  const db={prepare(q){const stmt=sql.prepare(q);const wrapped=args=>({first:async()=>stmt.get(...args),all:async()=>({results:stmt.all(...args)}),run:async()=>stmt.run(...args)});return {bind:(...args)=>wrapped(args),...wrapped([])};}};
  const gw=createGateway(async(h,d,ok,mark)=>{if(h==='Bearer W'){mark();return 'Aloisia';}return ({'Bearer A':'Aloisia','Bearer C':'Clochette','Bearer G':'Gérard'})[h]??null;});
  const call=(k,p,b)=>gw.fetch(new Request('https://example.invalid/atelier/'+p+'?space=personal',{method:b?'POST':'GET',headers:{Authorization:'Bearer '+k,'Content-Type':'application/json'},body:b?JSON.stringify(b):undefined}),{DB:db});
  const sample={medium:'soundtrack',title:'Test',previous:null,score:[0,0,0,0,0,0]};
  assert.equal((await call('X','status')).status,401);
  assert.equal((await call('G','studies/one',sample)).status,403);
  assert.equal((await call('W','studies')).status,403);
  for(const key of ['A','C']){
   assert.equal((await (await call(key,'status')).json()).personal,true);
   for(const route of ['studies','sculptures','motions'])assert.equal((await (await call(key,route)).json()).canCreate,true);
   const id='studies/'+key;
   assert.equal((await call(key,id,sample)).status,201);
   const raw=Buffer.from(await (await call(key,id+'/file')).arrayBuffer());
   assert.ok(raw.subarray(44).some(b=>b!==0));
   execFileSync('ffmpeg',['-v','error','-xerror','-i','pipe:0','-f','null','-'],{input:raw});
   assert.equal((await call(key,id+'/display',{share:true})).status,403);
   assert.equal((await call(key==='A'?'C':'A',id+'/file')).status,404);
   const draft={expected:0,clientId:'first',title:'Un jardin',medium:'poem',intention:'Observer',content:'SECRET',reflection:'privé',state:'working'};
   assert.ok((await call(key,'drafts/first',draft)).ok);
   assert.equal((await (await call(key,'status')).json()).invitationDecision,null);
  }
  assert.ok((await call('A','weekly',{enabled:true})).ok);
  assert.ok((await call('W','studies')).ok);
  assert.equal((await call('W','studies/A/display',{share:true})).status,403);
  assert.ok((await call('W','weekly',{enabled:false})).ok);
  assert.equal((await call('W','studies')).status,403);
  assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM club_events').get().n,0);
 }finally{sql.close();}
});
