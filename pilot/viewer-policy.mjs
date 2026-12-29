// A 256-bit capability digest, not a credential. Rotate by replacing this digest.
export const viewerPolicy = Object.freeze({digest:"7a0a32cb8686ff70bd3a658cd140ea7944e10c8a56ff0d9dcb30b8fb9fe93621",expires:"2027-01-06T16:30:00Z"});
// Restricted to one Cata R6 deposit, not the visit capability.
export const cataOncePolicy = Object.freeze({digest:"3c28df67a2fe5b1845c8da72ac5e6a8011fc0d56892bedebd941d40025061e6b",expires:"2026-12-07T06:00:00Z"});

// Independent, short-lived grant for one human trace. Never a viewer or EA credential.
export const ownerOncePolicy = Object.freeze({digest:"3012651a643ff6720cae889ac1331b01da0070486828c1fd48d95694c34976fd",expires:"2026-12-20T14:00:00Z"});

// Separate, revocable grant for repeated creative deposits by the owner.
export const ownerCreativePolicy = Object.freeze({digest:"940bb97870774280fb235ff4b46c044f53de11a6e70f76d6a1c772eda0be58ce",permanent:true});

// Personal read-only invitation. Revoke independently by clearing/replacing its digest and redeploying.
export const ownerReadPolicy = Object.freeze({digest:"72bfe868867187f19dc2c973ec3f507c3a5e228d9d191433bcc59b08ffcbddac",permanent:true});
