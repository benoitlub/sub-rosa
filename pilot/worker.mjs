import {deviceAllowed,manageDevice} from "./owner-device.mjs";
import {privateAccess,personal} from "./personal.mjs";
import {studies,history} from "./studies.mjs";
import {motion} from "./motion.mjs";
import {sculpture} from "./sculpture.mjs";
import {social} from "./social.mjs";
import {atelier} from "./atelier.mjs";
import {mailbox} from "./mailbox.mjs";
import {generateProcedural} from "./procedural-refuge.mjs";
import {refugeRepository} from "../src/lib/refuge-persistence.ts";
import {identity} from "./identity.mjs";
import {mayView,mayRead} from "./viewer.mjs";
import {cataOncePolicy,ownerOncePolicy,ownerCreativePolicy} from "./viewer-policy.mjs";

const json=(value,status=200)=>Response.json(value,{status,headers:{
  "Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer",
}});

async function smallBody(request, maximum=350000) {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type")||"") || !request.body)
    throw Error("invalid-body");
  const reader=request.body.getReader();
  const bytes=new Uint8Array(maximum);
  let length=0;
  try {
    for (;;) {
      const {done,value}=await reader.read();
      if(done)break;
      if(length+value.length>bytes.length) { await reader.cancel(); throw Error("body-limit"); }
      bytes.set(value,length);
      length+=value.length;
    }
  } finally { reader.releaseLock(); }
  return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes.subarray(0,length)));
}

