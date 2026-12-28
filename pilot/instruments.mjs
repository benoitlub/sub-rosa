// Closed score format. Only numeric decisions and a fixed palette reach the renderer.
const integer=(n,a,b)=>Number.isInteger(n)&&n>=a&&n<=b;
export function validScore(s){
 return Array.isArray(s)&&s.length>=4&&s.length<=24&&s.every(n=>integer(n,0,95));
}
// Adapted from blacklace-publisher-ai 5a375bec47d0f057bd33ed17ffb6e59a7deb4398,
// artifacts/api-server/src/publisher/studio/audio.ts, originalSoundtrack.
// Mix the backing track at native study sample rate. The EA selects the chord offset.
const chords=[[130.81,164.81,196],[110,130.81,164.81],[146.83,174.61,220],[98,123.47,146.83]];
function backing(t,duration,offset){
 const [a,b,c]=chords[(offset+Math.floor(t/3))%4],phase=2*Math.PI*t;
 const fade=Math.min(1,t/.4,(duration-t)/.8);
 return fade*((Math.sin(phase*a)+Math.sin(phase*b)+Math.sin(phase*c))*.012+
  Math.sin(phase*65.4)*Math.exp(-(t%.5)*14)*.035);
}
export function audio(s,accompanied=false){
 const rate=22050,step=Math.floor(rate*15/(64+s[0])),samples=step*s.length;
 const bytes=new Uint8Array(44+samples*2),v=new DataView(bytes.buffer);
 const mark=(i,t)=>bytes.set(new TextEncoder().encode(t),i);
 mark(0,'RIFF');v.setUint32(4,bytes.length-8,true);mark(8,'WAVEfmt ');
 v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);
 v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);
 mark(36,'data');v.setUint32(40,samples*2,true);
 for(let j=0;j<s.length;j++){
  const n=s[j],pitch=110*2**((n%36)/12),tau=2*Math.PI*pitch/rate;
  for(let i=0;i<step;i++){
   const env=Math.min(1,i/140,(step-i)/260)*Math.exp(-2*i/step);
   const tone=Math.sin(tau*i)+.22*Math.sin(tau*i*(2+s[1]%4));
   const pos=j*step+i,melody=n===0?0:tone*env*18500;
   const mix=accompanied?backing(pos/rate,samples/rate,s[2])*65534:0;
   v.setInt16(44+2*pos,Math.round(melody+mix),true);
  }
 }
 return bytes;
}
function block(tag,data){
 const b=new Uint8Array(data.length+12),v=new DataView(b.buffer);
 v.setUint32(0,data.length);b.set(new TextEncoder().encode(tag),4);b.set(data,8);
 let c=-1;
 for(const x of b.subarray(4,b.length-4)){
  c^=x;
  for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);
 }
 v.setUint32(b.length-4,~c);return b;
}
export async function painting(s){
 const w=256,stride=w*3+1,p=new Uint8Array(w*stride);
 for(let y=0;y<w;y++)for(let x=0;x<w;x++){
  const i=y*stride+1+x*3;
  p[i]=8+s[0]%35;p[i+1]=9+s[1]%30;p[i+2]=20+s[2]%50;
 }
 for(let j=0;j<s.length;j++){
  const a=s[j],b=s[(j+1)%s.length],d=s[(j+2)%s.length];
  const cx=20+(a*7+j*47)%216,cy=20+(b*9+j*31)%216,r=10+d%56;
  for(let y=Math.max(0,cy-r);y<Math.min(w,cy+r);y++)for(let x=Math.max(0,cx-r);x<Math.min(w,cx+r);x++){
   const q=((x-cx)**2+(y-cy)**2)/(r*r);
   if(q>1||(j%3===1&&q<.74))continue;
   const i=y*stride+1+x*3;
   for(let k=0;k<3;k++)p[i+k]=.28*p[i+k]+.72*(60+(s[(j+k)%s.length]*7+49*k)%195);
  }
 }
 const hdr=new Uint8Array(13),v=new DataView(hdr.buffer);v.setUint32(0,w);v.setUint32(4,w);hdr.set([8,2],8);
 const compressed=await new Response(new Blob([p]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer();
 return new Uint8Array(await new Blob([new Uint8Array([137,80,78,71,13,10,26,10]),block('IHDR',hdr),block('IDAT',new Uint8Array(compressed)),block('IEND',new Uint8Array())]).arrayBuffer());
}
