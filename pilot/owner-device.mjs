import {ownerCreativePolicy} from "./viewer-policy.mjs";
const name="__Host-subrosa-owner";
const age=365*86400;
const scoped=req=>req.headers.get("X-Sub-Rosa-Device")==="1" &&
 (!req.headers.has("Sec-Fetch-Site")||req.headers.get("Sec-Fetch-Site")==="same-origin") &&
 (req.method==="GET"||req.headers.get("Origin")===new URL(req.url).origin);
const cookie=req=>(req.headers.get("Cookie")||"").split(";").map(x=>x.trim()).find(x=>x.startsWith(name+"="))?.slice(name.length+1);
const hex=bytes=>Array.from(bytes,v=>v.toString(16).padStart(2,"0")).join("");
const hash=async key=>hex(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(key))));
const reply=(status,key)=>new Response(null,{status,headers:{
 "Cache-Control":"private, no-store","Referrer-Policy":"no-referrer",
 ...(key===undefined?{}:{"Set-Cookie":name+"="+key+"; Path=/; Max-Age="+(key?age:0)+"; HttpOnly; Secure; SameSite=Strict"})
}});
export async function deviceAllowed(req,db,now){
 if(!scoped(req)||req.headers.has("Authorization"))return false;
 const k=cookie(req);
 if(!k||!/^[a-f0-9]{64}$/.test(k))return false;
 return !!await db.prepare("SELECT 1 FROM owner_devices WHERE digest=? AND expires>? AND policy=?")
   .bind(await hash(k),now,ownerCreativePolicy.digest).first();
}
export async function manageDevice(req,db,now,authorize){
 if(!scoped(req))return reply(403);
 const old=cookie(req);
 if(req.method==="DELETE"){
   if(old)await db.prepare("DELETE FROM owner_devices WHERE digest=?").bind(await hash(old)).run();
   return reply(204,"");
 }
 if(req.method!=="POST")return reply(405);
 // Only a live owner key can register another device or revoke all devices.
 if(!await authorize(req.headers.get("Authorization"),now))return reply(401);
 if(new URL(req.url).searchParams.get("revoke")==="all"){
   await db.prepare("DELETE FROM owner_devices").run();
   return reply(204,"");
 }
 const k=hex(crypto.getRandomValues(new Uint8Array(32)));
 await db.prepare("DELETE FROM owner_devices WHERE expires<=? OR digest=? OR policy<>?")
   .bind(now,old?await hash(old):"",ownerCreativePolicy.digest).run();
 await db.prepare("INSERT INTO owner_devices(digest,policy,expires) VALUES(?,?,?)")
   .bind(await hash(k),ownerCreativePolicy.digest,now+age*1000).run();
 return reply(204,k);
}
