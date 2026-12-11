import {describe,it,expect} from "vitest";
import {refugeCreator} from "./refuge-creator";
describe("refuge creator",()=>{
 it("requires consent before any external request",async()=>{
  let calls=0;const c=refugeCreator("https://creator.example",async()=>{calls++;return Response.json({});},["meshy"]);
  await expect(c.submit({intent:"Garden",at:[0,0,0,0]},{externalDisclosure:true,budgetApproved:false})).rejects.toThrow();
  expect(calls).toBe(0);
 });
 it("submits only the brief and retrieves a ready asset from the pinned origin",async()=>{
  const paths:string[]=[];
  const c=refugeCreator("https://creator.example",async req=>{
   const u=new URL(req.url);expect(u.origin).toBe("https://creator.example");paths.push(u.pathname);
   if(u.pathname==="/generate"){expect(await req.json()).toEqual({intent:"Garden"});return Response.json({provider:"meshy",job:{id:"abc"},links:{model:"https://other.example"}});}
   if(u.pathname.endsWith(".glb"))return new Response("fixture",{headers:{"content-type":"model/gltf-binary"}});
   return Response.json({id:"abc",provider:"meshy",state:"succeeded",ready:true});
  },["meshy"]);
  const job=await c.submit({intent:"Garden",at:[0,0,0,0]},{externalDisclosure:true,budgetApproved:true});
  await c.model(job);expect(paths).toEqual(["/generate","/jobs/abc","/jobs/abc/model.glb"]);
 });
 it("rejects mock and path injection jobs",async()=>{
  const c=refugeCreator("https://creator.example",async()=>{throw Error("unexpected network");},["meshy"]);
  await expect(c.status({id:"../x",provider:"meshy"})).rejects.toThrow("Unapproved");
  await expect(c.status({id:"abc",provider:"mock"})).rejects.toThrow("Unapproved");
 });
});
