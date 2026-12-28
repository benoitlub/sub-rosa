// Real, neutral renderer smoke; no member credentials, no storage or publication.
import {renderSculpture} from "./sculpture.mjs";
const recipe={parts:[
 {shape:"torus",position:[0,1,0],scale:[1,1,1],rotation:[30,0,45],color:"#3b82f6"},
 {shape:"sphere",position:[0,1,0],scale:[.3,.3,.3],rotation:[0,0,0],color:"#e5b34a"}
]};
const result=await renderSculpture(recipe);
if(result.inspection.parts!==2||result.inspection.triangles<100||result.bytes.length<1000)throw Error("Invalid real sculpture");
console.log(JSON.stringify({provider:result.inspection.provider,bytes:result.bytes.length,triangles:result.inspection.triangles,sha256:result.sha256}));
