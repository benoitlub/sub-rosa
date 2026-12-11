import {evolve,canVisit} from "./refuge-state.ts";
import type {Refuge,RefugeEvent} from "./refuge-state";
type Row={payload:string;version:number};
type Statement={bind(...values:unknown[]):Statement;first<T>():Promise<T|null>;run():Promise<{meta:{changes:number}}>};
type DB={prepare(sql:string):Statement};
export const refugeSchema="CREATE TABLE IF NOT EXISTS club_refuges (id TEXT PRIMARY KEY, owner TEXT NOT NULL, payload TEXT NOT NULL, version INTEGER NOT NULL)";
export function refugeRepository(db:DB){
 const load=async(id:string)=>db.prepare("SELECT payload,version FROM club_refuges WHERE id=?").bind(id).first<Row>();
 return {
 async read(id:string,actor:string){
  const row=await load(id);if(!row)return null;
  const refuge=JSON.parse(row.payload) as Refuge;
  return canVisit(refuge,actor)?{refuge,version:row.version}:null;
 },
 async change(id:string,actor:string,event:RefugeEvent,expected:number|null){
  const row=await load(id);
  if(event.kind==="create"){
   if(row||expected!==null||event.id!==id)throw Error("Conflict");
   const refuge=evolve(null,actor,event);
   const result=await db.prepare("INSERT OR IGNORE INTO club_refuges(id,owner,payload,version) VALUES(?,?,?,1)").bind(id,actor,JSON.stringify(refuge)).run();
   if(result.meta.changes!==1)throw Error("Conflict");
   return {refuge,version:1};
  }
  if(!row)throw Error("Not found");
  const previous=JSON.parse(row.payload) as Refuge;
  if(previous.owner!==actor)throw Error("Not found");
  if(row.version!==expected)throw Error("Conflict");
  const refuge=evolve(previous,actor,event);
  const result=await db.prepare("UPDATE club_refuges SET payload=?,version=version+1 WHERE id=? AND owner=? AND version=?").bind(JSON.stringify(refuge),id,actor,expected).run();
  if(result.meta.changes!==1)throw Error("Conflict");
  return {refuge,version:row.version+1};
 }
 };
}
