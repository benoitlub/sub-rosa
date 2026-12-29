import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { identity } from "./identity.mjs";
import { createGateway } from "./worker.mjs";
import { mayView } from "./viewer.mjs";

const now=1800000000;
const privateKey=await crypto.subtle.generateKey({name:"RSASSA-PKCS1-v1_5",modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:"SHA-256"},true,["sign","verify"]);
const jwk=await crypto.subtle.exportKey("jwk",privateKey.publicKey);
const key=async kid=>kid==="test"?jwk:null;
const b64=data=>Buffer.from(data).toString("base64url");
const claims=(repository,repository_id)=>({iss:"https://token.actions.githubusercontent.com",aud:"sub-rosa-ea-pilot",exp:now+300,iat:now,nbf:now,
  repository_owner_id:"188167804",event_name:"push",ref:"refs/heads/main",repository,repository_id,sub:"repo:"+repository+":ref:refs/heads/main",
  workflow_ref:repository+"/.github/workflows/sub-rosa-pilot.yml@refs/heads/main"});
const c=claims("benoitlub/clochette-lite","1262837216"),g=claims("benoitlub/poulpe-fiction","1290832352");
async function token(p){
  const first=b64(JSON.stringify({alg:"RS256",kid:"test"}))+"."+b64(JSON.stringify(p));
  const signed=await crypto.subtle.sign("RSASSA-PKCS1-v1_5",privateKey.privateKey,new TextEncoder().encode(first));
  return "Bearer "+first+"."+b64(new Uint8Array(signed));
}
const check=header=>identity(header,key,now);
test("cryptographic binding to two specific repositories and only the permitted main workflow",async()=>{
  assert.equal(await check(await token(c)),"Clochette");
  assert.equal(await check(await token(g)),"Gérard");
  assert.equal(await check(await token({...c,sub:"repo:benoitlub@188167804/clochette-lite@1262837216:ref:refs/heads/main"})),"Clochette");
  const valid=await token(c);
  const tampered=valid.split(".");
  tampered[1]=b64(JSON.stringify(g));
  assert.equal(await check(tampered.join(".")),null);
  for (const change of [{repository_id:"1"},{repository_owner_id:"1"},{aud:"anything"},{exp:now},{event_name:"pull_request_target"},
    {ref:"refs/heads/feature"},{workflow_ref:"benoitlub/clochette-lite/.github/workflows/other.yml@refs/heads/main"},{iss:"https://other.invalid"}]) {
    assert.equal(await check(await token({...c,...change})),null);
  }
});
test("both clients share the same private journal without forged authors",async()=>{
  const sql=new DatabaseSync(":memory:");
  sql.exec(readFileSync(new URL("./schema.sql",import.meta.url),"utf8"));
  sql.exec(readFileSync(new URL("../migrations/0001_refuges.sql",import.meta.url),"utf8"));
  sql.exec(readFileSync(new URL("../migrations/0002_refuge_models.sql",import.meta.url),"utf8"));
  const db={prepare(q){const stmt=sql.prepare(q);const wrapped=(args)=>({first:async()=>stmt.get(...args),
    all:async()=>({results:stmt.all(...args)}),run:async()=>{const r=stmt.run(...args);return {meta:{last_row_id:Number(r.lastInsertRowid),changes:Number(r.changes)}};}});
    return {bind:(...args)=>wrapped(args),...wrapped([])};}};
  try {
    const visitor="P".repeat(43),visitorHeader="Bearer "+visitor;
    const digest=Buffer.from(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(visitor))).toString("hex");
    const policy={digest,expires:new Date(now*1000+1000).toISOString()};
    const onceHeader="Bearer "+"C".repeat(43);
    const ownerHeader="Bearer "+"B".repeat(43),creativeHeader="Bearer "+"D".repeat(43);
    const requests=[];
    const gltf=new TextEncoder().encode(JSON.stringify({asset:{version:"2.0"},buffers:[{byteLength:4}]}));
    const padded=(gltf.length+3)&~3;
    const glb=new Uint8Array(28+padded+4),viewGlb=new DataView(glb.buffer);
    viewGlb.setUint32(0,0x46546c67,true);viewGlb.setUint32(4,2,true);viewGlb.setUint32(8,glb.length,true);
    viewGlb.setUint32(12,padded,true);viewGlb.setUint32(16,0x4e4f534a,true);
    glb.fill(32,20,20+padded);glb.set(gltf,20);
    viewGlb.setUint32(20+padded,4,true);viewGlb.setUint32(24+padded,0x004e4942,true);
    const creator=async req=>{
      assert.equal(new URL(req.url).origin,"https://blacklace-metaverse.benoitlubert.workers.dev");
      assert.equal(req.headers.has("authorization"),false);
      const path=new URL(req.url).pathname;requests.push(path);
      if(path==="/procedural/generate"){assert.deepEqual(await req.json(),{intent:"robot bleu"});return Response.json({provider:"procedural",job:{id:"fixture"}});}
      if(path==="/jobs/fixture")return Response.json({id:"fixture",provider:"procedural",state:"succeeded",ready:true});
      if(path==="/jobs/fixture/model.glb")return new Response(glb,{headers:{"content-type":"model/gltf-binary"}});
      throw Error("Unexpected route");
    };
    const gateway=createGateway(check,()=>now*1000,(header,time)=>mayView(header,time,policy),header=>header===onceHeader,creator,header=>header===ownerHeader,header=>header===creativeHeader),ca=await token(c),ga=await token(g);
    assert.equal(await mayView(visitorHeader,now*1000,policy),true);
    assert.equal(await mayView(visitorHeader,now*1000+1000,policy),false);
    assert.equal(await mayView("Bearer "+"Q".repeat(43),now*1000,policy),false);
    async function request(path,auth,method="GET",payload){
      const req=new Request("https://test.invalid"+path,{method,headers:{...(auth?{Authorization:auth}:{}),...(payload?{"content-type":"application/json"}:{})},...(payload?{body:JSON.stringify(payload)}:{})});
      return gateway.fetch(req,{DB:db});
    }
    const refuge="/refuges/clochette-home";
    const create={event:{kind:"create",id:"clochette-home",title:"Refuge",at:[1,2,3,4]},expected:null};
    assert.equal((await request(refuge,null)).status,401);
    assert.equal((await request(refuge,onceHeader)).status,401);
    assert.equal((await request(refuge,visitorHeader)).status,401);
    assert.equal((await request(refuge,ca,"POST",create)).status,201);
    assert.equal((await request(refuge,ga)).status,404);
    assert.equal((await request(refuge,ca)).status,200);
    assert.equal((await request(refuge,ga,"POST",{event:{kind:"move",at:[0,0,0,0]},expected:1})).status,404);
    assert.equal((await request(refuge,ca,"POST",{event:{kind:"invite",member:"Gérard"},expected:1})).status,200);
    assert.equal((await request(refuge,ga)).status,200);
    assert.equal((await request(refuge,ga,"POST",{event:{kind:"move",at:[0,0,0,0]},expected:2})).status,404);
    assert.equal((await request(refuge,ca,"POST",{event:{kind:"move",at:[0,0,0,0]},expected:1})).status,409);
    assert.equal((await request(refuge,ca,"POST",{event:{kind:"accept",assetId:"unverified",createdAt:1},expected:2})).status,400);
    assert.equal((await request(refuge,ca,"POST",{event:{kind:"revoke",member:"Gérard"},expected:2})).status,200);
    assert.equal((await request(refuge,ga)).status,404);
    const models=refuge+"/models";
    assert.equal((await request(models,ga,"POST",{intent:"robot bleu",externalDisclosure:true})).status,404);
    assert.equal((await request(models,ca,"POST",{intent:"robot bleu"})).status,400);
    assert.equal(requests.length,0);
    const candidate=await request(models,ca,"POST",{intent:"robot bleu",externalDisclosure:true});
    assert.equal(candidate.status,201);
    const model=(await candidate.json()).assetId,modelPath=models+"/"+model;
    assert.equal((await request(modelPath,ca)).status,200);
    assert.equal((await request(modelPath,ga)).status,404);
    assert.equal((await request(modelPath,ca,"POST",{action:"accept",expected:2})).status,409);
    assert.equal((await request(modelPath,ca,"POST",{action:"accept",expected:3})).status,200);
    assert.equal((await request(modelPath,ca,"POST",{action:"accept",expected:4})).status,409);
    assert.equal((await request(refuge,ca,"POST",{event:{kind:"invite",member:"Gérard"},expected:4})).status,200);
    assert.equal((await request(modelPath,ga)).status,200);
    assert.equal((await request(modelPath,visitorHeader)).status,401);
    assert.equal((await request(refuge,ca,"POST",{event:{kind:"revoke",member:"Gérard"},expected:5})).status,200);
    assert.equal((await request(modelPath,ga)).status,404);
    assert.deepEqual(requests,["/procedural/generate","/jobs/fixture","/jobs/fixture/model.glb"]);
    assert.equal((await request("/health")).status,200);
    assert.equal((await request("/events")).status,401);
    assert.equal((await request("/presence")).status,401);
    assert.equal((await request("/viewer/events")).status,401);
    assert.equal((await request("/viewer/events",visitorHeader,"POST")).status,405);
    assert.equal((await request("/events",visitorHeader,"POST",{})).status,401);
    assert.equal((await request("/presence",visitorHeader)).status,401);
    assert.equal((await request("/presence",ca,"POST")).status,200);
    assert.equal((await request("/presence",ga,"POST")).status,200);
    assert.equal((await (await request("/presence",ga)).json()).members.length,2);
    const payload={title:"Fixture",text:"Fixture",at:[1,2,3,4]};
    assert.equal((await request("/events",ca,"POST",{kind:"CREATE",payload:{...payload,author:"Gérard"}})).status,403);
    assert.equal((await request("/events",ca,"POST",{kind:"CREATE",payload:{...payload,at:[1,2,3,100001]}})).status,400);
    assert.equal((await request("/events",ca,"POST",{kind:"CREATE",payload})).status,201);
    const response=await request("/events?after=0",ga);
    assert.equal(response.headers.get("cache-control"),"private, no-store");
    const result=await response.json();
    assert.equal(result.actor,"Gérard");
    assert.equal(result.events[0].payload.author,"Clochette");
    const view=await request("/viewer/events",visitorHeader);
    assert.equal(view.headers.get("cache-control"),"private, no-store");
    assert.equal((await view.json()).events[0].payload.author,"Clochette");
    assert.equal((await (await request("/events?after=1",ga)).json()).events.length,0);
    assert.equal((await request("/cata/first-trace",visitorHeader,"POST",{kind:"CREATE",payload})).status,401);
    assert.equal((await request("/viewer/events",onceHeader)).status,401);
    assert.equal((await request("/events",onceHeader,"POST",{kind:"CREATE",payload})).status,401);
    assert.equal((await request("/cata/first-trace",onceHeader,"POST",{kind:"CREATE",payload})).status,201);
    assert.equal((await request("/cata/first-trace",onceHeader,"POST",{kind:"CREATE",payload})).status,409);
    const afterCata=await (await request("/viewer/events",visitorHeader)).json();
    assert.equal(afterCata.events.length,2);
    assert.equal(afterCata.events[1].payload.author,"Cata R6");
    const drawing={title:"Test local",kind:"drawing",mime:"image/png",data:"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1sAAAAASUVORK5CYII=",at:[1,2,3,4]};
    assert.equal((await request("/events",ca,"POST",{kind:"CREATE",payload:{...drawing,data:"data:image/png;base64,AAAA"}})).status,400);
    assert.equal((await request("/events",ca,"POST",{kind:"CREATE",payload:drawing})).status,201);
    const drawings=await (await request("/viewer/events",visitorHeader)).json();
    assert.equal(drawings.events.at(-1).payload.kind,"drawing");
    assert.equal(drawings.events.at(-1).payload.author,"Clochette");
    const link={title:"Trouvaille",kind:"image-link",url:"https://example.com/meme.png",at:[1,2,3,4]};
    assert.equal((await request("/events",ga,"POST",{kind:"CREATE",payload:{...link,url:"javascript:alert(1)"}})).status,400);
    assert.equal((await request("/events",ga,"POST",{kind:"CREATE",payload:link})).status,201);
    const ownerRoute="/owner/first-trace";
    for(const header of [null,visitorHeader,ca,ga,ownerHeader])
      assert.equal((await request("/owner/access",header)).status,401);
    assert.equal((await request("/owner/access",creativeHeader)).status,204);
    assert.equal((await request("/owner/access",creativeHeader,"POST")).status,405);
    const quote={kind:"CREATE",payload:{title:"Ma citation",text:"Une ligne.\nUne autre. ",at:[-2.75,4,0,0.5]}};
    for (const header of [null,visitorHeader,onceHeader,ca,ga])
      assert.equal((await request(ownerRoute,header,"POST",quote)).status,401);
    assert.equal((await request(ownerRoute,ownerHeader)).status,405);
    assert.equal((await request("/viewer/events",ownerHeader)).status,401);
    assert.equal((await request("/events",ownerHeader,"POST",quote)).status,401);
    assert.equal((await request(ownerRoute,ownerHeader,"POST",{kind:"CREATE",payload:{...quote.payload,author:"Cata R6"}})).status,403);
    assert.equal((await request(ownerRoute,ownerHeader,"POST",{kind:"CREATE",payload:drawing})).status,400);
    const first=await request(ownerRoute,ownerHeader,"POST",quote);
    assert.equal(first.status,201);
    const retry=await request(ownerRoute,ownerHeader,"POST",quote);
    assert.equal(retry.status,200);
    assert.deepEqual(await first.json(),await retry.json());
    assert.equal((await request(ownerRoute,ownerHeader,"POST",{kind:"CREATE",payload:{...quote.payload,text:"Different"}})).status,409);
    const journal=(await (await request("/viewer/events",visitorHeader)).json()).events;
    const ownerRows=journal.filter(row=>row.actor==="Benoît");
    assert.equal(ownerRows.length,1);
    assert.equal(ownerRows[0].payload.text,quote.payload.text);
    assert.deepEqual(ownerRows[0].payload.at,quote.payload.at);
    assert.ok(journal.some(row=>row.actor==="Cata R6"));
    const creativeRoute="/owner/creations";
    const upload={kind:"CREATE",payload:{...drawing,clientId:crypto.randomUUID()}};
    for (const header of [null,visitorHeader,onceHeader,ownerHeader,ca,ga])
      assert.equal((await request(creativeRoute,header,"POST",upload)).status,401);
    assert.equal((await request("/viewer/events",creativeHeader)).status,200);
    assert.equal((await request("/events",creativeHeader,"POST",quote)).status,401);
    assert.equal((await request(creativeRoute,creativeHeader,"POST",{...upload,payload:{...upload.payload,data:"data:image/png;base64,AAAA"}})).status,400);
    const photo=await request(creativeRoute,creativeHeader,"POST",upload);assert.equal(photo.status,201);
    const photoRetry=await request(creativeRoute,creativeHeader,"POST",upload);assert.equal(photoRetry.status,200);
    assert.deepEqual(await photo.json(),await photoRetry.json());
    const second=await request(creativeRoute,creativeHeader,"POST",{...quote,payload:{...quote.payload,clientId:crypto.randomUUID(),title:"Autre trace",text:"Mon deuxième texte"}});
    assert.equal(second.status,201);
    const all=(await (await request("/viewer/events",visitorHeader)).json()).events;
    assert.equal(all.filter(row=>row.actor==="Benoît").length,3);
    assert.equal(all.at(-2).payload.data,drawing.data);
    assert.ok(all.some(row=>row.actor==="Cata R6"));


  } finally {sql.close();}
});

