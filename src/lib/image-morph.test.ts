import {expect,it} from "vitest";
import {advanceMorph,easeMorph,imageOpacity,isMorphTap} from "./image-morph";
it("holds an image together until a tap; keeps the stars apart until the next tap",()=>{
 let p=advanceMorph(0,false,.1);expect(imageOpacity(p)).toBe(1);
 for(let i=0;i<60;i++)p=advanceMorph(p,true,1/60);
 expect(p).toBe(1);expect(imageOpacity(p)).toBe(0);
 expect(advanceMorph(p,true,.016)).toBe(1);
 for(let i=0;i<60;i++)p=advanceMorph(p,false,1/60);
 expect(p).toBe(0);expect(imageOpacity(p)).toBe(1);
});
it("reverses mid-flight without a jump and ignores drags or right-clicks",()=>{
 const p=advanceMorph(.5,false,.016);
 expect(easeMorph(p)).toBeLessThan(.5);
 expect(easeMorph(p)).toBeGreaterThan(.45);
 expect(isMorphTap(4,0)).toBe(true);
 expect(isMorphTap(12,0)).toBe(false);
 expect(isMorphTap(0,2)).toBe(false);
});
