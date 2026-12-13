import {useEffect,useRef,useState} from "react";
import type {ChangeEvent, MutableRefObject} from "react";
type AudioGraph={context:AudioContext;source:MediaElementAudioSourceNode;analyser:AnalyserNode;bins:Uint8Array<ArrayBuffer>};
export function MatterAudio({open,active,onClose,bass}:{open:boolean;active:boolean;onClose:()=>void;bass:MutableRefObject<number>}){
 const player=useRef<HTMLAudioElement>(null), graph=useRef<AudioGraph|null>(null), fileUrl=useRef("");
 const [url,setUrl]=useState(""),[name,setName]=useState(""),[notice,setNotice]=useState("");
 const raf=useRef(0);
 function quiet(){cancelAnimationFrame(raf.current);bass.current=0;}
 useEffect(()=>{
  const media=player.current;
  return ()=>{
   cancelAnimationFrame(raf.current);bass.current=0;media?.pause();
   if(graph.current){graph.current.source.disconnect();graph.current.analyser.disconnect();void graph.current.context.close().catch(()=>{});}
   graph.current=null;if(fileUrl.current)URL.revokeObjectURL(fileUrl.current);
  };
 },[bass]);
 useEffect(()=>{
  if(!active){player.current?.pause();cancelAnimationFrame(raf.current);bass.current=0;if(fileUrl.current){URL.revokeObjectURL(fileUrl.current);fileUrl.current="";}setUrl("");setName("");}
 },[active,bass]);
 function choose(e:ChangeEvent<HTMLInputElement>){
  const f=e.currentTarget.files?.[0];if(!f)return;
  if((f.type&&!f.type.startsWith("audio/"))||f.size>40*1024*1024){setNotice("Choisis un fichier audio de moins de 40 Mo.");return;}
  player.current?.pause();quiet();if(fileUrl.current)URL.revokeObjectURL(fileUrl.current);
  fileUrl.current=URL.createObjectURL(f);setUrl(fileUrl.current);setName(f.name);setNotice("Appuie sur Lecture, puis retourne dans le volume.");
 }
 async function start(){
  const média=player.current;if(!média)return;
  try{
   if(!graph.current){
    const Context=window.AudioContext||(window as Window&{webkitAudioContext?:typeof AudioContext}).webkitAudioContext;
    if(!Context)throw Error("unsupported");
    const context=new Context();const source=context.createMediaElementSource(média),analyser=context.createAnalyser();
    analyser.fftSize=1024;analyser.smoothingTimeConstant=.72;source.connect(analyser);analyser.connect(context.destination);
    graph.current={context,source,analyser,bins:new Uint8Array(analyser.frequencyBinCount)};
   }
   const g=graph.current;await g.context.resume();
   if(graph.current!==g||média.paused)return;
   setNotice("Les créations réagissent aux basses.");
   cancelAnimationFrame(raf.current);
   function sample(){
    if(!g||média?.paused||graph.current!==g){bass.current=0;return;}
    g.analyser.getByteFrequencyData(g.bins);
    const last=Math.max(2,Math.min(8,Math.round(230*g.analyser.fftSize/g.context.sampleRate)));
    let total=0;for(let i=1;i<=last;i++)total+=g.bins[i]/255;
    bass.current+=(total/last-bass.current)*.22;raf.current=requestAnimationFrame(sample);
   }
   sample();
  }catch{setNotice("La musique peut jouer, mais l’analyse audio est indisponible sur ce navigateur.");}
 }
 return <section className="matter-audio" hidden={!open||!active} aria-label="Musique du volume">
  <div className="row"><strong>Musique du volume</strong><button onClick={onClose}>Retour au volume</button></div>
  <label>Choisir une musique locale<input type="file" accept="audio/*" aria-label="Choisir une musique locale" onChange={choose}/></label>
  {name&&<p className="hint">{name}</p>}
  <audio aria-label="Lecteur local du volume" controls src={url||undefined} hidden={!url} onPlay={()=>void start()} onPause={quiet} onEnded={quiet} onError={()=>{if(url)setNotice("Fichier illisible. Essaie un MP3 ou un WAV.");}} />
  <p className="hint" role="status">{notice||"Aucun fichier n’est envoyé. Pas de micro."}</p>
 </section>;
}