test("new EA identities are bound to their own signed workflows",async()=>{
 const a=claims("benoitlub/blacklace-echo","1250010833");
 const g2={...g,workflow_ref:"benoitlub/poulpe-fiction/.github/workflows/sub-rosa-gerard-ii.yml@refs/heads/main",event_name:"workflow_dispatch"};
 assert.equal(await check(await token(a)),"Aloisia");
 assert.equal(await check(await token(g2)),"Gérard II");
 assert.equal(await check(await token(g)),"Gérard");
 assert.equal(await check(await token({...a,workflow_ref:g2.workflow_ref})),null);
 assert.equal(await check(await token({...g2,repository_id:a.repository_id})),null);
});

test("scheduled identity limited to social routes and two agents",async()=>{
 const cs=await token({...c,event_name:"schedule"});
 assert.equal(await check(cs),null);
 let scheduled=false;
 assert.equal(await identity(cs,key,now,()=>{},true,()=>{scheduled=true;}),"Clochette");
 assert.equal(scheduled,true);
 assert.equal(await identity(await token({...g,event_name:"schedule"}),key,now,()=>{},true),null);
 const a=claims("benoitlub/blacklace-echo","1250010833");
 assert.equal(await identity(await token({...a,event_name:"schedule"}),key,now,()=>{},true),"Aloisia");
});

