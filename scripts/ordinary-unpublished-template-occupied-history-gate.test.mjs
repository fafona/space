import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {TEMPLATE270_TARGET} from './ordinary-unpublished-template-closure-policy.mjs';
import {readTemplate270LockedClosureReceipt,verifyTemplate270V2HistoryProofForReview,
 withTemplate270OrdinaryHistoryWindow} from './ordinary-unpublished-template-occupied-history-gate.mjs';
import {sourceApplicationIdentity,toolOnlySourcePath} from './release-toolchain-source.mjs';

const target='5'.repeat(40);
const throwIfCalled=()=>assert.fail('an invalid lock must not enter the proof or scan callback');
test('ordinary history rejects caller-built lookalikes before reading the proof',()=>{
 for(const lane of ['tool-preparation','stage-application']){
  for(const lock of [true,()=>Object.freeze({lane,lockWindowSha256:'0'.repeat(64)}),
   {deployFd:3,operationDirectory:'/var/lib/faolla-maintenance/merchant-space/operation.lock'},
   {lane,lockWindowSha256:'e'.repeat(64)}]){
   assert.throws(()=>withTemplate270OrdinaryHistoryWindow({lane,target,lock,readWindow:throwIfCalled},throwIfCalled),
    /ordinary_history_lock_required/);
  }
 }
});
test('other release lanes or the historic target cannot be used to mint an ordinary reader window',()=>{
 for(const [lane,revision] of [['recover',target],['finish-application',target],['stage-application',TEMPLATE270_TARGET]]){
  assert.throws(()=>withTemplate270OrdinaryHistoryWindow({lane,target:revision,lock:{}},throwIfCalled),/history_lock_required/);
 }
});
test('the formal and review readers both reject a copied or isolated record without a live capability',()=>{
 const attacker=new Proxy({}, {get:throwIfCalled});
 assert.throws(()=>readTemplate270LockedClosureReceipt({},attacker),/history_lock_required/);
 assert.throws(()=>verifyTemplate270V2HistoryProofForReview({},attacker,{readEvidence:throwIfCalled}),/history_lock_required/);
 const formalText=readFileSync(new URL('./ordinary-unpublished-template-occupied-history-gate.mjs',import.meta.url),'utf8');
 const formalOnly=formalText.slice(formalText.indexOf('export function readTemplate270LockedClosureReceipt'),
  formalText.indexOf('export function verifyTemplate270V2HistoryProofForReview'));
 assert.match(formalOnly,/template270NativeReceiptPresent\(\)\?readTemplate270NativeClosure\(token,stateText\):readTemplate270ClosureReceipt\(\)/);
 assert.doesNotMatch(formalOnly,/verifyTemplate270V2HistoryProof|process\.env|productionEligible/);
});
test('only exact V2 tool paths are omitted from the application source identity',()=>{
 const row=(file,oid='b'.repeat(40))=>({file,mode:'100644',oid});
 const app=[row('src/lib/platformAdminDataBackupRoute.ts')];
 const base=sourceApplicationIdentity(target,app).source;
 for(const p of ['dual-nginx-anchor','occupied-closure-review','occupied-closure-store','occupied-history-gate','occupied-source-admission',
  'occupied-source-admission.offline-check']){
  const file='scripts/ordinary-unpublished-template-'+p+'.mjs';
  assert.equal(toolOnlySourcePath(file),true);
  assert.deepEqual(sourceApplicationIdentity(target,[...app,row(file)]).source,base);
 }
 for(const file of ['scripts/ordinary-unpublished-template-occupied-new.mjs','src/ordinary-unpublished-template-occupied-history-gate.mjs']){
  assert.equal(toolOnlySourcePath(file),false);
  assert.notDeepEqual(sourceApplicationIdentity(target,[...app,row(file)]).source,base);
 }
});
