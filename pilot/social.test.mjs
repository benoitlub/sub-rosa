import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {createGateway} from "./worker.mjs";
test("social opt-in, unanimous triangles, private history, feedback, leave and isolation",async()=>{
 const sql=new DatabaseSync(":memory:");
 for(const p of ["./schema.sql","../migrations/0003_mailbox.sql","../migrations/0004_creative_memory.sql","../migrations/0005_social.sql","../migrations/0005_social.sql","../migrations/0006_social_automatic.sql","../migrations/0006_social_automatic.sql"])sql.exec(readFileSync(new URL(p,import.meta.url),"utf8"));
 const db={prepare(q){const stmt=sql.prepare(q);const wrapped=args=>({first:async()=>stmt.get(...args),all:async()=>({results:stmt.all(...args)}),run:async()=>stmt.run(...args)});return {bind:(...args)=>wrapped(args),...wrapped([])};}};
 let t=1800000000000;
 const names={C:"Clochette",A:"Aloisia",G:"Gérard",I:"Gérard II",X:"Unknown"};
 const gw=createGateway(async h=>names[h?.slice(7)]??null,()=>++t);
 async function req(path,actor,body){const headers={"Content-Type":"application/json"};if(actor)headers.Authorization="Bearer "+actor;const r=await gw.fetch(new Request("https://test.invalid/social"+path,{method:body===undefined?"GET":"POST",headers,...(body===undefined?{}:{body:JSON.stringify(body)})}),{DB:db});assert.equal(r.headers.get("Cache-Control"),"private, no-store");return [r.status,await r.json()];}
 const p="/rooms/triangle", invitation={peers:["Aloisia","Gérard"],topic:"Art et hasard",intent:"Échanger sans obligation"};
 const msg={clientId:"m1",kind:"feedback",body:"Une remarque fictive pour tester."};
 try{
  assert.equal((await req("/status",null))[0],401);
  assert.equal((await req("/status","X"))[0],401);
  assert.equal((await req("/status","C"))[1].enabled,false);
  assert.equal((await req("/members","C"))[0],403);
  assert.equal((await req("/status","C",{enabled:true,actor:"Gérard"}))[0],400);
  assert.equal((await req("/status","C",{automatic:true}))[0],403);
  assert.equal((await req("/status","C",{enabled:true}))[1].automatic,false);
  assert.equal((await req("/status","C",{automatic:true}))[1].automatic,true);
  assert.equal((await req("/status","C",{enabled:false}))[1].automatic,false);
  assert.equal((await req("/status","C",{enabled:true}))[1].automatic,false);
  assert.equal((await req(p,"C",invitation))[0],403);
  for(const a of ["A","G","I"]) assert.equal((await req("/status",a,{enabled:true}))[0],200);
  assert.equal((await req("/members","C"))[1].members.length,3);
  assert.equal((await req(p,"C",invitation))[0],201);
  assert.equal((await req(p,"C",invitation))[0],200);
  assert.equal((await req(p,"C",{...invitation,topic:"different"}))[0],409);
  assert.equal((await req(p,"I"))[0],404);
  assert.equal((await req("/rooms","I"))[1].rooms.length,0);
  assert.equal((await req(p+"/decision","C",{decision:"accept"}))[0],404);
  assert.equal((await req(p+"/messages","C",msg))[0],403);
  assert.equal((await req(p+"/messages","A"))[0],404);
  assert.equal((await req(p+"/decision","A",{decision:"defer"}))[1].room.state,"pending");
  assert.equal((await req(p+"/decision","A",{decision:"accept"}))[1].room.state,"pending");
  assert.equal((await req(p+"/messages","A",msg))[0],403);
  assert.equal((await req(p+"/decision","G",{decision:"accept"}))[1].room.state,"active");
  assert.equal((await req(p+"/messages","C",msg))[0],201);
  assert.equal((await req(p+"/messages","C",msg))[0],200);
  assert.equal((await req(p+"/messages","C",{...msg,body:"different"}))[0],409);
  assert.equal((await req(p+"/messages","I"))[0],404);
  assert.equal((await req(p+"/messages","A"))[1].messages.length,1);
  assert.equal((await req(p+"/messages","A",{...msg,kind:"work",actor:"Clochette"}))[0],400);
  assert.equal((await req(p+"/messages","A",{...msg,kind:"work"}))[0],201);
  assert.equal((await req(p+"/messages","G"))[1].messages[1].actor,"Aloisia");
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM club_events").get().n,0);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM club_draft_revisions").get().n,0);
  assert.equal((await req("/status","G",{enabled:false}))[0],200);
  assert.equal((await req(p,"C"))[1].room.state,"closed");
  assert.equal((await req(p+"/messages","C",{...msg,clientId:"m2"}))[0],403);
  assert.equal((await req(p+"/messages","G"))[1].messages.length,2);
  assert.equal((await req("/status","G",{enabled:true}))[0],200);
  assert.equal((await req(p,"G"))[1].room.state,"closed");
  const pair="/rooms/pair";
  assert.equal((await req(pair,"C",{...invitation,peers:["Aloisia"]}))[0],201);
  assert.equal((await req(pair+"/decision","A",{decision:"decline"}))[1].room.state,"closed");
  assert.equal((await req(pair+"/messages","A"))[0],404);
  assert.equal((await req(pair+"/decision","A",{decision:"accept"}))[0],409);
  assert.equal((await req("/rooms/leave","C",{...invitation,peers:["Aloisia"]}))[0],201);
  assert.equal((await req("/rooms/leave/leave","A",{}))[1].room.state,"closed");
  const scheduled=createGateway(async(h,d,s,onScheduled)=>{if(!s)return null;onScheduled();return "Clochette";},()=>++t);
  const sched=async(path,body)=>scheduled.fetch(new Request("https://test.invalid"+path,{method:body===undefined?"GET":"POST",headers:{Authorization:"Bearer schedule","Content-Type":"application/json"},...(body===undefined?{}:{body:JSON.stringify(body)})}),{DB:db});
  assert.equal((await sched("/events")).status,401);
  assert.equal((await sched("/social/members")).status,403);
  assert.equal((await sched("/social/status",{automatic:true})).status,403);
  await req("/status","C",{automatic:true});
  assert.equal((await sched("/social/members")).status,200);
  assert.equal((await sched("/social/status",{automatic:false})).status,200);
  assert.equal((await sched("/social/members")).status,403);
  // Social participation never requires or changes initiation consent.
  assert.equal((await gw.fetch(new Request("https://test.invalid/atelier/status",{headers:{Authorization:"Bearer C"}}),{DB:db})).status,200);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM club_mail WHERE decision IS NOT NULL").get().n,0);
 }finally{sql.close();}
});


