const clamp = (n:number) => Math.min(1, Math.max(0,n));
export function matterSignal(wave: Uint8Array, spectrum: Uint8Array, sampleRate: number, fftSize: number) {
 let square=0, peak=0;
 for(const byte of wave) {const v=(byte-128)/128;square+=v*v;}
 const rms=Math.sqrt(square/Math.max(1,wave.length));
 const bins=Math.min(spectrum.length-1,Math.max(1,Math.round(250*fftSize/sampleRate)));
 for(let i=1;i<=bins;i++)peak=Math.max(peak,spectrum[i]/255);
 if(rms<.002)return 0;
 return clamp(Math.max(rms*4.8,peak*.74));
}
export function audioEnvelope(before:number,target:number) {
 return before+(target-before)*(target>before?.62:.18);
}
export function demoWav() {
 const rate=22050,n=rate*7;
 const data=new ArrayBuffer(44+n*2),v=new DataView(data);
 const str=(i:number,s:string)=>{for(const c of s)v.setUint8(i++,c.charCodeAt(0));};
 str(0,"RIFF");v.setUint32(4,36+n*2,true);str(8,"WAVEfmt ");v.setUint32(16,16,true);
 v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);
 v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);
 str(36,"data");v.setUint32(40,n*2,true);
 for(let i=0;i<n;i++){
  const t=i/rate,b=t%.67,env=Math.min(1,b*70)*Math.exp(-b*12)*Math.min(1,(7-t)*6);
  v.setInt16(44+2*i,Math.round(.48*32767*env*Math.sin(2*Math.PI*(77*b+1.4*(1-Math.exp(-11*b))))),true);
 }
 return new Blob([data],{type:"audio/wav"});
}
