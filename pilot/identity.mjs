const issuer = "https://token.actions.githubusercontent.com";
const audience = "sub-rosa-ea-pilot";
const ownerId = "188167804";
const bindings = new Map([
  ["1262837216", ["benoitlub/clochette-lite", "Clochette"]],
  ["1290832352", ["benoitlub/poulpe-fiction", "Gérard"]],
  ["1250010833", ["benoitlub/blacklace-echo", "Aloisia"]],
]);
export const mailboxMembers = Object.freeze([...Array.from(bindings.values(), b=>b[1]), "Gérard II"]);
const decode = value => {
  if (!/^[\w-]+$/.test(value)) throw new Error("malformed-token");
  return Uint8Array.from(atob(value.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(value.length/4)*4,"=")), c => c.charCodeAt(0));
};
const parse = value => JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(decode(value)));
let cached;
async function githubKey(kid) {
  if (!cached || cached.until <= Date.now()) {
    const response = await fetch(issuer + "/.well-known/jwks", {signal:AbortSignal.timeout(8000)});
    if (!response.ok) throw new Error("issuer-unavailable");
    cached = {until:Date.now()+5*60000,keys:(await response.json()).keys};
  }
  return cached.keys.find(k=>k.kid===kid&&k.kty==="RSA"&&(!k.alg||k.alg==="RS256")&&(!k.use||k.use==="sig"));
}

export async function identity(header, key=githubKey, now=Math.floor(Date.now()/1000), denied=()=>{}, socialOnly=false, onScheduled=()=>{}) {
  if (!header?.startsWith("Bearer ") || header.length > 12000) return null;
  let stage="jwt-format";
  try {
    const [head, body, signature, extra] = header.slice(7).split(".");
    if (!head || !body || !signature || extra !== undefined) return null;
    const h=parse(head), p=parse(body);
    if (h.alg!=="RS256" || typeof h.kid!=="string" || h.kid.length>128 || h.crit !== undefined) return null;
    stage="claim-policy";
    const binding=bindings.get(p.repository_id);
    const repo=binding?.[0];
    const branch="refs/heads/main";
    const second=repo==="benoitlub/poulpe-fiction" && p.workflow_ref===`${repo}/.github/workflows/sub-rosa-gerard-ii.yml@${branch}`;
    const workflow=second?"sub-rosa-gerard-ii.yml":"sub-rosa-pilot.yml";
    const scheduled=p.event_name==="schedule";
    const eventAllowed=["push","workflow_dispatch"].includes(p.event_name) || (scheduled&&socialOnly&&["Clochette","Aloisia"].includes(binding?.[1]));
    if (!repo || p.iss!==issuer || p.aud!==audience || p.repository!==repo ||
        p.ref!==branch || p.repository_owner_id!==ownerId ||
        p.workflow_ref!==`${repo}/.github/workflows/${workflow}@${branch}` ||
        !eventAllowed ||
        ![p.exp,p.nbf,p.iat].every(Number.isSafeInteger) ||
        p.exp<=now || p.nbf>now+60 || p.iat>now+60 || p.iat<now-900 || p.exp-p.iat>900) { denied(stage); return null; }
    stage="issuer-key";
    const jwk=await key(h.kid);
    if (!jwk) { denied(stage); return null; }
    stage="signature";
    const imported=await crypto.subtle.importKey("jwk",jwk,{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["verify"]);
    if (!await crypto.subtle.verify("RSASSA-PKCS1-v1_5",imported,decode(signature),new TextEncoder().encode(head+"."+body))) { denied(stage); return null; }
    if(scheduled)onScheduled();
    return second?"Gérard II":binding[1];
  } catch {
    denied(stage);
    return null;
  }
}
