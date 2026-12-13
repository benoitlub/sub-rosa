import {useEffect,useRef,useState} from "react";
import type {ChangeEvent, MutableRefObject} from "react";
import {audioEnvelope,demoWav,matterSignal} from "@/lib/matter-signal";
import {spectrumBands,silentBands} from "@/lib/photism-engine";
import type {Bands} from "@/lib/photism-engine";
type AudioGraph={context:AudioContext;source:MediaElementAudioSourceNode;analyser:AnalyserNode;bins:Uint8Array<ArrayBuffer>;wave:Uint8Array<ArrayBuffer>};
export function MatterAudio({open,active,onClose,bass,bands}:{open:boolean;active:boolean;onClose:()=>void;bass:MutableRefObject<number>;bands:MutableRefObject<Bands>}){
 const player=useRef<HTMLAudioElement>(null), graph=useRef<AudioGraph|null>(null), fileUrl=useRef(""),meter=useRef<HTMLMeterElement>(null);
 const [name,setName]=useState(""),[notice,setNotice]=useState(""),[playing,setPlaying]=useState(false);
 const raf=useRef(0), operation=useRef(0);
 function quiet(){cancelAnimationFrame(raf.current);bass.current=0;bands.current=silentBands();if(meter.current)meter.current.value=0;}
 useEffect(()=>{
  const media=player.current;
  return ()=>{
   operation.current++;cancelAnimationFrame(raf.current);bass.current=0;bands.current=silentBands();media?.pause();
   if(graph.current){graph.current.source.disconnect();graph.current.analyser.disconnect();void graph.current.context.close().catch(()=>{});}
   graph.current=null;if(fileUrl.current)URL.revokeObjectURL(fileUrl.current);
  };
 },[bass,bands]);
 useEffect(()=>{
  if(!active){
   operation.current++;player.current?.pause();quiet();setPlaying(false);
   if(fileUrl.current){URL.revokeObjectURL(fileUrl.current);fileUrl.current="";}setName("");
  }
 },[active,bass,bands]);
 function useClip(clip:Blob,label:string){
  const media=player.current;if(!media)return;
  operation.current++;media.pause();quiet();if(fileUrl.current)URL.revokeObjectURL(fileUrl.current);
  fileUrl.current=URL.createObjectURL(clip);media.src=fileUrl.current;media.load();setName(label);
 }
 function choose(e:ChangeEvent<HTMLInputElement>){
  const f=e.currentTarget.files?.[0];e.currentTarget.value="";if(!f)return;
  if((f.type&&!f.type.startsWith("audio/")&&!/\.(mp3|wav|m4a|aac|ogg|opus|flac|webm)$/i.test(f.name))||f.size>40*1024*1024){setNotice("Choisis un fichier audio de moins de 40 Mo.");return;}
  useClip(f,f.name);setNotice("Appuie sur Lecture, puis retourne dans le volume.");
 }
 async function start(){
  const media=player.current;if(!media||!fileUrl.current)return;
  const op=++operation.current;
  try{
   if(!graph.current){
    const Context=window.AudioContext||(window as Window&{webkitAudioContext?:typeof AudioContext}).webkitAudioContext;
    if(!Context)throw Error("unsupported");
    const context=new Context();const analyser=context.createAnalyser();
    analyser.fftSize=2048;analyser.smoothingTimeConstant=.24;analyser.minDecibels=-85;analyser.maxDecibels=-18;
    const source=context.createMediaElementSource(media);
    source.connect(analyser);analyser.connect(context.destination);
    graph.current={context,source,analyser,bins:new Uint8Array(analyser.frequencyBinCount),wave:new Uint8Array(analyser.fftSize)};
   }
   const g=graph.current;
   // Both unlock operations happen synchronously in the same Android tap.
   const resume=g.context.resume(),play=media.play();
   await Promise.all([resume,play]);
   if(operation.current!==op||graph.current!==g||media.paused)return;
   setPlaying(true);setNotice("Le niveau ci-dessous suit le morceau. Tu peux revenir dans le volume sans couper le son.");
   quiet();
   function sample(){
    if(!g||media?.paused||operation.current!==op||graph.current!==g){quiet();return;}
    g.analyser.getByteFrequencyData(g.bins);g.analyser.getByteTimeDomainData(g.wave);
    bands.current=spectrumBands(g.bins,g.context.sampleRate,g.analyser.fftSize);
    bass.current=audioEnvelope(bass.current,matterSignal(g.wave,g.bins,g.context.sampleRate,g.analyser.fftSize));
    if(meter.current)meter.current.value=bass.current;
    raf.current=requestAnimationFrame(sample);
   }
   sample();
  }catch{if(operation.current===op){media.pause();quiet();setPlaying(false);setNotice("Impossible de lancer l’analyse. Essaie le rythme test ou un fichier MP3/WAV.");}}
 }
 const paused=()=>{setPlaying(false);quiet();};
 return <section className="matter-audio" hidden={!open||!active} aria-label="Musique du volume">
  <div className="row"><strong>Musique du volume</strong><button onClick={onClose}>Retour au volume</button></div>
  <label>Choisir une musique locale<input type="file" accept="audio/*,.mp3,.wav,.m4a,.flac,.opus" aria-label="Choisir une musique locale" onChange={choose}/></label>
  {name&&<p className="hint">{name}</p>}
  <div className="row">
   <button disabled={!name} onClick={()=>playing?player.current?.pause():void start()}>{playing?"Pause":"Lecture"}</button>
   <button onClick={()=>{useClip(demoWav(),"Rythme de SUB ROSA");void start();}}>Tester le rythme</button>
  </div>
  <meter ref={meter} min={0} max={1}  aria-label="Niveau sonore détecté" />
  <audio aria-hidden="true" ref={player} hidden preload="metadata" onPause={paused} onEnded={paused} onError={()=>{if(fileUrl.current)setNotice("Fichier illisible. Essaie un MP3 ou un WAV.");}} />
  <p className="hint" role="status">{notice||"Les particules réagissent au lecteur de ce volume, pas à une autre appli. Pas de micro ni d’envoi."}</p>
 </section>;
}
