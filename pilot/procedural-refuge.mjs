const origin="https://blacklace-metaverse.benoitlubert.workers.dev";
const max=128*1024;
export async function generateProcedural(intent,transport=fetch){
 if(typeof intent!=="string"||!intent.trim()||intent.length>4000)throw Error("Invalid intent");
 const req=async(path,init={})=>{
  const r=await transport(new Request(origin+path,{...init,redirect:"error",signal:AbortSignal.timeout(15000)}));
  if(!r.ok)throw Error("Creator unavailable");
  return r;
 };
 const result=await (await req("/procedural/generate",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({intent:intent.trim()})})).json();
 const id=result.job?.id;
 if(result.provider!=="procedural"||typeof id!=="string"||!/^[A-Za-z0-9_-]{1,128}$/.test(id))throw Error("Invalid creator job");
 const status=await (await req("/jobs/"+id)).json();
 if(status.id!==id||status.provider!=="procedural"||status.state!=="succeeded"||status.ready!==true)throw Error("Model unavailable");
 const response=await req("/jobs/"+id+"/model.glb");
 if(response.headers.get("content-type")?.split(";")[0]!=="model/gltf-binary"||!response.body)throw Error("Invalid model");
 const reader=response.body.getReader(),out=new Uint8Array(max);let n=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;if(n+value.length>max){await reader.cancel();throw Error("Model too large");}out.set(value,n);n+=value.length;}}finally{reader.releaseLock();}
 const bytes=out.slice(0,n),v=new DataView(bytes.buffer);
 if(n<28||v.getUint32(0,true)!==0x46546c67||v.getUint32(4,true)!==2||v.getUint32(8,true)!==n)throw Error("Invalid GLB");
 const len=v.getUint32(12,true);
 if(len%4||20+len+8>n||v.getUint32(16,true)!==0x4e4f534a)throw Error("Invalid GLB JSON");
 const gltf=JSON.parse(new TextDecoder().decode(bytes.slice(20,20+len)));
 if(gltf.asset?.version!=="2.0"||gltf.images?.length||gltf.extensionsUsed?.length||gltf.extensionsRequired?.length||gltf.buffers?.length!==1||gltf.buffers.some(b=>Object.hasOwn(b,"uri")))throw Error("Unsupported GLB");
 if(v.getUint32(20+len+4,true)!==0x004e4942||v.getUint32(20+len,true)!==n-28-len)throw Error("Invalid GLB BIN");
 return bytes;
}
