import {privateAccess,clubAccess} from "./personal.mjs";
import {mailboxMembers} from "./identity.mjs";
import {validScore,painting,audio} from "./instruments.mjs";
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"};
const json=(v,status=200)=>Response.json(v,{status,headers});
const error=(error,status)=>json({error},status);
const meta="owner,id,title,medium,score,created,previous,shared";
const summary=x=>({...x,score:JSON.parse(x.score)});
const idOK=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,96}$/.test(x);
export async function history(req,db,clock){
 if(req.method!=="GET")return error("method",405);
 try{
  const origin=await db.prepare("SELECT started,baseline FROM club_creative_origin WHERE id=1").first();
  const rows=(await db.prepare("SELECT day,activity,medium,n FROM club_creative_counts ORDER BY day,activity,medium").all()).results;
  return json({schema:1,timezone:"UTC",started:origin.started,exported:clock(),baseline:JSON.parse(origin.baseline),days:rows});
 }catch{return error("history-unavailable",503);}
}
export async function studies(req,db,actor,clock,body,viewer=false,scheduled=false){
 const accepted=privateAccess(req,actor);
 const path=new URL(req.url).pathname;
 if(!viewer&&!mailboxMembers.includes(actor))return error("unauthorized",401);
 try{
  const gallery=path.startsWith('/viewer/exhibition')||path.startsWith('/atelier/exhibition');
  if(viewer&&!gallery)return error("unauthorized",401);
  if(gallery){
   if(req.method!=="GET")return error("method",405);
   if(path.endsWith('/exhibition')){
    const rows=(await db.prepare("SELECT owner,id,title,medium,score,shared FROM club_studies WHERE shared IS NOT NULL ORDER BY shared DESC LIMIT 100").all()).results;
    return json({items:rows.map(summary)});
   }
   const m=/^\/(?:viewer|atelier)\/exhibition\/([A-Za-z0-9_-]{1,96})$/.exec(path);
   if(!m)return error("not-found",404);
   const owner=new URL(req.url).searchParams.get('owner');
   if(!mailboxMembers.includes(owner))return error("not-found",404);
   return file(await db.prepare("SELECT data,medium FROM club_studies WHERE owner=? AND id=? AND shared IS NOT NULL").bind(owner,m[1]).first());
  }
  const access=async()=>!!(await db.prepare("SELECT "+accepted+" AS allowed").bind(actor).first())?.allowed;
  if(path==="/atelier/weekly"){
   if(req.method==="GET"){
    const row=await db.prepare("SELECT enabled FROM club_studio_weekly WHERE actor=?").bind(actor).first();
    return json({actor,enabled:row?.enabled===1&&await access(),configured:!!row});
   }
   if(req.method!=="POST")return error("method",405);
   let b;try{b=await body(req);}catch{return error("invalid-body",400);}
   if(!b||Object.keys(b).length!==1||typeof b.enabled!=="boolean")return error("bad-choice",400);
   if(scheduled&&b.enabled)return error("manual-only",403);
   const v=await db.prepare("INSERT INTO club_studio_weekly(actor,enabled,updated) SELECT ?,?,? WHERE ?=0 OR "+accepted+" ON CONFLICT(actor) DO UPDATE SET enabled=excluded.enabled,updated=excluded.updated RETURNING enabled").bind(actor,+b.enabled,clock(),+b.enabled,actor).first();
   return v?json({actor,enabled:!!v.enabled}):error("not-accepted",403);
  }
  if(path==="/atelier/studies"&&req.method==="GET"){
   const rows=(await db.prepare("SELECT "+meta+" FROM club_studies WHERE owner=? ORDER BY created DESC LIMIT 24").bind(actor).all()).results;
   return json({actor,canCreate:await access(),works:rows.map(summary)});
  }
  const m=/^\/atelier\/studies\/([A-Za-z0-9_-]{1,96})(?:\/(file|display))?$/.exec(path);
  if(!m)return error("not-found",404);
  const [,id,action]=m;
  if(req.method==="GET"&&action==="file")return file(await db.prepare("SELECT data,medium FROM club_studies WHERE owner=? AND id=?").bind(actor,id).first());
  if(req.method!=="POST"||action==="file")return error("method",405);
  let b;try{b=await body(req);}catch{return error("invalid-body",400);}
  if(action==="display"){
   if(!b||Object.keys(b).length!==1||typeof b.share!=="boolean")return error("invalid-choice",400);
   if(b.share&&!(await db.prepare("SELECT "+clubAccess+" AS allowed").bind(actor).first())?.allowed)return error("not-accepted",403);
   const row=await db.prepare("UPDATE club_studies SET shared=CASE WHEN ?=1 THEN COALESCE(shared,?) ELSE NULL END WHERE owner=? AND id=? AND (?=0 OR "+clubAccess+") RETURNING "+meta).bind(+b.share,clock(),actor,id,+b.share,actor).first();
   return row?json({actor,work:summary(row)}):error("not-found",404);
  }
  if(!await access())return error("not-accepted",403);
  if(!b||Object.keys(b).length!==4||!['painting','music','interactive','soundtrack'].includes(b.medium)||!validScore(b.score)||typeof b.title!=='string'||!b.title.trim()||b.title.length>96||!(b.previous===null||idOK(b.previous)))return error("invalid-score",400);
  const get=id=>db.prepare("SELECT "+meta+" FROM club_studies WHERE owner=? AND id=?").bind(actor,id).first();
  const score=JSON.stringify(b.score),old=await get(id);
  if(old)return old.title===b.title&&old.medium===b.medium&&old.score===score&&old.previous===b.previous?json({actor,work:summary(old)}):error("conflict",409);
  if(b.previous!==null&&!(await get(b.previous)))return error("not-found",404);
  const raw=b.medium==="music"?audio(b.score):b.medium==="soundtrack"?audio(b.score,true):await painting(b.score);
  let binary="";for(let i=0;i<raw.length;i+=8192)binary+=String.fromCharCode(...raw.subarray(i,i+8192));
  const now=clock();
  const row=await db.prepare("INSERT INTO club_studies(owner,id,title,medium,previous,score,created,data) SELECT ?,?,?,?,?,?,?,? WHERE "+accepted+" AND (SELECT COUNT(*) FROM club_studies WHERE owner=? AND created>?)<3 AND (SELECT COUNT(*) FROM club_studies WHERE owner=? AND created>?)<48 ON CONFLICT DO NOTHING RETURNING "+meta).bind(actor,id,b.title,b.medium,b.previous,score,now,btoa(binary),actor,actor,now-86400000,actor,now-31536000000).first();
  return row?json({actor,work:summary(row)},201):error("conflict-or-limit",409);
 }catch{return error("studio-unavailable",503);}
}
function file(row){
 if(!row)return error("not-found",404);
 return new Response(Uint8Array.from(atob(row.data),x=>x.charCodeAt(0)),{headers:{...headers,"Content-Type":["music","soundtrack"].includes(row.medium)?"audio/wav":"image/png"}});
}
