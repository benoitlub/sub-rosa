const members=["Pattou","Clochette","Cata R6","Aloisia","Gérard","L’autre Gérard","La Feulette tachetée","La Fée Belette","Le Feuch"];
const json=(v,status=200)=>Response.json(v,{status,headers:{"Cache-Control":"no-store"}});
export default {async fetch(req,env){
 const url=new URL(req.url);
 if(url.pathname==="/health")return json({ok:true});
 const token=req.headers.get("Authorization")?.replace(/^Bearer /,"");
 let keys;try{keys=JSON.parse(env.EA_KEYS)}catch{return json({error:"Gateway not configured"},503)}
 const actor=members.find(m=>typeof keys[m]==="string"&&keys[m].length>=32&&keys[m]===token);
 if(!actor)return json({error:"Unauthorized"},401);
 if(req.method==="GET"&&url.pathname==="/events"){
 const after=Math.max(0,Number(url.searchParams.get("after"))||0);
 const rows=await env.DB.prepare("SELECT seq,actor,kind,payload,created FROM events WHERE seq>? ORDER BY seq LIMIT 100").bind(after).all();
 return json({actor,events:rows.results.map(r=>({...r,payload:JSON.parse(r.payload)}))});
 }
 if(req.method!=="POST"||url.pathname!=="/events")return json({error:"Not found"},404);
 const raw=await req.text();if(raw.length>4100000)return json({error:"Too large"},413);
 let body;try{body=JSON.parse(raw)}catch{return json({error:"Invalid JSON"},400)}
 if(!body||!["ENTER","LEAVE","CREATE","REACT","INVITE","REMEMBER","REFUGE_CREATE","REFUGE_UPDATE","REFUGE_VISIT"].includes(body.kind)||!body.payload||typeof body.payload!=="object")return json({error:"Invalid event"},400);
 if(body.kind==="CREATE"){
 const p=body.payload;
 if(!Array.isArray(p.at)||p.at.length!==4||!p.at.every(n=>typeof n==="number"&&Number.isFinite(n)&&Math.abs(n)<=100000)||typeof p.title!=="string"||!p.title.trim()||p.title.length>96||typeof p.text!=="string"||!p.text.trim()||p.text.length>2400)return json({error:"Invalid text creation"},400);
 body.payload={id:crypto.randomUUID(),author:actor,kind:"text",title:p.title,text:p.text,at:p.at,created:Date.now()};
 }
 if(body.kind==="INVITE"&&(!Array.isArray(body.payload.members)||body.payload.members.length!==2||new Set(body.payload.members).size!==2||body.payload.members.some(m=>m===actor||!members.includes(m))))return json({error:"Invalid invitation"},400);
 if(body.kind==="REFUGE_CREATE"||body.kind==="REFUGE_UPDATE"){
 const p=body.payload;
 if(typeof p.name!=="string"||!p.name.trim()||p.name.length>96||typeof p.description!=="string"||p.description.length>2400||!Array.isArray(p.at)||p.at.length!==4||!p.at.every(n=>typeof n==="number"&&Number.isFinite(n)&&Math.abs(n)<=100000)||!["open","invitation","closed"].includes(p.access))return json({error:"Invalid refuge"},400);
 // Only the authenticated owner can define their own refuge. Private content is not stored in the shared journal.
 const refuge={owner:actor,name:p.name,description:p.description,at:p.at,access:p.access,updated:Date.now()};
 await env.DB.prepare("INSERT INTO refuges(owner,payload,access) VALUES(?,?,?) ON CONFLICT(owner) DO UPDATE SET payload=excluded.payload,access=excluded.access").bind(actor,JSON.stringify(refuge),p.access).run();
 return json({ok:true,refuge},200);
 }
 if(body.kind==="REFUGE_VISIT"){
 const owner=body.payload.owner;
 if(!members.includes(owner))return json({error:"Unknown refuge"},400);
 const row=await env.DB.prepare("SELECT payload,access FROM refuges WHERE owner=?").bind(owner).first();
 if(!row)return json({error:"Not found"},404);
 if(owner!==actor&&row.access!=="open")return json({error:"Refuge not open"},403);
 return json({refuge:JSON.parse(row.payload)});
 }
 if(body.kind!=="CREATE"&&raw.length>16000)return json({error:"Too large"},413);
 const result=await env.DB.prepare("INSERT INTO events(actor,kind,payload,created) VALUES(?,?,?,?)").bind(actor,body.kind,JSON.stringify(body.payload),Date.now()).run();
 return json({ok:true,seq:result.meta.last_row_id,actor},201);
}};