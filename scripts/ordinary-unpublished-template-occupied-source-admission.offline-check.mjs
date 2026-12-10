import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {template270Canonical,template270Hash} from './ordinary-unpublished-template-closure-policy.mjs';
import {
 TEMPLATE270_V2_REVIEW_FILES,inspectTemplate270V2ProductionSource,
 makeTemplate270V2LocalSourceBundle,verifyTemplate270V2LocalSourceOnly,
} from './ordinary-unpublished-template-occupied-source-admission.mjs';
import {buildTemplate270StandaloneGitBundle} from './ordinary-unpublished-template-standalone-package.mjs';

// Explicit offline-lab check, not an auto-discovered CI test. It uses a real
// previously validated Linux binary and the locally retained V1 commit.
// The approvals below are synthetic test inputs and are never exported.
const runtimePath=process.env.TEMPLATE270_LAB_NODE;
assert.ok(runtimePath,'TEMPLATE270_LAB_NODE must identify the verified isolated Linux x64 Node v20.20.1');
const runtimeBytes=readFileSync(runtimePath);
const runtimeSha='a03953a7b16bff002b94d6fb58ada900b68241cbcaee6efc400b20dadd36dddc';
assert.equal(template270Hash(runtimeBytes),runtimeSha);
const cwd=fileURLToPath(new URL('../',import.meta.url));
const git=(...args)=>execFileSync('git',args,{cwd,encoding:'utf8'}).trim();
const commit=process.env.TEMPLATE270_REVIEW_COMMIT||git('rev-parse','HEAD');
const tree=git('rev-parse',commit+'^{tree}');
const bytes=makeTemplate270V2LocalSourceBundle(cwd,commit);
const bundle=JSON.parse(bytes);
const encode=value=>Buffer.from(template270Canonical(value)+'\n');
const nowMs=1_800_000_000_000;
const fixtureApproval={
 kind:'template270-occupied-v2-isolated-source-approval',schemaVersion:2,
 scope:bundle.scope,repository:bundle.repository,target:bundle.target,
 sourceCommit:commit,sourceTree:tree,bundleSha256:template270Hash(bytes),
 node:{platform:'linux',architecture:'x64',version:'v20.20.1',sha256:runtimeSha},
 notBeforeMs:nowMs-1000,expiresMs:nowMs+60000,
 files:bundle.files.map(({path,mode,gitBlob,sha256})=>({path,mode,gitBlob,sha256})),
};
function verify(packageBytes=bytes,changes={},extra={}){
 const approvalBytes=encode({...fixtureApproval,...changes});
 return verifyTemplate270V2LocalSourceOnly({
  bundleBytes:packageBytes,runtimeBytes,approvalBytes,
  expectedApprovalSha256:template270Hash(approvalBytes),nowMs,...extra,
 });
}
function recalc(next){
 const candidate=encode(next);
 return ()=>verify(candidate,{bundleSha256:template270Hash(candidate)});
}
const fail=(fn,reason)=>assert.throws(fn,{message:'template270_v2_source_'+reason});

test('commit, tree and component inventory are exact and deterministic',()=>{
 assert.equal(bundle.sourceCommit,commit);
 assert.equal(bundle.sourceTree,tree);
 assert.deepEqual(bundle.files.map(f=>f.path),TEMPLATE270_V2_REVIEW_FILES);
 assert.ok(bytes.equals(makeTemplate270V2LocalSourceBundle(cwd,commit)));
 const result=verify();
 assert.equal(result.status,'isolated-source-bytes-verified');
 for(const field of ['officialArtifact','productionEligible','executed','closureAuthorized'])assert.equal(result[field],false);
});
test('the independently supplied review digest is required',()=>fail(
 ()=>verify(bytes,{},{expectedApprovalSha256:'0'.repeat(64)}),'independent_review_required'));
test('expiry and not-before are strict',()=>{
 fail(()=>verify(bytes,{expiresMs:nowMs}),'approval_expired_or_future');
 fail(()=>verify(bytes,{notBeforeMs:nowMs+1}),'approval_expired_or_future');
});
test('a change to the original archive bytes is rejected',()=>fail(
 ()=>verify(Buffer.concat([bytes,Buffer.from(' ')])),'bundle_changed'));
test('the commit and tree cannot be substituted even with a recomputed bundle digest',()=>{
 fail(recalc({...bundle,sourceCommit:'a'.repeat(40)}),'bundle_identity');
 fail(recalc({...bundle,sourceTree:'b'.repeat(40)}),'bundle_identity');
});
test('missing, reordered, wrong-mode and wrong-path entries are rejected',()=>{
 fail(recalc({...bundle,files:bundle.files.slice(1)}),'inventory_invalid');
 fail(recalc({...bundle,files:[...bundle.files].reverse()}),'inventory_invalid');
 for(const delta of [{mode:'100755'},{path:'scripts/unreviewed.mjs'}]){
  fail(recalc({...bundle,files:[{...bundle.files[0],...delta},...bundle.files.slice(1)]}),'inventory_invalid');
 }
});
test('changed component bytes cannot reuse the original file hashes',()=>{
 const raw=Buffer.from(bundle.files[0].base64,'base64');
 raw[0]^=1;
 fail(recalc({...bundle,files:[{...bundle.files[0],base64:raw.toString('base64')},...bundle.files.slice(1)]}),'file_digest');
});
test('runtime binary, digest and declared version are checked separately',()=>{
 const nonElf=Buffer.from('Windows substitute executable');
 fail(()=>verify(bytes,{node:{...fixtureApproval.node,sha256:template270Hash(nonElf)}},{runtimeBytes:nonElf}),'runtime_changed');
 const changed=Buffer.from(runtimeBytes);
 changed[changed.length-1]^=1;
 fail(()=>verify(bytes,{},{runtimeBytes:changed}),'runtime_changed');
 fail(()=>verify(bytes,{node:{...fixtureApproval.node,version:'v24.23.0'}}),'runtime_changed');
});
test('older five-component bundles are not V2 component archives',()=>{
 const legacyCommit=git('rev-parse','2dabaef148447b3b990008602ad3ea49e44d9845^{commit}');
 for(const isolated of [true,false]){
  const legacy=buildTemplate270StandaloneGitBundle(cwd,legacyCommit,{isolated});
  assert.ok(Buffer.isBuffer(legacy));
  fail(()=>verify(legacy,{bundleSha256:template270Hash(legacy)}),'bundle_identity');
 }
});
test('production refuses before reading any caller-provided data',()=>{
 const trap=new Proxy({}, {get(){throw Error('must not inspect untrusted source');}});
 fail(()=>inspectTemplate270V2ProductionSource(trap),'production_binding_missing');
});