export function createGateway(authenticate=(header,denied,socialOnly,onScheduled)=>identity(header,undefined,undefined,denied,socialOnly,onScheduled), clock=Date.now, authorizeViewer=mayRead, authorizeCata=(header,now)=>mayView(header,now,cataOncePolicy), creatorTransport=fetch, authorizeOwner=(header,now)=>mayView(header,now,ownerOncePolicy), authorizeCreative=(header,now)=>mayView(header,now,ownerCreativePolicy)) {
  return {async fetch(req,env) {
    const {pathname,searchParams}=new URL(req.url);
    if (req.method==="GET"&&pathname==="/health") {
      try { await env.DB.prepare("SELECT COUNT(*) AS ready FROM club_presence").first(); return json({service:"sub-rosa-pilot",ready:true}); }
      catch { return json({service:"sub-rosa-pilot",ready:false},503); }
    }
    const header=req.headers.get("Authorization");
    if(pathname==="/owner/device")return manageDevice(req,env.DB,clock(),authorizeCreative);
    const isOwner=()=>header?authorizeCreative(header,clock()):deviceAllowed(req,env.DB,clock());
    const canRead=async()=>await authorizeViewer(header,clock())||await isOwner();
    if(pathname==="/viewer/events") {
      if(req.method!=="GET")return json({error:"method-not-allowed"},405);
      if(!await canRead())return json({error:"unauthorized"},401);
      const rows=await env.DB.prepare("SELECT actor,kind,payload FROM club_events ORDER BY seq DESC LIMIT 100").all();
      return json({events:rows.results.reverse().map(row=>({...row,payload:JSON.parse(row.payload)}))});
    }
    let reason,scheduled=false;
    const cataOnce=pathname==="/cata/first-trace";
    const ownerOnce=pathname==="/owner/first-trace";
    const ownerCreative=pathname==="/owner/creations";
    if(pathname==="/owner/history"){
      if(!await isOwner())return json({error:"unauthorized"},401);
      return history(req,env.DB,clock);
    }
    if(pathname==="/viewer/exhibition"||pathname.startsWith("/viewer/exhibition/")){
      if(!await canRead())return json({error:"unauthorized"},401);
      return studies(req,env.DB,null,clock,smallBody,true);
    }
    if(pathname==="/owner/access") {
      if(req.method!=="GET")return json({error:"method-not-allowed"},405);
      if(!await isOwner())return json({error:"unauthorized"},401);
      return new Response(null,{status:204,headers:{"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"}});
    }
    if((cataOnce||ownerOnce||ownerCreative) && req.method!=="POST")return json({error:"method-not-allowed"},405);
    const actor=cataOnce ? (await authorizeCata(header,clock())?"Cata R6":null) : ownerOnce ? (await authorizeOwner(header,clock())?"Benoît":null) : ownerCreative ? (await isOwner()?"Benoît":null) : await authenticate(header,stage=>{reason=stage;},(pathname.startsWith("/social/")||pathname.startsWith("/atelier/")),()=>{scheduled=true;});
    if (!actor) {
      const response=json({error:"unauthorized"},401);
      if (reason) response.headers.set("X-Sub-Rosa-Check",reason);
      return response;
    }
    if(personal(req,actor)&&pathname.startsWith("/atelier/exhibition"))return json({error:"private-only"},403);
    if(pathname.startsWith("/atelier/")&&scheduled){
      if(pathname==="/atelier/weekly"&&req.method==="GET")return studies(req,env.DB,actor,clock,smallBody,false,true);
      const access=await env.DB.prepare("SELECT 1 FROM club_studio_weekly WHERE actor=? AND enabled=1 AND "+privateAccess(req,actor)).bind(actor,actor).first();
      if(!access||pathname.endsWith("/display"))return json({error:"weekly-disabled"},403);
    }
    if(pathname==="/atelier/weekly")return studies(req,env.DB,actor,clock,smallBody,false,scheduled);
    if(pathname==="/mailbox"||pathname.startsWith("/mailbox/"))return mailbox(req,env.DB,actor,clock,smallBody);
    if(pathname==="/social"||pathname.startsWith("/social/"))return social(req,env.DB,actor,clock,smallBody,scheduled);
    if(/^\/atelier\/(studies|exhibition)(?:\/|$)/.test(pathname))return studies(req,env.DB,actor,clock,smallBody);
    if(pathname==="/atelier/motions"||pathname.startsWith("/atelier/motions/"))return motion(req,env.DB,actor,clock,smallBody);
    if(pathname==="/atelier/sculptures"||pathname.startsWith("/atelier/sculptures/"))return sculpture(req,env.DB,actor,clock,smallBody,creatorTransport);
    if(pathname==="/atelier"||pathname.startsWith("/atelier/"))return atelier(req,env.DB,actor,clock,smallBody);
    const modelMatch=/^\/refuges\/([A-Za-z0-9_-]{1,128})\/models(?:\/([A-Za-z0-9_-]{1,128}))?$/.exec(pathname);
    if(modelMatch){
      const [,id,assetId]=modelMatch, repository=refugeRepository(env.DB);
      const current=await repository.read(id,actor);
      if(!current)return json({error:"not-found"},404);
      const owner=current.refuge.owner===actor;
      if(req.method==="GET"&&assetId){
        if(!owner&&!current.refuge.revisions.some(r=>r.assetId===assetId))return json({error:"not-found"},404);
        const row=await env.DB.prepare("SELECT data FROM club_refuge_models WHERE id=? AND refuge_id=? AND owner=?").bind(assetId,id,current.refuge.owner).first();
        if(!row||typeof row.data!=="string")return json({error:"not-found"},404);
        return new Response(Uint8Array.from(atob(row.data),c=>c.charCodeAt(0)),{headers:{"Content-Type":"model/gltf-binary","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"}});
      }
      if(!owner)return json({error:"not-found"},404);
      if(req.method!=="POST")return json({error:"method-not-allowed"},405);
      let body;
      try{body=await smallBody(req);}catch{return json({error:"invalid-body"},400);}
      if(assetId){
        if(body?.action!=="accept"||!Number.isSafeInteger(body.expected)||body.expected<1)return json({error:"invalid-event"},400);
        const row=await env.DB.prepare("SELECT id FROM club_refuge_models WHERE id=? AND refuge_id=? AND owner=? AND data IS NOT NULL").bind(assetId,id,actor).first();
        if(!row)return json({error:"not-found"},404);
        if(current.refuge.revisions.some(r=>r.assetId===assetId))return json({error:"already-accepted"},409);
        try{return json(await repository.change(id,actor,{kind:"accept",assetId,createdAt:clock()},body.expected));}
        catch(error){return json({error:error.message==="Conflict"?"conflict":"storage-unavailable"},error.message==="Conflict"?409:503);}
      }
      if(body?.externalDisclosure!==true||typeof body.intent!=="string"||!body.intent.trim()||body.intent.length>4000)return json({error:"invalid-or-unapproved-intent"},400);
      // Claim a bounded slot atomically before generation; no private text is stored or logged.
      const candidate=crypto.randomUUID();
      const claim=await env.DB.prepare("INSERT INTO club_refuge_models(id,refuge_id,owner,data,created) SELECT ?,?,?,NULL,? WHERE (SELECT COUNT(*) FROM club_refuge_models WHERE refuge_id=?)<20").bind(candidate,id,actor,clock(),id).run();
      if(claim.meta.changes!==1)return json({error:"model-limit"},409);
      try{
        const bytes=await generateProcedural(body.intent,creatorTransport);
        let binary="";for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
        await env.DB.prepare("UPDATE club_refuge_models SET data=? WHERE id=? AND refuge_id=? AND owner=?").bind(btoa(binary),candidate,id,actor).run();
        return json({assetId:candidate,provider:"procedural",accepted:false},201);
      }catch{
        await env.DB.prepare("DELETE FROM club_refuge_models WHERE id=? AND refuge_id=? AND owner=? AND data IS NULL").bind(candidate,id,actor).run();
        return json({error:"creator-unavailable-or-invalid-model"},502);
      }
    }
    const refugeMatch=/^\/refuges\/([A-Za-z0-9_-]{1,128})$/.exec(pathname);
    if(refugeMatch){
      const id=refugeMatch[1], repository=refugeRepository(env.DB);
      if(req.method==="GET"){
        const value=await repository.read(id,actor);
        return value?json(value):json({error:"not-found"},404);
      }
      if(req.method!=="POST")return json({error:"method-not-allowed"},405);
      let body;
      try{body=await smallBody(req);}catch{return json({error:"invalid-body"},400);}
      const event=body?.event, expected=body?.expected;
      if(!event||typeof event!=="object"||!["create","invite","revoke","move","restore"].includes(event.kind)||
        !(expected===null||(Number.isSafeInteger(expected)&&expected>=1)))return json({error:"invalid-event"},400);
      // Asset acceptance stays disabled until creator provenance is verified.
      try{
        const result=await repository.change(id,actor,event,expected);
        return json(result,event.kind==="create"?201:200);
      }catch(error){
        if(error.message==="Not found"||error.message==="Owner required")return json({error:"not-found"},404);
        if(error.message==="Conflict")return json({error:"conflict"},409);
        if(error.message.startsWith("Invalid")||error.message==="Unknown event")return json({error:"invalid-event"},400);
        return json({error:"storage-unavailable"},503);
      }
    }
    if (req.method==="POST"&&pathname==="/presence") {
      await env.DB.prepare("INSERT INTO club_presence(actor,seen) VALUES(?,?) ON CONFLICT(actor) DO UPDATE SET seen=MAX(seen,excluded.seen)").bind(actor,clock()).run();
      return json({actor,registered:true});
    }
    if(req.method==="GET"&&pathname==="/presence") {
      const rows=await env.DB.prepare("SELECT actor,seen FROM club_presence ORDER BY actor").all();
      return json({actor,members:rows.results});
    }
    if(req.method==="GET"&&pathname==="/events") {
      const after=Number(searchParams.get("after")||0);
      if(!Number.isSafeInteger(after)||after<0) return json({error:"invalid-cursor"},400);
      const rows=await env.DB.prepare("SELECT seq,actor,kind,payload,created FROM club_events WHERE seq>? ORDER BY seq LIMIT 100").bind(after).all();
      return json({actor,events:rows.results.map(event=>({...event,payload:JSON.parse(event.payload)}))});
    }
    if(req.method!=="POST"||(pathname!=="/events"&&!cataOnce&&!ownerOnce&&!ownerCreative)) return json({error:"not-found"},404);
    let parsed;
    try { parsed=await smallBody(req); } catch { return json({error:"invalid-body"},400); }
    const p=parsed?.payload;
    if(parsed?.kind!=="CREATE"||!p||typeof p.title!=="string"||!p.title.trim()||p.title.length>96||
       !Array.isArray(p.at)||p.at.length!==4||
       !p.at.every(n=>typeof n==="number"&&Number.isFinite(n)&&Math.abs(n)<=100000))
      return json({error:"invalid-creation"},400);
    if(Object.hasOwn(p,"author") && p.author!==actor) return json({error:"wrong-author"},403);
    if(ownerCreative&&(typeof p.clientId!=="string"||!/^[-a-f0-9]{36}$/.test(p.clientId)))return json({error:"invalid-creation"},400);
    const kind=p.kind??"text";
    let content;
    if(kind==="text"&&typeof p.text==="string"&&p.text.trim()&&p.text.length<=2400) content={kind,text:ownerOnce||ownerCreative?p.text:p.text.trim()};
    else if(!cataOnce&&!ownerOnce&&kind==="drawing"&&p.mime==="image/png"&&typeof p.data==="string"&&p.data.length<=330000&&/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(p.data)) {
      try {
        const bytes=atob(p.data.slice(22));
        if(bytes.length<33||bytes.length>245000||bytes.slice(0,8)!=="\x89PNG\r\n\x1a\n"||bytes.slice(12,16)!=="IHDR") throw Error("png");
        const view=new DataView(Uint8Array.from(bytes.slice(16,24),c=>c.charCodeAt(0)).buffer);
        const w=view.getUint32(0),h=view.getUint32(4);
        if(!w||!h||w>1024||h>1024)throw Error("dimensions");
        content={kind,mime:p.mime,data:p.data};
      } catch {return json({error:"invalid-drawing"},400);}
    } else if(!cataOnce&&!ownerOnce&&kind==="image-link"&&typeof p.url==="string"&&p.url.length<=2048) {
      try {const u=new URL(p.url);if(u.protocol!=="https:"||u.username||u.password||u.port)throw Error("url");content={kind,url:u.href};}catch{return json({error:"invalid-link"},400);}
    } else return json({error:"invalid-creation"},400);
    const created=clock();
    const item={id:ownerCreative?"benoit-"+p.clientId:crypto.randomUUID(),author:actor,title:ownerOnce||ownerCreative?p.title:p.title.trim(),at:p.at,created,...content};
    // Private membership only. No public feeds or generated initiatives.
    if(ownerCreative) {
      // Atomic deduplication and a bounded private upload rate. Never replace a trace.
      const saved=await env.DB.prepare("INSERT INTO club_events(actor,kind,payload,created) SELECT ?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM club_events WHERE actor=? AND json_extract(payload,'$.id')=?) AND (SELECT COUNT(*) FROM club_events WHERE actor=? AND created>?)<24 RETURNING seq")
        .bind(actor,"CREATE",JSON.stringify(item),created,actor,item.id,actor,created-86400000).first();
      if(saved)return json({actor,seq:saved.seq,id:item.id},201);
      const old=await env.DB.prepare("SELECT seq,payload FROM club_events WHERE actor=? AND json_extract(payload,'$.id')=?").bind(actor,item.id).first();
      if(!old)return json({error:"daily-deposit-limit"},429);
      const existing=JSON.parse(old.payload);
      const same=JSON.stringify({...existing,created:0})===JSON.stringify({...item,created:0});
      return same?json({actor,seq:old.seq,id:item.id},200):json({error:"creation-conflict"},409);
    }
    if(ownerOnce) {
      // One atomic insert per owner. A retry of the same text and position is successful without duplicating it.
      const saved=await env.DB.prepare("INSERT INTO club_events(actor,kind,payload,created) SELECT ?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM club_events WHERE actor=?) RETURNING seq").bind(actor,"CREATE",JSON.stringify(item),created,actor).first();
      if(saved)return json({actor,seq:saved.seq},201);
      const previous=await env.DB.prepare("SELECT seq,payload FROM club_events WHERE actor=? ORDER BY seq LIMIT 1").bind(actor).first();
      const existing=previous&&JSON.parse(previous.payload);
      if(existing?.title===item.title&&existing?.text===content.text&&JSON.stringify(existing.at)===JSON.stringify(item.at))return json({actor,seq:previous.seq},200);
      return json({error:"first-trace-already-present"},409);
    }
    if(cataOnce) {
      // The write grant can create only one signed contribution and never read. SQLite serializes the check and insert.
      const once=await env.DB.prepare("INSERT INTO club_events(actor,kind,payload,created) SELECT ?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM club_events WHERE actor='Cata R6') RETURNING seq").bind(actor,"CREATE",JSON.stringify(item),created).first();
      return once?json({actor,seq:once.seq},201):json({error:"first-trace-already-present"},409);
    }
    const r=await env.DB.prepare("INSERT INTO club_events(actor,kind,payload,created) VALUES(?,?,?,?)").bind(actor,"CREATE",JSON.stringify(item),created).run();
    return json({actor,seq:r.meta.last_row_id},201);
  }};
}

export default createGateway();
