import {describe,expect,it} from "vitest";
import {apply,exportCreation,importCreation,initialSpace,MEMBERS,neighborhood,project,readCreation,replay,unproject} from "./sherlock-space";
import type {Creation,Event,Group,Vec4} from "./sherlock-space";
const item:Creation={kind:"text",text:"La beauté du temps perdu.",title:"Une pensée",at:[6,-4,25,11],id:"one",created:1,author:"Clochette"};
const gather=(id:string,a:number,b:number,c:number):Event=>({type:"gather",group:{id,members:[MEMBERS[a],MEMBERS[b],MEMBERS[c]],at:[3,4,5,6],opened:1}});
describe("empty volume and authored objects",()=>{
 it("starts without a preset landscape, object or group",()=>expect(initialSpace()).toEqual({items:[],groups:[]}));
 it("places and moves an object at independent coordinates, preserving identity",()=>{
  const at:Vec4=[42,9,-20,-7];
  const state=replay([{type:"place",item},{type:"move",id:item.id,at}]);
  expect(state.items[0]).toEqual({...item,at});
  expect(()=>apply(state,{type:"place",item})).toThrow(/déjà/);
  expect(()=>apply(state,{type:"move",id:item.id,at:[0,0,Infinity,0]})).toThrow();
 });
 it("round-trips mobile-share files with text, a sketch, media and an object",()=>{
  const common={id:"media",title:"Une trace",at:item.at,created:3,author:"Gérard"} as const;
  const variants:Creation[]=[item,{...common,kind:"drawing",mime:"image/png",data:"data:image/png;base64,AA=="},{...common,kind:"media",mime:"video/mp4",data:"data:video/mp4;base64,AA=="},{...common,kind:"media",mime:"audio/wav",data:"data:audio/wav;base64,AA=="},{...common,kind:"object",shape:"ring",color:"#EA83AF"}];
  for(const sample of variants)expect(importCreation(exportCreation(sample))).toEqual(sample);
  expect(()=>readCreation({...common,kind:"media",mime:"image/svg+xml",data:"data:image/svg+xml;base64,AA=="})).toThrow();
  expect(()=>importCreation(JSON.stringify({format:"wrong",item}))).toThrow();
 });
});
describe("triangles and spatial neighborhoods",()=>{
 it("forms independent triangles, recomposes overlaps and permits dissolution",()=>{
  const events=[gather("t1",0,1,2),gather("t2",3,4,5),gather("t3",0,2,6)];
  expect(replay(events).groups.map(g=>g.id)).toEqual(["t2","t3"]);
  expect(replay([...events,{type:"disperse",id:"t3"}]).groups.map(g=>g.id)).toEqual(["t2"]);
  expect(()=>replay([gather("t4",0,1,1)])).toThrow(/distincts/);
 });
 it("projects and reverses the 4D view and reveals neighbors hidden in the initial slice",()=>{
  const far:Vec4=[0,0,2,8];
  expect(neighborhood(far[3],0)).toEqual(0);
  const angle=Math.PI/2,seen=project(far,angle);
  expect(Math.abs(seen[0])).toBeGreaterThan(7.9);
  expect(neighborhood(seen[3],0)).toBeGreaterThan(.99);
  for(const a of [-2.4,-1,0,1,2.4])unproject(project(item.at,a),a).forEach((value,i)=>expect(value).toBeCloseTo(item.at[i],10));
 });
});
