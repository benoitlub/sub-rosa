import {privateAuth} from "@/lib/owner-device";
import {useEffect,useRef,useState} from "react";
type Entry={day:string;activity:string;medium:string;n:number};
type Report={started:number;exported:number;baseline:Entry[];days:Entry[]};
type Work={owner:string;title:string;id:string;medium:string;score:number[];shared:number};
const label:Record<string,string>={draft:"Nouveaux textes et idées",revision:"Révisions de textes",studio:"Créations en atelier",journal:"Dépôts dans le journal",exhibit:"Mises en exposition",exchange:"Messages entre membres",review:"Retours sur ses œuvres",painting:"Peinture",interactive:"Œuvre interactive",music:"Musique",soundtrack:"Musique avec accompagnement",poem:"Poésie",motion:"Film",sculpture:"Sculpture",fiction:"Fiction",essay:"Essai",text:"Texte",drawing:"Dessin",feedback:"Avis",work:"Partage",conversation:"Conversation",collaboration:"Collaboration"};
const date=(v:number)=>new Date(v).toLocaleDateString("fr-FR",{timeZone:"UTC"});
const request=(path:string,key:string,signal:AbortSignal)=>fetch(path,{signal,...privateAuth(key),cache:"no-store",redirect:"error",referrerPolicy:"no-referrer"}).then(r=>{if(!r.ok)throw Error();return r;});
function ObjectView({work,token}:{work:Work;token:string}){
 const [url,setUrl]=useState(""),[failed,setFailed]=useState(false);
 const ref=useRef<HTMLImageElement>(null);
 useEffect(()=>{
  let blob="";const c=new AbortController();
  request("./viewer/exhibition/"+work.id+"?owner="+encodeURIComponent(work.owner),token,c.signal)
  .then(r=>r.blob()).then(b=>{if(!c.signal.aborted){blob=URL.createObjectURL(b);setUrl(blob);}}).catch(()=>{if(!c.signal.aborted)setFailed(true);});
  return ()=>{c.abort();if(blob)URL.revokeObjectURL(blob);};
 },[work,token]);
 const move=(x:number,y:number)=>{if(ref.current&&work.medium==="interactive")ref.current.style.transform="perspective(500px) rotateY("+x*30+"deg) rotateX("+(-y*30)+"deg) scale(1.09)";};
 return <article><h3>{work.title}</h3><p className="hint">{work.owner} · {label[work.medium]} · {date(work.shared)}</p>
 {failed?<p>Œuvre indisponible.</p>:!url?<p>Chargement…</p>:["music","soundtrack"].includes(work.medium)?<audio controls src={url} style={{width:"100%"}}/>:
 <div style={{overflow:"hidden",textAlign:"center"}}><img ref={ref} src={url} alt={work.title} style={{width:"min(100%, 300px)",transition:"transform .14s"}} onPointerMove={e=>{const b=e.currentTarget.parentElement!.getBoundingClientRect();move((e.clientX-b.left)/b.width-.5,(e.clientY-b.top)/b.height-.5);}} onPointerLeave={()=>move(0,0)}/>
 {work.medium==="interactive"&&<p><button onClick={()=>move(-.5,.2)}>Gauche</button> <button onClick={()=>move(0,0)}>Centre</button> <button onClick={()=>move(.5,.2)}>Droite</button></p>}</div>}
 </article>;
}
export function Gallery({token}:{token:string}){
 const [items,setItems]=useState<Work[]|null>(null),[failed,setFailed]=useState(false);
 useEffect(()=>{const c=new AbortController();request("./viewer/exhibition",token,c.signal).then(r=>r.json()).then(j=>setItems(j.items)).catch(()=>{if(!c.signal.aborted)setFailed(true);});return ()=>c.abort();},[token]);
 const [index,setIndex]=useState(0);
 if(failed)return <p>Exposition indisponible.</p>;
 if(!items)return <p>Ouverture…</p>;
 if(!items.length)return <p>Aucune étude exposée pour le moment.</p>;
 return <><ObjectView key={index} work={items[index]} token={token}/><p><button disabled={!index} onClick={()=>setIndex(index-1)}>Précédente</button> {index+1} / {items.length} <button disabled={index>=items.length-1} onClick={()=>setIndex(index+1)}>Suivante</button></p></>;
}
export function CreativeRecord({token}:{token:string}){
 const [r,set]=useState<Report|null>(null),[failed,fail]=useState(false),[year,choose]=useState(0);
 useEffect(()=>{const c=new AbortController();request("./owner/history",token,c.signal).then(res=>res.json()).then(set).catch(()=>{if(!c.signal.aborted)fail(true);});return ()=>c.abort();},[token]);
 if(failed)return <p>Historique indisponible. Vérifie ton accès propriétaire.</p>;
 if(!r)return <p>Lecture du registre…</p>;
 const stamp=(y:number)=>{const d=new Date(r.started);d.setUTCFullYear(d.getUTCFullYear()+y);return Date.parse(d.toISOString().slice(0,10));};
 const from=year?stamp(year-1):stamp(0),to=year?stamp(year):r.exported+1;
 const sum=(rows:Entry[],k:string,a=-Infinity,b=Infinity)=>rows.reduce((n,x)=>n+(x.activity===k&&Date.parse(x.day)>=a&&Date.parse(x.day)<b?x.n:0),0);
 const total=(key:string)=>sum(r.days,key,from,to)-sum(r.baseline,key,from,to);
 function download(){
  const url=URL.createObjectURL(new Blob([JSON.stringify(r,null,2)],{type:"application/json"}));
  const link=document.createElement("a");link.href=url;link.download="sub-rosa-"+new Date().toISOString().slice(0,10)+".json";link.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
 }
 const kinds=["draft","revision","studio","review","journal","exhibit","exchange"];
 const media=[...new Set(r.days.filter(x=>["draft","studio"].includes(x.activity)).map(x=>x.medium))];
 return <>
 <p>Début du suivi le {date(r.started)} · relevé du {date(r.exported)} (UTC)</p>
 <label>Période <select value={year} onChange={e=>choose(Number(e.target.value))} style={{background:"#201823",color:"white",padding:6}}>
 <option value={0}>Depuis le démarrage</option>
 {Array.from({length:Math.max(10,new Date(r.exported).getUTCFullYear()-new Date(r.started).getUTCFullYear()+1)},(_,i)=><option key={i} value={i+1} disabled={stamp(i)>r.exported}>Année {i+1} · {date(stamp(i))}</option>)}
 </select></label>
 <table style={{width:"100%",textAlign:"left",fontVariantNumeric:"tabular-nums",marginBlock:"1rem"}}><thead><tr><th>Activité</th><th>Avant</th><th>Période</th></tr></thead>
 <tbody>{kinds.map(k=><tr key={k}><td>{label[k]}</td><td>{k==="review"?"—":sum(r.baseline,k)}</td><td>{total(k)}</td></tr>)}</tbody></table>
 <p className="hint">« Avant » reprend les traces conservées avant le démarrage. Les anciens avis privés ne sont pas reconstitués. L’année en cours est partielle. Un dépôt peut correspondre à un travail déjà compté en atelier.</p>
 {media.length>0&&<><h3>Textes et créations par discipline</h3>{media.map(k=>{const count=(rows:Entry[])=>rows.filter(x=>x.medium===k&&["draft","studio"].includes(x.activity)&&Date.parse(x.day)>=from&&Date.parse(x.day)<to).reduce((s,x)=>s+x.n,0);return <p key={k}>{label[k]||k} · {count(r.days)-count(r.baseline)}</p>;})}</>}
 <button onClick={download}>Exporter les compteurs quotidiens (JSON)</button>
 </>;
}
