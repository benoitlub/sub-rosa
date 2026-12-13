export const morphDuration=.88;
export const advanceMorph=(progress:number,scattered:boolean,dt:number)=>{
 const next=progress+(scattered?1:-1)*Math.max(0,Math.min(dt,.1))/morphDuration;
 return Math.max(0,Math.min(1,next));
};
export const easeMorph=(v:number)=>v*v*(3-2*v);
export const imageOpacity=(v:number)=>1-easeMorph(Math.min(1,v*2.85));
export const isMorphTap=(delta:number,button:number)=>delta<=7&&button===0;
