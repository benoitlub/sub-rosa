import {identity} from "./identity.mjs";
import {mayView} from "./viewer.mjs";
import {cataOncePolicy} from "./viewer-policy.mjs";

const json=(value,status=200)=>Response.json(value,{status,headers:{
  "Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer",
}});

async function smallBody(request) {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type")||"") || !request.body)
    throw Error("invalid-body");
  const reader=request.body.getReader();
  const bytes=new Uint8Array(10000);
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

export function createGateway(authenticate=(header,denied)=>identity(header,undefined,undefined,denied), clock=Date.now, authorizeViewer=mayView, authorizeCata=(header,now)=>mayView(header,now,cataOncePolicy)) {
  return {async fetch(req,env) {
    const {pathname,searchParams}=new URL(req.url);
    if (req.method==="GET"&&pathname==="/health") {
      try { await env.DB.prepare("SELECT COUNT(*) AS ready FROM club_presence").first(); return json({service:"sub-rosa-pilot",ready:true}); }
      catch { return json({service:"sub-rosa-pilot",ready:false},503); }
    }
    if(pathname==="/viewer/events") {
      if(req.method!=="GET")return json({error:"method-not-allowed"},405);
      if(!await authorizeViewer(req.headers.get("Authorization"),clock()))return json({error:"unauthorized"},401);
      const rows=await env.DB.prepare("SELECT actor,kind,payload FROM club_events ORDER BY seq DESC LIMIT 100").all();
      return json({events:rows.results.reverse().map(row=>({...row,payload:JSON.parse(row.payload)}))});
    }
    let reason;
    const cataOnce=pathname==="/cata/first-trace";
    const header=req.headers.get("Authorization");
    if(cataOnce && req.method!=="POST")return json({error:"method-not-allowed"},405);
    const actor=cataOnce ? (await authorizeCata(header,clock())?"Cata R6":null) : await authenticate(header,stage=>{reason=stage;});
    if (!actor) {
      const response=json({error:"unauthorized"},401);
      if (reason) response.headers.set("X-Sub-Rosa-Check",reason);
      return response;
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
    if(req.method!=="POST"||(pathname!=="/events"&&!cataOnce)) return json({error:"not-found"},404);
    let parsed;
    try { parsed=await smallBody(req); } catch { return json({error:"invalid-body"},400); }
    const p=parsed?.payload;
    if(parsed?.kind!=="CREATE"||!p||typeof p.title!=="string"||!p.title.trim()||p.title.length>96||
       typeof p.text!=="string"||!p.text.trim()||p.text.length>2400||!Array.isArray(p.at)||p.at.length!==4||
       !p.at.every(n=>typeof n==="number"&&Number.isFinite(n)&&Math.abs(n)<=100000))
      return json({error:"invalid-creation"},400);
    if(Object.hasOwn(p,"author") && p.author!==actor) return json({error:"wrong-author"},403);
    const created=clock();
    const item={id:crypto.randomUUID(),author:actor,kind:"text",title:p.title.trim(),text:p.text.trim(),at:p.at,created};
    // Private membership only. There are no public feeds, media uploads, or generated initiatives here.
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
