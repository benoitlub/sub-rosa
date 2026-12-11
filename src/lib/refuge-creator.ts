export type RefugeBrief = {intent:string; at:[number,number,number,number]};
export type RefugeJob = {id:string; provider:string};
type Transport = (request:Request)=>Promise<Response>;
export function refugeCreator(origin:string, transport:Transport, allowedProviders:readonly string[]) {
 const base=new URL(origin);
 if(base.protocol!=="https:"||base.username||base.password||base.pathname!=="/"||base.search||base.hash)throw Error("Invalid creator origin");
 const request=async(path:string,init?:RequestInit)=>{
  const response=await transport(new Request(new URL(path,base),{...init,redirect:"error",cache:"no-store"}));
  if(!response.ok)throw Error("Creator HTTP "+response.status);
  return response;
 };
 const validId=(id:string)=>typeof id==="string"&&/^[A-Za-z0-9_-]{1,512}$/.test(id);
 const check=(job:RefugeJob)=>{if(!validId(job.id)||job.provider==="mock"||!allowedProviders.includes(job.provider))throw Error("Unapproved creator job");};
 return {
  async submit(brief:RefugeBrief, approval:{externalDisclosure:boolean;budgetApproved:boolean}):Promise<RefugeJob>{
   if(!approval.externalDisclosure||!approval.budgetApproved||!allowedProviders.length)throw Error("Generation not approved");
   if(typeof brief.intent!=="string"||!brief.intent.trim()||brief.intent.length>4000||!Array.isArray(brief.at)||brief.at.length!==4||!brief.at.every(n=>Number.isFinite(n)&&Math.abs(n)<=100000))throw Error("Invalid refuge brief");
   const result=await (await request("/generate",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({intent:brief.intent.trim()})})).json();
   const job={id:result.job?.id,provider:result.provider};check(job);return job;
  },
  async status(job:RefugeJob){
   check(job);const result=await (await request("/jobs/"+job.id)).json();
   if(result.id!==job.id||result.provider!==job.provider||!["queued","running","succeeded","failed"].includes(result.state))throw Error("Invalid creator status");
   return {state:result.state as "queued"|"running"|"succeeded"|"failed",ready:result.state==="succeeded"&&result.ready===true};
  },
  async model(job:RefugeJob){
   check(job);const status=await this.status(job);if(!status.ready)throw Error("Model not ready");
   const response=await request("/jobs/"+job.id+"/model.glb");
   if(response.headers.get("content-type")?.split(";")[0]!=="model/gltf-binary")throw Error("Invalid model type");
   return response;
  }
 };
}
