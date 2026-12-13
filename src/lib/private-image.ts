export async function compactPrivateImage(file:File):Promise<string>{
 if(file.size>20*1024*1024)throw Error("Choisis une image de moins de 20 Mo.");
 // SVG and arbitrary files are never imported. Android photos are commonly JPEG or WebP.
 if(!/^(image\/(png|jpeg|webp|gif)|)$/.test(file.type)||(!file.type&&!/\.(png|jpe?g|webp|gif)$/i.test(file.name)))
  throw Error("Choisis une image PNG, JPG, WebP ou GIF.");
 const url=URL.createObjectURL(file);
 try{
  const img=new Image();img.src=url;await img.decode().catch(()=>{throw Error("Cette image ne peut pas être ouverte.");});
  const w=img.naturalWidth,h=img.naturalHeight,canvas=document.createElement("canvas");
  const ctx=canvas.getContext("2d");if(!ctx||!w||!h)throw Error("Cette image ne peut pas être préparée.");
  for(const size of [768,580,420,310,220]){
   const scale=Math.min(1,size/Math.max(w,h));canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
   ctx.drawImage(img,0,0,canvas.width,canvas.height);
   const data=canvas.toDataURL("image/png");if(data.length<=320000)return data;
  }
  throw Error("Cette image reste trop volumineuse. Essaie une version plus petite.");
 }finally{URL.revokeObjectURL(url);}
}
