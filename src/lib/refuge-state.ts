export type Anchor=[number,number,number,number];
export type Revision={assetId:string;createdAt:number};
export type Refuge={id:string;owner:string;title:string;at:Anchor;invited:string[];revisions:Revision[];active:number|null};
export type RefugeEvent=
 | {kind:"create";id:string;title:string;at:Anchor}
 | {kind:"invite"|"revoke";member:string}
 | {kind:"move";at:Anchor}
 | {kind:"accept";assetId:string;createdAt:number}
 | {kind:"restore";revision:number};
const anchor=(v:Anchor)=>Array.isArray(v)&&v.length===4&&v.every(n=>Number.isFinite(n)&&Math.abs(n)<=100000);
const identifier=(s:string)=>typeof s==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(s);
export function canVisit(r:Refuge,actor:string){return actor===r.owner||r.invited.includes(actor);}
export function evolve(r:Refuge|null,actor:string,e:RefugeEvent):Refuge{
 if(typeof actor!=="string"||!actor.trim()||actor.length>128)throw Error("Invalid actor");
 if(e.kind==="create"){
  if(r||!identifier(e.id)||typeof e.title!=="string"||!e.title.trim()||e.title.length>96||!anchor(e.at))throw Error("Invalid refuge");
  return {id:e.id,owner:actor,title:e.title.trim(),at:[...e.at],invited:[],revisions:[],active:null};
 }
 if(!r||r.owner!==actor)throw Error("Owner required");
 switch(e.kind){
 case "invite":if(typeof e.member!=="string"||!e.member.trim()||e.member.length>128||e.member===actor)throw Error("Invalid guest");return {...r,invited:[...new Set([...r.invited,e.member])]};
 case "revoke":return {...r,invited:r.invited.filter(x=>x!==e.member)};
 case "move":if(!anchor(e.at))throw Error("Invalid anchor");return {...r,at:[...e.at]};
 case "accept":if(!identifier(e.assetId)||!Number.isSafeInteger(e.createdAt)||e.createdAt<0)throw Error("Invalid revision");return {...r,revisions:[...r.revisions,{assetId:e.assetId,createdAt:e.createdAt}],active:r.revisions.length};
 case "restore":if(!Number.isInteger(e.revision)||e.revision<0||e.revision>=r.revisions.length)throw Error("Invalid revision");return {...r,active:e.revision};
 default:throw Error("Unknown event");
 }
}
