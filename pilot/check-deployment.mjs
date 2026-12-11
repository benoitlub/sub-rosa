const origin="https://sub-rosa-ea.benoitlubert.workers.dev";
for(const path of ["/health","/events","/presence","/viewer/events"]){
 const response=await fetch(origin+path,{redirect:"error",cache:"no-store",signal:AbortSignal.timeout(12000)});
 const expected=path==="/health"?200:401;
 if(response.status!==expected)throw Error(path+": expected "+expected+", got "+response.status);
 console.log(path+" "+response.status);
 await response.body?.cancel();
}
console.log("Public health and unauthenticated access checks passed; authenticated identity and deployed revision remain unverified.");
