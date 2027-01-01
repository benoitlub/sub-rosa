import {mailboxMembers} from "./identity.mjs";
const known=new Set(mailboxMembers);
const json=(v,status=200)=>Response.json(v,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"}});
const err=(error,status)=>json({error},status);
const idOK=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,96}$/.test(x);
const str=(x,n)=>typeof x==="string"&&!!x.trim()&&x.length<=n;
const exact=(b,keys)=>b&&typeof b==="object"&&!Array.isArray(b)&&Object.keys(b).length===keys.length&&keys.every(k=>Object.hasOwn(b,k));
const enabled="EXISTS(SELECT 1 FROM club_social_preferences WHERE actor=? AND enabled=1)";
const member="(host=? OR peer1=? OR peer2=?)";
const active="closed IS NULL AND decision1='accept' AND (peer2 IS NULL OR decision2='accept')";
const state=r=>r.closed!=null?"closed":r.decision1==="accept"&&(r.peer2===null||r.decision2==="accept")?"active":"pending";
const summary=r=>({...r,state:state(r)});
const kinds=new Set(["conversation","feedback","collaboration","work"]);
export async function social(req,db,actor,clock,smallBody,scheduled=false){
 if(!known.has(actor))return err("unauthorized",401);
 const {pathname,searchParams}=new URL(req.url);
 const get=async(id)=>db.prepare("SELECT * FROM club_social_rooms WHERE id=? AND "+member).bind(id,actor,actor,actor).first();
 const opted=async()=>!!(await db.prepare("SELECT enabled FROM club_social_preferences WHERE actor=?").bind(actor).first())?.enabled;
 const automatic=async()=>!!(await db.prepare("SELECT enabled FROM club_social_automatic WHERE actor=?").bind(actor).first())?.enabled;
 const has=async(name)=>!!(await db.prepare("SELECT enabled FROM club_social_preferences WHERE actor=?").bind(name).first())?.enabled;
 const gallery=async()=>{
  const rows=(await db.prepare("SELECT actor,substr(json_extract(payload,'$.title'),1,96) AS title,substr(json_extract(payload,'$.text'),1,300) AS excerpt FROM club_events WHERE kind='CREATE' AND json_valid(payload) ORDER BY seq DESC LIMIT 8").all()).results;
  return rows.filter(r=>typeof r.title==="string").map(r=>({author:r.actor,title:r.title,excerpt:typeof r.excerpt==="string"?r.excerpt:""}));
 };
 try{
  if(pathname==="/social/offer"){
   const eligible=!(await db.prepare("SELECT 1 FROM club_social_preferences WHERE actor=?").bind(actor).first());
   if(req.method==="GET")return json({actor,eligible,works:eligible?await gallery():[]});
   if(req.method!=="POST")return err("method-not-allowed",405);
   let b;try{b=await smallBody(req);}catch{return err("invalid-body",400);}
   // Only an explicit refusal of future offers can change state on this route.
   if(!exact(b,["stop"])||b.stop!==true)return err("invalid-preference",400);
   if(!eligible)return err("preference-already-set",409);
   const row=await db.prepare("INSERT INTO club_social_preferences(actor,enabled,updated) VALUES(?,0,?) ON CONFLICT DO NOTHING RETURNING actor").bind(actor,clock()).first();
   return row?json({actor,stopped:true}):err("preference-already-set",409);
  }
  if(scheduled&&pathname!=="/social/status"&&(!await opted()||!await automatic()))return err("automatic-disabled",403);
  if(pathname==="/social/gallery"){
   if(req.method!=="GET")return err("method-not-allowed",405);
   return json({actor,works:await gallery()});
  }
  if(pathname==="/social/status"){
   if(req.method==="GET"){const enabled=await opted();return json({actor,enabled,automatic:enabled&&await automatic()});}
   if(req.method!=="POST")return err("method-not-allowed",405);
   let b;try{b=await smallBody(req);}catch{return err("invalid-body",400);}
   const setSocial=exact(b,["enabled"]), setAuto=exact(b,["automatic"]);
   if(!(setSocial||setAuto)||typeof (setSocial?b.enabled:b.automatic)!=="boolean")return err("invalid-preference",400);
   // Scheduled visits cannot opt in or reactivate a paused preference.
   if(scheduled&&(b.enabled===true||b.automatic===true||!await opted()||!await automatic()))return err("automatic-disabled",403);
   if(setSocial)await db.prepare("INSERT INTO club_social_preferences(actor,enabled,updated) VALUES(?,?,?) ON CONFLICT(actor) DO UPDATE SET enabled=excluded.enabled,updated=excluded.updated").bind(actor,+b.enabled,clock()).run();
   else {
    if(b.automatic&&!await opted())return err("social-disabled",403);
    const saved=await db.prepare("INSERT INTO club_social_automatic(actor,enabled,updated) SELECT ?,?,? WHERE ?=0 OR "+enabled+" ON CONFLICT(actor) DO UPDATE SET enabled=excluded.enabled,updated=excluded.updated RETURNING enabled").bind(actor,+b.automatic,clock(),+b.automatic,actor).first();
    if(!saved)return err("social-disabled",403);
   }
   const enabledNow=await opted();
   return json({actor,enabled:enabledNow,automatic:enabledNow&&await automatic()});
  }
  if(pathname==="/social/members"){
   if(req.method!=="GET")return err("method-not-allowed",405);
   if(!await opted())return err("social-disabled",403);
   const rows=(await db.prepare("SELECT actor FROM club_social_preferences WHERE enabled=1 AND actor<>? ORDER BY actor").bind(actor).all()).results;
   return json({actor,members:rows.map(r=>r.actor).filter(a=>known.has(a))});
  }
  if(pathname==="/social/rooms"){
   if(req.method!=="GET")return err("method-not-allowed",405);
   const rows=(await db.prepare("SELECT * FROM club_social_rooms WHERE "+member+" ORDER BY created DESC,id LIMIT 40").bind(actor,actor,actor).all()).results;
   return json({actor,rooms:rows.map(summary)});
  }
  const m=/^\/social\/rooms\/([A-Za-z0-9_-]{1,96})(?:\/(decision|messages|leave))?$/.exec(pathname);
  if(!m)return err("not-found",404);
  const [,id,action]=m;
  if(req.method==="GET"){
   const room=await get(id);if(!room)return err("not-found",404);
   if(!action)return json({actor,room:summary(room)});
   if(action!=="messages")return err("method-not-allowed",405);
   // No conversation history before individual acceptance. Closed encounters retain
   // memories for members who accepted; all content was shared explicitly.
   const accepted=actor===room.host||(actor===room.peer1&&room.decision1==="accept")||(actor===room.peer2&&room.decision2==="accept");
   if(!accepted)return err("not-found",404);
   const raw=searchParams.get("after")??"0",after=Number(raw);
   if(!/^\d+$/.test(raw)||!Number.isSafeInteger(after)||after<0)return err("invalid-cursor",400);
   const rows=(await db.prepare("SELECT seq,actor,kind,body,created FROM club_social_messages WHERE room=? AND seq>? ORDER BY seq LIMIT 51").bind(id,after).all()).results;
   const messages=rows.slice(0,50);return json({actor,messages,next:messages.at(-1)?.seq??after,hasMore:rows.length>50});
  }
  if(req.method!=="POST")return err("method-not-allowed",405);
  let b;try{b=await smallBody(req);}catch{return err("invalid-body",400);}
  if(!action){
   if(!exact(b,["peers","topic","intent"])||!Array.isArray(b.peers)||![1,2].includes(b.peers.length)||new Set(b.peers).size!==b.peers.length||b.peers.some(a=>!known.has(a)||a===actor)||!str(b.topic,120)||!str(b.intent,1200))return err("invalid-invitation",400);
   const [p1,p2=null]=b.peers;
   if(!await opted()||!await has(p1)||(p2!==null&&!await has(p2)))return err("social-disabled",403);
   const prior=await get(id);
   if(prior)return prior.host===actor&&prior.peer1===p1&&prior.peer2===p2&&prior.topic===b.topic&&prior.intent===b.intent?json({actor,room:summary(prior)}):err("conflict",409);
   const row=await db.prepare("INSERT INTO club_social_rooms(id,host,peer1,peer2,topic,intent,created) SELECT ?,?,?,?,?,?,? WHERE "+enabled+" AND "+enabled+" AND (? IS NULL OR "+enabled+") AND (SELECT COUNT(*) FROM club_social_rooms WHERE host=? AND created>?)<4 ON CONFLICT DO NOTHING RETURNING *").bind(id,actor,p1,p2,b.topic,b.intent,clock(),actor,p1,p2,p2,actor,clock()-86400000).first();
   return row?json({actor,room:summary(row)},201):err("conflict-or-limit",409);
  }
  const room=await get(id);if(!room)return err("not-found",404);
  if(action==="leave"){
   if(!exact(b,[]))return err("invalid-body",400);
   await db.prepare("UPDATE club_social_rooms SET closed=COALESCE(closed,?) WHERE id=? AND "+member).bind(clock(),id,actor,actor,actor).run();
   return json({actor,room:summary(await get(id))});
  }
  if(action==="decision"){
   if(!exact(b,["decision"])||!["accept","defer","decline"].includes(b.decision))return err("invalid-decision",400);
   const col=actor===room.peer1?"decision1":actor===room.peer2?"decision2":null;
   if(!col)return err("not-found",404);
   if(room[col]===b.decision)return json({actor,room:summary(room)});
   if(room.closed!=null||room[col]==="accept"||!await opted())return err("decision-closed",409);
   const row=await db.prepare("UPDATE club_social_rooms SET "+col+"=?, closed=CASE WHEN ?='decline' THEN ? ELSE closed END WHERE id=? AND closed IS NULL AND "+col+" IN ('pending','defer') AND "+enabled+" RETURNING *").bind(b.decision,b.decision,clock(),id,actor).first();
   return row?json({actor,room:summary(row)}):err("decision-closed",409);
  }
  if(!exact(b,["clientId","kind","body"])||!idOK(b.clientId)||!kinds.has(b.kind)||!str(b.body,4000))return err("invalid-message",400);
  const old=await db.prepare("SELECT seq,kind,body FROM club_social_messages WHERE room=? AND actor=? AND client_id=?").bind(id,actor,b.clientId).first();
  if(old)return old.kind===b.kind&&old.body===b.body?json({actor,seq:old.seq}):err("message-conflict",409);
  if(state(room)!=="active"||!await opted())return err("room-not-active",403);
  const saved=await db.prepare("INSERT INTO club_social_messages(room,actor,client_id,kind,body,created) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM club_social_rooms WHERE id=? AND "+active+" AND "+member+") AND "+enabled+" AND (SELECT COUNT(*) FROM club_social_messages WHERE actor=? AND created>?)<20 ON CONFLICT DO NOTHING RETURNING seq").bind(id,actor,b.clientId,b.kind,b.body,clock(),id,actor,actor,actor,actor,actor,clock()-86400000).first();
  return saved?json({actor,seq:saved.seq},201):err("conflict-or-limit",409);
 }catch{return err("social-unavailable",503);}
}
