import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {template270Canonical,template270Hash} from './ordinary-unpublished-template-closure-policy.mjs';
import {createTemplate270IsolatedStandaloneFixture,openTemplate270IsolatedStandaloneFixture,TEMPLATE270_STANDALONE_FILES,verifyTemplate270ReviewedStandaloneSource} from './ordinary-unpublished-template-standalone-trust.mjs';
import {template270StandaloneTrustMain} from './ordinary-unpublished-template-standalone-launcher.mjs';

const nowMs=Date.parse('2026-12-06T10:00:00.000Z');
const fixture=()=>createTemplate270IsolatedStandaloneFixture({nowMs});
const encode=v=>Buffer.from(template270Canonical(v)+'\n');
const open=(f,expectedPinSha256=template270Hash(f.pinBytes),time=nowMs)=>openTemplate270IsolatedStandaloneFixture(f,{nowMs:time,expectedPinSha256});

test('fixture scope cannot invoke production inspect, attach an anchor, or execute payload',()=>{
 assert.throws(()=>template270StandaloneTrustMain(['inspect-reviewed']),/standalone_production_binding_missing/);
 for(const argv of [['close'],['install'],['deploy'],['inspect-reviewed','f'.repeat(64)],['inspect-reviewed','/tmp/fixture'],['inspect-isolated','/var/lib/faolla-unrelated']])
  assert.throws(()=>template270StandaloneTrustMain(argv),/standalone_invocation_invalid/);
 const path=fileURLToPath(new URL('./ordinary-unpublished-template-standalone-launcher.mjs',import.meta.url));
 assert.throws(()=>execFileSync(process.execPath,[path,'inspect-reviewed'],{stdio:'pipe'}),e=>e.status===1&&String(e.stderr).trim()==='template270_closure_standalone_production_binding_missing'&&e.stdout.length===0);
});

test('formal pure verifier obtains its own absent anchor before touching untrusted bytes',()=>{
 const {reviewBytes,bundleBytes,approvalBytes}=fixture();
 assert.throws(()=>verifyTemplate270ReviewedStandaloneSource({reviewBytes,bundleBytes,approvalBytes}),/standalone_production_binding_missing/);
 const neverInspect=new Proxy({}, {get(){throw Error('must not inspect formal bytes');},ownKeys(){throw Error('must not inspect formal bytes');}});
 assert.throws(()=>verifyTemplate270ReviewedStandaloneSource(neverInspect),/standalone_production_binding_missing/);
});

test('exact source handle exposes verified copies only, without authority, collateral bytes or execution',()=>{
 const f=fixture(),handle=open(f);
 assert.deepEqual(handle.filenames,TEMPLATE270_STANDALONE_FILES);
 assert.deepEqual({...handle.proof},{status:'source-verified-only',isolated:true,reviewedCommit:'a'.repeat(40),artifactSha256:template270Hash(f.bundleBytes),
  fileCount:5,productionEligible:false,payloadExecuted:false,closureAuthorized:false,filesWritten:0});
 assert.equal(Object.isFrozen(handle),true);assert.equal(Object.isFrozen(handle.proof),true);assert.equal(Object.isFrozen(handle.filenames),true);
 const name=handle.filenames[0],copy=handle.readBytes(name);assert.match(copy.toString(),/Synthetic source cannot be executed/);
 const real=handle.readBytes(name);copy.fill(0);assert.deepEqual(handle.readBytes(name),real);
 for(const path of ['../foo','./'+name,name+'\n','/etc/passwd','scripts/production.env'])assert.throws(()=>handle.readBytes(path),/standalone_source_file_not_admitted/);
 assert.throws(()=>handle.readBytes(name,'--copy'),/standalone_source_file_not_admitted/);
});

test('fixture accepts an exact matched Git bundle and does not create executable authority',()=>{
 const base=fixture(),content=JSON.parse(base.bundleBytes);content.reviewedCommit='1'.repeat(40);content.reviewedTree='2'.repeat(40);
 const f=createTemplate270IsolatedStandaloneFixture({nowMs,bundleBytes:encode(content)});
 assert.equal(open(f).proof.reviewedCommit,content.reviewedCommit);assert.equal(open(f).proof.payloadExecuted,false);
 assert.deepEqual(f.bundleBytes,encode(content));
 assert.throws(()=>createTemplate270IsolatedStandaloneFixture({nowMs,bundleBytes:encode(content),files:new Map()}),/standalone_fixture_files/);
});

