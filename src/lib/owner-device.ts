export const DEVICE="remembered-device";

export function privateAuth(key:string):{headers:Record<string,string>,credentials:RequestCredentials}{
 return key===DEVICE
  ? {headers:{"X-Sub-Rosa-Device":"1"},credentials:"same-origin"}
  : {headers:{Authorization:"Bearer "+key},credentials:"omit"};
}

export async function deviceAction(action:"add"|"forget"|"revoke",key=""){
 const headers:Record<string,string>={"X-Sub-Rosa-Device":"1"};
 if(action!=="forget"){
  if(!/^[A-Za-z0-9_-]{43}$/.test(key))throw Error("Code propriétaire requis");
  headers.Authorization="Bearer "+key;
 }
 const r=await fetch("./owner/device"+(action==="revoke"?"?revoke=all":""),{
  method:action==="forget"?"DELETE":"POST",headers,redirect:"error",cache:"no-store",
  credentials:"same-origin",referrerPolicy:"no-referrer"
 });
 if(r.status!==204)throw Error("Opération indisponible");
}
