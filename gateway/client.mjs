export function connectEA(url,token){
 const request=async(path,body)=>{const r=await fetch(url.replace(/\/$/,"")+path,{method:body?"POST":"GET",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},...(body?{body:JSON.stringify(body)}:{})});if(!r.ok)throw Error("SUB ROSA: "+r.status);return r.json()};
 return {observe:(after=0)=>request("/events?after="+encodeURIComponent(after)),send:(kind,payload={})=>request("/events",{kind,payload}),create:(title,text,at=[0,0,0,0])=>request("/events",{kind:"CREATE",payload:{title,text,at}})};
}
