// Same bounded audiovisual envelope as the Blacklace adapter; independent runtime.
export type Bands={bass:number;mid:number;treble:number};
export const silentBands=():Bands=>({bass:0,mid:0,treble:0});
const clamp=(n:number|undefined)=>typeof n==="number"&&Number.isFinite(n)?Math.max(0,Math.min(1,n)):0;
export function photismFrame(bands:Partial<Bands>={},intensity=0,previous:Partial<Bands>={},dt=1/30){
 const k=1-Math.exp(-Math.max(0,Math.min(.1,dt))*7);
 const bass=clamp(previous.bass)+(clamp(bands.bass)-clamp(previous.bass))*k;
 const mid=clamp(previous.mid)+(clamp(bands.mid)-clamp(previous.mid))*k;
 const treble=clamp(previous.treble)+(clamp(bands.treble)-clamp(previous.treble))*k;
 const level=clamp(intensity);
 return {bass,mid,treble,level,warp:level*(.30+.55*bass+.15*mid),curl:level*(.25+.75*mid),spark:level*treble};
}
export function spectrumBands(spectrum:Uint8Array,sampleRate:number,fftSize:number):Bands{
 if(!spectrum.length||!Number.isFinite(sampleRate)||sampleRate<=0||fftSize<=0)return silentBands();
 const band=(lo:number,hi:number)=>{const step=sampleRate/fftSize;const start=Math.max(1,Math.ceil(lo/step)),end=Math.min(spectrum.length,Math.ceil(hi/step));let sum=0;for(let i=start;i<end;i++)sum+=spectrum[i];return end>start?sum/(255*(end-start)):0;};
 return {bass:band(30,180),mid:band(180,2500),treble:band(2500,10000)};
}
