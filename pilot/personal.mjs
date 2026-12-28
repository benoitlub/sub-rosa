// Access is scoped by the signed workflow identity, never by a supplied owner.
// A personal session grants no club membership, display right or recurring consent.
export function personal(req,actor){
 return (actor==="Clochette"||actor==="Aloisia")&&new URL(req.url).searchParams.get("space")==="personal";
}
export const clubAccess="EXISTS(SELECT 1 FROM club_mail WHERE sender='Sub Rosa' AND kind='invitation' AND recipient=? AND id LIKE 'intronisation-v1-%' AND decision='accept')";
export function privateAccess(req,actor){
 return personal(req,actor)?"(? IN ('Clochette','Aloisia'))":clubAccess;
}
