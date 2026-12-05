import assert from 'node:assert/strict';
import test from 'node:test';
import {APPLICATION_SLOT_WORKER_INPUTS, assertApplicationSlotWorkerReady,ordinarySlotConsecutiveWorkerCycles} from './application-release-slot-worker.mjs';
import {assertBookingAtomicWorkerGate} from './booking-atomic-worker.mjs';
import {ordinarySlotWorkerFixture} from './release-toolchain-ordinary-slot-worker-acceptance.mjs';

const prior = 'a'.repeat(40), revision = 'b'.repeat(40);
const name = 'merchant-space-booking-atomic-f274ad615550';
const executable = `/var/lib/faolla-online-code/${prior}/scripts/booking-atomic-worker.mjs`;
function witness() {
  return {revision, certificate:{kind:'host-reboot',toolRevision:prior,
    processes:[{name,pid:123,pmId:27,executable}]},
  worker:{name,pid:123,pm_id:27,pm2_env:{status:'online',pm_exec_path:executable}},
  readInstalled:file=>Buffer.from(file),readReviewed:file=>Buffer.from(file)};
}

test('3111 requires the certified worker registration and exact compatible source', () => {
  const files = [];
  const proof = assertApplicationSlotWorkerReady({...witness(),readInstalled:file=>{files.push(file);return Buffer.from(file);}});
  assert.deepEqual(files,APPLICATION_SLOT_WORKER_INPUTS);
  assert.equal(proof.workerRevision,prior);
  assert.equal(proof.controllerRevision,revision);
  for (const change of [
    value=>{value.worker.pid++;},
    value=>{value.worker.pm_id++;},
    value=>{value.worker.pm2_env.status='stopped';},
    value=>{value.worker.pm2_env.pm_exec_path='/other/booking-atomic-worker.mjs';},
    value=>{value.certificate.kind='converge';},
    value=>{value.certificate.processes=[];},
    value=>{value.readInstalled=file=>file.endsWith('online-release-retention-policy.mjs')?Buffer.from('older release'):Buffer.from(file);},
    value=>{value.readInstalled=file=>{if(file.endsWith('online-release-ordinary-slot-policy.mjs'))throw Error('missing');return Buffer.from(file);};},
  ]) {
    const changed = witness(); change(changed);
    assert.throws(()=>assertApplicationSlotWorkerReady(changed),/application_release_3111_worker_compatibility_required/);
  }
});

test('existing worker gate accepts a certified 3111 successor and the original rollback', () => {
  const facts = ordinarySlotWorkerFixture();
  assert.equal(facts.actualActive.port,3111);
  const active = assertBookingAtomicWorkerGate(facts);
  const {process, ...rollback} = facts.rollback;
  assert.deepEqual(active,assertBookingAtomicWorkerGate({...facts,actualActive:rollback}));
  assert.throws(()=>assertBookingAtomicWorkerGate({...facts,actualActive:{...facts.actualActive,port:3112}}),/actual_active_changed/);
  const headDamaged = {...facts.history,headSha256:'0'.repeat(64)};
  assert.throws(()=>assertBookingAtomicWorkerGate({...facts,history:headDamaged}),/history_head_invalid/);
});

test('natural worker evidence needs two adjacent completed cycles, not a skipped or repeated one',()=>{
  const row=(status,seconds)=>({status,at:new Date(Date.UTC(2026,0,1)+seconds*1000).toISOString()});
  const valid=[row('running',0),row('completed',1),row('running',61),row('completed',62)];
  assert.deepEqual(ordinarySlotConsecutiveWorkerCycles(valid),{firstCompletedAt:valid[1].at,at:valid[3].at,completedCyclesObserved:2,consecutiveCyclesVerified:true});
  for(const rows of [valid.slice(0,3),[...valid.slice(0,2),row('paused',30),...valid.slice(2)],
    [...valid.slice(0,2),row('running',60),row('completed',62)],[...valid,row('running',122)]]) {
    assert.equal(ordinarySlotConsecutiveWorkerCycles(rows),null);
  }
});
