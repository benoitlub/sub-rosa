import type { Event } from "./sherlock-space";
const DB="sub-rosa-volume-v1";
function open():Promise<IDBDatabase>{
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open(DB,1);
  req.onupgradeneeded=()=>req.result.createObjectStore("journal",{autoIncrement:true});
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error("Le stockage local est occupé."));
 });
}
export async function events():Promise<Event[]>{
 const db=await open();
 try{return await new Promise((resolve,reject)=>{
  const req=db.transaction("journal").objectStore("journal").getAll();
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
 });} finally{db.close();}
}
export async function record(event:Event):Promise<void>{
 const db=await open();
 try{await new Promise<void>((resolve,reject)=>{
  const tx=db.transaction("journal","readwrite");tx.objectStore("journal").add(event);
  tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
 });}finally{db.close();}
}
