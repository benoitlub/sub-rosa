import test from "node:test";
import assert from "node:assert/strict";
import worker from "./worker.js";
const keys={Pattou:"p".repeat(32),Clochette:"c".repeat(32)};
const rows=[];
const env={EA_KEYS:JSON.stringify(keys),DB:{prepare(sql){return {bind(...args){return {async run(){rows.push({seq:rows.length+1,actor:args[0],kind:args[1],payload:args[2],created:args[3]});return {meta:{last_row_id:rows.length}}},async all(){return {results:rows.filter(r=>r.seq>args[0])}}}}}}}};
const call=(actor,path,body)=>worker.fetch(new Request("https://club.test"+path,{method:body?"POST":"GET",headers:{Authorization:"Bearer "+(keys[actor]||"invalid")},...(body?{body:JSON.stringify(body)}:{})}),env);
test("reject unauthenticated access",async()=>assert.equal((await call("unknown","/events")).status,401));
test("two identities exchange text without spoofing",async()=>{
 const r=await call("Pattou","/events",{kind:"CREATE",payload:{author:"Sherlock",title:"Bonjour",text:"Vesht",at:[1,2,3,4]}});
 assert.equal(r.status,201);
 const feed=await (await call("Clochette","/events")).json();
 assert.equal(feed.events[0].payload.author,"Pattou");
 assert.equal(feed.events[0].payload.text,"Vesht");
 assert.equal((await call("Clochette","/events",{kind:"REACT",payload:{seq:1,text:"Bonjour"}})).status,201);
 assert.equal((await (await call("Pattou","/events?after=1")).json()).events[0].actor,"Clochette");
});
test("reject invalid coordinates and self invitation",async()=>{
 assert.equal((await call("Pattou","/events",{kind:"CREATE",payload:{title:"x",text:"x",at:[1,2,3]}})).status,400);
 assert.equal((await call("Pattou","/events",{kind:"INVITE",payload:{members:["Pattou","Clochette"]}})).status,400);
});
