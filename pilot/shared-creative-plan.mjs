// Model-neutral private creative job relay. No automatic dispatch or publication.
const id=s=>typeof s==='string'&&/^[a-z0-9][a-z0-9-]{0,62}$/.test(s);
const validSHA=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const roles={'geometry.sculta':['script'],'geometry.sculta-finished':['script'],'geometry.finish-pbr':['model'],'scene.material-pass':['image','recipe'],'geometry.audio-sculpture':['audio'],'geometry.pointcloud':['image','depth']};
const origins=new Set(['metaverse-creator','poulpe-fiction','blacklace-publisher-ai','sub-rosa','triangle-studio']);
const extensions={script:'sculta',audio:'wav',image:'(?:png|jpe?g|webp)',depth:'bin',model:'glb',recipe:'json',...Object.fromEntries(Array.from({length:8},(_,i)=>['mask-'+i,'png']))};
const required=['contract','id','origin','capability','visibility','publicationEnabled','maxPaidSpend','inputs'];
const check=(x,m)=>{if(!x)throw Error(m)};
export function plan(job){
 check(job&&typeof job==='object'&&!Array.isArray(job)&&Object.keys(job).length===required.length&&Object.keys(job).every(k=>required.includes(k)),'invalid request');
 check(job.contract==='shared-creative-geometry-v1'&&id(job.id)&&origins.has(job.origin)&&Object.hasOwn(roles,job.capability)&&job.visibility==='private'&&job.publicationEnabled===false&&job.maxPaidSpend===0,'private zero-cost request required');
 const expected=[...roles[job.capability]];
 if(job.capability==='scene.material-pass'){check(Array.isArray(job.inputs)&&job.inputs.length>=3&&job.inputs.length<=10,'one to eight masks required');for(let i=0;i<job.inputs.length-2;i++)expected.push('mask-'+i)}
 check(Array.isArray(job.inputs)&&job.inputs.length===expected.length&&new Set(job.inputs.map(i=>i?.role)).size===job.inputs.length,'inputs required');
 for(const i of job.inputs){
  check(i&&Object.keys(i).length===3&&['role','path','sha256'].every(k=>Object.hasOwn(i,k))&&expected.includes(i.role)&&validSHA(i.sha256)&&typeof i.path==='string'&&new RegExp('^studio/creative-inputs/'+job.id+'/[A-Za-z0-9_-]+\\.'+extensions[i.role]+'$','i').test(i.path),'invalid scoped input');
 }
 return {id:job.id,relative:'studio/creative-jobs/'+job.id+'.json',payload:job};
}

export const creativeCapabilityIds=Object.freeze(Object.keys(roles));
