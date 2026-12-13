import { readCreation, type Creation } from "./sherlock-space";

export const privateViewer = import.meta.env.VITE_SUB_ROSA_PRIVATE_VIEWER === "1";
const storageName = "sub-rosa-private-visit-v1";
const ownerStorageName = "sub-rosa-owner-once-v1";
const isKey = (s: string) => /^[A-Za-z0-9_-]{43}$/.test(s);

// Only enabled in the build served on the dedicated, isolated Worker origin.
export function readViewerKey(): string {
  if (!privateViewer) return "";
  const parsed = /^#visit=([A-Za-z0-9_-]{43})(?:&depot=([A-Za-z0-9_-]{43}))?$/.exec(location.hash);
  if (parsed) {
    const [,fromLink,owner] = parsed;
    if (owner) try { sessionStorage.setItem(ownerStorageName, owner); } catch { /* ephemeral only */ }
    history.replaceState(null, "", location.pathname + location.search);
    try { sessionStorage.setItem(storageName, fromLink); } catch { /* ephemeral only */ }
    return fromLink;
  }
  try {
    const saved = sessionStorage.getItem(storageName) ?? "";
    return isKey(saved) ? saved : "";
  } catch { return ""; }
}

export function forgetViewerKey() {
  try { sessionStorage.removeItem(storageName); sessionStorage.removeItem(ownerStorageName); } catch { /* already unavailable */ }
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
  if (!isKey(key)) throw new ClosedVisit();
  const response = await fetch("./viewer/events", {
    signal, headers: { Authorization: "Bearer " + key }, cache:"no-store",
    redirect:"error", credentials:"omit", referrerPolicy:"no-referrer",
  });
  if (response.status === 401) throw new ClosedVisit();
  if (!response.ok) throw Error("Journal temporairement indisponible.");
  return visitorCreations(await response.json());
}

export function readOwnerKey():string {
  if(!privateViewer)return "";
  try{const key=sessionStorage.getItem(ownerStorageName)??"";return isKey(key)?key:"";}catch{return "";}
}
export function forgetOwnerKey(){try{sessionStorage.removeItem(ownerStorageName);}catch{/* unavailable */}}

export async function publishOwnerQuote(key:string,item:{title:string;text:string;at:number[]}){
  const response=await fetch("./owner/first-trace",{method:"POST",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},
    body:JSON.stringify({kind:"CREATE",payload:{...item,kind:"text"}}),cache:"no-store",redirect:"error",credentials:"omit",referrerPolicy:"no-referrer"});
  if(response.status===401)throw Error("Ce lien de dépôt n’est plus valide.");
  if(response.status===409)throw Error("Une citation de Benoît est déjà dans ce volume. Elle n’a pas été modifiée.");
  if(!response.ok)throw Error("Le dépôt a échoué. Ton texte est toujours dans le formulaire.");
}
