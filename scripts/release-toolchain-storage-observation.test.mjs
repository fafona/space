import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {isDeepStrictEqual} from 'node:util';
import {createVerifiedHistoryObservation} from './application-release-history-observation.mjs';
import {executeStorageEvent,planStorageCaches} from './release-toolchain-storage-policy.mjs';
import {executeCacheCleanup} from './online-release-cache-cleanup.mjs';

// Run with Node 20 from a complete checkout. A temporary Linux copy must retain
// scripts/, docs/ (including booking-publication-scope-20261026.json) and
// .github/workflows/: imported publication contracts and workflow assertions
// intentionally read those original files. Copying scripts alone is incomplete.
// The 500-check case verifies scope lifetime and reader call counts, not a
// production throughput estimate; every real dynamic/cache guard remains below.
const source = fs.readFileSync(new URL('./release-toolchain-storage-observation.mjs', import.meta.url), 'utf8');
const host = fs.readFileSync(new URL('./release-toolchain-storage-host.mjs', import.meta.url), 'utf8');
const target = 'a'.repeat(40), hash = 'b'.repeat(64);
const history = {headSha256: hash, entries: [{certificate: hash}]};
const need = (v, code) => {if (!v) throw Error(code);};
const same = (a, b, code) => need(isDeepStrictEqual(a, b), code);

// Test-only dependency composition executes the actual module. Production has
// no corresponding reader/snapshot/clock injection or exported issuance seam.
function scopeFixture({read = () => history, snapshot = () => ['all-original-proof-bytes']} = {}) {
  const logs = []; let captures = 0, semanticReads = 0, rawChecks = 0;
  const context = {process, console: {error: value => logs.push(JSON.parse(value))},
    captureApplicationHistoryObservation: () => {captures++; return createVerifiedHistoryObservation({
      read: () => {semanticReads++; return read(semanticReads);}, snapshot: () => {rawChecks++; return snapshot();}});}};
  const body = source.replace(/^import .*?;\r?\n/gm, '').replace(/^export /gm, '');
  const api = vm.runInNewContext(body + '\n({withStorageHistoryObservation,readStorageHistoryObservation,finishStorageHistoryObservation,measureStoragePhase});', context);
  return {api, logs, get captures() {return captures;}, get semanticReads() {return semanticReads;}, get rawChecks() {return rawChecks;}};
}

test('one synchronous scope validates semantics at both ends and 500 intermediate raw proof checks afresh', () => {
  const f = scopeFixture(); let token;
  assert.equal(f.api.withStorageHistoryObservation(t => {
    token = t;
    for (let i = 0; i < 500; i++) {
      const observed = f.api.readStorageHistoryObservation(t);
      assert.deepEqual(observed, history); assert.ok(Object.isFrozen(observed.entries));
    }
    assert.equal(f.semanticReads, 1);
    f.api.finishStorageHistoryObservation(t);
    assert.throws(() => f.api.readStorageHistoryObservation(t), /scope_inactive/);
    return 'complete';
  }), 'complete');
  assert.equal(f.captures, 1); assert.equal(f.semanticReads, 2); assert.equal(f.rawChecks, 504);
  assert.throws(() => f.api.readStorageHistoryObservation(token), /scope_inactive/);
  f.api.withStorageHistoryObservation(t => f.api.finishStorageHistoryObservation(t));
  assert.equal(f.captures, 2); assert.equal(f.semanticReads, 4);
});

test('caller objects, cloned tokens, missing finish, thenables and exceptional exits cannot reuse a scope', () => {
  const f = scopeFixture();
  for (const value of [undefined, null, {}, history, {history, verify() {}}])
    assert.throws(() => f.api.readStorageHistoryObservation(value), /scope_inactive/);
  let token;
  assert.throws(() => f.api.withStorageHistoryObservation(t => {token = t; return {}; }), /finish_required/);
  assert.throws(() => f.api.readStorageHistoryObservation(token), /scope_inactive/);
  assert.throws(() => f.api.withStorageHistoryObservation(t => {token = t; return {then() {}};}), /synchronous_callback/);
  assert.throws(() => f.api.readStorageHistoryObservation(token), /scope_inactive/);
  const failure = Error('original-fixed-guard');
  assert.throws(() => f.api.withStorageHistoryObservation(t => {
    token = t; assert.throws(() => f.api.readStorageHistoryObservation(structuredClone(t)), /scope_inactive/); throw failure;
  }), e => e === failure);
  assert.throws(() => f.api.finishStorageHistoryObservation(token), /scope_inactive/);
});

