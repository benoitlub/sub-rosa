import {DEVICE,privateAuth} from "./owner-device";
import { readCreation, type Creation } from "./sherlock-space";

export const privateViewer = import.meta.env.VITE_SUB_ROSA_PRIVATE_VIEWER === "1";
const storageName = "sub-rosa-private-visit-v1";
const ownerStorageName = "sub-rosa-owner-once-v1";
const isKey = (s: string) => /^[A-Za-z0-9_-]{43}$/.test(s);

let currentViewer="",currentOwner="";
export function parseVisitFragment(hash:string): {viewer:string;owner:string}|null {
  const combined=/^#entree=([A-Za-z0-9_-]{43})[.]([A-Za-z0-9_-]{43})$/.exec(hash);
  const legacy=/^#visit=([A-Za-z0-9_-]{43})(?:&(amp;)?depot=([A-Za-z0-9_-]{43}))?$/.exec(hash);
  if(combined)return {viewer:combined[1],owner:combined[2]};
  return legacy?{viewer:legacy[1],owner:legacy[3]??""}:null;
}
// Enabled only on the dedicated private origin; secrets never enter the query or history.
export function readViewerKey(): string {
  if (!privateViewer) return "";
  const parsed=parseVisitFragment(location.hash);
  if(parsed) {
    currentViewer=parsed.viewer;
    if(parsed.owner)rememberOwnerKey(parsed.owner);else forgetOwnerKey();
    try { sessionStorage.setItem(storageName, parsed.viewer); } catch { /* memory stays available */ }
    history.replaceState(null,"",location.pathname+location.search);
    return currentViewer;
  }
  if(currentViewer)return currentViewer;
  try { const saved=sessionStorage.getItem(storageName)??"";return isKey(saved)?saved:""; }
  catch { return ""; }
}

export function forgetViewerKey() {
  currentViewer="";
  forgetOwnerKey();
  try { sessionStorage.removeItem(storageName); } catch { /* already unavailable */ }
}

export class ClosedVisit extends Error {}

export function visitorCreations(value: unknown): Creation[] {
  const events = (value as {events?: unknown})?.events;
  if (!Array.isArray(events) || events.length > 100) throw Error("Réponse du journal invalide.");
  const items = new Map<string, Creation>();
  for (const row of events) {
    if (!row || row.kind !== "CREATE" || !["Clochette","Gérard","Cata R6","Aloisia","Gérard II","Benoît"].includes(row.actor)) continue;
    try {
      const item = readCreation(row.payload);
      if ((item.kind === "text" || item.kind === "drawing" || item.kind === "image-link") && item.author === row.actor) items.set(item.id, item);
    } catch { /* ignore only the malformed creation */ }
  }
  return [...items.values()];
}

export async function readPrivateCreations(key: string, signal: AbortSignal) {
  if (key!==DEVICE&&!isKey(key)) throw new ClosedVisit();
  const response = await fetch("./viewer/events", {
    signal, ...privateAuth(key), cache:"no-store",
    redirect:"error", referrerPolicy:"no-referrer",
  });
  if (response.status === 401) throw new ClosedVisit();
  if (!response.ok) throw Error("Journal temporairement indisponible.");
  return visitorCreations(await response.json());
}

export function readOwnerKey():string {
  if(!privateViewer)return "";
  if(currentOwner)return currentOwner;
  try{const key=sessionStorage.getItem(ownerStorageName)??"";return isKey(key)?key:"";}catch{return "";}
}
export function rememberOwnerKey(key:string){
  currentOwner=key;
  try{sessionStorage.setItem(ownerStorageName,key);}catch{/* memory stays available */}
}
export function forgetOwnerKey(){currentOwner="";try{sessionStorage.removeItem(ownerStorageName);}catch{/* unavailable */}}
export function ownerCode(input:string):string {
  const value=input.trim();
  if(isKey(value))return value;
  try {
    const url=new URL(value);
    if(url.origin!==location.origin)return "";
    return parseVisitFragment(url.hash)?.owner??"";
  }catch{return "";}
}
export async function verifyOwnerCode(key:string) {
  const result=await fetch("./owner/access",{...privateAuth(key),cache:"no-store",
    redirect:"error",referrerPolicy:"no-referrer"});
  if(result.status!==204&&result.status!==401)throw Error("Vérification indisponible");
  return result.status===204;
}

type OwnerContent={kind:"text";text:string}|{kind:"drawing";mime:"image/png";data:string}|{kind:"image-link";url:string};
export type OwnerCreation=OwnerContent&{title:string;at:number[];clientId:string};
export async function publishOwnerCreation(key:string,item:OwnerCreation){
  const response=await fetch("./owner/creations",{method:"POST",...privateAuth(key),headers:{...privateAuth(key).headers,"Content-Type":"application/json"},
    body:JSON.stringify({kind:"CREATE",payload:item}),cache:"no-store",redirect:"error",referrerPolicy:"no-referrer"});
  if(response.status===401)throw Error("Ce lien de dépôt n’est plus valide.");
  if(response.status===429)throw Error("La limite quotidienne de dépôts est atteinte.");
  if(response.status===400)throw Error("Ce texte, cette image ou ce lien ne peut pas être déposé.");
  if(!response.ok)throw Error("Le dépôt a échoué. Ta création est toujours dans le formulaire.");
  const receipt=await response.json();
  if(receipt.actor!=="Benoît"||typeof receipt.id!=="string")throw Error("Dépôt non confirmé. Tu peux réessayer sans créer de doublon.");
  return receipt.id as string;
}
