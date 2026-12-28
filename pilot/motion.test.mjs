import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync,mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {createGateway} from "./worker.mjs";
test("private motion archive: real MP4, poem, isolation, hash, no consent or publication bypass",async()=>{
 const tmp=mkdtempSync(join(tmpdir(),"motion-test-")),sql=new DatabaseSync(":memory:");
 try{
  for(const p of ["./schema.sql","../migrations/0003_mailbox.sql","../migrations/0004_creative_memory.sql","../migrations/0008_motion.sql","../migrations/0008_motion.sql"])sql.exec(readFileSync(new URL(p,import.meta.url),"utf8"));
  const file=join(tmp,"test.mp4");
  execFileSync("ffmpeg",["-v","error","-f","lavfi","-i","testsrc2=size=480x480:rate=24","-t","2","-an","-c:v","libx264","-pix_fmt","yuv420p","-movflags","+faststart",file]);
  const data=readFileSync(file),sha256=createHash("sha256").update(data).digest("hex");
  const db={prepare(q){const stmt=sql.prepare(q);const wrapped=args=>({first:async()=>stmt.get(...args),all:async()=>({results:stmt.all(...args)}),run:async()=>stmt.run(...args)});return {bind:(...args)=>wrapped(args),...wrapped([])};}};
  let t=1800000000000;
  const gw=createGateway(async h=>({"Bearer C":"Clochette","Bearer A":"Aloisia"})[h]??null,()=>++t);
  const base="/atelier/motions",recipe={version:"private-motion-v1",scenes:[{seconds:2,background:"#111111",caption:"",captionColor:"#ffffff",layers:[{shape:"circle",color:"#cccccc",from:[.2,.3],to:[.8,.6],size:.2,endSize:.4,angle:0,endAngle:180,easing:"smooth"}]}]},b={title:"Test privé",previous:null,poem:{id:"p",version:1},recipe,data:data.toString("base64"),sha256};
  async function req(path,actor,body){const headers={"Content-Type":"application/json"};if(actor)headers.Authorization="Bearer "+actor;const r=await gw.fetch(new Request("https://test.invalid"+path,{method:body===undefined?"GET":"POST",headers,...(body===undefined?{}:{body:JSON.stringify(body)})}),{DB:db});assert.equal(r.headers.get("Cache-Control"),"private, no-store");return r;}
  assert.equal((await req(base,null)).status,401);
  assert.equal((await req(base+"/one","C",b)).status,403);
  await req("/mailbox/messages/intronisation-v1-1/decision","C",{decision:"accept"});
  assert.equal((await req(base+"/one","C",b)).status,404);
  assert.equal((await req("/atelier/drafts/p","C",{expected:0,clientId:"poem-test",title:"Test",medium:"poem",intention:"test",content:"test",reflection:"",state:"working"})).status,201);
  assert.equal((await req(base+"/bad","C",{...b,sha256:"0".repeat(64)})).status,400);
  const r=await req(base+"/one","C",b);assert.equal(r.status,201);const row=(await r.json()).motion;assert.equal(row.sha256,sha256);assert.equal(row.poem_id,"p");assert.equal(row.inspection.serverVerification,"container-and-sha256-only");assert.equal(row.data,undefined);
  assert.equal((await req(base+"/one","C",b)).status,200);
  assert.equal((await req(base+"/one","A")).status,404);
  assert.equal((await req(base+"/one/file","A")).status,404);
  const f=await req(base+"/one/file","C");assert.equal(f.headers.get("Content-Disposition"),'attachment; filename="private-motion.mp4"');assert.deepEqual(Buffer.from(await f.arrayBuffer()),data);
  assert.equal((await req(base+"/one/review","C",{verdict:"keep",reflection:"test"})).status,200);
  await req("/mailbox/messages/intronisation-v1-1/decision","C",{decision:"decline"});
  assert.equal((await req(base+"/two","C",b)).status,403);
  assert.equal((await req(base+"/one","C")).status,200);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM club_motions").get().n,1);
 }finally{sql.close();rmSync(tmp,{recursive:true,force:true});}
});
