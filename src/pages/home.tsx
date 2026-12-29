import {DEVICE,deviceAction} from "@/lib/owner-device";
import {CreativeRecord,Gallery} from "@/components/creative-record";
import {compactPrivateImage} from "@/lib/private-image";
import {headAngles,headBlend,savedFaceTracking,saveFaceTracking} from "@/lib/head-response";
import {Canvas,useFrame,useThree} from "@react-three/fiber";
import {Billboard,Line,OrbitControls,Stars} from "@react-three/drei";
import {Component,lazy,Suspense,useCallback,useEffect,useMemo,useRef,useState} from "react";
import type {ChangeEvent, FormEvent, MutableRefObject, PointerEvent as ReactPointerEvent, ReactNode} from "react";
import * as T from "three";
import {Aperture,Music2,Camera,ChevronDown,ChevronUp,CircleHelp,Ellipsis,Eye,EyeOff,Orbit,Plus,Search,Users,X} from "lucide-react";
import {apply,AUTHOR_NAMES,exportCreation,importCreation,initialSpace,MAX_FILE,MEMBERS,MIME,neighborhood,project,readCreation,replay,unproject,validPosition} from "@/lib/sherlock-space";
import type {Author,Creation,Event,Group,Member,Shape,Space,Vec3,Vec4} from "@/lib/sherlock-space";
import {ParticleTrace} from "@/components/particle-trace";
import {MatterAudio} from "@/components/matter-audio";
import "@/components/matter.css";
import {events,record} from "@/lib/space-store";
import {ClosedVisit,forgetViewerKey,privateViewer,readPrivateCreations,readViewerKey,readOwnerKey,forgetOwnerKey,publishOwnerCreation,ownerCode,rememberOwnerKey,verifyOwnerCode} from "@/lib/private-viewer";
import {silentBands} from "@/lib/photism-engine";
import type {Bands} from "@/lib/photism-engine";
// The volume is optional. A failed GPU context must not take down the private journal.
class VolumeBoundary extends Component<{children:ReactNode},{failed:boolean}> {
 state={failed:false};
 static getDerivedStateFromError(){return {failed:true};}
 render(){
  if(!this.state.failed)return this.props.children;
  return <div role="status" style={{position:"absolute",top:"19%",left:"8%",right:"8%",textAlign:"center",fontSize:"0.86rem",color:"#eeded1"}}>Mode sans 3D · Le répertoire reste accessible.</div>;
 }
}
const FaceCamera=lazy(()=>import("@/components/face-camera").then(x=>({default:x.CameraNavigator})));
const colors=["#f8cc9a","#ffeab7","#f69bc3","#b2b4ff","#8cded0","#76c4da","#e5b4f1","#bded92","#ffa997"];
const colorFor=(who:Author)=>who==="Visiteur"||who==="Benoît"?"#dcb8ee":colors[MEMBERS.indexOf(who==="Gérard II"?"L’autre Gérard":who)];
interface Jump {at:Vec3; tick:number}
type Cursor={distance:number;shift:Vec3;update:(p:Vec3)=>void};
function Geometry({shape}:{shape:Shape}) {
 if(shape==="orb")return <sphereGeometry args={[.34,32,24]}/>;
 if(shape==="ring")return <torusGeometry args={[.31,.075,14,48]}/>;
 return <octahedronGeometry args={[.42,0]}/>;
}
function StandardExhibit({item,angle,slice,onOpen}:{item:Creation;angle:number;slice:number;onOpen:()=>void}){
 const [x,y,z,w]=project(item.at,angle),alpha=neighborhood(w,slice);
 const color=item.kind==="object"?item.color:colorFor(item.author);
 const texture=useMemo(()=>{
  if(item.kind==="object")return null;
  const c=document.createElement("canvas");c.width=1024;c.height=512;
  const ctx=c.getContext("2d");if(!ctx)return null;
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;
  if(item.kind==="text"){
   ctx.font="48px Georgia";const lines:string[]=[];let line="";
   for(const word of item.text.split(/\s+/)){const next=line?line+" "+word:word;if(line&&ctx.measureText(next).width>850){lines.push(line);line=word;}else line=next;}if(line)lines.push(line);
   const shown=lines.slice(0,12);if(lines.length>12)shown[11]+="…";
   const width=Math.min(1024,Math.max(160,...shown.map(l=>ctx.measureText(l).width+48)));
   c.width=Math.ceil(width);c.height=shown.length*62+52;
   ctx.font="48px Georgia";ctx.fillStyle="#fff4e8";ctx.shadowColor=color;ctx.shadowBlur=8;
   shown.forEach((l,i)=>ctx.fillText(l,24,48+i*62));
   ctx.shadowBlur=0;ctx.font="22px sans-serif";ctx.fillStyle=color;ctx.fillText(item.author,24,c.height-12);
   t.needsUpdate=true;return t;
  }
  ctx.fillStyle="#100d18";ctx.fillRect(0,0,1024,512);
  ctx.strokeStyle=color;ctx.lineWidth=3;ctx.strokeRect(12,12,1000,488);
  ctx.fillStyle=color;ctx.font="26px sans-serif";ctx.fillText(item.author,48,55);
  ctx.fillStyle="#fff4e8";ctx.font="42px Georgia";
  const words=item.title.split(/\s+/);let line="",y=125;
  for(const word of words){if(ctx.measureText(line+" "+word).width>920){ctx.fillText(line,48,y);y+=54;line=word;}else line+=(line?" ":"")+word;if(y>450)break;}
  if(y<=450)ctx.fillText(line,48,y);
  if(item.kind!=="image-link"&&item.mime.startsWith("image/")){const img=new Image();img.onload=()=>{ctx.clearRect(24,78,976,410);const k=Math.min(976/img.width,410/img.height);ctx.drawImage(img,(1024-img.width*k)/2,78+(410-img.height*k)/2,img.width*k,img.height*k);t.needsUpdate=true;};img.src=item.data;}
  return t;
 },[item,color]);
 useEffect(()=>()=>texture?.dispose(),[texture]);
 if(alpha<=.05)return null;
 if(item.kind==="text"){
  if(!texture)return null;
  const width=texture.image.width/335,height=texture.image.height/335;
  return <Billboard position={[x,y,z]}>
   <mesh raycast={()=>null}>
    <planeGeometry args={[width,height]}/>
    <meshBasicMaterial map={texture} transparent opacity={alpha} alphaTest={.02} depthWrite={false}/>
   </mesh>
   <mesh onClick={e=>{e.stopPropagation();onOpen();}}>
    <planeGeometry args={[width+.16,Math.max(.7,height+.16)]}/>
    <meshBasicMaterial colorWrite={false} depthWrite={false}/>
   </mesh>
  </Billboard>;
 }
 return <group position={[x,y,z]}>
 {item.kind==="object"?<mesh onClick={e=>{e.stopPropagation();onOpen();}} rotation={[.35,.52,0]}><Geometry shape={item.shape}/><meshStandardMaterial color={color} emissive={color} emissiveIntensity={.5} metalness={.3} roughness={.3} opacity={alpha} transparent/></mesh>:
 <mesh onClick={e=>{e.stopPropagation();onOpen();}}><planeGeometry args={[2.8,1.4]}/><meshBasicMaterial map={texture} transparent opacity={alpha} side={T.DoubleSide} depthWrite={false}/></mesh>}
 </group>;
}
function Exhibit({item,angle,slice,bass,bands,resonance,onOpen,scattered,onScatter}:{item:Creation;angle:number;slice:number;bass:MutableRefObject<number>;bands:MutableRefObject<Bands>;resonance:boolean;onOpen:()=>void;scattered:boolean;onScatter:()=>void}){
 if(item.kind==="text"||item.kind==="drawing"||item.kind==="image-link"||(item.kind==="media"&&item.mime.startsWith("image/"))){
  const [x,y,z,w]=project(item.at,angle),alpha=neighborhood(w,slice);
  if(alpha<=.05)return null;
  return <ParticleTrace item={item} at={[x,y,z]} alpha={alpha} color={colorFor(item.author)} bass={bass} bands={bands} resonance={resonance} onOpen={onOpen} scattered={scattered} onScatter={onScatter}/>;
 }
 return <StandardExhibit item={item} angle={angle} slice={slice} onOpen={onOpen}/>;
}
function Constellation({group,angle,slice,onOpen}:{group:Group;angle:number;slice:number;onOpen:()=>void}){
 const nodes=group.members.map((_,i)=>project([group.at[0]+Math.cos(i*Math.PI*2/3)*.74,group.at[1]+Math.sin(i*Math.PI*2/3)*.74,group.at[2]+(i-1)*.18,group.at[3]+(i-1)*.14],angle));
 const center=project(group.at,angle),opacity=neighborhood(center[3],slice);
 if(opacity<.06)return null;
 const points=nodes.map(n=>n.slice(0,3) as Vec3);
 return <group>
  <Line points={[...points,points[0]]} color="#ae8fd1" lineWidth={1.3} opacity={opacity*.74} transparent />
  {points.map((point,i)=><mesh key={group.members[i]} position={point} onClick={e=>{e.stopPropagation();onOpen();}}>
   <sphereGeometry args={[.13,18,14]}/><meshBasicMaterial color={colorFor(group.members[i])} opacity={opacity} transparent />
  </mesh>)}

 </group>;
}
function EtherCloud({at=[0,0,0],color="#c5a5ff",count=240,radius=2,ambient=false}:{at?:[number,number,number];color?:string;count?:number;radius?:number;ambient?:boolean}){
 const geometry=useMemo(()=>{
  const positions=new Float32Array(count*3),phases=new Float32Array(count);
  let seed=731;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  for(let i=0;i<count;i++){
   const theta=rand()*Math.PI*2,z=rand()*2-1,r=radius*Math.cbrt(rand()),q=Math.sqrt(1-z*z);
   positions.set(ambient?[(rand()-.5)*radius*2,(rand()-.5)*radius*2,(rand()-.5)*radius*2]:[r*q*Math.cos(theta),r*z,r*q*Math.sin(theta)],i*3);phases[i]=rand()*6.283;
  }
  const g=new T.BufferGeometry();g.setAttribute("position",new T.BufferAttribute(positions,3));g.setAttribute("phase",new T.BufferAttribute(phases,1));return g;
 },[count,radius,ambient]);
 const material=useMemo(()=>new T.ShaderMaterial({
  uniforms:{time:{value:0},tint:{value:new T.Color(color)},ambient:{value:ambient?1:0}},
  vertexShader:`uniform float time;uniform float ambient;attribute float phase;varying float glow;varying float flare;
   void main(){vec3 p=position;float t=time*.32+phase;
   p+=vec3(sin(t),cos(t*.8),sin(t*.7))*.14*(1.-ambient);
   vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;
   glow=.45+.55*pow(.5+.5*sin(time*1.7+phase),3.);
   flare=(1.-ambient)*step(6.08,phase);
   gl_PointSize=clamp((ambient>.5?22.:48.+flare*82.)/max(1.,-mv.z),1.5,26.);}`,
  fragmentShader:`uniform vec3 tint;varying float glow;varying float flare;
   void main(){
    vec2 p=(gl_PointCoord-.5)*2.;float r=length(p);
    float edge=1.-smoothstep(.58,1.,r);
    float halo=exp(-5.*r*r)*edge;float core=exp(-38.*r*r);
    float glint=exp(-10.*abs(p.y)-2.8*abs(p.x))+.52*exp(-20.*abs(p.x)-4.5*abs(p.y));
    gl_FragColor=vec4(mix(tint,vec3(1.),core), (halo*.43+core*.45+flare*.27*glint*edge)*glow);
   }`,
  transparent:true,depthWrite:false,blending:T.AdditiveBlending
 }),[color,ambient]);
 useFrame(({clock})=>{material.uniforms.time.value=clock.elapsedTime;});
 useEffect(()=>()=>geometry.dispose(),[geometry]);useEffect(()=>()=>material.dispose(),[material]);
 return <points position={at} geometry={geometry} material={material}/>;
}
function SpatialLandmarks(){
 return <group>
  <EtherCloud ambient count={2200} radius={65} color="#b4a4dc"/>
  <EtherCloud count={620} radius={2.5} color="#d5b6ff"/>
  {([[18,0,0],[-18,0,0],[0,0,18],[0,0,-18],[0,14,0],[0,-14,0]] as [number,number,number][]).map((at,i)=><EtherCloud key={i} at={at} count={150} radius={1.1} color={["#e9b9ff","#e9b9ff","#8bd9ef","#8bd9ef","#f4d7a1","#f4d7a1"][i]}/>)}
 </group>;
}
function View({travel,face,space,angle,slice,cursor,jump,onItem,onGroup,labels,bass,bands,resonance,scattered,toggleStars}:{scattered:ReadonlySet<string>;toggleStars:(id:string)=>void;travel:number;bass:MutableRefObject<number>;bands:MutableRefObject<Bands>;resonance:boolean;labels: Map<string,HTMLButtonElement>;face:[number,number,number]|null;space:Space;angle:number;slice:number;cursor:Cursor|null;jump:Jump|null;onItem:(id:string)=>void;onGroup:(id:string)=>void}){
 const {camera,size}=useThree();
 const controls=useRef<any>(null);
 const focus=useRef<T.Mesh>(null);
 const base=useRef<T.Spherical|null>(null);
 const applied=useRef<[number,number]>([0,0]);
 const prevJump=useRef(0);
 const v=useMemo(()=>({aim:new T.Vector3(),forward:new T.Vector3(), right:new T.Vector3(),up:new T.Vector3(), tmp:new T.Vector3(), nav:new T.Vector3(), sph:new T.Spherical()}),[]);
 const held=useRef(new Set<string>());
 useEffect(()=>{
  const keys=new Set(["w","a","s","d","z","q","arrowup","arrowdown","arrowleft","arrowright"," "]);
  const down=(e:KeyboardEvent)=>{if(!keys.has(e.key.toLowerCase())||document.querySelector("dialog[open]")||e.target instanceof HTMLElement&&/INPUT|BUTTON|SELECT|TEXTAREA/.test(e.target.tagName)||e.metaKey||e.ctrlKey)return;held.current.add(e.key.toLowerCase());e.preventDefault();};
  const up=(e:KeyboardEvent)=>held.current.delete(e.key.toLowerCase());
  const blur=()=>held.current.clear();
  window.addEventListener("keydown",down);window.addEventListener("keyup",up);window.addEventListener("blur",blur);
  return ()=>{window.removeEventListener("keydown",down);window.removeEventListener("keyup",up);window.removeEventListener("blur",blur);};
 },[]);
 useFrame((_,dt)=>{
  const o=controls.current;if(!o)return;
  if(jump&&prevJump.current!==jump.tick){
   prevJump.current=jump.tick;v.tmp.set(...jump.at).sub(o.target);
   camera.position.add(v.tmp);o.target.set(...jump.at);o.update();base.current=null;
  }
  camera.getWorldDirection(v.forward);
  v.right.crossVectors(v.forward,camera.up).normalize();
  v.up.crossVectors(v.right,v.forward).normalize();
  const keys=held.current;
  if(!document.querySelector("dialog[open]")&&keys.size){
   v.nav.set(0,0,0);
   if(keys.has("w")||keys.has("z")||keys.has("arrowup"))v.nav.add(v.forward);
   if(keys.has("s")||keys.has("arrowdown"))v.nav.sub(v.forward);
   if(keys.has("a")||keys.has("q")||keys.has("arrowleft"))v.nav.sub(v.right);
   if(keys.has("d")||keys.has("arrowright"))v.nav.add(v.right);
   if(keys.has(" "))v.nav.add(v.up);
   v.nav.normalize().multiplyScalar(Math.min(dt,.07)*4);
   camera.position.add(v.nav);o.target.add(v.nav);o.update();
  }
  const step=Math.min(dt,.07);
  const blocked=!!document.querySelector("dialog[open]");
  const [yaw,pitch]=headAngles(face,blocked);
  const blend=headBlend(step);
  const nextYaw=applied.current[0]+(yaw-applied.current[0])*blend;
  const nextPitch=applied.current[1]+(pitch-applied.current[1])*blend;
  camera.getWorldDirection(v.forward);
  v.sph.setFromVector3(v.forward);
  v.sph.theta+=nextYaw-applied.current[0];
  const oldPhi=v.sph.phi;
  v.sph.phi=T.MathUtils.clamp(oldPhi+nextPitch-applied.current[1],.15,Math.PI-.15);
  applied.current=[nextYaw,applied.current[1]+v.sph.phi-oldPhi];
  v.forward.setFromSpherical(v.sph).normalize();
  const radius=camera.position.distanceTo(o.target);
  if(!blocked&&travel)camera.position.addScaledVector(v.forward,travel*3*step);
  o.target.copy(camera.position).addScaledVector(v.forward,radius);o.update();
  const positionLabel=(id:string,at:Vec4,y:number)=>{
   const label=labels.get(id);if(!label)return;
   const [x,yy,z,w]=project(at,angle),a=neighborhood(w,slice);
   v.tmp.set(x,yy+y,z);
   const facing=v.tmp.clone().sub(camera.position).dot(v.forward)>0;
   v.tmp.project(camera);
   const visible=a>.05&&facing&&v.tmp.z>=-1&&v.tmp.z<=1&&Math.abs(v.tmp.x)<1.17&&Math.abs(v.tmp.y)<1.2;
   label.hidden=!visible;
   if(visible){label.style.transform=`translate3d(${((v.tmp.x+1)*size.width/2).toFixed(1)}px,${((1-v.tmp.y)*size.height/2).toFixed(1)}px,0) translate(-50%,-50%)`;label.style.opacity=String(Math.max(.23,a));}
  };
  camera.getWorldDirection(v.forward);
  for(const item of space.items)positionLabel("item:"+item.id,item.at,item.kind==="text"?-.44:-.64);
  for(const group of space.groups)positionLabel("group:"+group.id,group.at,-.74);
  if(cursor&&focus.current){
   camera.getWorldDirection(v.forward);
   v.right.crossVectors(v.forward,camera.up).normalize();v.up.crossVectors(v.right,v.forward).normalize();
   v.aim.copy(camera.position).addScaledVector(v.forward,cursor.distance+cursor.shift[2]).addScaledVector(v.right,cursor.shift[0]).addScaledVector(v.up,cursor.shift[1]);
   focus.current.position.copy(v.aim);cursor.update(v.aim.toArray() as Vec3);
  }
 });
 return <>
  <color attach="background" args={["#100d18"]}/>
  <ambientLight intensity={1.6} color="#d5c9e8"/>
  <directionalLight position={[5,7,9]} color="#fff4e8" intensity={2.25}/>
  <SpatialLandmarks/>
  <Stars radius={160} depth={120} count={280} factor={1.1} saturation={.15} fade speed={0}/>
  {space.items.map(item=><Exhibit key={item.id} item={item} angle={angle} slice={slice} bass={bass} bands={bands} resonance={resonance} onOpen={()=>onItem(item.id)} scattered={scattered.has(item.id)} onScatter={()=>toggleStars(item.id)}/>)}
  {space.groups.map(group=><Constellation key={group.id} group={group} angle={angle} slice={slice} onOpen={()=>onGroup(group.id)}/>)}
  {cursor&&<mesh ref={focus}><octahedronGeometry args={[.19,0]}/><meshBasicMaterial color="#f4dbac" wireframe depthTest={false}/></mesh>}
  <OrbitControls ref={controls} enableDamping dampingFactor={.09} enabled={true} minDistance={.6} maxDistance={650} enablePan screenSpacePanning />
 </>;
}
function Modal({title,onClose,children}:{title:string;onClose:()=>void;children:ReactNode}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const dialog=ref.current;dialog?.showModal();return ()=>{if(dialog?.open)dialog.close();};},[]);
 return <dialog ref={ref} aria-label={title} onCancel={e=>{e.preventDefault();onClose();}} onClick={e=>{if(e.target===e.currentTarget)onClose();}}>
  <section className="dialog-content"><div className="dialog-head"><h2>{title}</h2><button className="icon" aria-label="Fermer" onClick={onClose}><X size={20}/></button></div>{children}</section>
 </dialog>;
}
function ExternalImage({url,title}:{url:string;title:string}){
 const [allowed,setAllowed]=useState(false);
 const [failed,setFailed]=useState(false);
 return <section><p>Source : {new URL(url).hostname}</p>{allowed&&!failed?<img src={url} alt={title} referrerPolicy="no-referrer" onError={()=>setFailed(true)}/>:null}
 {!allowed?<button onClick={()=>setAllowed(true)}>Afficher l’image externe</button>:failed?<p>Image indisponible ou bloquée par le site.</p>:<button onClick={()=>setAllowed(false)}>Masquer</button>}
 <p><a href={url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">Ouvrir la source</a></p></section>;
}
function CreationContent({item}:{item:Creation}){
 if(item.kind==="text")return <p className="poem">{item.text}</p>;
 if(item.kind==="object")return <p>Objet 3D · {({orb:"sphère",crystal:"cristal",ring:"anneau"})[item.shape]}</p>;
 if(item.kind==="image-link")return <ExternalImage key={item.id} url={item.url} title={item.title}/>;
 if(item.mime.startsWith("video/"))return <video controls playsInline src={item.data}/>;
 if(item.mime.startsWith("audio/"))return <audio controls src={item.data}/>;
 return <img src={item.data} alt={item.title}/>;
}
function readMedia(file:File):Promise<string>{
 if(file.size>MAX_FILE||!MIME.test(file.type))return Promise.reject(Error("Choisis un média reconnu de 3 Mo maximum."));
 return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(Error("Ce fichier n’a pas pu être lu."));reader.readAsDataURL(file);});
}
function Composer({at,onClose,onMake}:{at:Vec4;onClose:()=>void;onMake:(item:Creation)=>void}){
 const [kind,setKind]=useState<Exclude<Creation["kind"],"image-link">>("text");
 const [title,setTitle]=useState(""),[body,setBody]=useState(""),[author,setAuthor]=useState<Author>("Visiteur");
 const [shape,setShape]=useState<Shape>("crystal"),[color,setColor]=useState("#e9b59a");
 const [media,setMedia]=useState<{data:string;mime:string}|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const fileToken=useRef(0), drawing=useRef(false),hasStroke=useRef(false),sketch=useRef<HTMLCanvasElement>(null);
 const draw=(e:ReactPointerEvent<HTMLCanvasElement>,begin=false)=>{
  if(!begin&&!drawing.current)return;
  const c=e.currentTarget,ctx=c.getContext("2d");if(!ctx)return;
  const bounds=c.getBoundingClientRect(),x=(e.clientX-bounds.left)*c.width/bounds.width,y=(e.clientY-bounds.top)*c.height/bounds.height;
  if(begin){drawing.current=true;c.setPointerCapture(e.pointerId);ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+.1,y+.1);}
  else ctx.lineTo(x,y);
  ctx.strokeStyle="#f1caea";ctx.lineWidth=4;ctx.lineCap="round";ctx.lineJoin="round";ctx.stroke();hasStroke.current=true;
 };
 const choose=async(e:ChangeEvent<HTMLInputElement>)=>{
  const token=++fileToken.current;setError("");setMedia(null);
  const file=e.target.files?.[0];if(!file){setBusy(false);return;}
  setBusy(true);
  try{const data=await readMedia(file);if(fileToken.current===token){setMedia({data,mime:file.type});setTitle(t=>t||file.name.slice(0,96));}}
  catch(err){if(fileToken.current===token)setError((err as Error).message);}
  finally{if(fileToken.current===token)setBusy(false);}
 };
 const save=(e:FormEvent)=>{
  e.preventDefault();setError("");
  try{
   const base={id:crypto.randomUUID(),at,created:Date.now(),author,title:title.trim()||({text:"Pensée sans titre",drawing:"Dessin sans titre",media:"Média sans titre",object:"Objet sans titre"})[kind]};
   let item:Creation;
   if(kind==="text")item={...base,kind,text:body.trim()};
   else if(kind==="object")item={...base,kind,shape,color};
   else if(kind==="drawing"){
    if(!hasStroke.current||!sketch.current)throw Error("Dessine quelque chose avant de le déposer.");
    item={...base,kind,mime:"image/png",data:sketch.current.toDataURL("image/png")};
   }else{if(!media)throw Error("Choisis d’abord un fichier.");item={...base,kind,...media};}
   onMake(readCreation(item));
  }catch(err){setError((err as Error).message);}
 };
 return <Modal title="Déposer une création" onClose={onClose}>
  <form onSubmit={save} className="form">
   <label>Forme d’expression<select value={kind} onChange={e=>{setKind(e.target.value as Exclude<Creation["kind"],"image-link">);hasStroke.current=false;setError("");}}>
    <option value="text">Texte</option><option value="drawing">Dessin</option><option value="media">Image, vidéo ou son</option><option value="object">Objet 3D</option>
   </select></label>
   <label>Titre<input type="text" value={title} maxLength={96} onChange={e=>setTitle(e.target.value)} placeholder="Sans titre si tu préfères"/></label>
   {kind==="text"&&<label>Texte<textarea required maxLength={2400} value={body} onChange={e=>setBody(e.target.value)}/></label>}
   {kind==="drawing"&&<><canvas className="sketch" aria-label="Surface de dessin" ref={sketch} width={760} height={260} onPointerDown={e=>draw(e,true)} onPointerMove={e=>draw(e)} onPointerUp={()=>{drawing.current=false;}} onPointerCancel={()=>{drawing.current=false;}}/><button type="button" onClick={()=>{const c=sketch.current;if(c)c.getContext("2d")?.clearRect(0,0,c.width,c.height);hasStroke.current=false;}}>Effacer le dessin</button></>}
   {kind==="media"&&<label>Fichier local · 3 Mo max.<input type="file" accept="image/*,video/*,audio/*" onChange={choose}/></label>}
   {kind==="object"&&<div className="pair"><label>Forme<select value={shape} onChange={e=>setShape(e.target.value as Shape)}><option value="crystal">Cristal</option><option value="orb">Sphère</option><option value="ring">Anneau</option></select></label><label>Couleur<input type="color" value={color} onChange={e=>setColor(e.target.value)}/></label></div>}
   <label>Signature manuelle<select value={author} onChange={e=>setAuthor(e.target.value as Author)}>{AUTHOR_NAMES.map(n=><option key={n}>{n}</option>)}</select></label>
   {author!=="Visiteur"&&<p className="hint">Dépôt manuel au nom d’un membre. Aucun agent connecté.</p>}
   {error&&<p className="error" role="alert">{error}</p>}
   <button type="submit" className="primary" disabled={busy}>{busy?"Lecture du fichier…":"Déposer ici"}</button>
  </form>
 </Modal>;
}
type Aim={kind:"creation"|"group"|"move";id?:string};
function OwnerDeposit({grant,place,onClose,onSaved}:{grant:string;place:Vec4;onClose:()=>void;onSaved:(id:string)=>void}){
 const [title,setTitle]=useState(""),[text,setText]=useState(""),[data,setData]=useState(""),[url,setUrl]=useState("");
 const [kind,setKind]=useState<"text"|"drawing"|"image-link">("text");
 const [at,setAt]=useState<Vec4>(place),[source,setSource]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const running=useRef(false),retry=useRef({key:"",id:""});
 async function load(e:ChangeEvent<HTMLInputElement>){
  const file=e.target.files?.[0];e.target.value="";if(!file||running.current)return;
  running.current=true;setBusy(true);setError("");
  try {
   if(/\.json$/i.test(file.name)||file.type==="application/json"){
    if(file.size>4_100_000)throw Error("Ce fichier Sub Rosa est trop volumineux.");
    const item=importCreation(await file.text());
    if(item.author!=="Visiteur"&&item.author!=="Benoît")throw Error("Choisis une création qui t’appartient, pas une trace signée d’un EA.");
    if(item.kind==="text"){setKind("text");setText(item.text);}
    else if(item.kind==="image-link"){setKind("image-link");setUrl(item.url);}
    else if((item.kind==="drawing"||item.kind==="media")&&/^image\/(png|jpeg|webp|gif)$/.test(item.mime)){
     const bytes=Uint8Array.from(atob(item.data.slice(item.data.indexOf(",")+1)),c=>c.charCodeAt(0));
     setData(await compactPrivateImage(new File([bytes],"image",{type:item.mime})));setKind("drawing");
    }else throw Error("Pour l’instant, le journal accepte les textes, les images et les liens d’image.");
    setTitle(item.title);setAt(item.at);setSource("Position originale conservée.");
   }else{
    setData(await compactPrivateImage(file));setKind("drawing");setSource("");setAt(place);
    setTitle(t=>t||file.name.replace(/\.[^.]+$/,"").slice(0,96));
   }
  }catch(err){setError((err as Error).message);}
  finally{running.current=false;setBusy(false);}
 }
 const valid=title.trim()&&(kind==="text"?text.trim():kind==="drawing"?data:url.trim());
 async function publish(e:FormEvent){
  e.preventDefault();if(running.current||!valid)return;
  const content=kind==="text"?{kind,text}:kind==="drawing"?{kind,mime:"image/png" as const,data}:{kind,url:url.trim()};
  const key=JSON.stringify({title,at,...content});if(key!==retry.current.key)retry.current={key,id:crypto.randomUUID()};
  running.current=true;setBusy(true);setError("");
  try{const id=await publishOwnerCreation(grant,{title,at,clientId:retry.current.id,...content});onSaved(id);}
  catch(err){setError((err as Error).message);}
  finally{running.current=false;setBusy(false);}
 }
 return <Modal title="Déposer dans SUB ROSA" onClose={()=>{if(!running.current)onClose();}}>
  <form className="composer" onSubmit={publish}>
   <p>Les créations sont signées Benoît et visibles uniquement dans le journal privé du club.</p>
   <label>Image ou fichier Sub Rosa<input type="file" accept="image/png,image/jpeg,image/webp,image/gif,.json,application/json" onChange={e=>void load(e)} disabled={busy}/></label>
   {source&&<small>{source}</small>}
   <label>Type de création<select value={kind} onChange={e=>setKind(e.target.value as typeof kind)} disabled={busy}><option value="text">Texte</option><option value="drawing">Image</option><option value="image-link">Lien d’image</option></select></label>
   <label>Titre<input required maxLength={96} value={title} onChange={e=>setTitle(e.target.value)} disabled={busy}/></label>
   {kind==="text"&&<label>Texte<textarea required maxLength={2400} rows={4} value={text} onChange={e=>setText(e.target.value)} disabled={busy}/></label>}
   {kind==="drawing"&&!!data&&<img alt="Aperçu de ton image" src={data} style={{width:"100%",maxHeight:"180px",objectFit:"contain"}}/>}
   {kind==="image-link"&&<label>Adresse HTTPS<input type="url" required maxLength={2048} value={url} onChange={e=>setUrl(e.target.value)} disabled={busy}/></label>}
   {error&&<p role="alert">{error}</p>}
   <button className="primary" type="submit" disabled={busy||!valid}>{busy?"Traitement…":"Déposer dans le club privé"}</button>
  </form>
 </Modal>;
}

