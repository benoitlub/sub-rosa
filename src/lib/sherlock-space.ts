/** SUB ROSA: explicit commands, replay and validation. No agents are simulated as connected. */
export const MEMBERS = ["Sherlock","Clochette","Cata R6","Aloisia","Gérard","L’autre Gérard","La Feulette tachetée","La Fée Belette","Le Feuch"] as const;
export type Member = typeof MEMBERS[number];
export const AUTHOR_NAMES = ["Visiteur", "Benoît", ...MEMBERS, "Gérard II"] as const;
export type Author = typeof AUTHOR_NAMES[number];
export type Vec4 = [number,number,number,number];
export type Vec3 = [number,number,number];
export const MIME=/^(image\/(png|jpeg|webp|gif|avif)|video\/(mp4|webm|ogg|quicktime)|audio\/(mpeg|mp4|aac|ogg|wav|x-wav|webm|flac))$/i;
export const MAX_FILE=3_000_000;
export type Shape="orb"|"crystal"|"ring";
export type Creation = { id:string; at:Vec4; author:Author; title:string; created:number } & (
 {kind:"text"; text:string} | {kind:"image-link"; url:string} | {kind:"media"|"drawing"; mime:string; data:string} | {kind:"object"; shape:Shape; color:string});
export type Group = {id:string; members:[Member,Member,Member]; at:Vec4; opened:number};
export type Event = {type:"place"; item:Creation} | {type:"move"; id:string; at:Vec4} |
 {type:"gather"; group:Group} | {type:"disperse"; id:string};
export type Space = {items:Creation[]; groups:Group[]};
export const initialSpace = ():Space=>({items:[],groups:[]});
export function validPosition(at:unknown): at is Vec4 {
 return Array.isArray(at)&&at.length===4&&at.every(n=>typeof n==="number"&&Number.isFinite(n)&&Math.abs(n)<=100_000);
}
export function readCreation(raw:unknown):Creation {
 if(!raw||typeof raw!=="object")throw Error("Création illisible.");
 const c=raw as Record<string,unknown>;
 if(typeof c.id!=="string"||!c.id||c.id.length>120||!validPosition(c.at)||!AUTHOR_NAMES.includes(c.author as Author)||
    typeof c.title!=="string"||!c.title.trim()||c.title.length>96||typeof c.created!=="number"||!Number.isFinite(c.created)||c.created<0||c.created>8.64e15)throw Error("Métadonnées invalides.");
 const base={ id:c.id, at:[...c.at] as Vec4, author:c.author as Author, title:c.title, created:c.created };
 if(c.kind==="text"&&typeof c.text==="string"&&c.text.trim()&&c.text.length<=2400)return {...base,kind:c.kind,text:c.text};
 if(c.kind==="image-link"&&typeof c.url==="string"&&c.url.length<=2048){const u=new URL(c.url);if(u.protocol==="https:"&&!u.username&&!u.password&&!u.port)return {...base,kind:c.kind,url:u.href};}
 if(c.kind==="object"&&["orb","crystal","ring"].includes(String(c.shape))&&typeof c.color==="string"&&/^#[a-f0-9]{6}$/i.test(c.color))return {...base,kind:c.kind,shape:c.shape as Shape,color:c.color};
 if((c.kind==="media"||c.kind==="drawing")&&typeof c.mime==="string"&&MIME.test(c.mime)&&
    (c.kind!=="drawing"||c.mime==="image/png")&&typeof c.data==="string"&&c.data.length<=(MAX_FILE*4/3+200)&&
    c.data.startsWith("data:"+c.mime+";base64,")&&/^[A-Za-z0-9+/]+={0,2}$/.test(c.data.slice(c.data.indexOf(",")+1)))return {...base,kind:c.kind,mime:c.mime,data:c.data};
 throw Error("Type de création ou de fichier non accepté.");
}
export function apply(state:Space,e:Event):Space {
 if(e.type==="place"){const item=readCreation(e.item);if(state.items.some(i=>i.id===item.id))throw Error("Cette création est déjà ici.");return {...state,items:[...state.items,item]};}
 if(e.type==="move"){if(!validPosition(e.at)||!state.items.some(i=>i.id===e.id))throw Error("Position de dépôt invalide.");return {...state,items:state.items.map(i=>i.id===e.id?{...i,at:[...e.at] as Vec4}:i)};}
 if(e.type==="gather"){
  const g=e.group;
  if(!g||typeof g.id!=="string"||!g.id||state.groups.some(a=>a.id===g.id)||!validPosition(g.at)||g.members.length!==3||new Set(g.members).size!==3||g.members.some(m=>!MEMBERS.includes(m))||!Number.isFinite(g.opened))throw Error("Choisis trois membres distincts.");
  // A member is present in only one constellation. A new constellation dissolves the affected old ones.
  return {...state,groups:[...state.groups.filter(a=>!a.members.some(m=>g.members.includes(m))),{...g,members:[...g.members],at:[...g.at]}]};
 }
 if(e.type==="disperse")return {...state,groups:state.groups.filter(g=>g.id!==e.id)};
 throw Error("Événement inconnu.");
}
export const replay=(events:readonly Event[]):Space=>events.reduce(apply,initialSpace());
const rotate=(a:number,b:number,q:number):[number,number]=>[a*Math.cos(q)-b*Math.sin(q),a*Math.sin(q)+b*Math.cos(q)];
export function project(at:Vec4,angle:number):Vec4 {
 const [x,w1]=rotate(at[0],at[3],angle);
 const [y,w2]=rotate(at[1],w1,angle*.36);
 return [x,y,at[2],w2];
}
export function unproject(at:Vec4,angle:number):Vec4 {
 const [y,w1]=rotate(at[1],at[3],-angle*.36);
 const [x,w]=rotate(at[0],w1,-angle);
 return [x,y,at[2],w];
}
export function neighborhood(w:number,slice:number):number {
 return Math.max(0,1-Math.abs(w-slice)/2.75);
}
export const exportCreation=(item:Creation)=>JSON.stringify({format:"sub-rosa.creation.v1",item},null,2);
export function importCreation(text:string):Creation{
 if(text.length>4_100_000)throw Error("Fichier Sub Rosa trop volumineux.");
 const raw=JSON.parse(text);
 if(!raw||raw.format!=="sub-rosa.creation.v1")throw Error("Ce fichier n’est pas une création Sub Rosa.");
 return readCreation(raw.item);
}
