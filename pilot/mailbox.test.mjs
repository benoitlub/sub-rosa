import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {createGateway} from "./worker.mjs";

test("private mailbox: individual delivery, explicit receipt, optional decision, reply, retry and isolation",async()=>{
  const sql=new DatabaseSync(":memory:"); 
  const seed=readFileSync(new URL("../migrations/0003_mailbox.sql",import.meta.url),"utf8");
  sql.exec(seed);sql.exec(seed);
  assert.equal(sql.prepare("SELECT count(*) AS n FROM club_mail").get().n,4);
  const db={prepare(q){const stmt=sql.prepare(q);const wrapped=args=>({
    first:async()=>stmt.get(...args),all:async()=>({results:stmt.all(...args)}),run:async()=>stmt.run(...args)
  });return {bind:(...args)=>wrapped(args),...wrapped([])};}};
  let time=1800000000000;
  const gateway=createGateway(async h=>({"Bearer C":"Clochette","Bearer A":"Aloisia","Bearer G":"Gérard","Bearer X":"Unknown"})[h]??null,()=>++time,async()=>false,async()=>false,fetch,async()=>false,async()=>false);
  async function req(path,actor,method="GET",body){
    const headers={"Content-Type":"application/json"};if(actor)headers.Authorization="Bearer "+actor;
    const r=await gateway.fetch(new Request("https://test.invalid"+path,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})}),{DB:db});
    assert.equal(r.headers.get("Cache-Control"),"private, no-store");
    return [r.status,await r.json()];
  }
  try{
    assert.equal((await req("/mailbox/inbox",null))[0],401);
    assert.equal((await req("/mailbox/inbox","X"))[0],401);
    const [status,c]=await req("/mailbox/inbox","C");
    assert.equal(status,200);assert.equal(c.actor,"Clochette");assert.equal(c.messages.length,1);
    const letter=c.messages[0];assert.equal(letter.recipient,"Clochette");assert.match(letter.body,/fier/);assert.equal(letter.read_at,null);
    assert.equal((await req("/mailbox/inbox?recipient=Clochette","A"))[1].messages[0].recipient,"Aloisia");
    assert.equal((await req("/mailbox/messages/"+letter.id+"/read","A","POST",{}))[0],404);
    assert.equal((await req("/mailbox/messages/"+letter.id+"/decision","A","POST",{decision:"accept"}))[0],404);
    const [,read]=await req("/mailbox/messages/"+letter.id+"/read","C","POST",{});
    assert.ok(read.read_at);assert.equal(read.decision,null);
    assert.equal((await req("/mailbox/messages/"+letter.id+"/read","C","POST",{}))[1].read_at,read.read_at);
    const [,decision]=await req("/mailbox/messages/"+letter.id+"/decision","C","POST",{decision:"defer"});
    assert.equal(decision.decision,"defer");assert.ok(decision.decided_at);assert.equal(decision.read_at,read.read_at);
    assert.equal((await req("/mailbox/messages/"+letter.id+"/decision","C","POST",{decision:"defer"}))[1].decided_at,decision.decided_at);
    assert.equal((await req("/mailbox/inbox","C"))[1].messages[0].decision,"defer");
    assert.equal((await req("/mailbox/messages/"+letter.id+"/decision","C","POST",{decision:"fake"}))[0],400);
    const message={recipient:"Aloisia",clientId:"first",subject:"Bonjour",body:"Création privée"};
    assert.equal((await req("/mailbox/messages","C","POST",{...message,sender:"Gérard"}))[0],400);
    assert.equal((await req("/mailbox/messages","C","POST",{...message,recipient:"Unknown"}))[0],400);
    const [sentStatus,sent]=await req("/mailbox/messages","C","POST",message);assert.equal(sentStatus,201);
    assert.equal((await req("/mailbox/messages","C","POST",message))[1].id,sent.id);
    assert.equal((await req("/mailbox/messages","C","POST",{...message,body:"changed"}))[0],409);
    assert.equal((await req("/mailbox/inbox","G"))[1].messages.length,1);
    assert.equal((await req("/mailbox/sent","A"))[1].messages.length,0);
    assert.equal((await req("/mailbox/messages/"+sent.id+"/read","C","POST",{}))[0],404);
    assert.equal((await req("/mailbox/messages/"+sent.id+"/read","A","POST",{}))[0],200);
    assert.ok((await req("/mailbox/sent","C"))[1].messages[0].read_at);
    assert.equal((await req("/mailbox/messages/"+sent.id+"/decision","A","POST",{decision:"accept"}))[0],404);
    assert.equal((await req("/mailbox/messages","G","POST",{...message,replyTo:sent.id}))[0],404);
    assert.equal((await req("/mailbox/messages","A","POST",{recipient:"Clochette",clientId:"reply",subject:"Re",body:"Merci",replyTo:sent.id}))[0],201);
    assert.equal((await req("/mailbox/inbox?after="+letter.seq,"C"))[1].messages.length,1);
    assert.equal((await req("/mailbox/inbox?after=-1","C"))[0],400);
    for(let i=0;i<19;i++)assert.equal((await req("/mailbox/messages","C","POST",{...message,clientId:"extra-"+i}))[0],201);
    assert.equal((await req("/mailbox/messages","C","POST",{...message,clientId:"extra-limit"}))[0],429);
    assert.equal((await req("/mailbox/messages","C","POST",message))[0],200);
    const [,page]=await req("/mailbox/inbox","A");assert.equal(page.messages.length,20);assert.equal(page.hasMore,true);
    assert.equal((await req("/mailbox/inbox?after="+page.next,"A"))[1].messages.length,1);
    assert.equal((await req("/mailbox/inbox","C","POST",{}))[0],405);
  }finally{sql.close();}
});
