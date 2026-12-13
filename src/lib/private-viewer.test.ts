import { describe, expect, it } from "vitest";
import { parseVisitFragment, visitorCreations } from "./private-viewer";

const valid={id:"initial",title:"Test uniquement",text:"Fixture locale",kind:"text",author:"Clochette",at:[1,2,3,4],created:1};
describe("private journal projection",()=>{
 it("takes valid signed text once, rejects spoofed and malformed entries",()=>{
  expect(visitorCreations({events:[
   {actor:"Clochette",kind:"CREATE",payload:valid},
   {actor:"Clochette",kind:"CREATE",payload:valid},
   {actor:"Gérard",kind:"CREATE",payload:valid},
   {actor:"Visiteur",kind:"CREATE",payload:{...valid,id:"outside",author:"Visiteur"}},
   {actor:"Gérard",kind:"ENTER",payload:valid},
   {actor:"Clochette",kind:"CREATE",payload:{...valid,id:"bad",at:[1,2,3,1e7]}},
  ]})).toEqual([valid]);
 });
 it("does not mistake technical presence for an authored trace",()=>{
  expect(visitorCreations({events:[]})).toEqual([]);
  expect(()=>visitorCreations({members:[]})).toThrow();
 });
});

it("projects authenticated PNG drawings",()=>{
 const drawing={...valid,kind:"drawing",mime:"image/png",data:"data:image/png;base64,AAAA"};
 const {text,...expected}=drawing;
 expect(visitorCreations({events:[{actor:"Clochette",kind:"CREATE",payload:drawing}]})).toEqual([expected]);
});

it("projects image links without loading them",()=>{
 const {text,...base}=valid;const item={...base,kind:"image-link",url:"https://example.com/meme.png"};
 expect(visitorCreations({events:[{actor:"Clochette",kind:"CREATE",payload:item}]})).toEqual([item]);
});

it("accepts a single launcher-safe fragment and keeps old visit links read-only",()=>{
 const viewer="V".repeat(43), owner="O".repeat(43);
 expect(parseVisitFragment("#entree="+viewer+"."+owner)).toEqual({viewer,owner});
 expect(parseVisitFragment("#visit="+viewer+"&depot="+owner)).toEqual({viewer,owner});
 expect(parseVisitFragment("#visit="+viewer)).toEqual({viewer,owner:""});
 expect(parseVisitFragment("#entree="+viewer)).toBeNull();
});
