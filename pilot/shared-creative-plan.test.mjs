import test from 'node:test';import assert from 'node:assert/strict';import {plan,creativeCapabilityIds} from './shared-creative-plan.mjs';
test('private capability metadata does not grant authorization or publication',()=>{
 assert.ok(creativeCapabilityIds.includes('scene.material-pass'));assert.ok(creativeCapabilityIds.includes('geometry.sculta-finished'));
 const j={id:'demo',contract:'shared-creative-geometry-v1',origin:'sub-rosa',visibility:'private',publicationEnabled:false,maxPaidSpend:0,capability:'geometry.finish-pbr',inputs:[{role:'model',path:'studio/creative-inputs/demo/object.glb',sha256:'0'.repeat(64)}]};
 assert.equal(plan(j).payload.origin,'sub-rosa');assert.throws(()=>plan({...j,publicationEnabled:true}));assert.throws(()=>plan({...j,inputs:[{...j.inputs[0],path:'../private.glb'}]}));
});
