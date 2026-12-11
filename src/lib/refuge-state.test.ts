import {describe,it,expect} from "vitest";
import {evolve,canVisit} from "./refuge-state";
const create=()=>evolve(null,"Clochette",{kind:"create",id:"garden",title:"Oasis",at:[1,2,3,4]});
describe("refuges",()=>{
 it("is private by default and invitations are revocable",()=>{
  const r=create();expect(canVisit(r,"Gérard")).toBe(false);
  const invited=evolve(r,"Clochette",{kind:"invite",member:"Gérard"});
  expect(canVisit(invited,"Gérard")).toBe(true);
  expect(canVisit(evolve(invited,"Clochette",{kind:"revoke",member:"Gérard"}),"Gérard")).toBe(false);
  expect(()=>evolve(invited,"Gérard",{kind:"move",at:[0,0,0,0]})).toThrow("Owner");
 });
 it("keeps revisions and restores earlier assets",()=>{
  const a=evolve(create(),"Clochette",{kind:"accept",assetId:"a",createdAt:1});
  const b=evolve(a,"Clochette",{kind:"accept",assetId:"b",createdAt:2});
  const c=evolve(b,"Clochette",{kind:"restore",revision:0});
  expect(c.revisions).toHaveLength(2);expect(c.revisions[c.active!].assetId).toBe("a");
  expect(()=>evolve(c,"Clochette",{kind:"restore",revision:3})).toThrow();
 });
});
