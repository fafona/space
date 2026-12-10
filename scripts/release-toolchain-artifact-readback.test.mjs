import assert from 'node:assert/strict';
import test from 'node:test';
import {awaitExactArtifact} from './release-toolchain-artifact-readback.mjs';
const input={runId:'123',attempt:'1',artifactId:'456',digest:'a'.repeat(64),head:'b'.repeat(40),token:'test-only'};
const artifact={id:456,name:'release-toolchain-ingress-evidence',expired:false,digest:'sha256:'+input.digest,
 workflow_run:{id:123,head_sha:input.head},size_in_bytes:207};
const response=(artifacts,status=200)=>({status,text:async()=>JSON.stringify({total_count:artifacts.length,artifacts})});
test('only the exact upload becomes ready after bounded listing propagation',async()=>{
 let calls=0,waits=0;
 const proof=await awaitExactArtifact(input,{fetcher:async(url,options)=>{
  assert.equal(url,'https://api.github.com/repos/fafona/space/actions/runs/123/artifacts?per_page=100');
  assert.equal(options.redirect,'error');assert.equal(options.headers.Authorization,'Bearer test-only');
  return response(++calls===3?[artifact]:[]);
 },sleep:async ms=>{assert.equal(ms,2000);waits++;}});
 assert.equal(proof.artifactId,456);assert.equal(calls,3);assert.equal(waits,2);
});
test('another artifact never substitutes for the missing exact upload',async()=>{
 let calls=0;
 await assert.rejects(awaitExactArtifact(input,{fetcher:async()=>{calls++;return response([{...artifact,id:457}]);},sleep:async()=>{}}),/visibility_timeout/);
 assert.equal(calls,30);
});
test('mismatched metadata and API denial refuse immediately',async t=>{
 for(const [name,patch]of Object.entries({digest:{digest:'sha256:'+'c'.repeat(64)},expired:{expired:true},name:{name:'wrong'},
  run:{workflow_run:{id:124,head_sha:input.head}},head:{workflow_run:{id:123,head_sha:'c'.repeat(40)}},size:{size_in_bytes:0}})){
  await t.test(name,async()=>assert.rejects(awaitExactArtifact(input,{fetcher:async()=>response([{...artifact,...patch}]),
   sleep:async()=>assert.fail('must not retry wrong identity')}),/identity/));
 }
 await assert.rejects(awaitExactArtifact(input,{fetcher:async()=>response([],403)}),/api/);
});
test('rerun name is bound to the exact run and attempt',async()=>{
 await assert.rejects(awaitExactArtifact({...input,attempt:'2'},{fetcher:async()=>response([artifact])}),/identity/);
 const proof=await awaitExactArtifact({...input,attempt:'2'},{fetcher:async()=>response([{...artifact,name:'release-toolchain-ingress-evidence-r123-a2'}])});
 assert.equal(proof.attempt,2);
});
test('source package kinds require their own exact names and never use the synthetic artifact',async()=>{
 for(const [kind,name]of Object.entries({'template270-standalone-source':'template270-standalone-source-v1-r123-a1','template270-occupied-v2-source':'template270-occupied-v2-review-source-r123-a1'})){
  await assert.rejects(awaitExactArtifact({...input,kind},{fetcher:async()=>response([artifact])}),/identity/);
  assert.equal((await awaitExactArtifact({...input,kind},{fetcher:async()=>response([{...artifact,name}])})).artifactId,456);
 }
 await assert.rejects(awaitExactArtifact({...input,kind:'arbitrary'},{fetcher:async()=>assert.fail('no network')}),/kind/);
});