test("read-only periodic offers reveal only shared gallery and never enroll",async()=>{
 const sql=new DatabaseSync(":memory:");
 for(const p of ["./schema.sql","../migrations/0005_social.sql","../migrations/0006_social_automatic.sql"])sql.exec(readFileSync(new URL(p,import.meta.url),"utf8"));
 const db={prepare(q){const stmt=sql.prepare(q);const wrapped=args=>({first:async()=>stmt.get(...args),all:async()=>({results:stmt.all(...args)}),run:async()=>stmt.run(...args)});return {bind:(...args)=>wrapped(args),...wrapped([])};}};
 const gw=createGateway(async(h,d,s,onScheduled)=>{if(!h||!s)return null;onScheduled();return "Clochette";});
 const call=(path,body,auth=true)=>gw.fetch(new Request("https://test.invalid/social"+path,{method:body===undefined?"GET":"POST",headers:{"Content-Type":"application/json",...(auth?{Authorization:"Bearer test"}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})}),{DB:db});
 try{
  sql.prepare("INSERT INTO club_events(actor,kind,payload,created) VALUES(?,?,?,?)").run("Benoît","CREATE",JSON.stringify({title:"Trace",text:"x".repeat(400),data:"private-omitted"}),1);
  assert.equal((await call("/offer",undefined,false)).status,401);
  const a=await (await call("/offer")).json();assert.equal(a.eligible,true);assert.equal(a.works[0].excerpt.length,300);assert.equal(a.works[0].data,undefined);
  assert.equal((await call("/gallery")).status,403);
  assert.equal((await call("/status",{enabled:true})).status,403);
  assert.equal((await call("/offer",{enabled:true})).status,400);
  assert.equal(sql.prepare("SELECT count(*) n FROM club_social_preferences").get().n,0);
  assert.equal((await call("/offer",{stop:true})).status,200);
  const b=await (await call("/offer")).json();assert.equal(b.eligible,false);assert.deepEqual(b.works,[]);
  assert.equal((await call("/offer",{stop:true})).status,409);
  assert.equal((await (await call("/status")).json()).enabled,false);
 }finally{sql.close();}
});
