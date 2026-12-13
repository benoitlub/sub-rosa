import {describe,it,expect} from "vitest";
import {traceSignature} from "./trace-signature";
describe("trace signature",()=>{
 it("is deterministic and normalizes equivalent Unicode",()=>{
  expect(traceSignature("Gérard")).toEqual(traceSignature("Ge\u0301rard"));
  expect(traceSignature("Gérard")).not.toEqual(traceSignature("Clochette"));
 });
 it("keeps shader parameters bounded",()=>{
  for(const name of ["","Cata R6","Clochette","Gérard","Benoît"]){
   const s=traceSignature(name);
   expect(s.phase).toBeGreaterThanOrEqual(0);expect(s.phase).toBeLessThan(6.283);
   expect(s.curl).toBeGreaterThanOrEqual(.7);expect(s.curl).toBeLessThan(1.2);
   expect(s.hue).toBeGreaterThanOrEqual(0);expect(s.hue).toBeLessThan(1);
  }
 });
});