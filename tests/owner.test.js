import test from 'node:test';
import assert from 'node:assert/strict';
import {isOwner,authConfigured} from '../lib/owner.js';
const owner = {id:'user_owner',emailAddresses:[{emailAddress:'ryan@cdeplatforms.com',verification:{status:'verified'}}]};
test('only the verified owner email is admitted',()=>{
  assert.equal(isOwner(owner),true);
  assert.equal(isOwner({...owner,emailAddresses:[{emailAddress:' RYAN@CDEPLATFORMS.COM ',verification:{status:'verified'}}]}),true);
  assert.equal(isOwner({...owner,emailAddresses:[{emailAddress:'someone@example.com',verification:{status:'verified'}}]}),false);
  assert.equal(isOwner({...owner,emailAddresses:[{emailAddress:'ryan@cdeplatforms.com',verification:{status:'unverified'}}]}),false);
});
test('missing, banned and locked users are denied',()=>{
  for(const user of [null,{}, {...owner,banned:true}, {...owner,locked:true}]) assert.equal(isOwner(user),false);
});
test('both Clerk keys are required',()=>{
  assert.equal(authConfigured({}),false);
  assert.equal(authConfigured({NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY:'pk_test_example'}),false);
  assert.equal(authConfigured({NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY:'pk_test_example',CLERK_SECRET_KEY:'sk_test_example'}),true);
});
