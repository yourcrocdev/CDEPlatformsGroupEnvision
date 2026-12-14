import test from 'node:test';
import assert from 'node:assert/strict';
import {isOwner,authConfigured,ownerEmail} from '../lib/owner.js';
const env = {ENVISION_OWNER_EMAIL:'owner@example.com'};
const owner = {id:'user_owner',emailAddresses:[{emailAddress:'owner@example.com',verification:{status:'verified'}}]};
test('only the verified owner email is admitted',()=>{
  assert.equal(isOwner(owner,env),true);
  assert.equal(isOwner({...owner,emailAddresses:[{emailAddress:' OWNER@EXAMPLE.COM ',verification:{status:'verified'}}]},env),true);
  assert.equal(isOwner({...owner,emailAddresses:[{emailAddress:'someone@example.com',verification:{status:'verified'}}]},env),false);
  assert.equal(isOwner({...owner,emailAddresses:[{emailAddress:'owner@example.com',verification:{status:'unverified'}}]},env),false);
});
test('missing, banned and locked users are denied',()=>{
  for(const user of [null,{}, {...owner,banned:true}, {...owner,locked:true}]) assert.equal(isOwner(user,env),false);
});
test('no configured owner email admits nobody',()=>{
  for(const value of [undefined,'','   ']) {
    assert.equal(ownerEmail({ENVISION_OWNER_EMAIL:value}),null);
    assert.equal(isOwner(owner,{ENVISION_OWNER_EMAIL:value}),false);
  }
  assert.equal(ownerEmail({ENVISION_OWNER_EMAIL:' Owner@Example.com '}),'owner@example.com');
});
test('both Clerk keys and the owner email are required',()=>{
  const keys={NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY:'pk_test_example',CLERK_SECRET_KEY:'sk_test_example'};
  assert.equal(authConfigured({}),false);
  assert.equal(authConfigured({NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY:'pk_test_example'}),false);
  assert.equal(authConfigured(keys),false);
  assert.equal(authConfigured({...keys,...env}),true);
});
