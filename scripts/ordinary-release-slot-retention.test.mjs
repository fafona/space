import test from 'node:test';
import assert from 'node:assert/strict';
import {isManagedOnlineReleasePort, isStandardOnlineCandidatePort, ORDINARY_RELEASE_RESERVED_PORT as reserve,
  STANDARD_ONLINE_CANDIDATE_PORTS as standardPorts, selectOnlineCandidatePort} from './online-release-ordinary-slot-policy.mjs';

test('legacy ordering and range do not change', () => {
  assert.deepEqual(standardPorts, [3103, 3104, 3105, 3106, 3107, 3108, 3109, 3110]);
  assert.equal(reserve, 3111);
  assert.equal(isStandardOnlineCandidatePort(reserve), false);
  assert.equal(isManagedOnlineReleasePort(reserve), true);
  assert.equal(isManagedOnlineReleasePort(3102), false);
  assert.equal(isManagedOnlineReleasePort(3112), false);
  assert.equal(isManagedOnlineReleasePort('3111'), false);
  assert.equal(selectOnlineCandidatePort({occupiedPorts: new Set([3103, 3104, reserve]), ordinary: true, allowReserved: true}), 3105);
});

test('a ninth slot is limited to exact ordinary admission, only as fallback', () => {
  for (const [ordinary, allowReserved] of [[false, true], [true, false], ['true', true], [true, 'true'], [true, undefined]]) {
    assert.equal(selectOnlineCandidatePort({occupiedPorts: standardPorts, ordinary, allowReserved}), null);
  }
  assert.equal(selectOnlineCandidatePort({occupiedPorts: standardPorts, ordinary: true, allowReserved: true}), reserve);
  assert.equal(selectOnlineCandidatePort({occupiedPorts: [...standardPorts, reserve], ordinary: true, allowReserved: true}), null);
  for (const occupiedPorts of [undefined, '3107', [3103, '3111'], [0], [65536]]) {
    assert.throws(() => selectOnlineCandidatePort({occupiedPorts, ordinary: true, allowReserved: true}), /online_candidate_port_observation_invalid/);
  }
});
