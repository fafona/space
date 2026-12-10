import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {runInNewContext} from 'node:vm';
import {BOOKING_HANDOFF_APPLICATION as APPLICATION} from './booking-handoff-policy.mjs';
import {assertOrdinaryBookingCompatibleHistory,assertOrdinaryBookingCompatibleHistoryUnderPreparation,
  assertOrdinaryBookingCompatibleHistoryUnderStage,verifyCertifiedBookingRollbackTerminal} from './booking-handoff-pending.mjs';
import {TEMPLATE270_TARGET} from './ordinary-unpublished-template-closure-policy.mjs';
import * as standard from './prepare-online-release-tool.mjs';

const RELEASE_ROOT='/var/lib/faolla-online-release';
const pinned='12a7590d9de39d10179d0b60d3730c0451c5ad9e2b9a6d22044a77fe0861be3d';
const source=readFileSync(new URL('./booking-handoff-pending.mjs',import.meta.url),'utf8').replaceAll('\r\n','\n');
const start=source.indexOf('const CERTIFIED_BOOKING_ROLLBACK_STATE_SHA256=');
const wrapperStart=source.indexOf('export function assertOrdinaryBookingCompatibleHistory()',start);
const scopedWrapperStart=source.indexOf('export function assertOrdinaryBookingCompatibleHistoryUnderPreparation(',wrapperStart);
assert.ok(start>0&&wrapperStart>start&&scopedWrapperStart>wrapperStart);
const classifier=source.slice(start,wrapperStart).replace('export function ', 'function ');

test('ordinary booking classifier refuses unbound bytes, target/status-only claims and any caller-supplied override before IO',()=>{
  const stateText=JSON.stringify({target:APPLICATION,status:'booking-rollback-ready'});
  for(const args of [[],[null],[Buffer.from(stateText)],[stateText],[pinned],[stateText,()=>true],[{stateText,sha256:pinned}]])
    assert.throws(()=>verifyCertifiedBookingRollbackTerminal(...args),/^Error: online_tool_release_pending$/);
});

test('exact observed bytes must also pass the original full proof validator via only the canonical path and owned-path checks',()=>{
  const stateText=JSON.stringify({target:APPLICATION,status:'booking-rollback-ready'});
  const impostor=JSON.stringify({target:'a'.repeat(40),status:'booking-rollback-ready'});
  const unexpectedStatus=JSON.stringify({target:APPLICATION,status:'active'});
  const check=()=>{};let calls=0,damaged=false;
  const verify=runInNewContext(classifier+'\nverifyCertifiedBookingRollbackTerminal',{
    APPLICATION,RELEASE_ROOT,path:path.posix,sha256:bytes=>[stateText,impostor,unexpectedStatus].includes(bytes)?pinned:'mismatch',
    fail:reason=>{throw Error(reason);},assertOnlineToolOwnedPath:check,
    validateBookingRollbackTerminal({stateText:observed,directory,state,checkPath}){
      calls++;assert.equal(observed,stateText);assert.equal(directory,`${RELEASE_ROOT}/${APPLICATION}`);
      assert.equal(state,directory+'/state.json');assert.equal(checkPath,check);
      if(damaged)throw Error('original_artifact_changed');
    },
  });
  assert.throws(()=>verify(stateText+' '),/release_pending/);assert.equal(calls,0);
  for(const text of [impostor,unexpectedStatus])assert.throws(()=>verify(text),/release_pending/);
  assert.equal(calls,0);
  assert.equal(verify(stateText),true);assert.equal(calls,1);
  damaged=true;assert.throws(()=>verify(stateText),/original_artifact_changed/);assert.equal(calls,2);
});

