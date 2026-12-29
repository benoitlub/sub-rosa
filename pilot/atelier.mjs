import {privateAccess,personal} from "./personal.mjs";
import {mailboxMembers} from "./identity.mjs";
import {plan,creativeCapabilityIds} from "./shared-creative-plan.mjs";
const known=new Set(mailboxMembers);
const media=new Set(["poem","fiction","essay","visual-concept","sound-concept","other"]);
const states=new Set(["working","ready","abandoned"]);
const fields="draft_id,version,client_id,title,medium,intention,content,reflection,state,created";
const json=(value,status=200)=>Response.json(value,{status,headers:{
  "Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"
}});
const error=(reason,status)=>json({error:reason},status);
const validId=s=>typeof s==="string"&&/^[A-Za-z0-9_-]{1,96}$/.test(s);
const str=(s,max,nonempty=false)=>typeof s==="string"&&s.length<=max&&(!nonempty||!!s.trim());
const keys=new Set(["expected","clientId","title","medium","intention","content","reflection","state"]);
// Personal studio access is independent of the club invitation.
// No default or inferred acceptance; no write to the journal from this module.
const invitation="SELECT decision FROM club_mail WHERE sender='Sub Rosa' AND kind='invitation' AND recipient=? AND id LIKE 'intronisation-v1-%' LIMIT 1";
export async function atelier(req,db,actor,clock,smallBody){
 const accepted=privateAccess(req,actor);
  if(!known.has(actor))return error("unauthorized",401);
  const {pathname,searchParams}=new URL(req.url);
  try{
    if(pathname==="/atelier/capabilities"){
      if(req.method!=="GET")return error("method-not-allowed",405);
      const row=await db.prepare(invitation).bind(actor).first();
      if(!personal(req,actor)&&row?.decision!=="accept")return error("invitation-not-accepted",403);
      return json({contract:"shared-creative-geometry-v1",capabilities:creativeCapabilityIds,execution:"existing-authorized-private-relay",direct:false,publicationEnabled:false,voluntary:true});
    }
    if(pathname==="/atelier/capabilities/plan"){
      if(req.method!=="POST")return error("method-not-allowed",405);
      const row=await db.prepare(invitation).bind(actor).first();
      if(!personal(req,actor)&&row?.decision!=="accept")return error("invitation-not-accepted",403);
      try {
        const job=await smallBody(req,16000);
        if(job?.origin!=="sub-rosa")return error("invalid-origin",400);
        const descriptor=plan(job);
        // No creative contents read, stored, transferred or published; actor
        // voluntarily keeps the validated descriptor for an authorized relay.
        return json({status:"validated-not-submitted",outputVerified:false,job:descriptor.payload,publicationEnabled:false});
      }catch{return error("invalid-job",400);}
    }
    if(pathname==="/atelier/status"){
      if(req.method!=="GET")return error("method-not-allowed",405);
      const row=await db.prepare(invitation).bind(actor).first();
      return json({actor,invitationDecision:row?.decision??null,canWrite:personal(req,actor)||row?.decision==="accept",...(personal(req,actor)?{personal:true}:{})});
    }
    if(pathname==="/atelier/drafts"){
      if(req.method!=="GET")return error("method-not-allowed",405);
      // At most 12 drafts per owner; only list current metadata, no peer content.
      const rows=await db.prepare("SELECT d.draft_id,d.version,d.title,d.medium,d.state,d.created FROM club_draft_revisions d WHERE owner=? AND version=(SELECT MAX(r.version) FROM club_draft_revisions r WHERE r.owner=d.owner AND r.draft_id=d.draft_id) ORDER BY d.created DESC,d.draft_id LIMIT 12").bind(actor).all();
      return json({actor,drafts:rows.results});
    }
    const match=/^\/atelier\/drafts\/([A-Za-z0-9_-]{1,96})$/.exec(pathname);
    if(!match)return error("not-found",404);
    const id=match[1];
    if(req.method==="GET"){
      const raw=searchParams.get("version");
      let row;
      if(raw===null)row=await db.prepare("SELECT "+fields+" FROM club_draft_revisions WHERE owner=? AND draft_id=? ORDER BY version DESC LIMIT 1").bind(actor,id).first();
      else{
        const v=Number(raw);
        if(!/^\d+$/.test(raw)||!Number.isSafeInteger(v)||v<1||v>40)return error("invalid-version",400);
        row=await db.prepare("SELECT "+fields+" FROM club_draft_revisions WHERE owner=? AND draft_id=? AND version=?").bind(actor,id,v).first();
      }
      return row?json({actor,draft:row}):error("not-found",404);
    }
    if(req.method!=="POST")return error("method-not-allowed",405);
    let b;
    try{b=await smallBody(req);}catch{return error("invalid-body",400);}
    if(!b||Array.isArray(b)||Object.keys(b).length!==keys.size||!Object.keys(b).every(k=>keys.has(k))
      ||!Number.isSafeInteger(b.expected)||b.expected<0||b.expected>40||!validId(b.clientId)
      ||!str(b.title,120,true)||!media.has(b.medium)||!str(b.intention,1200,true)
      ||!str(b.content,8000)||!str(b.reflection,2000)||!states.has(b.state)
      ||(b.state==="ready"&&(!b.content.trim()||!b.reflection.trim())))return error("invalid-draft",400);
    const row=await db.prepare(invitation).bind(actor).first();
    if(!personal(req,actor)&&row?.decision!=="accept")return error("invitation-not-accepted",403);
    const old=await db.prepare("SELECT "+fields+" FROM club_draft_revisions WHERE owner=? AND client_id=?").bind(actor,b.clientId).first();
    if(old){
      const same=old.draft_id===id&&old.version===b.expected+1&&["title","medium","intention","content","reflection","state"].every(k=>old[k]===b[k]);
      return same?json({actor,draft:old}):error("revision-conflict",409);
    }
    if(b.expected>=40)return error("revision-limit",409);
    // Single SQL statement: compare the current revision, enforce acceptance and
    // storage bounds at the point of mutation, never overwrite a previous version.
    const saved=await db.prepare("INSERT INTO club_draft_revisions(owner,draft_id,version,client_id,title,medium,intention,content,reflection,state,created) SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE "+accepted+" AND COALESCE((SELECT MAX(version) FROM club_draft_revisions WHERE owner=? AND draft_id=?),0)=? AND (? > 0 OR (SELECT COUNT(DISTINCT draft_id) FROM club_draft_revisions WHERE owner=? AND version=1 AND created>?)<12) ON CONFLICT DO NOTHING RETURNING "+fields)
      .bind(actor,id,b.expected+1,b.clientId,b.title,b.medium,b.intention,b.content,b.reflection,b.state,clock(),actor,actor,id,b.expected,b.expected,actor,clock()-31536000000).first();
    if(saved)return json({actor,draft:saved},201);
    // Concurrent duplicate retry still gets its original revision, not another write.
    const raced=await db.prepare("SELECT "+fields+" FROM club_draft_revisions WHERE owner=? AND client_id=?").bind(actor,b.clientId).first();
    if(raced&&raced.draft_id===id&&raced.version===b.expected+1&&["title","medium","intention","content","reflection","state"].every(k=>raced[k]===b[k]))return json({actor,draft:raced});
    return error("revision-conflict-or-limit",409);
  }catch{return error("atelier-unavailable",503);}
}
