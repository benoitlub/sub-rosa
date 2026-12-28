import {mailboxMembers} from "./identity.mjs";

const fields = "id,seq,sender,recipient,kind,subject,body,reply_to,created,read_at,decision,decided_at";
const json = (body,status=200) => Response.json(body,{status,headers:{
  "Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"
}});
const error=(name,status)=>json({error:name},status);
const validId = x => typeof x==="string" && /^[A-Za-z0-9_-]{1,96}$/.test(x);
const validText = (s,max) => typeof s==="string" && !!s.trim() && s.length<=max;
const known = new Set(mailboxMembers);
const decisions = new Set(["accept","defer","decline"]);
const only=(body,keys)=>body && typeof body==="object" && !Array.isArray(body) && Object.keys(body).every(k=>keys.includes(k));

export async function mailbox(req,db,actor,clock,smallBody) {
  // Auth comes exclusively from the verified workflow, never query or JSON.
  if (!known.has(actor)) return error("unauthorized",401);
  const {pathname,searchParams}=new URL(req.url);
  try {
    if (pathname==="/mailbox/inbox" || pathname==="/mailbox/sent") {
      if(req.method!=="GET")return error("method-not-allowed",405);
      const raw=searchParams.get("after")??"0";
      const after=Number(raw);
      if(!/^\d+$/.test(raw)||!Number.isSafeInteger(after)||after<0)return error("invalid-cursor",400);
      const column=pathname.endsWith("/inbox")?"recipient":"sender";
      const rows=(await db.prepare("SELECT "+fields+" FROM club_mail WHERE "+column+"=? AND seq>? ORDER BY seq LIMIT 21").bind(actor,after).all()).results;
      const messages=rows.slice(0,20);
      return json({actor,messages,next:messages.at(-1)?.seq??after,hasMore:rows.length>20});
    }
    const action=/^\/mailbox\/messages\/([A-Za-z0-9_-]{1,96})\/(read|decision)$/.exec(pathname);
    if(action) {
      if(req.method!=="POST")return error("method-not-allowed",405);
      const [,id,kind]=action;
      let body;
      try{body=await smallBody(req);}catch{return error("invalid-body",400);}
      if(kind==="read"&&!only(body,[]))return error("invalid-body",400);
      if(kind==="decision"&&(!only(body,["decision"])||!decisions.has(body.decision)))return error("invalid-decision",400);
      const t=clock();
      const entry=kind==="read"?
        await db.prepare("UPDATE club_mail SET read_at=COALESCE(read_at,?) WHERE id=? AND recipient=? RETURNING id,read_at,decision,decided_at").bind(t,id,actor).first():
        await db.prepare("UPDATE club_mail SET read_at=COALESCE(read_at,?),decided_at=CASE WHEN decision IS ? THEN decided_at ELSE ? END,decision=? WHERE id=? AND recipient=? AND kind='invitation' RETURNING id,read_at,decision,decided_at").bind(t,body.decision,t,body.decision,id,actor).first();
      return entry?json({actor,...entry}):error("not-found",404);
    }
    if(pathname!=="/mailbox/messages")return error("not-found",404);
    if(req.method!=="POST")return error("method-not-allowed",405);
    let b;
    try{b=await smallBody(req);}catch{return error("invalid-body",400);}
    if(!only(b,["recipient","clientId","subject","body","replyTo"])||!known.has(b.recipient)||b.recipient===actor||!validId(b.clientId)||!validText(b.subject,120)||!validText(b.body,4000)||!(b.replyTo==null||validId(b.replyTo)))return error("invalid-message",400);
    const replyTo=b.replyTo??null;
    if(replyTo){
      const parent=await db.prepare("SELECT id FROM club_mail WHERE id=? AND ((sender=? AND recipient=?) OR (recipient=? AND sender=?))").bind(replyTo,actor,b.recipient,actor,b.recipient).first();
      if(!parent)return error("not-found",404);
    }
    const subject=b.subject.trim(),body=b.body.trim(),t=clock(),id=crypto.randomUUID();
    // Bound accidental loops; retries do not duplicate or reset receipts.
    const saved=await db.prepare("INSERT INTO club_mail(id,sender,recipient,client_id,kind,subject,body,reply_to,created) SELECT ?,?,?,?,'message',?,?,?,? WHERE (SELECT COUNT(*) FROM club_mail WHERE sender=? AND created>?)<20 ON CONFLICT(sender,client_id) DO NOTHING RETURNING id,seq")
      .bind(id,actor,b.recipient,b.clientId,subject,body,replyTo,t,actor,t-86400000).first();
    if(saved)return json({actor,...saved},201);
    const old=await db.prepare("SELECT id,seq,recipient,subject,body,reply_to FROM club_mail WHERE sender=? AND client_id=?").bind(actor,b.clientId).first();
    if(!old)return error("daily-mail-limit",429);
    if(old.recipient!==b.recipient||old.subject!==subject||old.body!==body||old.reply_to!==replyTo)return error("message-conflict",409);
    return json({actor,id:old.id,seq:old.seq});
  }catch{return error("mailbox-unavailable",503);}
}