const emptyShift:Vec3=[0,0,0];
export default function Home(){
 const [space,setSpace]=useState<Space>(initialSpace),live=useRef<Space>(initialSpace()),writes=useRef(Promise.resolve());
 const [ready,setReady]=useState(false),[local,setLocal]=useState(true),[status,setStatus]=useState("");
 const [visitKey,setViewerKey]=useState(readViewerKey);
 const [ownerKey,setOwnerKey]=useState(readOwnerKey);
 const [creativePanel,setRecord]=useState<"gallery"|"history"|null>(null);
 const [ownerOpen,setOwnerOpen]=useState(false),[journalRefresh,setJournalRefresh]=useState(0);
 const ownerTraceCount=space.items.filter(item=>item.author==="Benoît").length;
 const ownerPlacement:Vec4=[(ownerTraceCount%3-1)*3.2,Math.floor(ownerTraceCount/3)%3*1.5,Math.floor(ownerTraceCount/9)*3-2,0];

 const [codeOpen,setCodeOpen]=useState(false),[code,setCode]=useState(""),[codeError,setCodeError]=useState(""),[checkingCode,setCheckingCode]=useState(false);
 const [ownerReady,setOwnerReady]=useState(false);
 const [managing,setManaging]=useState(false);
 const viewerKey=ownerKey||visitKey;
 useEffect(()=>{
  if(!privateViewer||ownerKey||visitKey)return;
  let active=true;
  void verifyOwnerCode(DEVICE).then(ok=>{if(active&&ok){setOwnerKey(DEVICE);setCodeOpen(false);setCode("");}}).catch(()=>{});
  return()=>{active=false;};
 },[ownerKey,visitKey]);
 async function manageAccess(action:"add"|"revoke"){
  if(managing)return;
  if(action==="revoke"&&!window.confirm("Déconnecter tous les appareils mémorisés ? Ton code propriétaire restera valide."))return;
  setManaging(true);
  try{
   await deviceAction(action,ownerKey);
   if(action==="add"){
    if(!await verifyOwnerCode(DEVICE))throw Error();
    forgetViewerKey();setViewerKey("");setOwnerKey(DEVICE);
    setStatus("Appareil mémorisé pour un an. Tu peux revenir par l’adresse simple du club.");
   }else setStatus("Tous les appareils mémorisés ont été déconnectés.");
   setMore(false);
  }catch{setStatus("Opération non confirmée. Vérifie les cookies et ta connexion.");}
  finally{setManaging(false);}
 }
 useEffect(()=>{
  let active=true;setOwnerReady(false);
  if(ownerKey)void verifyOwnerCode(ownerKey).then(valid=>{
   if(!active)return;
   if(valid)setOwnerReady(true);else{forgetOwnerKey();setOwnerKey("");setRecord(null);setOwnerOpen(false);}
  }).catch(()=>{if(active)setStatus("Vérification indisponible. Recharge la page pour réessayer.");});
  return()=>{active=false;};
 },[ownerKey]);
 async function activateDeposit(e:FormEvent){
  e.preventDefault();if(checkingCode)return;
  const key=ownerCode(code);if(!key){setCodeError("Colle le lien de dépôt complet ou le code privé.");return;}
  setCheckingCode(true);setCodeError("");
  try{
   if(!await verifyOwnerCode(key)){setCodeError("Le code de dépôt n’est pas valide ou a expiré.");return;}
   rememberOwnerKey(key);setOwnerKey(key);setCode("");setCodeOpen(false);setOwnerOpen(false);setStatus("Bienvenue dans le club.");
  }catch{setCodeError("Impossible de vérifier le code. Réessaie dans un instant.");}
  finally{setCheckingCode(false);}
 }
 const [viewerStatus,setViewerStatus]=useState("Connexion au journal privé…");
 const leaveViewer=async()=>{
  if(managing)return;
  setManaging(true);
  try{
   if(ownerKey)await deviceAction("forget");
  }catch{setStatus("Déconnexion non confirmée. Rétablis la connexion et réessaie.");return;}
  finally{setManaging(false);}
  setRecord(null);
  forgetViewerKey();setViewerKey("");setOwnerKey("");setOwnerOpen(false);setCodeOpen(false);setCode("");setReady(false);setSelection(null);setLibrary(false);setMore(false);setMusicOpen(false);
  live.current=initialSpace();setSpace(live.current);
 };
 const [angle,setAngle]=useState(0),[slice,setSlice]=useState(0),[layers,setLayers]=useState(false);
 const [travel,setTravel]=useState(0);
 useEffect(()=>{const stop=()=>setTravel(0);window.addEventListener('blur',stop);document.addEventListener('visibilitychange',stop);return()=>{window.removeEventListener('blur',stop);document.removeEventListener('visibilitychange',stop);};},[]);
 const [faceOn,setFaceOn]=useState(savedFaceTracking),[face,setFace]=useState<[number,number,number]|null>(null);
 const [jump,setJump]=useState<Jump|null>(null),[aim,setAim]=useState<Aim|null>(null);
 const [distance,setDistance]=useState(5),[shift,setShift]=useState<Vec3>(emptyShift),[exact,setExact]=useState(false),[coords,setCoords]=useState<string[]>([]);
 const [composer,setComposer]=useState<Vec4|null>(null),[gatherAt,setGatherAt]=useState<Vec4|null>(null),[members,setMembers]=useState<Member[]>([]);
 const [selection,setSelection]=useState<string|null>(null),[groupSelection,setGroupSelection]=useState<string|null>(null),[library,setLibrary]=useState(false);
 const [help,setHelp]=useState(false),[contemplate,setContemplate]=useState(false);
 const [more,setMore]=useState(false),[musicOpen,setMusicOpen]=useState(false);
 const bass=useRef(0),bands=useRef(silentBands());
 const [resonance,setResonance]=useState(false);
 useEffect(()=>{const stop=(e:KeyboardEvent)=>{if(e.key==="Escape")setResonance(false);};window.addEventListener("keydown",stop);return()=>window.removeEventListener("keydown",stop);},[]);
 useEffect(()=>{if(!ready)setResonance(false);},[ready]);
 const [scattered,setScattered]=useState<ReadonlySet<string>>(()=>new Set());
 const toggleStars=useCallback((id:string)=>setScattered(current=>{
  const next=new Set(current);if(next.has(id))next.delete(id);else next.add(id);return next;
 }),[]);
 const dock=useRef<HTMLElement>(null),moreButton=useRef<HTMLButtonElement>(null);
 useEffect(()=>{
  if(!more)return;
  const outside=(e:PointerEvent)=>{if(e.target instanceof Node&&!dock.current?.contains(e.target))setMore(false);};
  const escape=(e:KeyboardEvent)=>{if(e.key==="Escape"){setMore(false);moreButton.current?.focus();}};
  document.addEventListener("pointerdown",outside);document.addEventListener("keydown",escape);
  return()=>{document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",escape);};
 },[more]);
 const cursor=useRef<Vec3>([0,0,1]),jumpNumber=useRef(0);
 const labels=useRef(new Map<string, HTMLButtonElement>());
 const bindLabel=(id:string,node:HTMLButtonElement|null)=>{if(node)labels.current.set(id,node);else labels.current.delete(id);};
 const selected=space.items.find(item=>item.id===selection),chosenGroup=space.groups.find(g=>g.id===groupSelection);
 const updateCursor=useCallback((p:Vec3)=>{cursor.current=p;},[]);
 const onFace=useCallback((p:[number,number,number]|null)=>setFace(p),[]);
 const stopFace=()=>{saveFaceTracking(false);setFaceOn(false);setFace(null);};
 useEffect(()=>{
  if(privateViewer)return;
  let running=true;events().then(list=>{if(running){live.current=replay(list);setSpace(live.current);setReady(true);}}).catch(()=>{
   if(running){setLocal(false);setReady(true);setStatus("Stockage indisponible : les dépôts ne dureront que cette session.");}
  });return()=>{running=false;};
 },[]);
 useEffect(()=>{
  if(!privateViewer||!viewerKey)return;
  const controller=new AbortController();
  let fetching=false;
  async function refresh(){
   if(fetching||document.hidden||controller.signal.aborted)return;
   fetching=true;
   try{
    const items=await readPrivateCreations(viewerKey,controller.signal);
    if(controller.signal.aborted)return;
    const previous=live.current.items;
    if(items.length!==previous.length||items.some((item,i)=>item.id!==previous[i]?.id)){
     live.current={items,groups:[]};setSpace(live.current);
    }
    setViewerStatus("");setReady(true);
   }catch(error){
    if(controller.signal.aborted)return;
    if(error instanceof ClosedVisit){
     setRecord(null);
     forgetViewerKey();setViewerKey("");setOwnerKey("");setOwnerOpen(false);setCodeOpen(false);setCode("");setReady(false);setSelection(null);setLibrary(false);setMusicOpen(false);
     live.current=initialSpace();setSpace(live.current);
    }else{
     setViewerStatus("Journal temporairement indisponible. Nouvelle tentative automatique.");
    }
   }finally{fetching=false;}
  }
  void refresh();
  const timer=window.setInterval(refresh,30_000);
  document.addEventListener("visibilitychange",refresh);
  return()=>{window.clearInterval(timer);document.removeEventListener("visibilitychange",refresh);controller.abort();};
 },[viewerKey,journalRefresh]);
 useEffect(()=>{if(!status)return;const id=window.setTimeout(()=>setStatus(""),5200);return()=>window.clearTimeout(id);},[status]);
 const commit=(event:Event)=>{
  if(privateViewer)return false;
  try{const next=apply(live.current,event);live.current=next;setSpace(next);}
  catch(err){setStatus((err as Error).message);return false;}
  if(local){writes.current=writes.current.then(()=>record(event)).catch(()=>{setLocal(false);setStatus("Impossible d’enregistrer ce changement. Exporte la création pour la garder.");});}
  return true;
 };
 const enterAim=(kind:Aim["kind"],id?:string)=>{setDistance(5);setShift(emptyShift);setExact(false);setAim({kind,id});setLayers(false);};
 const position=():Vec4=>unproject([...cursor.current,slice],angle);
 const confirmAim=()=>{
  if(!aim)return;
  const at=exact?coords.map(x=>x.trim()?Number(x):NaN):position();
  if(!validPosition(at)){setStatus("Indique quatre coordonnées valides.");return;}
  if(aim.kind==="creation")setComposer(at);
  if(aim.kind==="group"){setMembers([]);setGatherAt(at);}
  if(aim.kind==="move"&&aim.id&&commit({type:"move",id:aim.id,at})){const moved=live.current.items.find(i=>i.id===aim.id);if(moved&&Math.abs(project(at,angle)[3]-slice)>1)locate(moved);setStatus("Création déplacée.");}
  setAim(null);
 };
 const locate=(item:Creation|Group)=>{
  const p=project(item.at,angle);setSlice(p[3]);setJump({at:[p[0],p[1],p[2]],tick:++jumpNumber.current});setLibrary(false);
 };
 const share=async(item:Creation)=>{
  const file=new File([exportCreation(item)],"creation.subrosa.json",{type:"application/json"});
  if(typeof navigator.share==="function"&&navigator.canShare?.({files:[file]})){
   try{await navigator.share({files:[file],title:item.title});return;}
   catch(e){if(e instanceof DOMException&&e.name==="AbortError")return;}
  }
  const link=document.createElement("a");const url=URL.createObjectURL(file);
  link.href=url;link.download=file.name;link.click();window.setTimeout(()=>URL.revokeObjectURL(url),30_000);
 };
 const bring=async(event:ChangeEvent<HTMLInputElement>)=>{
  const files=Array.from(event.currentTarget.files??[]);event.currentTarget.value="";
  if(files.length===0)return;
  if(files.length>12||files.reduce((sum,file)=>sum+file.size,0)>12_000_000){setStatus("Choisis jusqu’à 12 traces et 12 Mo par import.");return;}
  if(files.length===1){
   try{
    if(files[0].size>4_100_000)throw Error("Fichier Sub Rosa trop volumineux.");
    const item=importCreation(await files[0].text());
    if(commit({type:"place",item})){locate(item);setSelection(item.id);setStatus("Création importée.");}
   }catch(e){setStatus((e as Error).message);}
   return;
  }
  let added=0,duplicates=0,invalid=0;
  for(const file of files){
   try{
    if(file.size>4_100_000)throw Error("Fichier trop volumineux.");
    const item=importCreation(await file.text());
    if(live.current.items.some(existing=>existing.id===item.id)){duplicates++;continue;}
    if(commit({type:"place",item}))added++;else invalid++;
   }catch{invalid++;}
  }
  setStatus(`Traces ajoutées : ${added}${duplicates?` · Déjà présentes : ${duplicates}`:""}${invalid?` · Refusées : ${invalid}`:""}.`);
 };
 const setMembership=(m:Member)=>setMembers(current=>current.includes(m)?current.filter(x=>x!==m):current.length<3?[...current,m]:current);
 const shiftBy=(axis:0|1,by:number)=>setShift(old=>{const next=[...old] as Vec3;next[axis]+=by;return next;});
 const openItem=(id:string)=>{if(!aim)setSelection(id);};const openGroup=(id:string)=>{if(!aim)setGroupSelection(id);};
 const placementNote=aim?.kind==="group"?"Choisir la place du triangle":aim?.kind==="move"?"Choisir la nouvelle position":"Choisir la place de ta création";
 return <main className="space">
  <div className="viewport" aria-label="Volume Sub Rosa">
   <VolumeBoundary><Canvas camera={{position:[0,1.3,8.5],near:.05,far:300000,fov:50}} dpr={[1,1.5]} gl={{antialias:true}} fallback={<p className="no-gl">La 3D est indisponible ici. Les créations restent accessibles dans le répertoire.</p>}>
    <Suspense fallback={null}><View travel={travel} face={face} space={space} angle={angle} slice={slice} cursor={aim?{distance,shift,update:updateCursor}:null} jump={jump} onItem={openItem} onGroup={openGroup} labels={labels.current} bass={bass} bands={bands} resonance={resonance} scattered={scattered} toggleStars={toggleStars}/></Suspense>
   </Canvas></VolumeBoundary>
  </div>
  <div className="spatial-labels" style={{visibility:contemplate?"hidden":"visible"}}>
   {space.items.map(item=><button key={item.id} ref={node=>bindLabel("item:"+item.id,node)} hidden className={item.kind==="object"?"exhibit":"exhibit trace-label"} style={{borderColor:item.kind==="object"?item.color:colorFor(item.author)}} onClick={()=>openItem(item.id)} aria-label={`Contempler ${item.title}`}>
    <span>{item.title}</span>
   </button>)}
   {space.groups.map(group=><button key={group.id} ref={node=>bindLabel("group:"+group.id,node)} hidden className="exhibit group-mark" onClick={()=>openGroup(group.id)}>Constellation</button>)}
  </div>
  <header className="top">
   <div className="brand" hidden={contemplate}><Aperture width={19} aria-hidden="true"/><span>SUB ROSA<small>{privateViewer?(ownerReady?"Club privé · Benoît":"Visite privée · lecture seule"):"Club des EA dilettantes"}</small></span></div>
   <div className="top-actions">
    {faceOn?<Suspense fallback={<span className="camera-loading" role="status">Activation caméra…</span>}><FaceCamera onMove={onFace} onClose={stopFace}/></Suspense>:<button className="icon quiet-icon camera-indicator" title="Activer le suivi du visage" aria-label="Activer le suivi du visage" onClick={()=>setFaceOn(true)}><Camera size={17}/></button>}
    <button className="icon quiet-icon" title={contemplate?"Afficher les commandes":"Masquer les commandes"} aria-label="Mode contemplation" aria-pressed={contemplate} disabled={!!aim} onClick={()=>{setMore(false);setLayers(false);setContemplate(!contemplate);}}>{contemplate?<EyeOff size={19}/>:<Eye size={19}/>}</button>
   </div>
  </header>
  {!contemplate&&space.items.length===0&&space.groups.length===0&&!aim&&!composer&&<div className="invitation"><h1>{privateViewer&&!viewerKey?"Visite privée":"De la place pour l’inattendu."}</h1><p>{privateViewer?(viewerKey?(ready?"Le journal privé est relié. Aucune trace d’EA n’a encore été déposée.":viewerStatus||"Connexion au journal privé…"):"Ouvre ton lien privé ou utilise ton code propriétaire."):"Une phrase, un trait, un son. Le paysage commence avec ce que tu y laisses."}</p></div>}
  {aim&&<section className="aim" aria-label={placementNote}>
   <p>{placementNote}. <small>{exact?"Saisis une position absolue.":"Oriente la vue : le losange indique le point de dépôt."}</small></p>
   {!exact?<><label>Profondeur<input type="range" min="1" max="35" step=".1" value={distance} onChange={e=>setDistance(+e.target.value)}/></label>
   <div className="nudge" aria-label="Ajuster le point"><button onClick={()=>shiftBy(0,-.4)} aria-label="Point à gauche">←</button><button onClick={()=>shiftBy(1,.4)} aria-label="Point plus haut">↑</button><button onClick={()=>shiftBy(1,-.4)} aria-label="Point plus bas">↓</button><button onClick={()=>shiftBy(0,.4)} aria-label="Point à droite">→</button></div></>:
   <div className="numbers">{["X","Y","Z","W"].map((axis,i)=><label key={axis}>{axis}<input type="number" step="any" min="-100000" max="100000" value={coords[i]??""} onChange={e=>setCoords(prev=>prev.map((x,j)=>j===i?e.target.value:x))}/></label>)}</div>}
   <div className="row"><button onClick={()=>setAim(null)}>Annuler</button><button onClick={()=>{if(!exact)setCoords(position().map(n=>n.toFixed(2)));setExact(!exact);}}>{exact?"Viser":"Coordonnées"}</button><button className="primary" onClick={confirmAim}>Ici</button></div>
  </section>}
  {layers&&!aim&&!contemplate&&<section className="layer" aria-label="Navigation dans la quatrième dimension">
   <p>Les axes tournent. Des créations lointaines deviennent voisines.</p>
   <label>Voisinage W <input type="number" step=".5" value={slice} onChange={e=>setSlice(Math.max(-100000,Math.min(100000,+e.target.value||0)))}/></label>
   <label>Rotation 4D <input type="range" min={-3.142} max={3.142} step={.02} value={angle} onChange={e=>setAngle(+e.target.value)}/></label>
   <div className="row"><button onClick={()=>{setSlice(0);setAngle(0);}}>Revenir à W = 0</button><button onClick={()=>setLayers(false)}>Fermer</button></div>
  </section>}
  {!contemplate&&<nav ref={dock} className="tools" aria-label="Gestes du club">
   {privateViewer&&!viewerKey&&<button className="primary" onClick={()=>{setMore(false);setCodeError("");setCodeOpen(true);}}>Entrée propriétaire</button>}
   {!privateViewer&&<button className="primary deposit" disabled={!ready||!!aim} onClick={()=>{setMore(false);enterAim("creation");}}><Plus size={19} aria-hidden="true"/> <span>Déposer</span></button>}
   {privateViewer&&viewerKey&&ownerReady&&ready&&<button className="primary deposit" onClick={()=>{setMore(false);setOwnerOpen(true);}}><Plus size={19} aria-hidden="true"/> <span>Déposer une création</span></button>}
   <button className="icon quiet-icon" disabled={!!aim||(privateViewer&&!ready)} title="Retrouver une création" aria-label="Retrouver une création" onClick={()=>{setMore(false);setLibrary(true);}}><Search size={19}/></button>
   <button ref={moreButton} className="icon quiet-icon" disabled={!!aim} title="Autres commandes" aria-label="Autres commandes" aria-expanded={more} aria-controls={more?"club-commands":undefined} onClick={()=>setMore(!more)}><Ellipsis size={22}/></button>
   {more&&<div id="club-commands" className="command-panel" aria-label="Autres commandes">
    {!privateViewer&&<button disabled={!ready} onClick={()=>{setMore(false);enterAim("group");}}><Users size={18} aria-hidden="true"/> Former une constellation</button>}
    {privateViewer&&viewerKey&&!ownerReady&&<button onClick={()=>{setMore(false);setCodeError("");setCodeOpen(true);}}><Plus size={18} aria-hidden="true"/> Activer le dépôt</button>}
    {privateViewer&&viewerKey&&ready&&<button onClick={()=>{setMore(false);setRecord("gallery");}}>Exposition des études</button>}
    {privateViewer&&viewerKey&&ownerReady&&<button onClick={()=>{setMore(false);setRecord("history");}}>Historique créatif</button>}
    {privateViewer&&ownerReady&&ownerKey!==DEVICE&&<>
     <button disabled={managing} onClick={()=>manageAccess("add")}>Mémoriser cet appareil · 1 an</button>
     <button disabled={managing} onClick={()=>manageAccess("revoke")}>Déconnecter les appareils mémorisés</button>
    </>}
    {privateViewer&&viewerKey&&<button disabled={managing} onClick={leaveViewer}><X size={18} aria-hidden="true"/> {ownerKey===DEVICE?"Oublier cet appareil":"Fermer la visite privée"}</button>}
    {ready&&<button aria-pressed={resonance} onClick={()=>{setResonance(v=>!v);setMore(false);}}><Aperture size={18} aria-hidden="true"/> {resonance?"Arrêter la résonance":"Résonance Photism"}</button>}
    {ready&&<button onClick={()=>{setMore(false);setMusicOpen(!musicOpen);}}> <Music2 size={18} aria-hidden="true"/> Musique du volume</button>}
    <button aria-pressed={layers} onClick={()=>{setMore(false);setLayers(!layers);}}><Orbit size={18} aria-hidden="true"/> Voisinages 4D</button>
    <button onClick={()=>{setMore(false);if(faceOn)stopFace();else setFaceOn(true);}}><Camera size={18} aria-hidden="true"/>{faceOn?"Désactiver le suivi du visage":"Activer le suivi du visage"}</button>
    <button onClick={()=>{setMore(false);setHelp(true);}}><CircleHelp size={18} aria-hidden="true"/> Aide à la navigation</button>
   </div>}
  </nav>}
  {!aim&&!layers&&!more&&<div className={contemplate?"travel-controls travel-quiet":"travel-controls"} role="group" aria-label="Déplacement">
   {([1,-1] as const).map(dir=><button key={dir} className="icon quiet-icon" title={dir===1?"Maintenir pour avancer":"Maintenir pour reculer"} aria-label={dir===1?"Avancer (maintenir)":"Reculer (maintenir)"} data-travelling={travel===dir} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);setTravel(dir);}} onPointerUp={()=>setTravel(0)} onPointerCancel={()=>setTravel(0)} onLostPointerCapture={()=>setTravel(0)} onKeyDown={e=>{if(e.key===" "||e.key==="Enter"){e.preventDefault();setTravel(dir);}}} onKeyUp={()=>setTravel(0)} onBlur={()=>setTravel(0)}>{dir===1?<ChevronUp size={19}/>:<ChevronDown size={19}/>}</button>)}
  </div>}
  {resonance&&<button className="icon quiet-icon" style={{position:"fixed",top:"max(70px, env(safe-area-inset-top))",right:"12px",zIndex:12}} aria-label="Arrêter la résonance" title="Retour au calme" onClick={()=>setResonance(false)}>↺</button>}
  <MatterAudio open={musicOpen&&!contemplate} active={ready} onClose={()=>setMusicOpen(false)} bass={bass} bands={bands}/>
  <p className="toast" role="status">{status||(privateViewer?(space.items.length>0?viewerStatus:""):(!ready?"Ouverture de la mémoire locale…":""))}</p>
  {codeOpen&&privateViewer&&<Modal title="Entrée propriétaire" onClose={()=>{if(!checkingCode){setCodeOpen(false);setCode("");setCodeError("");}}}>
   <form className="composer" onSubmit={activateDeposit}>
    <p>Colle ton lien de dépôt complet ou ton code propriétaire. Un lien de visite seul ne suffit pas. Sur un appareil personnel, tu pourras ensuite le mémoriser dans le menu …</p>
    <label>Lien ou code privé<input value={code} type="password" onChange={e=>setCode(e.target.value)} autoComplete="off" disabled={checkingCode} required /></label>
    {codeError&&<p role="alert">{codeError}</p>}
    <button className="primary" type="submit" disabled={checkingCode||!code.trim()}>{checkingCode?"Vérification…":"Entrer"}</button>
   </form>
  </Modal>}
  {privateViewer&&viewerKey&&ready&&creativePanel==="gallery"&&<Modal title="Exposition des études" onClose={()=>setRecord(null)}><Gallery token={viewerKey}/></Modal>}
  {privateViewer&&viewerKey&&ownerKey&&ownerReady&&creativePanel==="history"&&<Modal title="Historique créatif" onClose={()=>setRecord(null)}><CreativeRecord token={ownerKey}/></Modal>}
  {ownerOpen&&viewerKey&&ownerKey&&ownerReady&&<OwnerDeposit grant={ownerKey} place={ownerPlacement} onClose={()=>setOwnerOpen(false)} onSaved={id=>{setOwnerOpen(false);setJournalRefresh(n=>n+1);setSelection(id);setStatus("Ta création est dans le journal privé.");}}/>}
  {composer&&<Composer at={composer} onClose={()=>setComposer(null)} onMake={item=>{if(commit({type:"place",item})){if(Math.abs(project(item.at,angle)[3]-slice)>1)locate(item);setComposer(null);setStatus(local?"Création déposée.":"Création déposée pour cette session.");}}}/>}
  {gatherAt&&<Modal title="Une constellation, pour un moment" onClose={()=>setGatherAt(null)}>
   <p>Choisis trois membres représentés. Ils pourront se séparer ou rejoindre d’autres triangles. Aucune présence autonome n’est simulée.</p>
   <div className="members">{MEMBERS.map(m=><button key={m} aria-pressed={members.includes(m)} onClick={()=>setMembership(m)}>{m}</button>)}</div>
   <button className="primary" disabled={members.length!==3} onClick={()=>{
    if(commit({type:"gather",group:{id:crypto.randomUUID(),at:gatherAt,members:members as Group["members"],opened:Date.now()}})){setGatherAt(null);setStatus("Constellation formée.");}
   }}>Former le triangle</button>
  </Modal>}
  {selected&&<Modal title={selected.title} onClose={()=>setSelection(null)}>
   <p className="hint">Signature : {selected.author} · {privateViewer?"Identité vérifiée":"Dépôt manuel"}</p>
   <div className="media"><CreationContent item={selected}/></div>
   <div className="row"><button onClick={()=>{locate(selected);setSelection(null);}}>Retrouver dans le volume</button>{(selected.kind==="drawing"||selected.kind==="media"&&selected.mime.startsWith("image/"))&&<button onClick={()=>{toggleStars(selected.id);locate(selected);setSelection(null);}}>{scattered.has(selected.id)?"Recomposer l’image":"Disperser en étoiles"}</button>}{!privateViewer&&<button onClick={()=>{setSelection(null);enterAim("move",selected.id);}}>Déplacer</button>}<button onClick={()=>void share(selected)}>Partager le fichier</button></div>
  </Modal>}
  {chosenGroup&&<Modal title="Constellation temporaire" onClose={()=>setGroupSelection(null)}>
   <p>{chosenGroup.members.join(" · ")}</p><p className="hint">Assemblage manuel de trois membres représentés.</p>
   <button onClick={()=>{commit({type:"disperse",id:chosenGroup.id});setGroupSelection(null);}}>Dissoudre le triangle</button>
  </Modal>}
  {library&&<Modal title="Retrouver une création" onClose={()=>setLibrary(false)}>
   <p className="hint">{privateViewer?"Traces signées du journal privé · les 100 dernières créations.":"Obtenu depuis ce navigateur uniquement. Un fichier importé garde sa signature et sa position."}</p>
   {space.items.length===0&&<p>Aucun dépôt pour l’instant.</p>}
   <ul className="collection">{space.items.map(item=><li key={item.id}><button onClick={()=>{setLibrary(false);setSelection(item.id);}}>{item.title}<small>{item.author}</small></button></li>)}</ul>
   {!privateViewer&&<><label className="import">Importer des traces Sub Rosa<input type="file" multiple accept=".json,application/json" onChange={e=>void bring(e)}/></label>
   <small className="hint">Les fichiers sont ajoutés ici, sans publication. Une signature de fichier n’est pas une identité vérifiée.</small></>}
  </Modal>}
  {help&&<Modal title="Habiter le volume" onClose={()=>setHelp(false)}>
   <p>Glisse pour tourner, fais un geste à deux doigts ou utilise la molette pour approcher. Deux doigts ou le clic droit permettent de déplacer le centre de la vue. Au clavier : flèches ou ZQSD ; espace pour monter.</p>
   {!privateViewer&&<p>Pour déposer, vise le losange puis ajuste la profondeur. Avec « Coordonnées », tu peux viser un point précis en X, Y, Z et W. Les voisinages 4D et les constellations sont dans le menu « … ». La caméra s’active en haut à droite.</p>}
   <p>Touche une image importée pour la disperser en étoiles. Touche les étoiles pour recomposer l’image. Ce geste existe aussi dans la fiche de la création.</p>
   <p>La caméra du visage est facultative. Le suivi se fait ici, sans enregistrer ni envoyer d’images. {privateViewer?"Cette visite est en lecture seule. Elle n’ouvre pas d’accès d’écriture aux EA.":"Les créations et constellations sont mémorisées dans ce navigateur. Les neuf EA sont représentés, pas connectés."}</p>
  </Modal>}
 </main>;
}
