import {Billboard} from "@react-three/drei";
import {useFrame} from "@react-three/fiber";
import type {ThreeEvent} from "@react-three/fiber";
import {useEffect,useMemo,useRef,useState} from "react";
import type {MutableRefObject} from "react";
import * as T from "three";
import {advanceMorph,easeMorph,imageOpacity,isMorphTap} from "@/lib/image-morph";
import type {Creation} from "@/lib/sherlock-space";

import {photismFrame,silentBands} from "@/lib/photism-engine";
import type {Bands} from "@/lib/photism-engine";
import {traceSignature} from "@/lib/trace-signature";
type Trace=Extract<Creation,{kind:"text"|"drawing"|"media"|"image-link"}>;
const localImage=(item:Trace)=> (item.kind==="drawing"||item.kind==="media")&&item.mime.startsWith("image/") ? item.data : null;
const rgb=(n:number)=>{const a=n/255;return a<=.04045?a/12.92:((a+.055)/1.055)**2.4;};
const noise=(k:number)=>{const x=Math.sin(128.42*(k+1))*43758.54;return x-Math.floor(x);};
function ink(text:string,color:string){
 const c=document.createElement("canvas");const ctx=c.getContext("2d",{willReadFrequently:true});if(!ctx)return null;
 c.width=640;evaluatedFont();let row="";const lines:string[]=[];
 for(const raw of text.trim().split(/\s+/)){
  for(const word of raw.match(/.{1,24}/gu)??[]){
   const next=row?row+" "+word:word;
   if(row&&ctx.measureText(next).width>606){lines.push(row);row=word;}else row=next;
  }
 }
 if(row)lines.push(row);const displayed=lines.slice(0,7);if(lines.length>7)displayed[6]+="…";
 const measured=Math.max(124,...displayed.map(s=>ctx.measureText(s).width+36));
 c.width=Math.min(640,Math.ceil(measured));c.height=displayed.length*52+30;evaluatedFont();
 ctx.fillStyle=color;displayed.forEach((s,i)=>ctx.fillText(s,16,47+i*52,608));return c;
 function evaluatedFont(){if(ctx)ctx.font="44px Georgia, serif";}
}
function sample(source:HTMLCanvasElement|HTMLImageElement,kind:"ink"|"image"){
 const iw=source instanceof HTMLImageElement?source.naturalWidth:source.width,ih=source instanceof HTMLImageElement?source.naturalHeight:source.height;
 if(!iw||!ih)return null;
 const compact=matchMedia("(max-width: 700px)").matches;
 const limit=kind==="ink"?(compact?215:285):(compact?82:118);
 const c=document.createElement("canvas"),ratio=limit/Math.max(iw,ih);c.width=Math.max(1,Math.round(iw*ratio));c.height=Math.max(1,Math.round(ih*ratio));
 const ct=c.getContext("2d",{willReadFrequently:true});if(!ct)return null;
 ct.drawImage(source,0,0,c.width,c.height);const px=ct.getImageData(0,0,c.width,c.height).data;
 let active=0;for(let i=3;i<px.length;i+=4)if(px[i]>52)active++;
 const cap=compact?3400:7500, stride=Math.max(1,active/cap);
 const p:number[]=[],co:number[]=[],seed:number[]=[];
 const span=kind==="ink"?Math.min(3.12,Math.max(.92,iw/212)):2.9;
 const width=span*c.width/Math.max(c.width,c.height),height=span*c.height/Math.max(c.width,c.height);
 let n=0,lastBin=-1;
 for(let i=0;i<px.length;i+=4){
  if(px[i+3]<=52)continue;
  const bin=Math.floor(n++/stride);if(bin===lastBin)continue;lastBin=bin;
  const j=i/4,r=px[i],g=px[i+1],b=px[i+2], light=(.2126*r+.7152*g+.0722*b)/255;
  const layer=kind==="ink"?0:(light-.5)*.24;
  p.push((j%c.width/(c.width||1)-.5)*width,(.5-Math.floor(j/c.width)/c.height)*height,layer);
  co.push(rgb(r),rgb(g),rgb(b));seed.push(noise(j));
 }
 if(!p.length)return null;
 const mesh=new T.BufferGeometry();
 mesh.setAttribute("position",new T.Float32BufferAttribute(p,3));mesh.setAttribute("tint",new T.Float32BufferAttribute(co,3));mesh.setAttribute("phase",new T.Float32BufferAttribute(seed,1));
 return {mesh,width,height};
}
const vertex=`
attribute vec3 tint; attribute float phase; varying vec3 vTint; varying float vLight; varying float vGlint;
uniform float time; uniform float impulse; uniform float bass; uniform float pixels; uniform float signaturePhase; uniform float signatureCurl; uniform float signatureHue; uniform float resonance; uniform float curlBand; uniform float spark;
uniform vec2 origin; uniform float strength; uniform float scatter; uniform float imageMode;
void main(){
 vec3 p=position; vec2 delta=p.xy-origin; float len=length(delta);
 vec2 dir=delta/max(len,.06); float local=exp(-len*.48);
 float touch=impulse*(.35+.65*local)*(1.-imageMode);
 float t=time*.52+phase*6.283+signaturePhase;
 vec3 curl=vec3(sin(t+position.y*3.),cos(t+position.x*2.7),sin(t*1.17));
 p.xy+=dir*touch*(.23+phase*.42); p.z+=touch*(phase-.38)*.97;
 p+=curl*(touch*.37+bass*.4)*strength;
 float pulse=sin(position.x*3.1+position.y*1.1-time*3.4);
 p.z+=pulse*bass*.45*strength;
 p.xy+=position.xy*bass*.17*strength;
 float a=fract(phase*53.931)*6.2831853;
 float z=fract(phase*29.791)*2.-1.;
 float r=.30+pow(fract(phase*89.1207),1.46)*1.78;
 vec3 starDir=vec3(cos(a)*sqrt(1.-z*z),sin(a)*sqrt(1.-z*z),z);
 p+=starDir*r*scatter + curl*scatter*.15*strength;
 float wave=sin(time*1.1+length(position.xy)*3.2+phase*2.);
 p+=curl*curlBand*.44*strength*signatureCurl + starDir*wave*resonance*.28*strength;
 p.xy+=position.xy*scatter*.29;
 // Slow, staggered twinkles; never flash the entire cloud at the same time.
 float glint=(.5+.5*sin(time*(1.55+phase*2.4)+phase*38.))*strength;
 float flare=pow(glint,4.)*scatter*(1.+spark*.7);
 vGlint=flare;
 vec3 hue=.58+.42*cos(a+signatureHue*6.283+vec3(0.,2.094,4.188));
 vTint=mix(tint,max(tint*.78,hue*.68),clamp(scatter*.75+resonance*.28,0.,1.));
 vec4 mv=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv;
 gl_PointSize=clamp(pixels*(1.+bass*.62+flare*.55)/max(1.,-mv.z),1.0,8.5);
 vLight=.77+phase*.23+bass*.43+flare*.75;
}`;
const fragment=`
varying vec3 vTint; varying float vLight; varying float vGlint; uniform float opacity; uniform float bass;
void main(){
 float r=length((gl_PointCoord-.5)*2.);
 vec2 uv=abs((gl_PointCoord-.5)*2.);
 float core=1.-smoothstep(.14,.97,r);
 float arms=exp(-uv.x*23.-uv.y*3.4)+exp(-uv.y*23.-uv.x*3.4);
 core=max(core,arms*vGlint*.86);
 if(core<.01)discard;
 gl_FragColor=vec4((vTint*.9+vec3(.055,.032,.068)+vec3(.12,.04,.16)*bass)*vLight,core*opacity*.94);
 #include <colorspace_fragment>
}`;
export function ParticleTrace({item,at,alpha,color,bass,bands,resonance,onOpen,scattered,onScatter}:{item:Trace;at:[number,number,number];alpha:number;color:string;bass:MutableRefObject<number>;bands:MutableRefObject<Bands>;resonance:boolean;onOpen:()=>void;scattered:boolean;onScatter:()=>void}){
 const uri=localImage(item), body=item.kind==="text"?item.text:item.title;
 const [loaded,setLoaded]=useState<{src:string;img:HTMLImageElement}|null>(null);
 useEffect(()=>{
  if(!uri)return;let active=true;const img=new Image();
  img.onload=()=>{if(active)setLoaded({src:uri,img});};
  img.src=uri;return()=>{active=false;img.onload=null;};
 },[uri]);
 const image=uri&&loaded?.src===uri?loaded.img:null;
 const cloud=useMemo(()=>{
  const source=image??ink(body,item.kind==="text"?"#fff0dd":color);
  return source?sample(source,image?"image":"ink"):null;
 },[image,body,color,item.kind]);
 const signature=traceSignature(item.author);
 const signal=useRef(silentBands());
 const phase=useRef(0), target=useRef(scattered), hit=useRef<T.Mesh>(null);
 useEffect(()=>{target.current=scattered;},[scattered]);
 const surface=useMemo(()=>{if(!image)return null;const t=new T.Texture(image);t.colorSpace=T.SRGBColorSpace;t.minFilter=T.LinearFilter;t.needsUpdate=true;return t;},[image]);
 const face=useRef<T.MeshBasicMaterial>(null);
 useEffect(()=>()=>surface?.dispose(),[surface]);
 const impulse=useRef({t:-100,x:0,y:0}), mat=useMemo(()=>new T.ShaderMaterial({
  uniforms:{signaturePhase:{value:0},signatureCurl:{value:1},signatureHue:{value:0},resonance:{value:0},curlBand:{value:0},spark:{value:0},scatter:{value:0},imageMode:{value:0},time:{value:0},impulse:{value:0},bass:{value:0},opacity:{value:1},pixels:{value:21},origin:{value:new T.Vector2()},strength:{value:1}},
  vertexShader:vertex,fragmentShader:fragment,transparent:true,depthWrite:false,blending:T.NormalBlending,
 }),[]);
 const reduced=useMemo(()=>window.matchMedia("(prefers-reduced-motion: reduce)"),[]);
 useFrame(({clock,gl},dt)=>{
  const t=clock.elapsedTime;mat.uniforms.time.value=t;
  mat.uniforms.signaturePhase.value=signature.phase;mat.uniforms.signatureCurl.value=signature.curl;mat.uniforms.signatureHue.value=signature.hue;
  const frame=photismFrame(bands.current,resonance&&!reduced.matches?1:0,signal.current,dt);signal.current=frame;
  mat.uniforms.resonance.value=frame.warp;mat.uniforms.curlBand.value=frame.curl;mat.uniforms.spark.value=frame.spark;
  phase.current=image?(reduced.matches?(target.current?1:0):advanceMorph(phase.current,target.current,dt)):0;
  const amount=easeMorph(phase.current);
  mat.uniforms.imageMode.value=image?1:0;
  mat.uniforms.scatter.value=amount;
  mat.uniforms.opacity.value=alpha*(image?Math.min(1,phase.current*3.5):1);
  if(face.current){face.current.opacity=alpha*imageOpacity(phase.current);face.current.color.setScalar(1+bass.current*.13);}
  if(hit.current&&image&&cloud)hit.current.scale.set(1+amount*1.25,1+amount*1.25,1);
  mat.uniforms.impulse.value=Math.max(0,1-(t-impulse.current.t)/1.6)**2*(reduced.matches ? .24 : 1);
  mat.uniforms.origin.value.set(impulse.current.x,impulse.current.y);
  mat.uniforms.bass.value=reduced.matches?bass.current*.14:bass.current;
  mat.uniforms.strength.value=reduced.matches ? 0 : 1;
  mat.uniforms.pixels.value=(image?16:21)*gl.getPixelRatio();
 });
 useEffect(()=>()=>cloud?.mesh.dispose(),[cloud]);useEffect(()=>()=>mat.dispose(),[mat]);
 if(alpha<=.05||!cloud)return null;
 const nudge=(e:ThreeEvent<PointerEvent>)=>{
  e.stopPropagation();
  const hit=e.object.worldToLocal(e.point.clone());
  impulse.current={t:mat.uniforms.time.value,x:hit.x,y:hit.y};
 };
 return <Billboard position={at}>
  {surface&&<mesh raycast={()=>null}>
   <planeGeometry args={[cloud.width,cloud.height]}/>
   <meshBasicMaterial ref={face} map={surface} transparent depthWrite={false} opacity={scattered?0:alpha} toneMapped={false}/>
  </mesh>}
  <points geometry={cloud.mesh} material={mat} raycast={()=>null} frustumCulled={false}/>
  <mesh ref={hit} onPointerDown={e=>{if(!image)nudge(e);}} onPointerMove={e=>{if(!image&&e.buttons===1&&mat.uniforms.time.value-impulse.current.t>.14)nudge(e);}}
   onClick={e=>{if(image&&isMorphTap(e.delta,e.button)){e.stopPropagation();onScatter();}}}
   onDoubleClick={e=>{if(!image){e.stopPropagation();onOpen();}}}>
   <planeGeometry args={[cloud.width+.2,Math.max(.55,cloud.height+.2)]}/><meshBasicMaterial colorWrite={false} depthWrite={false}/>
  </mesh>
 </Billboard>;
}
