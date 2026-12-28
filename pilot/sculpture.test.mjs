import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {createGateway} from "./worker.mjs";
const recipe={parts:[{shape:"torus",position:[0,1,0],scale:[1,1,1],rotation:[30,0,45],color:"#c18afa"}]};
function fixture(){
 const gltf={asset:{version:"2.0",generator:"Metaverse Creator (sculpture-v1)"},nodes:[{name:"torus 1",translation:[0,1,0],scale:[1,1,1],mesh:0}],meshes:[{primitives:[{attributes:{POSITION:0},material:0,mode:4}]}],materials:[{}],buffers:[{byteLength:36}],bufferViews:[{buffer:0,byteOffset:0,byteLength:36}],accessors:[{count:3,bufferView:0}]};
 const j=Buffer.from(JSON.stringify(gltf)),n=Math.ceil(j.length/4)*4, b=Buffer.alloc(28+n+36);
 b.writeUInt32LE(0x46546c67,0);b.writeUInt32LE(2,4);b.writeUInt32LE(b.length,8);b.writeUInt32LE(n,12);b.writeUInt32LE(0x4e4f534a,16);b.fill(32,20,20+n);j.copy(b,20);b.writeUInt32LE(36,20+n);b.writeUInt32LE(0x004e4942,24+n);return b;
}
test("private sculpture consent, actual asset validation, ownership, revision review",async()=>{
 const sql=new DatabaseSync(":memory:");for(const p of ["./schema.sql","../migrations/0003_mailbox.sql","../migrations/0007_sculpture.sql","../migrations/0007_sculpture.sql"])sql.exec(readFileSync(new URL(p,import.meta.url),"utf8"));
 const db={prepare(q){const stmt=sql.prepare(q);const wrapped=args=>({first:async()=>stmt.get(...args),all:async()=>({results:stmt.all(...args)}),run:async()=>stmt.run(...args)});return {bind:(...args)=>wrapped(args),...wrapped([])};}};
 let t=1800000000000,calls=0,broken=false;
 const transport=async req=>{calls++;assert.equal(new URL(req.url).pathname,"/procedural/sculpture");assert.equal(req.headers.has("authorization"),false);assert.deepEqual(await req.json(),recipe);return new Response(broken?new Uint8Array([0]):fixture(),{headers:{"content-type":"model/gltf-binary","x-metaverse-provider":"sculpture-v1"}});};
 const gw=createGateway(async h=>({"Bearer C":"Clochette","Bearer A":"Aloisia"})[h]??null,()=>++t,undefined,undefined,transport);
 const base="/atelier/sculptures",b={title:"Brouillon de test privé",previous:null,recipe,externalDisclosure:true};
 async function req(path,actor,body){const headers={"Content-Type":"application/json"};if(actor)headers.Authorization="Bearer "+actor;const r=await gw.fetch(new Request("https://test.invalid"+path,{method:body===undefined?"GET":"POST",headers,...(body===undefined?{}:{body:JSON.stringify(body)})}),{DB:db});assert.equal(r.headers.get("Cache-Control"),"private, no-store");return r;}
 try{
  assert.equal((await req(base,null)).status,401);
  assert.equal((await req(base+"/one","C",b)).status,403);assert.equal(calls,0);
  await req("/mailbox/messages/intronisation-v1-1/decision","C",{decision:"accept"});
  assert.equal((await req(base+"/one","C",{...b,externalDisclosure:false})).status,400);assert.equal(calls,0);
  const a=await req(base+"/one","C",b);assert.equal(a.status,201);const m=(await a.json()).sculpture;assert.equal(m.inspection.parts,1);assert.equal(m.inspection.triangles,1);assert.equal(m.sha256.length,64);assert.equal(calls,1);
  assert.equal((await req(base+"/one","C",b)).status,200);assert.equal(calls,1);
  assert.equal((await req(base+"/one","A")).status,404);assert.equal((await req(base+"/one/file","A")).status,404);
  assert.deepEqual(Buffer.from(await (await req(base+"/one/file","C")).arrayBuffer()),fixture());
  assert.equal((await req(base+"/one/review","C",{verdict:"keep",reflection:"Une réflexion de test"})).status,200);
  assert.equal((await req(base+"/two","C",{...b,previous:"one"})).status,201);
  broken=true;assert.equal((await req(base+"/bad","C",b)).status,502);
  assert.equal((await req(base+"/bad","C")).status,404);
  await req("/mailbox/messages/intronisation-v1-1/decision","C",{decision:"decline"});
  assert.equal((await req(base+"/three","C",b)).status,403);
  assert.equal((await req(base+"/one","C")).status,200);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM club_events").get().n,0);
 }finally{sql.close();}
});
