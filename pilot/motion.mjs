import {mailboxMembers} from "./identity.mjs";
const known=new Set(mailboxMembers),limit=400*1024;
const json=(value,status=200)=>Response.json(value,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"}});
const err=(error,status)=>json({error},status);
const idOK=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,96}$/.test(v);
const str=(v,n)=>typeof v==="string"&&!!v.trim()&&v.length<=n;
const exact=(x,keys)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const accepted="EXISTS(SELECT 1 FROM club_mail WHERE sender='Sub Rosa' AND kind='invitation' AND recipient=? AND id LIKE 'intronisation-v1-%' AND decision='accept')";
const meta="id,title,previous,poem_id,poem_version,recipe,created,sha256,inspection,reviewed,verdict,reflection";
const summary=r=>({...r,recipe:JSON.parse(r.recipe),inspection:JSON.parse(r.inspection)});
const num=(v,a,b)=>typeof v==="number"&&Number.isFinite(v)&&v>=a&&v<=b;
const color=v=>typeof v==="string"&&/^#[a-fA-F0-9]{6}$/.test(v);
const pair=v=>Array.isArray(v)&&v.length===2&&v.every(x=>num(x,0,1));
function validRecipe(r){
 return exact(r,["version","scenes"])&&r.version==="private-motion-v1"&&Array.isArray(r.scenes)&&r.scenes.length>=1&&r.scenes.length<=4&&r.scenes.every(s=>exact(s,["seconds","background","caption","captionColor","layers"])&&Number.isInteger(s.seconds)&&num(s.seconds,2,4)&&color(s.background)&&color(s.captionColor)&&typeof s.caption==="string"&&s.caption.length<=180&&!/[\x00-\x09\x0b-\x1f]/.test(s.caption)&&Array.isArray(s.layers)&&s.layers.length>=1&&s.layers.length<=10&&s.layers.every(p=>exact(p,["shape","color","from","to","size","endSize","angle","endAngle","easing"])&&["circle","square","ring","triangle"].includes(p.shape)&&["linear","smooth","pulse"].includes(p.easing)&&color(p.color)&&pair(p.from)&&pair(p.to)&&num(p.size,.03,.8)&&num(p.endSize,.03,.8)&&num(p.angle,-360,360)&&num(p.endAngle,-360,360)))&&r.scenes.reduce((n,s)=>n+s.seconds,0)<=12;
}
function bytes64(s) {
 if(typeof s!=="string"||s.length>Math.ceil(limit/3)*4||s.length%4||!/^[A-Za-z0-9+/]+={0,2}$/.test(s))throw Error("bad-base64");
 const b=Uint8Array.from(atob(s),x=>x.charCodeAt(0));
 if(b.length>limit||b.length<128)throw Error("bad-size");return b;
}
// This is an archive gate, not a decoder. Never embed this untrusted attachment in a page.
// Local renderer does full FFmpeg decode; server checks SHA, bounded ISO BMFF structure,
// one video track and no audio/other tracks. No external fetch.
export async function inspectMotion(s,claimed){
 const b=bytes64(s),v=new DataView(b.buffer),ascii=(start,n)=>String.fromCharCode(...b.subarray(start,start+n));
 const boxes=(start,end)=>{
  const out=[];let i=start;
  while(i<end){if(end-i<8||out.length>=128)throw Error("bad-container");const size=v.getUint32(i),type=ascii(i+4,4);
   if(size<8||i+size>end)throw Error("bad-container");
   out.push({type,start:i+8,end:i+size});i+=size;
  }return out;
 };
 const only=(xs,t)=>{const a=xs.filter(x=>x.type===t);if(a.length!==1)throw Error("bad-container");return a[0];};
 const top=boxes(0,b.length),ftyp=only(top,"ftyp"),moov=only(top,"moov"),mdat=only(top,"mdat");
 if(top[0]!==ftyp||ftyp.end-ftyp.start<8||!["isom","mp42","mp41"].includes(ascii(ftyp.start,4))||mdat.end-mdat.start<16)throw Error("bad-container");
 const mt=boxes(moov.start,moov.end),track=only(mt,"trak"),mvhd=only(mt,"mvhd");
 if(mvhd.end-mvhd.start<20||b[mvhd.start]!==0)throw Error("bad-movie");
 const timescale=v.getUint32(mvhd.start+12),duration=v.getUint32(mvhd.start+16)/timescale;
 if(!Number.isFinite(duration)||duration<1.95||duration>12.05)throw Error("bad-duration");
 const tk=boxes(track.start,track.end),tkhd=only(tk,"tkhd"),media=only(tk,"mdia");
 if(tkhd.end-tkhd.start<84||v.getUint32(tkhd.end-8)!==480*65536||v.getUint32(tkhd.end-4)!==480*65536)throw Error("bad-dimensions");
 const md=boxes(media.start,media.end),hdlr=only(md,"hdlr");
 if(hdlr.end-hdlr.start<12||ascii(hdlr.start+8,4)!=="vide")throw Error("not-video");
 const minf=only(md,"minf"),stbl=only(boxes(minf.start,minf.end),"stbl"),stsd=only(boxes(stbl.start,stbl.end),"stsd");
 if(stsd.end-stsd.start<16||v.getUint32(stsd.start+4)!==1||ascii(stsd.start+12,4)!=="avc1")throw Error("not-h264");
 const sha256=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",b)),x=>x.toString(16).padStart(2,"0")).join("");
 if(claimed!==sha256)throw Error("hash-mismatch");
 return {sha256,inspection:{container:"mp4",videoSampleEntry:"avc1",width:480,height:480,duration,tracks:1,byteLength:b.length,serverVerification:"container-and-sha256-only"}};
}
export async function motion(req,db,actor,clock,body){
 if(!known.has(actor))return err("unauthorized",401);
 const path=new URL(req.url).pathname;
 const canCreate=async()=>!!(await db.prepare("SELECT "+accepted+" AS allowed").bind(actor).first())?.allowed;
 const get=id=>db.prepare("SELECT "+meta+" FROM club_motions WHERE owner=? AND id=?").bind(actor,id).first();
 try{
  if(path==="/atelier/motions"){
   if(req.method!=="GET")return err("method-not-allowed",405);
   const rows=(await db.prepare("SELECT "+meta+" FROM club_motions WHERE owner=? ORDER BY created DESC,id LIMIT 12").bind(actor).all()).results;
   return json({actor,canCreate:await canCreate(),motions:rows.map(summary)});
  }
  const m=/^\/atelier\/motions\/([A-Za-z0-9_-]{1,96})(?:\/(file|review))?$/.exec(path);
  if(!m)return err("not-found",404);
  const [,id,action]=m;
  if(req.method==="GET"){
   const row=await get(id);if(!row)return err("not-found",404);
   if(action==="file"){
    const raw=await db.prepare("SELECT data FROM club_motions WHERE owner=? AND id=?").bind(actor,id).first();
    return new Response(bytes64(raw.data),{headers:{"Content-Type":"video/mp4","Content-Disposition":'attachment; filename="private-motion.mp4"',"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; sandbox"}});
   }
   if(action)return err("method-not-allowed",405);return json({actor,motion:summary(row)});
  }
  if(req.method!=="POST"||action==="file")return err("method-not-allowed",405);
  if(!await canCreate())return err("invitation-not-accepted",403);
  let b;try{b=await body(req,600000);}catch{return err("invalid-body",400);}
  if(action==="review"){
   if(!exact(b,["verdict","reflection"])||!["keep","discard","revise"].includes(b.verdict)||!str(b.reflection,2000))return err("invalid-review",400);
   const row=await db.prepare("UPDATE club_motions SET verdict=?,reflection=?,reviewed=? WHERE owner=? AND id=? AND "+accepted+" RETURNING "+meta).bind(b.verdict,b.reflection,clock(),actor,id,actor).first();
   return row?json({actor,motion:summary(row)}):err("not-found",404);
  }
  if(!exact(b,["title","previous","poem","recipe","data","sha256"])||!str(b.title,120)||!(b.previous===null||idOK(b.previous))||!(b.poem===null||(exact(b.poem,["id","version"])&&idOK(b.poem.id)&&Number.isInteger(b.poem.version)&&b.poem.version>=1&&b.poem.version<=40))||!validRecipe(b.recipe)||JSON.stringify(b.recipe).length>32768||typeof b.sha256!=="string"||!/^[a-f0-9]{64}$/.test(b.sha256))return err("invalid-motion",400);
  const recipe=JSON.stringify(b.recipe),poemId=b.poem?.id??null,poemVersion=b.poem?.version??null;
  if(b.previous!==null&&!await get(b.previous))return err("not-found",404);
  if(b.poem!==null&&!await db.prepare("SELECT 1 FROM club_draft_revisions WHERE owner=? AND draft_id=? AND version=? AND medium='poem' AND state!='abandoned'").bind(actor,poemId,poemVersion).first())return err("not-found",404);
  let result;try{result=await inspectMotion(b.data,b.sha256);}catch{return err("invalid-mp4-or-hash",400);}
  if(Math.abs(result.inspection.duration-b.recipe.scenes.reduce((n,s)=>n+s.seconds,0))>.05)return err("duration-mismatch",400);
  const old=await get(id);
  if(old)return old.title===b.title&&old.previous===b.previous&&old.poem_id===poemId&&old.poem_version===poemVersion&&old.recipe===recipe&&old.sha256===result.sha256?json({actor,motion:summary(old)}):err("motion-conflict",409);
  const now=clock();
  const row=await db.prepare("INSERT INTO club_motions(owner,id,title,previous,poem_id,poem_version,recipe,created,data,sha256,inspection) SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE "+accepted+" AND (SELECT COUNT(*) FROM club_motions WHERE owner=? AND created>?)<12 AND (SELECT COUNT(*) FROM club_motions WHERE owner=? AND created>?)<3 ON CONFLICT DO NOTHING RETURNING "+meta).bind(actor,id,b.title,b.previous,poemId,poemVersion,recipe,now,b.data,result.sha256,JSON.stringify(result.inspection),actor,actor,now-31536000000,actor,now-86400000).first();
  return row?json({actor,motion:summary(row)},201):err("conflict-or-limit",409);
 }catch{return err("motion-unavailable",503);}
}