test('missing, old, partial, substituted or rewritten package/pin rejects against original out-of-band anchor',()=>{
 const f=fixture(),expected=template270Hash(f.pinBytes);
 assert.throws(()=>open(f,expected,nowMs+600000),/standalone_approval_expired_or_future/);
 assert.throws(()=>open(f,expected,nowMs-2),/standalone_approval_expired_or_future/);
 for(const [field,code] of [['pinBytes','isolated_anchor_mismatch'],['reviewBytes','review_checksum'],
  ['bundleBytes','artifact_checksum'],['approvalBytes','independent_approval_checksum']]){
  for(const transform of [b=>Buffer.concat([b,Buffer.from(' ')]),b=>b.subarray(0,b.length-1)]){
   const changed={...f,[field]:transform(f[field])};assert.throws(()=>open(changed,expected),new RegExp(`standalone_${code}`));
  }
 }
 assert.throws(()=>open({...f,bundleBytes:Buffer.alloc(0)},expected),/standalone_bytes_invalid/);
 const next=createTemplate270IsolatedStandaloneFixture({nowMs:nowMs+1});
 assert.throws(()=>open(next,expected,nowMs+1),/standalone_isolated_anchor_mismatch/);
});

// Below, create a NEW fixture anchor to challenge each inner semantic binding,
// separate from the test above that guards against self-issued source trust.
function revise(f,scope,mutate){
 const pin=JSON.parse(f.pinBytes),review=JSON.parse(f.reviewBytes),bundle=JSON.parse(f.bundleBytes),approval=JSON.parse(f.approvalBytes);
 const changed={pin,review,bundle,approval};mutate(changed[scope]);
 const bundleBytes=encode(bundle);
 if(scope==='bundle'){pin.artifact.sha256=template270Hash(bundleBytes);review.artifact.sha256=pin.artifact.sha256;approval.artifactSha256=pin.artifact.sha256;}
 const reviewBytes=encode(review);
 if(scope==='review'||scope==='bundle'){pin.reviewSha256=template270Hash(reviewBytes);approval.reviewSha256=pin.reviewSha256;}
 const approvalBytes=encode(approval);pin.approvalSha256=template270Hash(approvalBytes);
 return {pinBytes:encode(pin),reviewBytes,bundleBytes,approvalBytes};
}
for(const [what,scope,mutate,reason] of [
 ['scope widened','approval',a=>a.scope='release-install','approval_scope_mismatch'],
 ['approval target replaced','approval',a=>a.historicalTarget='d'.repeat(40),'approval_scope_mismatch'],
 ['isolated approval claiming production','approval',a=>a.kind='independently-recorded-template270-scope-approval-v1','approval_scope_mismatch'],
 ['wrong approved main','review',a=>a.main.head='d'.repeat(40),'review_source_binding'],
 ['PR tree does not match main tree','review',a=>a.pullRequest.tree='d'.repeat(40),'review_pr_binding'],
 ['PR source commit is #270','review',a=>a.pullRequest.number=270,'review_pr_binding'],
 ['wrong CI commit','review',a=>a.mainCi.runs[1].head_sha='d'.repeat(40),'review_ci_source'],
 ['CI rerun and job mismatch','review',a=>a.mainCi.runs[1].run_attempt++,'review_ci_incomplete'],
 ['CI failure','review',a=>a.mainCi.runs[1].conclusion='failure','review_ci_incomplete'],
 ['CI jobs missing','review',a=>a.mainCi.jobsByRun[301].pop(),'review_ci_incomplete'],
 ['artifact stale run attempt','pin',a=>a.artifact.runAttempt++,'review_source_binding'],
 ['wrong artifact name','pin',a=>a.artifact.name='not-one-verified','artifact_pin'],
 ['path traversal','bundle',a=>a.files[0].path='../foo','bundle_inventory_mismatch'],
 ['duplicate source','bundle',a=>a.files[0]=a.files[1],'bundle_inventory_mismatch'],
 ['source mode changed','bundle',a=>a.files[0].mode='100755','bundle_inventory_mismatch'],
 ['unexpected source','bundle',a=>a.files.push(a.files[0]),'bundle_identity'],
 ['mismatched blob byte contents','bundle',a=>a.files[0].base64=Buffer.from('var substitute=1;').toString('base64'),'bundle_file_digest'],
 ['noncanonical base64','bundle',a=>a.files[0].base64=a.files[0].base64.slice(0,-1)+'\n','bundle_file_digest'],
 ['reviewed tree and commit declared same','pin',a=>a.reviewedTree=a.reviewedCommit,'pin_identity'],
 ['mis-labeled production pin','pin',a=>a.kind='template270-standalone-independent-production-pin','pin_identity'],
])test('reject '+what,()=>assert.throws(()=>open(revise(fixture(),scope,mutate)),new RegExp('standalone_'+reason)));

test('launcher and its source contracts are read-only and never link payload files',()=>{
 for(const f of ['trust','launcher']){
  const text=readFileSync(new URL('./ordinary-unpublished-template-standalone-'+f+'.mjs',import.meta.url),'utf8');
  assert.doesNotMatch(text,/\b(?:writeFileSync|linkSync|unlinkSync|spawnSync|execFileSync|collectRemoteReleaseReview|readTemplate270ClosureReceipt|evaluate)\b|from ['"]\.\/ordinary-unpublished-template-closure\.mjs['"]/);
 }
});
