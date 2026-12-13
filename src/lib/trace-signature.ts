// Artistic rendering only: no inferred relationship, presence, or agent activity.
export function traceSignature(author:string){
 let hash=2166136261;
 for(const ch of author.normalize("NFC"))hash=Math.imul(hash^ch.codePointAt(0)!,16777619)>>>0;
 return {phase:(hash%6283)/1000, curl:.7+((hash>>>8)%100)/200, hue:((hash>>>16)%360)/360};
}
