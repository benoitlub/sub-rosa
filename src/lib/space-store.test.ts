import "fake-indexeddb/auto";
import {expect,it} from "vitest";
import {events,record} from "./space-store";
import {replay} from "./sherlock-space";
it("replays deposits, edits and group changes from browser memory",async()=>{
 const item={id:"m",author:"Visiteur",kind:"text",title:"Test",text:"Un texte",at:[0,1,2,3],created:1} as const;
 await record({type:"place",item:{...item,at:[...item.at]}});
 await record({type:"move",id:"m",at:[-97,8,2,12]});
 await record({type:"gather",group:{id:"t",members:["Sherlock","La Fée Belette","Cata R6"],at:[1,3,7,-8],opened:10}});
 await record({type:"disperse",id:"t"});
 const log=await events();
 expect(log).toHaveLength(4);
 expect(replay(log)).toEqual({items:[{...item,at:[-97,8,2,12]}],groups:[]});
});
