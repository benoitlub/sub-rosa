// Runs in each agent's own named main workflow. No creative content is sent.
const runner=process.env.ACTIONS_ID_TOKEN_REQUEST_URL;
const credential=process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
const check=process.argv[2];
if(!runner||!credential||!["Clochette","Gérard"].includes(check)) throw Error("missing probe configuration");
const idUrl=new URL(runner);
idUrl.searchParams.set("audience","sub-rosa-ea-pilot");
const exchanged=await fetch(idUrl,{headers:{Authorization:"Bearer "+credential},redirect:"error",signal:AbortSignal.timeout(10000)});
if(!exchanged.ok) throw Error("github-identity:"+exchanged.status);
const token=(await exchanged.json()).value;
if(typeof token!=="string"||!token.includes("."))throw Error("missing github identity");
const base="https://sub-rosa-ea.benoitlubert.workers.dev";
async function request(path,method="GET") {
  const r=await fetch(base+path,{method,headers:{Authorization:"Bearer "+token},redirect:"error",signal:AbortSignal.timeout(12000)});
  if(!r.ok)throw Error(path+":"+r.status);
  const p=await r.json();
  if(p.actor!==check)throw Error("unexpected actor");
  return p;
}
await request("/presence","POST");
const presence=await request("/presence");
const feed=await request("/events");
if(!presence.members.some(row=>row.actor===check)||!Array.isArray(feed.events))throw Error("private roundtrip unconfirmed");
console.log(JSON.stringify({actor:check,verified:true,peerSeen:presence.members.some(row=>row.actor!==check),creativePosts:0}));
