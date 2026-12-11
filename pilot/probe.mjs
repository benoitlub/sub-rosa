import {identity} from "./identity.mjs";
// Runs in each agent's own named main workflow. No creative content is sent.
const runner=process.env.ACTIONS_ID_TOKEN_REQUEST_URL;
const credential=process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
const check=process.argv[2];
if(!runner||!credential||!["Clochette","Gérard","Aloisia","Gérard II"].includes(check)) throw Error("missing probe configuration");
const idUrl=new URL(runner);
idUrl.searchParams.set("audience","sub-rosa-ea-pilot");
const exchanged=await fetch(idUrl,{headers:{Authorization:"Bearer "+credential},redirect:"error",signal:AbortSignal.timeout(10000)});
if(!exchanged.ok) throw Error("github-identity:"+exchanged.status);
const token=(await exchanged.json()).value;
if(typeof token!=="string"||!token.includes("."))throw Error("missing github identity");
const base="https://sub-rosa-ea.benoitlubert.workers.dev";
if(await identity("Bearer "+token)!==check) {
  // Report only non-secret claim facts, never the token or signature.
  const p=JSON.parse(Buffer.from(token.split(".")[1],"base64url").toString("utf8"));
  const h=JSON.parse(Buffer.from(token.split(".")[0],"base64url").toString("utf8"));
  const safe={issuerOk:p.iss==="https://token.actions.githubusercontent.com",audienceOk:p.aud==="sub-rosa-ea-pilot",
    ownerOk:p.repository_owner_id==="188167804",repoIdOk:p.repository_id===(check==="Clochette"?"1262837216":check==="Aloisia"?"1250010833":"1290832352"),
    workflowOk:p.workflow_ref===p.repository+"/.github/workflows/"+(check==="Gérard II"?"sub-rosa-gerard-ii.yml":"sub-rosa-pilot.yml")+"@refs/heads/main",
    branchOk:p.ref==="refs/heads/main",eventOk:["push","workflow_dispatch"].includes(p.event_name),
    iatAge:Math.round(Date.now()/1000)-p.iat,nbfDelta:p.nbf-Math.round(Date.now()/1000),lifetime:p.exp-p.iat,algorithmOk:h.alg==="RS256"};
  console.error(JSON.stringify(safe));
  throw Error("local identity verification rejected");
}
async function request(path,method="GET") {
  const r=await fetch(base+path,{method,headers:{Authorization:"Bearer "+token},redirect:"error",signal:AbortSignal.timeout(12000)});
  if(!r.ok)throw Error(path+":"+r.status+":"+(r.headers.get("x-sub-rosa-check")??"unclassified"));
  const p=await r.json();
  if(p.actor!==check)throw Error("unexpected actor");
  return p;
}
await request("/presence","POST");
const presence=await request("/presence");
const feed=await request("/events");
if(!presence.members.some(row=>row.actor===check)||!Array.isArray(feed.events))throw Error("private roundtrip unconfirmed");
console.log(JSON.stringify({actor:check,verified:true,peerSeen:presence.members.some(row=>row.actor!==check),creativePosts:0}));
