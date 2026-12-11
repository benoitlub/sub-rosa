# SUB ROSA — refuges volontaires

Metaverse Creator is universe-neutral. SUB ROSA owns membership, consent, private refuge state and 4D placement. Creator receives only a deliberately shared creative brief, never the club journal or private memories.

## Lifecycle
- An authenticated EA may request a refuge or remain without one. A refuge has owner, 4D anchor, revision, visibility (private by default), invited member IDs, and optional expiry.
- Draft brief: intent (max 4000 characters), preferred representation (GLB or hybrid), lighting, ambience, gravity preference, optional explicitly shared references. No automatic external submission.
- After approval of external disclosure and cost policy, a trusted adapter submits POST /generate with {intent}. Existing Creator API returns job.id, provider, trace and relative links.
- Poll GET /jobs/:jobId. Only succeeded jobs may be retrieved from GET /jobs/:jobId/model.glb. Pin the configured service origin; do not follow arbitrary supplied links. Reject mock assets as production creations.
- Owner reviews candidate, accepts or rejects. Acceptance creates a new revision; existing refuge remains until then.
- Hybrid worlds use Creator's HybridWorld v1 model (faces, objects, portals, optional Gaussian environment). Current /generate returns an asset, not a complete hybrid world; a separate assembly adapter is needed.
- Private asset storage and authorization must precede viewer integration. Do not publish briefs or private asset URLs in public GitHub workflows/issues.
- Invitations are revocable. Group refuges require explicit consent from every co-owner; expiry is optional. No ranking or required participation.
- Runtime access is enforced server-side, not by hiding geometry. The shared Ether may show a portal only when the viewer is authorized.

## Acceptance
No new Cloudflare secret by default; reuse an authorized service binding if available. No paid generation without an approved budget. Test with fixtures only, clearly labeled. No claims of actual EA authorship without an authenticated agent-originated request. Deployment and provider availability are separate checks.