test('the zero-argument compatibility wrapper retains both exact certified classifications; unrelated pending and receipt drift still refuse',()=>{
  assert.throws(()=>assertOrdinaryBookingCompatibleHistory({allowedTargets:[TEMPLATE270_TARGET]}),/unexpected_pending_argument/);
  const normal='a'.repeat(40),orphan='b'.repeat(40),candidate={target:TEMPLATE270_TARGET,status:'preparing'};
  const booking={target:APPLICATION,status:'booking-rollback-ready'};
  const entries=new Map([[APPLICATION,booking],[TEMPLATE270_TARGET,candidate],[normal,{target:normal,status:'active'}]]);
  const guardInput='fixed-legacy-guard';const calls=[];let templateReceipt=true,bookingValid=true;
  const from=source.indexOf('const APP='),to=source.indexOf('export function assertBookingBasePendingGuardSource');
  const site=source.slice(from,to).replace('export const ','const ');
  const wrapper=source.slice(wrapperStart,scopedWrapperStart).replace('export function ','function ').replace('import.meta.url',"'file:///scripts/current.mjs'");
  const guard=runInNewContext(site+wrapper+'\n({assertOrdinaryBookingCompatibleHistory,bookingHandoffPendingBody})',{
    APPLICATION,TEMPLATE270_TARGET,URL,path:path.posix,fileURLToPath:file=>file.pathname,
    assertOnlineToolOwnedPath:()=>{},assertBookingBasePendingGuardSource:value=>assert.equal(value,guardInput),
    fs:{
      readdirSync:p=>{assert.equal(p,RELEASE_ROOT);return Array.from(entries.keys());},
      readFileSync(file){if(file instanceof URL)return guardInput;if(file.endsWith('/merchant-space/state.json'))return '{"phase":"ended"}';return JSON.stringify(entries.get(path.posix.basename(path.posix.dirname(file))));},
      lstatSync:()=>{throw Object.assign(Error('no legacy marker'),{code:'ENOENT'});},
    },
    verifyCertifiedBookingRollbackTerminal:text=>{calls.push('booking');assert.deepEqual(JSON.parse(text),booking);if(!bookingValid)throw Error('original_artifact_changed');},
    readTemplate270ClosureReceipt:()=>{calls.push('template');if(templateReceipt instanceof Error)throw templateReceipt;return templateReceipt;},
    ...Object.fromEntries(Object.entries(standard).filter(([k])=>k.startsWith('UNPUBLISHED_'))),
  });
  assert.equal(guard.assertOrdinaryBookingCompatibleHistory(),true);assert.deepEqual(calls.splice(0),['booking','template']);
  bookingValid=false;assert.throws(()=>guard.assertOrdinaryBookingCompatibleHistory(),/original_artifact_changed/);assert.deepEqual(calls.splice(0),['booking']);bookingValid=true;
  templateReceipt=false;assert.throws(()=>guard.assertOrdinaryBookingCompatibleHistory(),/release_pending/);assert.deepEqual(calls.splice(0),['booking','template']);templateReceipt=true;
  templateReceipt=Error('template270_closure_production_binding_missing');assert.throws(()=>guard.assertOrdinaryBookingCompatibleHistory(),/template270_closure_production_binding_missing/);assert.deepEqual(calls.splice(0),['booking','template']);templateReceipt=true;
  entries.set(TEMPLATE270_TARGET,{...candidate,status:'active'});assert.throws(()=>guard.assertOrdinaryBookingCompatibleHistory(),/release_pending/);assert.deepEqual(calls.splice(0),['booking']);entries.set(TEMPLATE270_TARGET,candidate);
  entries.set(orphan,{target:orphan,status:'preparing'});assert.throws(()=>guard.assertOrdinaryBookingCompatibleHistory(),/release_pending/);assert.deepEqual(calls.splice(0),['booking','template']);
  entries.delete(APPLICATION);entries.delete(orphan);assert.throws(()=>guard.bookingHandoffPendingBody({},()=>{},undefined,Symbol('ordinary-booking-compatible-history')),/release_pending/);assert.deepEqual(calls,[]);
});

test('scoped ordinary wrappers refuse forged lock capabilities without accepting caller-provided history decisions',()=>{
  const freshTarget='b'.repeat(40);
  const prep=Object.freeze({lane:'tool-preparation',lockWindowSha256:'c'.repeat(64)});
  const stage=Object.freeze({lane:'stage-application',lockWindowSha256:'c'.repeat(64)});
  assert.throws(()=>assertOrdinaryBookingCompatibleHistoryUnderPreparation(()=>prep,freshTarget),/^Error: online_tool_ordinary_history_lock_required$/);
  assert.throws(()=>assertOrdinaryBookingCompatibleHistoryUnderStage(stage,freshTarget),/^Error: online_retention_writer_ordinary_history_lock_required$/);
  assert.throws(()=>assertOrdinaryBookingCompatibleHistoryUnderPreparation(()=>prep,TEMPLATE270_TARGET),/^Error: template270_closure_history_lock_required$/);
  assert.throws(()=>assertOrdinaryBookingCompatibleHistoryUnderStage(stage,TEMPLATE270_TARGET),/^Error: template270_closure_history_lock_required$/);
});
