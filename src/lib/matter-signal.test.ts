import {expect,it} from "vitest";
import {audioEnvelope,demoWav,matterSignal} from "./matter-signal";
it("holds still during silence, even with a lingering spectrum",()=>{
 expect(matterSignal(new Uint8Array(32).fill(128),new Uint8Array(16).fill(140),48000,32)).toBe(0);
});
it("reacts to a bass pulse and to audible music without sub-bass, then releases",()=>{
 const wave=new Uint8Array(2048).map((_,i)=>Math.round(128+Math.sin(i*.22)*38));
 const bass=new Uint8Array(1024);bass[6]=240;
 const upper=new Uint8Array(1024);upper[244]=240;
 expect(matterSignal(wave,bass,48000,2048)).toBeGreaterThan(.6);
 expect(matterSignal(wave,upper,48000,2048)).toBeGreaterThan(.6);
 expect(audioEnvelope(0,.8)).toBeGreaterThan(.4);
 expect(audioEnvelope(.8,0)).toBeLessThan(.8);
});
it("creates a valid local test beat with real nonzero PCM",async()=>{
 const b=await demoWav().arrayBuffer(),d=new DataView(b);
 expect(d.getUint32(40,true)).toBe(b.byteLength-44);
 expect(new Int16Array(b,44,22050).some(x=>Math.abs(x)>10000)).toBe(true);
});