test("owner entry after 2037, isolated device, expiry and remote logout",async()=>{
 const {ownerCreativePolicy,viewerPolicy}=await import("./viewer-policy.mjs");
 const sql=new DatabaseSync(":memory:");
 try{
  for(const p of ["./schema.sql","../migrations/0010_owner_devices.sql"])sql.exec(readFileSync(new URL(p,import.meta.url),"utf8"));
  const db={prepare(q){const stmt=sql.prepare(q);const wrapped=args=>({first:async()=>stmt.get(...args),all:async()=>({results:stmt.all(...args)}),run:async()=>stmt.run(...args)});return {bind:(...args)=>wrapped(args),...wrapped([])};}};
  let t=Date.parse("2037-01-01T00:00:00Z");
  const key="K".repeat(43),root="Bearer "+key,digest=Buffer.from(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(key))).toString("hex");
  const policy={...ownerCreativePolicy,digest};
  assert.ok(await mayView(root,t,policy));
  assert.equal(await mayView(root,t,{...viewerPolicy,digest}),false);
  assert.equal(await mayView(root,t,{digest}),false);
  const gw=createGateway(async()=>null,()=>t,undefined,undefined,undefined,undefined,(h,time)=>mayView(h,time,policy));
  const site="https://test.invalid";
  const call=(path,method="GET",k="",cookie="",origin=site,device=true)=>gw.fetch(new Request(site+path,{method,headers:{Origin:origin,...(device?{"X-Sub-Rosa-Device":"1"}:{}),...(k?{Authorization:k}:{}),Cookie:cookie}}),{DB:db});
  const device="/owner/device",access="/owner/access",journal="/viewer/events";
  assert.equal((await call(journal,"GET",root)).status,200);
  assert.equal((await call(device,"POST","Bearer "+"x".repeat(43))).status,401);
  assert.equal((await call(device,"POST",root,"","https://other.invalid")).status,403);
  const add=async()=>{
   const r=await call(device,"POST",root);
   assert.equal(r.status,204);
   const ck=r.headers.get("set-cookie");
   assert.match(ck,/HttpOnly; Secure; SameSite=Strict/);
   assert.ok(!ck.includes(key));
   return ck.split(";")[0];
  };
  const cookie=await add();
  assert.equal((await call(access,"GET","",cookie)).status,204);
  assert.equal((await call(access,"GET","",cookie,site,false)).status,401);
  assert.equal((await call(journal,"GET","",cookie)).status,200);
  assert.equal((await call("/atelier/status","GET","",cookie)).status,401);
  assert.equal((await call(device,"POST","",cookie)).status,401);
  assert.equal((await call(device,"DELETE","",cookie)).status,204);
  assert.equal((await call(access,"GET","",cookie)).status,401);
  const second=await add(),third=await add();
  assert.equal((await call(device+"?revoke=all","POST",root)).status,204);
  for(const c of [second,third])assert.equal((await call(access,"GET","",c)).status,401);
  const last=await add();t+=366*86400000;
  assert.equal((await call(journal,"GET","",last)).status,401);
  assert.equal((await call(access,"GET",root)).status,204);
 }finally{sql.close();}
});