test('raw drift poisons the scope and closing semantic failure cannot be hidden or declared finished', () => {
  let raw = 'original'; const f = scopeFixture({snapshot: () => [raw]});
  assert.throws(() => f.api.withStorageHistoryObservation(t => {
    raw = 'changed'; assert.throws(() => f.api.readStorageHistoryObservation(t), /raw_proofs_changed/);
    raw = 'original'; f.api.finishStorageHistoryObservation(t);
  }), /scope_inactive/);
  const semantic = scopeFixture({read: n => n === 1 ? history : {...history, invalid: true}});
  assert.throws(() => semantic.api.withStorageHistoryObservation(t => semantic.api.finishStorageHistoryObservation(t)), /history_changed/);
});

test('phase diagnostics expose only fixed labels, elapsed numbers and result, preserving original errors', () => {
  const f = scopeFixture(), error = Error('secret-user-path-and-token');
  assert.throws(() => f.api.measureStoragePhase('secret-user-path-and-token', () => {}), /storage_observation_phase/);
  assert.equal(f.logs.length, 0);
  assert.throws(() => f.api.measureStoragePhase('cache-capture', () => {throw error;}), e => e === error);
  assert.equal(f.logs.length, 2); assert.equal(f.logs[1].success, false);
  assert.equal(f.logs[1].cpuScope, 'node-process-only');
  for (const key of ['wallMs','selfCpuUserMs','selfCpuSystemMs']) assert.ok(f.logs[1][key] >= 0);
  assert.doesNotMatch(JSON.stringify(f.logs), /secret-user-path-and-token/);
});

