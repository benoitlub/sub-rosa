import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {createGateway} from "./worker.mjs";

test("creative memory: consent, independent owners, revisions, private reflection, no publication",async()=>{
 const sql=new DatabaseSync(":memory:");
 for(const path of ["./schema.sql","../migrations/0003_mailbox.sql","../migrations/0004_creative_memory.sql","../migrations/0004_creative_memory.sql"])sql.exec(readFileSync(new URL(path,import.meta.url),"utf8"));
 const db={prepare(q){const stmt=sql.prepare(q);const wrapped=args=>({first:async()=>stmt.get(...args),all:async()=>({results:stmt.all(...args)}),run:async()=>stmt.run(...args)});return {bind:(...args)=>wrapped(args),...wrapped([])};}};
 let t=1800000000000;
 const gw=createGateway(async h=>({"Bearer C":"Clochette","Bearer A":"Aloisia","Bearer X":"Unknown"})[h]??null,()=>++t);
 async function req(path,actor,method="GET",body){const headers={"Content-Type":"application/json"};if(actor)headers.Authorization="Bearer "+actor;const r=await gw.fetch(new Request("https://test.invalid"+path,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})}),{DB:db});assert.equal(r.headers.get("Cache-Control"),"private, no-store");return [r.status,await r.json()];}
 const draft={expected:0,clientId:"first",title:"Un jardin",medium:"poem",intention:"Observer la lumière",content:"Une ébauche de test",reflection:"À revoir",state:"working"};
 const path="/atelier/drafts/garden";
 try{
  assert.equal((await req("/atelier/status",null))[0],401);
  assert.equal((await req("/atelier/status","X"))[0],401);
  assert.equal((await req("/atelier/status","C"))[1].canWrite,false);
  assert.equal((await req(path,"C","POST",draft))[0],403);
  await req("/mailbox/messages/intronisation-v1-1/decision","C","POST",{decision:"defer"});
  assert.equal((await req(path,"C","POST",draft))[0],403);
  await req("/mailbox/messages/intronisation-v1-1/decision","C","POST",{decision:"accept"});
  assert.equal((await req("/atelier/status","C"))[1].canWrite,true);
  assert.equal((await req(path,"C","POST",{...draft,owner:"Aloisia"}))[0],400);
  const [created,p]=await req(path,"C","POST",draft);assert.equal(created,201);assert.equal(p.draft.version,1);
  assert.equal((await req(path,"C","POST",draft))[0],200);
  assert.equal((await req(path,"C","POST",{...draft,content:"other"}))[0],409);
  assert.equal((await req(path,"A"))[0],404);
  assert.equal((await req("/atelier/drafts","A"))[1].drafts.length,0);
  assert.equal((await req(path,"A","POST",draft))[0],403);
  const revision={...draft,expected:1,clientId:"second",content:"Deuxième version",reflection:"Plus cohérente",state:"ready"};
  assert.equal((await req(path,"C","POST",{...revision,reflection:""}))[0],400);
  assert.equal((await req(path,"C","POST",revision))[0],201);
  assert.equal((await req(path,"C","POST",{...revision,clientId:"stale"}))[0],409);
  assert.equal((await req(path+"?version=1","C"))[1].draft.content,draft.content);
  assert.equal((await req(path,"C"))[1].draft.content,revision.content);
  assert.equal((await req("/atelier/drafts","C"))[1].drafts[0].version,2);
  assert.equal((await req("/atelier/drafts","C"))[1].drafts[0].content,undefined);
  assert.equal((await req(path+"?version=0","C"))[0],400);
  assert.equal((await req(path+"/share","C","POST",{}))[0],404);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM club_events").get().n,0);
  await req("/mailbox/messages/intronisation-v1-1/decision","C","POST",{decision:"decline"});
  assert.equal((await req(path,"C","POST",{...revision,expected:2,clientId:"third"}))[0],403);
  assert.equal((await req(path,"C"))[1].draft.version,2);
  await req("/mailbox/messages/intronisation-v1-2/decision","A","POST",{decision:"accept"});
  assert.equal((await req(path,"A","POST",{...draft,content:"Another owner"}))[0],201);
  assert.equal((await req(path,"A"))[1].draft.content,"Another owner");
  assert.equal((await req(path,"C"))[1].draft.content,revision.content);
  for(let i=0;i<11;i++)assert.equal((await req("/atelier/drafts/extra-"+i,"A","POST",{...draft,clientId:"extra-"+i}))[0],201);
  assert.equal((await req("/atelier/drafts/too-many","A","POST",{...draft,clientId:"limit"}))[0],409);
  assert.equal((await req("/atelier/drafts","A"))[1].drafts.length,12);
  t+=366*86400000;
  assert.equal((await req("/atelier/drafts/next-year","A","POST",{...draft,clientId:"next-year"}))[0],201);
  assert.equal((await req(path,"A"))[1].draft.content,"Another owner");
 }finally{sql.close();}
});
