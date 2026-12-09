import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {applicationHistoryPreflightRefusalCode,assertOrdinaryApplicationHistoryPreflight} from './application-release-history-preflight.mjs';
import {toolOnlySourcePath} from './release-toolchain-source.mjs';
import {TOOL_REQUIRED_FILES} from './prepare-online-release-tool.mjs';

const contents = file => readFileSync(new URL(file, import.meta.url), 'utf8');

test('publication history gate cannot accept a caller-constructed lock or run unlock-free', () => {
  assert.throws(() => assertOrdinaryApplicationHistoryPreflight({
    target: 'b'.repeat(40), baseline: 'a'.repeat(40), lock: {deployFd: 3, operationDirectory: '/var/lib/faolla-maintenance/merchant-space/operation.lock'},
  }), /parent_locks_required/);
  assert.throws(() => assertOrdinaryApplicationHistoryPreflight({target: 'b'.repeat(40), baseline: 'a'.repeat(40)}), /parent_locks_required/);
});

test('new ordinary publication runs history admission with its original lock after the source and before creating authority', () => {
  const file = contents('./application-release-authority.mjs');
  const source = file.slice(file.indexOf('export async function withReviewedApplicationExecution'), file.indexOf('export async function withReviewedNavigationExecution'));
  const steps = ['assertOnlineRetentionHeldLocks(lock)', 'inspectPinnedExecutionSource', "if(process.argv[2]==='stage-application'&&!fs.existsSync(state))", 'assertOrdinaryApplicationHistoryPreflight({target,baseline,lock})', 'assertReviewFresh(review,target)', 'issued.add(context)', 'active.run(context'];
  let last = -1;
  for (const step of steps) {const index = source.indexOf(step); assert.ok(index > last, step); last = index;}
  assert.equal(file.match(/assertOrdinaryApplicationHistoryPreflight\(\{/g)?.length, 1, 'other/recovery lane cannot consume this new gate');
});

test('preflight reports exactly the two known numeric Template270 refusal codes without exposing unknown output', () => {
  for (const code of ['template270_closure_production_binding_missing','template270_closure_production_reader_not_qualified','online_tool_release_pending'])
    assert.equal(applicationHistoryPreflightRefusalCode(code),code);
  for (const code of ['template270_closure_secret_123','template270_closure_production_binding_missing\n','private/path','online_tool_release_pending\n',null,{}])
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