function actualPoll({count = 14, empty = true, drift, failClosing = false} = {}) {
  const events = [], writes = [], rows = Array.from({length: count + Number(empty)}, (_, i) => {
    const revision = (i + 1).toString(16).padStart(40, '0'), directory = '/www/wwwroot/merchant-space.web-releases/' + revision.slice(-12) + '-online';
    return {directory, revision};
  });
  const current = {event: {key: 'e'.repeat(64), retentionHead: hash, certificateSha256: hash}, pins: {activeSha256: hash}};
  const observation = {version: 1, toolRevision: target, releaseDirectories: rows.map(r => r.directory), protectedDirectories: [],
    certifiedStoppedDirectories: rows.map(r => r.directory), activeSha256: hash, retentionHead: hash,
    pm2: rows.map(r => ({cwd: r.directory, name: 'merchant-space-online-' + r.directory.split('/').at(-1).slice(0, 12),
      executable: r.directory + '/node_modules/next/dist/bin/next', pid: 0, status: 'stopped', watch: false, cronRestart: null}))};
  const caches = rows.map((r, i) => ({version: 1, kind: 'webpack-cache', releaseDirectory: r.directory,
    cachePath: r.directory + '/.next/cache/webpack', totalBytes: i < count ? 10 : 0, fileCount: i < count ? 1 : 0, entries: []}));
  let locked = false, dynamicReads = 0, defaultReads = 0, raw = 'original';
  const f = scopeFixture({snapshot: () => {assert.ok(locked); return [raw];}, read: n => {
    events.push('semantic:' + n); if (failClosing && n === 2) throw Error('closing_semantic_refused'); return history;
  }});
  const readHistory = scope => {if (scope === undefined) {defaultReads++; events.push('full-history'); return history;} return f.api.readStorageHistoryObservation(scope);};
  const context = {JSON, STORAGE_ROOT: '/storage', MAINTENANCE: '/maintenance', need, same, retentionHash: c => c.certificate,
    ...f.api, readOnlineRetentionHistory: () => readHistory(), planStorageCaches, executeStorageEvent, executeCacheCleanup,
    fs: {existsSync: p => p.endsWith('/.next/cache/webpack'), readdirSync: () => []},
    currentStorageEvent: () => current, ownedReleasePath() {}, storageDirectory() {}, availableBytes: () => 100,
    storageWrite: (p, value) => {writes.push(p); events.push(p.split('/').at(-1)); if (p.endsWith('/completed.json')) assert.equal(f.semanticReads, 2); return value;},
    withStoragePollGeneration: (_revision, work) => work({reconciliation: null, verify: () => null,
      finalVerify: () => events.push('generation-final'), lock: callback => {locked = true; try {return callback(() => assert.ok(locked));} finally {locked = false;}}}),
    observeReleaseResourcesReadOnly: (_revision, scope) => {
      dynamicReads++; events.push('dynamic:' + dynamicReads); readHistory(scope); readHistory(scope);
      if (drift === 'before-delete' && dynamicReads === 5 || drift === 'after-finish' && scope === undefined) return {...observation, unexpectedLiveReference: true};
      return observation;
    },
    referenceGuard: directory => events.push('reference:' + rows.findIndex(r => r.directory === directory)),
    captureWebpackCache: p => {events.push('capture:' + caches.findIndex(c => c.cachePath === p)); return caches.find(c => c.cachePath === p);},
    applyWebpackCacheCleanup: c => {events.push('apply:' + caches.indexOf(c)); if (drift === 'raw-after-first') raw = 'changed'; return {removedBytes: c.totalBytes};},
  };
  const section = (start, end) => host.slice(host.indexOf(start), host.indexOf(end, host.indexOf(start))).replace(/^export /gm, '');
  const body = section('function assertEventCertificate(', 'const savedDumps =')
    + section('function plan(', 'export function inspectStorageCandidates(')
    + section('export function pollStorage(', 'function availableBytes()');
  const poll = vm.runInNewContext(body + '\npollStorage;', context);
  return {run: () => poll(target), events, writes, f, get dynamicReads() {return dynamicReads;}, get defaultReads() {return defaultReads;}};
}

test('real poll keeps every per-cache observation/guard/hash while using one same-lock history scope', () => {
  const p = actualPoll(); assert.equal(p.run().status, 'completed');
  assert.equal(p.dynamicReads, 20); assert.equal(p.f.semanticReads, 2); assert.equal(p.defaultReads, 3);
  assert.equal(p.events.filter(e => e.startsWith('apply:')).length, 14);
  assert.equal(p.events.filter(e => e.startsWith('reference:')).length, 42);
  assert.equal(p.events.filter(e => e.startsWith('capture:')).length, 29);
  assert.ok(!p.events.includes('reference:14'), 'empty cache excluded before the expensive reference guard');
  assert.ok(p.events.indexOf('capture:0') < p.events.indexOf('reference:0'));
  assert.ok(p.events.indexOf('generation-final') < p.events.indexOf('semantic:2'));
  assert.ok(p.events.indexOf('semantic:2') < p.events.indexOf('dynamic:20'));
  assert.ok(p.events.indexOf('dynamic:20') < p.events.indexOf('completed.json'));
});

for (const options of [{drift: 'before-delete'}, {drift: 'raw-after-first'}, {drift: 'after-finish'}, {failClosing: true}])
  test('real poll never seals completed after history or fresh dynamic guard fails: ' + JSON.stringify(options), () => {
    const p = actualPoll(options); assert.throws(p.run); assert.ok(!p.writes.some(p => p.endsWith('/completed.json')));
    assert.ok(p.writes.some(p => p.endsWith('/failed.json')));
    if (options.drift === 'before-delete') assert.equal(p.events.filter(e => e.startsWith('apply:')).length, 0);
    if (options.drift === 'raw-after-first') assert.equal(p.events.filter(e => e.startsWith('apply:')).length, 1);
  });
