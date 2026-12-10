import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {lstatSync,mkdtempSync,readFileSync,rmdirSync,unlinkSync,writeFileSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {applicationHistoryPreflightRefusalCode,assertOrdinaryApplicationHistoryPreflight} from './application-release-history-preflight.mjs';
import {assertOrdinaryBookingCompatibleHistoryUnderStage} from './booking-handoff-pending.mjs';
import {withOnlineRetentionLocks} from './online-release-retention-writer.mjs';
import {toolOnlySourcePath} from './release-toolchain-source.mjs';
import {TOOL_REQUIRED_FILES} from './prepare-online-release-tool.mjs';

const contents = file => readFileSync(new URL(file, import.meta.url), 'utf8');

test('publication history gate cannot accept a caller-constructed lock or run unlock-free', () => {
  assert.throws(() => assertOrdinaryApplicationHistoryPreflight({
    target: 'b'.repeat(40), baseline: 'a'.repeat(40), lock: {deployFd: 3, operationDirectory: '/var/lib/faolla-maintenance/merchant-space/operation.lock'},
  }), /parent_locks_required/);
  assert.throws(() => assertOrdinaryApplicationHistoryPreflight({target: 'b'.repeat(40), baseline: 'a'.repeat(40)}), /parent_locks_required/);
});

test('a live generic retention lock cannot be reused as an ordinary stage history witness', {skip: process.platform !== 'linux'}, async t => {
  const root=mkdtempSync(path.join(os.tmpdir(),'ordinary-stage-lock-fixture-'));
  const deployLock=path.join(root,'deploy.lock'),operation=path.join(root,'operation.lock');
  writeFileSync(deployLock,'retained fixture',{mode:0o600,flag:'wx'});
  t.after(() => {unlinkSync(deployLock);rmdirSync(root);});
  const checkPath=(file,kind='directory')=>{
    const stat=lstatSync(file);
    assert.equal(stat.isSymbolicLink(),false);
    assert.equal(kind==='file'?stat.isFile():stat.isDirectory(),true);
  };
  await withOnlineRetentionLocks(lock=>{
    assert.equal(lstatSync(operation).isDirectory(),true);
    const contender=spawnSync('flock',['--nonblock',deployLock,'true']);
    assert.equal(contender.error,undefined);
    assert.equal(contender.status,1);
    assert.throws(()=>assertOrdinaryBookingCompatibleHistoryUnderStage(lock,'b'.repeat(40)),
      /^Error: online_retention_writer_ordinary_history_lock_required$/);
  },{deployLock,operation,checkPath});
  assert.throws(()=>lstatSync(operation),{code:'ENOENT'});
  assert.equal(readFileSync(deployLock,'utf8'),'retained fixture');
});

test('new ordinary publication runs history admission with its original lock after the source and before creating authority', () => {
  const file = contents('./application-release-authority.mjs');
  const source = file.slice(file.indexOf('export async function withReviewedApplicationExecution'), file.indexOf('export async function withReviewedNavigationExecution'));
  const steps = ['assertOnlineRetentionHeldLocks(lock)', 'inspectPinnedExecutionSource', "if(process.argv[2]==='stage-application'&&!fs.existsSync(state))", 'assertOrdinaryApplicationHistoryPreflight({target,baseline,lock})', 'assertReviewFresh(review,target)', 'issued.add(context)', 'active.run(context'];
  let last = -1;
  for (const step of steps) {const index = source.indexOf(step); assert.ok(index > last, step); last = index;}
  assert.equal(file.match(/assertOrdinaryApplicationHistoryPreflight\(\{/g)?.length, 1, 'other/recovery lane cannot consume this new gate');
  const preflight = contents('./application-release-history-preflight.mjs');
  assert.match(preflight, /checkHistory\(target, baseline, \(\) => assertOnlineRetentionHeldLocks\(lock\),\s*\(\) => assertOrdinaryBookingCompatibleHistoryUnderStage\(lock,target\)\)/);
  assert.match(preflight, /withOnlineToolPreparationLocks\([\s\S]*verifyOnlineReleaseTool\(plan\);\s*checkHistory\(target, baseline, assertHeld,\s*\(\) => assertOrdinaryBookingCompatibleHistoryUnderPreparation\(assertHeld,target\)\)/);
  assert.doesNotMatch(preflight, /\bassertOrdinaryBookingCompatibleHistory\s*\(/);
});

test('preflight reports exactly the two known numeric Template270 refusal codes without exposing unknown output', () => {
  for (const code of ['template270_closure_production_binding_missing','template270_closure_production_reader_not_qualified','online_tool_release_pending','template270_native_socket_fd_changed','template270_native_original_artifact_changed'])
    assert.equal(applicationHistoryPreflightRefusalCode(code),code);
  for (const code of ['template270_closure_secret_123','template270_closure_production_binding_missing\n','template270_native_secret_123','template270_native_/private/path','template270_native_secret=value','template270_native_changed\n','template270_native_'+ 'a'.repeat(101),'private/path','online_tool_release_pending\n',null,{}])
    assert.equal(applicationHistoryPreflightRefusalCode(code),'application_history_unconfirmed');
});

test('historical closure helpers are classified exactly as release tools, not application code', () => {
  const base = 'scripts/ordinary-unpublished-template-closure';
  for (const suffix of ['', '-bootstrap', '-fs', '-policy', '-reader']) {
    const file = `${base}${suffix}.mjs`;
    assert.equal(toolOnlySourcePath(file), true, file);
    assert.equal(TOOL_REQUIRED_FILES.includes(file), suffix !== '', 'writer is not an installer dependency');
  }
  assert.equal(toolOnlySourcePath(`${base}-other.mjs`), false);
  assert.equal(toolOnlySourcePath('src/ordinary-unpublished-template-closure.mjs'), false);
});
