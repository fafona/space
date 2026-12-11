import test from 'node:test';
import assert from 'node:assert/strict';
import {storageUnitFiles, STORAGE_UNITS} from './release-toolchain-storage-policy.mjs';
import {storageGenerationUnits, storageGenerationPlan} from './release-toolchain-storage-generation-policy.mjs';
import {STORAGE_GENERATION_TIMEOUT_SECONDS as time, storageServiceTimeouts, assertStorageServiceTimeouts} from './release-toolchain-storage-timeouts.mjs';
import {APPLICATION_RELEASE_TIMEOUT_SECONDS as application, APPLICATION_RELEASE_TIMEOUT_ALLOWANCES as margin} from './application-release-timeouts.mjs';

const revision = 'a'.repeat(40);
const services = STORAGE_UNITS.filter(name => name.endsWith('.service'));

test('generation changes only the two service deadlines and leaves the retained legacy units and timers intact', () => {
  const legacy = storageUnitFiles(revision), before = structuredClone(legacy), next = storageGenerationUnits(revision);
  for (const name of STORAGE_UNITS) {
    if (name.endsWith('.timer')) {assert.equal(next[name], legacy[name]); continue;}
    const limits = storageServiceTimeouts(name, {generation: true});
    assert.equal(next[name], legacy[name].replace('\nTimeoutStartSec=600\n',
      '\nTimeoutStartSec=' + limits.start + '\nTimeoutStopSec=' + limits.stop + '\n'));
    assert.equal((next[name].match(/^TimeoutStartSec=/gm) ?? []).length, 1);
    assert.equal((next[name].match(/^TimeoutStopSec=/gm) ?? []).length, 1);
    assert.match(next[name], /\nNice=19\nIOSchedulingClass=idle\nCPUQuota=20%\nMemoryMax=512M\nTasksMax=64\n/);
  }
  assert.deepEqual(legacy, before);
  assert.deepEqual(storageUnitFiles(revision), before);
});

test('finite drain and outer deadlines cover both storage services, termination and publication preparation', () => {
  assert.ok(Object.isFrozen(time));
  for (const seconds of Object.values(time)) assert.ok(Number.isSafeInteger(seconds) && seconds > 0 && seconds * 1000 <= 2147483647);
  const longestService = Math.max(...services.map(name => storageServiceTimeouts(name, {generation: true}).start));
  assert.ok(time.drain > longestService + time.serviceStop + 120);
  assert.ok(time.upgradeStart >= time.drain + 600);
  assert.ok(time.upgradeStop >= time.drain + 600);
  assert.ok(margin.windowPreparation >= time.drain + 1200);
  assert.ok(application.windowRuntime > margin.windowPreparation + application.windowPublisherWait + margin.windowRestoration);
  assert.ok(application.windowRestore > application.windowPublisherWait + margin.windowRestoration);
  const plan = storageGenerationPlan(revision);
  assert.ok(plan.properties.includes('TimeoutStartSec=' + time.upgradeStart));
  assert.ok(plan.properties.includes('TimeoutStopSec=' + time.upgradeStop));
  assert.ok(plan.properties.includes('Restart=no'));
});

test('loaded systemd deadlines are bound to the exact legacy or generation service role', () => {
  const daily = 'faolla-storage-daily.service', post = 'faolla-storage-post-release.service';
  const legacy = {TimeoutStartUSec: '10min', TimeoutStopUSec: '1min 30s'};
  const generationDaily = {...legacy, TimeoutStartUSec: '30min'};
  const generationPost = {...legacy, TimeoutStartUSec: '1h'};
  for (const name of services) {
    assert.doesNotThrow(() => assertStorageServiceTimeouts(legacy, {name, generation: false}));
    assert.throws(() => assertStorageServiceTimeouts(legacy, {name, generation: true}));
  }
  assert.doesNotThrow(() => assertStorageServiceTimeouts(generationDaily, {name: daily, generation: true}));
  assert.doesNotThrow(() => assertStorageServiceTimeouts(generationPost, {name: post, generation: true}));
  assert.throws(() => assertStorageServiceTimeouts(generationPost, {name: daily, generation: true}));
  assert.throws(() => assertStorageServiceTimeouts(generationDaily, {name: post, generation: true}));
  for (const value of ['infinity', '3600', '3600s', '1h ', '1h\n', '0', '-1s'])
    assert.throws(() => assertStorageServiceTimeouts({...generationPost, TimeoutStartUSec: value}, {name: post, generation: true}));
  for (const patch of [{TimeoutStopUSec: 'infinity'}, {TimeoutStopUSec: '10min'}, {Other: '1h'}])
    assert.throws(() => assertStorageServiceTimeouts({...generationPost, ...patch}, {name: post, generation: true}));
  assert.throws(() => assertStorageServiceTimeouts({TimeoutStartUSec: '1h'}, {name: post, generation: true}));
  assert.throws(() => storageServiceTimeouts('unreviewed.service', {generation: true}));
});
