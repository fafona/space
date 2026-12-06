import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {inspectTemplate270StandaloneBootstrap} from './ordinary-unpublished-template-closure-bootstrap.mjs';
import {readTemplate270ClosureReceipt,readTemplate270IsolatedClosureReceipt} from './ordinary-unpublished-template-closure-reader.mjs';
import {executeTemplate270IsolatedClosure,template270HistoricalClosureMain} from './ordinary-unpublished-template-closure.mjs';
import {assertTemplate270ClosureReceipt,createTemplate270ClosureReceipt,TEMPLATE270_ARTIFACT_KEYS,TEMPLATE270_BASELINE,TEMPLATE270_ISOLATED_KIND,
 TEMPLATE270_LANE,TEMPLATE270_NEGATIVE_KEYS,TEMPLATE270_PRODUCTION_KIND,TEMPLATE270_STATE_SHA256,TEMPLATE270_TARGET,TEMPLATE270_WINDOW_KEYS} from './ordinary-unpublished-template-closure-policy.mjs';

const at='2026-12-06T00:00:00.000Z';
const digests=keys=>Object.fromEntries(keys.map((k,i)=>[k,'a'.repeat(62)+String(i+10)]));
function fixture(){
 const artifacts=digests(TEMPLATE270_ARTIFACT_KEYS),history=['d'.repeat(64),'e'.repeat(64)];
 const approval={kind:TEMPLATE270_ISOLATED_KIND,toolRevision:'c'.repeat(40),bootstrapSha256:'c'.repeat(64),candidatePort:3105,artifacts,historicalReceipts:history};
 const current={candidate:{target:TEMPLATE270_TARGET,baseline:TEMPLATE270_BASELINE,lane:TEMPLATE270_LANE,status:'preparing',port:3105},
  historicalReceipts:history,artifacts,window:{active:'a'.repeat(40),rollback:'b'.repeat(40),identities:digests(TEMPLATE270_WINDOW_KEYS),maintenanceEnded:true,referenceIndexVerified:true},
  negative:Object.fromEntries(TEMPLATE270_NEGATIVE_KEYS.map(k=>[k,false]))};
 return {approval:structuredClone(approval),current:structuredClone(current)};
}

test('no production writer, bootstrap, reader or caller-supplied receipt authority',()=>{
 assert.throws(()=>readTemplate270ClosureReceipt(),/template270_closure_production_binding_missing/);
 assert.throws(()=>readTemplate270ClosureReceipt({receipt:true,isolated:true}),/template270_closure_invocation_invalid/);
 assert.throws(()=>inspectTemplate270StandaloneBootstrap(),/template270_closure_production_binding_missing/);
 assert.throws(()=>template270HistoricalClosureMain(['inspect-only']),/template270_closure_production_binding_missing/);
 for(const argv of [['close'],['prepare'],['deploy'],['inspect-only','--ignore-pending'],['close',TEMPLATE270_TARGET]])
  assert.throws(()=>template270HistoricalClosureMain(argv),/template270_closure_invocation_invalid/);
 for(const wrong of ['/var/lib/faolla-online-release','/var/lib/faolla-template270-close-lab-1234567','/tmp/foo']){
  assert.throws(()=>executeTemplate270IsolatedClosure(wrong,{mode:'close'}),/template270_closure_isolated_scope_required/);
  assert.throws(()=>readTemplate270IsolatedClosureReceipt(wrong),/template270_closure_isolated_scope_required/);
 }
});

test('isolated proof can be read but cannot act as production receipt',()=>{
 const {approval,current}=fixture();const receipt=createTemplate270ClosureReceipt({before:current,after:current,approval,at,isolated:true});
 assert.equal(receipt.kind,TEMPLATE270_ISOLATED_KIND);assert.equal(receipt.originalStatePreserved,true);
 assert.equal(assertTemplate270ClosureReceipt({receipt,current,approval,isolated:true}),true);
 const claimed={...approval,kind:TEMPLATE270_PRODUCTION_KIND,artifacts:{...approval.artifacts,state:TEMPLATE270_STATE_SHA256}};
 assert.throws(()=>assertTemplate270ClosureReceipt({receipt,current,approval:claimed}),/template270_closure_production_binding_missing/);
 assert.throws(()=>assertTemplate270ClosureReceipt({receipt:{...receipt,receiptFor:TEMPLATE270_TARGET},current,approval,isolated:true}),/template270_closure_receipt_invalid/);
 assert.throws(()=>assertTemplate270ClosureReceipt({receipt:{...receipt,kind:TEMPLATE270_PRODUCTION_KIND},current,approval,isolated:true}),/template270_closure_receipt_invalid/);
});

test('strict candidate, private evidence and different-state invariants reject',()=>{
 for(const change of [o=>o.candidate.target=TEMPLATE270_BASELINE,o=>o.candidate.status='rolled-back',o=>o.candidate.port=3111,
  o=>o.historicalReceipts.pop(),o=>o.historicalReceipts[0]=o.historicalReceipts[1],o=>o.artifacts.state='a'.repeat(64),
  o=>o.window.rollback=TEMPLATE270_TARGET,o=>o.window.active=o.window.rollback,o=>o.window.referenceIndexVerified=false,
  o=>delete o.window.identities.routeConfig,o=>o.negative.runningProcess=true,o=>o.negative.portListener=true,o=>delete o.negative.systemUnit,
  o=>o.window.maintenanceEnded=false]){
  const {approval,current}=fixture(),after=structuredClone(current);change(after);
  assert.throws(()=>createTemplate270ClosureReceipt({before:current,after,approval,at,isolated:true}),/template270_closure_/);
 }
 const {approval,current}=fixture(),after=structuredClone(current);after.window.active='f'.repeat(40);
 assert.throws(()=>createTemplate270ClosureReceipt({before:current,after,approval,at,isolated:true}),/template270_closure_evidence_changed/);
});

test('later reader still revalidates original and non-candidate protected window, without freezing active SHA',()=>{
 const {approval,current}=fixture();const receipt=createTemplate270ClosureReceipt({before:current,after:current,approval,at,isolated:true});
 const later=structuredClone(current);later.window.active='f'.repeat(40);
 assert.equal(assertTemplate270ClosureReceipt({receipt,approval,current:later,isolated:true}),true);
 later.negative.savedProcess=true;
 assert.throws(()=>assertTemplate270ClosureReceipt({receipt,approval,current:later,isolated:true}),/template270_closure_candidate_usage_unconfirmed/);
});

test('install guard import path cannot pull in a writer or activate source, network, or permissions',()=>{
 const sources=['reader','bootstrap','fs','policy'].map(x=>readFileSync(new URL('./ordinary-unpublished-template-closure-'+x+'.mjs',import.meta.url),'utf8'));
 for(const text of sources)assert.doesNotMatch(text,/\b(?:writeFileSync|linkSync|unlinkSync|renameSync|mkdirSync|rmdirSync|fetch|withOnlineToolPreparationLocks)\b|from ['"]\.\/ordinary-unpublished-template-closure\.mjs['"]/);
});