test("permanent personal read grant is separate, revocable and cannot publish",async()=>{
 const {ownerReadPolicy,viewerPolicy,ownerCreativePolicy}=await import("./viewer-policy.mjs");
 const {mayRead}=await import("./viewer.mjs");
 const time=Date.parse("2037-01-01T00:00:00Z");
 const key="R".repeat(43),header="Bearer "+key;
 const digest=Buffer.from(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(key))).toString("hex");
 const permanent={...ownerReadPolicy,digest};
 assert.equal(ownerReadPolicy.permanent,true);
 assert.notEqual(ownerReadPolicy.digest,viewerPolicy.digest);
 assert.notEqual(ownerReadPolicy.digest,ownerCreativePolicy.digest);
 assert.equal(await mayRead(header,time,[viewerPolicy,permanent]),true);
 assert.equal(await mayRead(header,time,[viewerPolicy,{...permanent,digest:""}]),false);
 assert.equal(await mayRead(null,time,[viewerPolicy,permanent]),false);
 assert.equal(await mayView(header,time,ownerCreativePolicy),false);
 const gateway=createGateway(async()=>null,()=>time,(h,n)=>mayRead(h,n,[viewerPolicy,permanent]));
 const env={DB:{prepare(q){assert.match(q,/SELECT actor,kind,payload FROM club_events/);return {all:async()=>({results:[]})};}}};
 const call=(path,method="GET")=>gateway.fetch(new Request("https://test.invalid"+path,{method,headers:{Authorization:header}}),env);
 assert.equal((await call("/viewer/events")).status,200);
 assert.equal((await call("/viewer/events","POST")).status,405);
 assert.equal((await call("/owner/creations","POST")).status,401);
 assert.equal((await call("/owner/access")).status,401);
 assert.equal((await call("/events","POST")).status,401);
 assert.equal((await call("/atelier/status")).status,401);
});
