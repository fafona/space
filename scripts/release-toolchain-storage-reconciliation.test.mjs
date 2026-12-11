import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {STORAGE_RECONCILIATION as P,createStorageReconciliationRecord,assertStorageReconciliationRecord,
 assertStorageReconciliationPlan} from './release-toolchain-storage-reconciliation-policy.mjs';
import {observeStorageAbsentLeaf,readStorageReconciliationFile,observeStorageReconciliationEvidence,storageReconciliationEventInventory,
 verifyStorageReconciliationReceipt,releaseStorageReconciliationReceipt} from './release-toolchain-storage-reconciliation-reader.mjs';

const record=()=>createStorageReconciliationRecord({issuerRevision:'a'.repeat(40),issuerInventorySha256:'b'.repeat(64),reviewedAt:'2026-12-11T00:00:00.000Z'});
test('a terminal record preserves unknown historical outcome and requires a separately bound issuer',()=>{
 const value=record();assert.equal(assertStorageReconciliationRecord(value),true);
 assert.equal(value.historicalOutcome,'unknown');assert.equal(value.oldEventReplayAllowed,false);
 assert.equal(value.deletionsPerformed,false);assert.equal(value.originalRecordsModified,false);
 assert.equal(value.futureEventsRequireOriginalQualification,true);
 assert.equal(value.issuer.revision,'a'.repeat(40));
 assert.equal(Object.isFrozen(P),true);assert.equal(Object.isFrozen(P.files[0]),true);
 value.originalFiles[0].sha256='c'.repeat(64);assert.notEqual(value.originalFiles[0].sha256,P.files[0].sha256);
 assert.throws(()=>assertStorageReconciliationRecord(value),/storage_reconciliation_record/);
});
test('completion claims, replay permission, unknown event, changed pins and extra fields cannot close the event',()=>{
 const mutations=[v=>{v.kind='storage-lifecycle-event-completed';},v=>{v.historicalOutcome='completed';},
  v=>{v.eventKey='c'.repeat(64);},v=>{v.oldEventReplayAllowed=true;},v=>{v.plannedCacheRootsAbsentAtReview=false;},
  v=>{v.deletionsPerformed=true;},v=>{v.originalRecordsModified=true;},v=>{v.futureEventsRequireOriginalQualification=false;},
  v=>{v.oldSource.revision='c'.repeat(40);},v=>{v.oldSource.inventorySha256='c'.repeat(64);},
  v=>{v.oldInstalled.identity='other';},v=>{v.originalFiles.pop();},v=>{v.plannedCaches[0].path='/tmp/webpack';},
  v=>{v.issuer.extra='unknown';},v=>{v.extra=true;},v=>{v.version=2;},v=>{v.issuer.revision='x';},
  v=>{v.reviewedAt='not-a-date';}];
 for(const change of mutations){const v=record();change(v);assert.throws(()=>assertStorageReconciliationRecord(v));}
 for(const value of [null,undefined,[],false])assert.throws(()=>assertStorageReconciliationRecord(value));
});
test('a copied event or arbitrary cache description cannot substitute for the pinned original plan',()=>{
 const attempt={event:structuredClone(P.event),at:'2026-11-15T16:58:00.325Z',beforeAvailableBytes:22490787840,automaticRetryAllowed:false};
 const started={at:'2026-11-15T17:00:31.222Z'};
 const plan={version:1,toolRevision:P.sourceRevision,event:structuredClone(P.event),caches:[]};
 assert.throws(()=>assertStorageReconciliationPlan(plan,attempt,started),/cache_binding/);
 plan.caches=P.caches.map(c=>({cachePath:c.path,releaseDirectory:c.path.slice(0,-20),fileCount:c.fileCount,totalBytes:c.totalBytes,entries:Array(c.entryCount).fill({})}));
 assert.throws(()=>assertStorageReconciliationPlan(plan,attempt,started),/cache_binding/);
 attempt.event.key='d'.repeat(64);assert.throws(()=>assertStorageReconciliationPlan(plan,attempt,started),/event_binding/);
});
test('serialized, cloned and unissued caller values cannot skip the fixed source attestation',()=>{
 const value={record:record(),bytes:100,sha256:'c'.repeat(64),identity:'1:2',evidence:{oldSource:{revision:P.sourceRevision,inventorySha256:P.sourceInventorySha256}},productionAuthority:false};
 for(const candidate of [undefined,null,true,'serialized',value,structuredClone(value),JSON.parse(JSON.stringify(value)),Object.create(value)]){
  assert.throws(()=>verifyStorageReconciliationReceipt(candidate),/storage_reconciliation_witness$/u);
  assert.doesNotThrow(()=>releaseStorageReconciliationReceipt(candidate));
  assert.throws(()=>verifyStorageReconciliationReceipt(candidate),/storage_reconciliation_witness$/u);
 }
});

