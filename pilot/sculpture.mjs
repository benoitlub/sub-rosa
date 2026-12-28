import {mailboxMembers} from "./identity.mjs";
const known=new Set(mailboxMembers), origin="https://blacklace-metaverse.benoitlubert.workers.dev", maximum=180*1024;
const json=(v,status=200)=>Response.json(v,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"}});
const err=(error,status)=>json({error},status);
const idOK=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,96}$/.test(x);
const exact=(b,keys)=>b&&typeof b==="object"&&!Array.isArray(b)&&Object.keys(b).length===keys.length&&keys.every(k=>Object.hasOwn(b,k));
const str=(x,n)=>typeof x==="string"&&!!x.trim()&&x.length<=n;
const vec=(v,min,max)=>Array.isArray(v)&&v.length===3&&v.every(n=>typeof n==="number"&&Number.isFinite(n)&&n>=min&&n<=max);
const shapes=new Set(["box","sphere","torus","cone","cylinder"]);
export const validRecipe=b=>exact(b,["parts"])&&Array.isArray(b.parts)&&b.parts.length>=1&&b.parts.length<=16&&b.parts.every(p=>exact(p,["shape","position","scale","rotation","color"])&&shapes.has(p.shape)&&vec(p.position,-4,4)&&vec(p.scale,.05,4)&&vec(p.rotation,-360,360)&&typeof p.color==="string"&&/^#[a-f0-9]{6}$/i.test(p.color));
const accepted="EXISTS(SELECT 1 FROM club_mail WHERE sender='Sub Rosa' AND kind='invitation' AND recipient=? AND id LIKE 'intronisation-v1-%' AND decision='accept')";
const meta="id,title,previous,recipe,created,sha256,inspection,reviewed,verdict,reflection";
const summary=r=>({...r,recipe:JSON.parse(r.recipe),inspection:r.inspection?JSON.parse(r.inspection):null});
export async function renderSculpture(recipe,transport=fetch){
 const r=await transport(new Request(origin+"/procedural/sculpture",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(recipe),redirect:"error",signal:AbortSignal.timeout(15000)}));
 if(!r.ok||r.headers.get("content-type")?.split(";")[0]!=="model/gltf-binary"||r.headers.get("x-metaverse-provider")!=="sculpture-v1"||!r.body)throw Error("provider-unavailable");
 const out=new Uint8Array(maximum),reader=r.body.getReader();let n=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;if(n+value.length>maximum){await reader.cancel();throw Error("oversized");}out.set(value,n);n+=value.length;}}finally{reader.releaseLock();}
 const bytes=out.slice(0,n),v=new DataView(bytes.buffer);
 if(n<28||v.getUint32(0,true)!==0x46546c67||v.getUint32(4,true)!==2||v.getUint32(8,true)!==n)throw Error("invalid-glb");
 const len=v.getUint32(12,true);
 if(len%4||20+len+8>n||v.getUint32(16,true)!==0x4e4f534a||v.getUint32(20+len,true)!==n-28-len||v.getUint32(24+len,true)!==0x004e4942)throw Error("invalid-glb");
 const g=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes.slice(20,20+len)));
 if(g.asset?.version!=="2.0"||g.asset?.generator!=="Metaverse Creator (sculpture-v1)"||g.buffers?.length!==1||g.buffers[0].uri!==undefined||g.images?.length||g.textures?.length||g.extensionsUsed?.length||g.extensionsRequired?.length||g.nodes?.length!==recipe.parts.length||g.meshes?.length!==recipe.parts.length||g.materials?.length!==recipe.parts.length||!Array.isArray(g.accessors)||!Array.isArray(g.bufferViews))throw Error("invalid-model");
 let triangles=0;
 for(let i=0;i<recipe.parts.length;i++){
  const p=recipe.parts[i],node=g.nodes[i],prim=g.meshes[i]?.primitives?.[0],a=g.accessors[prim?.attributes?.POSITION];
  if(node.mesh!==i||node.name!==p.shape+" "+(i+1)||JSON.stringify(node.translation)!==JSON.stringify(p.position)||JSON.stringify(node.scale)!==JSON.stringify(p.scale)||prim?.material!==i||prim?.mode!==4||!Number.isSafeInteger(a?.count)||a.count<=0||a.count%3||a.count>10000)throw Error("unexpected-geometry");
  const bv=g.bufferViews[a.bufferView];if(!bv||bv.buffer!==0||!Number.isSafeInteger(bv.byteOffset)||!Number.isSafeInteger(bv.byteLength)||bv.byteOffset<0||bv.byteLength<a.count*12||bv.byteOffset+bv.byteLength>n-28-len)throw Error("invalid-buffer");
  triangles+=a.count/3;
 }
 const digest=await crypto.subtle.digest("SHA-256",bytes);
 const sha256=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,"0")).join("");
 return {bytes,sha256,inspection:{provider:"metaverse-creator/sculpture-v1",parts:g.nodes.length,triangles,byteLength:n}};
}
export async function sculpture(req,db,actor,clock,smallBody,transport=fetch){
 if(!known.has(actor))return err("unauthorized",401);
 const {pathname}=new URL(req.url);
 const canCreate=async()=>!!(await db.prepare("SELECT "+accepted+" AS allowed").bind(actor).first())?.allowed;
 const get=async id=>db.prepare("SELECT "+meta+" FROM club_sculptures WHERE owner=? AND id=? AND data IS NOT NULL").bind(actor,id).first();
 try{
  if(pathname==="/atelier/sculptures"){
   if(req.method!=="GET")return err("method-not-allowed",405);
   const rows=(await db.prepare("SELECT "+meta+" FROM club_sculptures WHERE owner=? AND data IS NOT NULL ORDER BY created DESC,id LIMIT 12").bind(actor).all()).results;
   return json({actor,canCreate:await canCreate(),sculptures:rows.map(summary)});
  }
  const m=/^\/atelier\/sculptures\/([A-Za-z0-9_-]{1,96})(?:\/(file|review))?$/.exec(pathname);
  if(!m)return err("not-found",404);
  const [,id,action]=m;
  if(req.method==="GET"){
   const row=await get(id);if(!row)return err("not-found",404);
   if(action==="file"){
    const raw=await db.prepare("SELECT data FROM club_sculptures WHERE owner=? AND id=?").bind(actor,id).first();
    return new Response(Uint8Array.from(atob(raw.data),c=>c.charCodeAt(0)),{headers:{"Content-Type":"model/gltf-binary","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"}});
   }
   if(action)return err("method-not-allowed",405);
   return json({actor,sculpture:summary(row)});
  }
  if(req.method!=="POST"||action==="file")return err("method-not-allowed",405);
  let b;try{b=await smallBody(req);}catch{return err("invalid-body",400);}
  if(!await canCreate())return err("invitation-not-accepted",403);
  if(action==="review"){
   if(!exact(b,["verdict","reflection"])||!["keep","discard","revise"].includes(b.verdict)||!str(b.reflection,2000))return err("invalid-review",400);
   const row=await db.prepare("UPDATE club_sculptures SET verdict=?,reflection=?,reviewed=? WHERE owner=? AND id=? AND data IS NOT NULL AND "+accepted+" RETURNING "+meta).bind(b.verdict,b.reflection,clock(),actor,id,actor).first();
   return row?json({actor,sculpture:summary(row)}):err("not-found",404);
  }
  if(!exact(b,["title","previous","recipe","externalDisclosure"])||b.externalDisclosure!==true||!str(b.title,120)||!validRecipe(b.recipe)||!(b.previous===null||idOK(b.previous)))return err("invalid-recipe-or-consent",400);
  const recipe=JSON.stringify(b.recipe),old=await get(id);
  if(old)return old.title===b.title&&old.previous===b.previous&&old.recipe===recipe?json({actor,sculpture:summary(old)}):err("sculpture-conflict",409);
  if(b.previous!==null&&!await get(b.previous))return err("not-found",404);
  const now=clock();
  // Reserve once before contacting the renderer. Abandoned unfinished reservations
  // expire after one hour. Completed works are never replaced or published.
  await db.prepare("DELETE FROM club_sculptures WHERE owner=? AND data IS NULL AND created<?").bind(actor,now-3600000).run();
  const claim=await db.prepare("INSERT INTO club_sculptures(owner,id,title,previous,recipe,created) SELECT ?,?,?,?,?,? WHERE "+accepted+" AND (SELECT COUNT(*) FROM club_sculptures WHERE owner=? AND created>?)<12 AND (SELECT COUNT(*) FROM club_sculptures WHERE owner=? AND created>?)<3 ON CONFLICT DO NOTHING RETURNING id").bind(actor,id,b.title,b.previous,recipe,now,actor,actor,now-31536000000,actor,now-86400000).first();
  if(!claim)return err("conflict-or-limit",409);
  try{
   const result=await renderSculpture(b.recipe,transport);let data="";
   for(let i=0;i<result.bytes.length;i+=8192)data+=String.fromCharCode(...result.bytes.subarray(i,i+8192));
   const row=await db.prepare("UPDATE club_sculptures SET data=?,sha256=?,inspection=? WHERE owner=? AND id=? AND data IS NULL AND "+accepted+" RETURNING "+meta).bind(btoa(data),result.sha256,JSON.stringify(result.inspection),actor,id,actor).first();
   if(!row)throw Error("consent-withdrawn");
   return json({actor,sculpture:summary(row)},201);
  }catch{
   await db.prepare("DELETE FROM club_sculptures WHERE owner=? AND id=? AND data IS NULL").bind(actor,id).run();
   return err("creator-unavailable-or-invalid-model",502);
  }
 }catch{return err("sculpture-unavailable",503);}
}
