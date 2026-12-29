import {viewerPolicy,ownerReadPolicy} from "./viewer-policy.mjs";

export async function mayView(header, now=Date.now(), policy=viewerPolicy) {
  // Permit no JWT/member impersonation through this separate, read-only path.
  const key=/^Bearer ([A-Za-z0-9_-]{43})$/.exec(header||"")?.[1];
  if (!key||!(/^[a-f0-9]{64}$/.test(policy.digest))||(policy.permanent!==true&&!(now<Date.parse(policy.expires)))) return false;
  const bytes=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(key)));
  let difference=0;
  for(let i=0;i<32;i++) difference|=bytes[i]^parseInt(policy.digest.slice(2*i,2*i+2),16);
  return difference===0;
}

// Only the two authorized reading capabilities are accepted here. No write scope.
export async function mayRead(header, now=Date.now(), policies=[viewerPolicy,ownerReadPolicy]) {
  for (const policy of policies) if (await mayView(header,now,policy)) return true;
  return false;
}