const linux=process.platform==='linux';
function fixture(){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'faolla-storage-reconciliation-'));fs.chmodSync(root,0o700);
 const parent=root+'/owned/cache';fs.mkdirSync(root+'/owned',{mode:0o700});fs.mkdirSync(parent,{mode:0o700});
 return {root,parent,leaf:parent+'/webpack',options:{anchor:root,owner:process.getuid()}};
}
function finish(f){
 // Only exact owned fixture names are removed; unknown entries are retained.
 for(const file of ['record.json','linked.json','cache/webpack','cache']){
  const name=f.root+'/owned/'+file;
  try{const st=fs.lstatSync(name);if(st.isDirectory())fs.rmdirSync(name);else fs.unlinkSync(name);}catch(error){if(error.code!=='ENOENT')throw error;}
 }
 fs.rmdirSync(f.root+'/owned');fs.rmdirSync(f.root);
}
test('real owned Linux ancestors distinguish an absent leaf from missing, linked, unowned or writable parents',{skip:!linux},()=>{
 const f=fixture();try{
  const first=observeStorageAbsentLeaf(f.leaf,f.options);assert.equal(first.absent,true);assert.equal(first.ancestors.length,3);
  fs.mkdirSync(f.leaf,{mode:0o700});assert.throws(()=>observeStorageAbsentLeaf(f.leaf,f.options),/cache_present/);fs.rmdirSync(f.leaf);
  fs.symlinkSync('/missing-fixture-only',f.leaf);assert.throws(()=>observeStorageAbsentLeaf(f.leaf,f.options),/cache_present/);fs.unlinkSync(f.leaf);
  fs.rmdirSync(f.parent);assert.throws(()=>observeStorageAbsentLeaf(f.leaf,f.options),{code:'ENOENT'});
  fs.symlinkSync(f.root,f.parent);assert.throws(()=>observeStorageAbsentLeaf(f.leaf,f.options),/ancestor/);fs.unlinkSync(f.parent);
  fs.mkdirSync(f.parent,{mode:0o700});fs.chmodSync(f.parent,0o770);assert.throws(()=>observeStorageAbsentLeaf(f.leaf,f.options),/ancestor/);fs.chmodSync(f.parent,0o700);
  assert.throws(()=>observeStorageAbsentLeaf(f.leaf,{...f.options,owner:process.getuid()+1}),/ancestor/);
  assert.throws(()=>observeStorageAbsentLeaf('/outside/webpack',f.options),/path/);
  assert.equal(observeStorageAbsentLeaf(f.leaf,f.options).absent,true);
 }finally{finish(f);}
});
test('real Linux reads bind bytes and original inode while refusing hardlinks, symlinks, oversized or non-private evidence',{skip:!linux},()=>{
 const f=fixture(),file=f.root+'/owned/record.json',link=f.root+'/owned/linked.json',bytes=Buffer.from('{"fixed":true}\n');
 try{
  fs.writeFileSync(file,bytes,{flag:'wx',mode:0o600});const read=readStorageReconciliationFile(file,f.options);
  assert.ok(read.bytes.equals(bytes));assert.equal(read.metadata.sha256,createHash('sha256').update(bytes).digest('hex'));
  assert.deepEqual(readStorageReconciliationFile(file,{...f.options,expected:read.metadata}).metadata,read.metadata);
  assert.throws(()=>readStorageReconciliationFile(file,{...f.options,maxBytes:1}),/file/);
  fs.linkSync(file,link);assert.throws(()=>readStorageReconciliationFile(file,f.options),/file/);fs.unlinkSync(link);
  fs.symlinkSync(file,link);assert.throws(()=>readStorageReconciliationFile(link,f.options),/file/);fs.unlinkSync(link);
  fs.chmodSync(file,0o644);assert.throws(()=>readStorageReconciliationFile(file,f.options),/file/);fs.chmodSync(file,0o600);
  fs.writeFileSync(file,'{"fixed":false}\n');assert.throws(()=>readStorageReconciliationFile(file,{...f.options,expected:read.metadata}),/original_changed/);
 }finally{finish(f);}
});
test('real event inventories refuse failed, completed, removed, unknown and missing records rather than ignoring them',{skip:!linux},()=>{
 const f=fixture(),names=P.files.map(row=>row.name);
 try{
  for(const name of names)fs.writeFileSync(f.parent+'/'+name,'{}\n',{flag:'wx',mode:0o600});
  assert.deepEqual(storageReconciliationEventInventory(f.parent,f.options).names,names);
  for(const extra of ['failed.json','completed.json','removed-1.json','unknown.json']){
   fs.writeFileSync(f.parent+'/'+extra,'{}\n',{flag:'wx',mode:0o600});
   try{assert.throws(()=>storageReconciliationEventInventory(f.parent,f.options),/event_inventory/);}finally{fs.unlinkSync(f.parent+'/'+extra);}
  }
  fs.unlinkSync(f.parent+'/'+names[0]);assert.throws(()=>storageReconciliationEventInventory(f.parent,f.options),/event_inventory/);
 }finally{for(const name of names){try{fs.unlinkSync(f.parent+'/'+name);}catch(error){if(error.code!=='ENOENT')throw error;}}finish(f);}
});
test('formal reader has no developer-machine fallback or production write capability',{skip:linux&&process.getuid?.()===0},()=>{
 assert.throws(()=>observeStorageReconciliationEvidence(),/storage_reconciliation_runtime/);
});
