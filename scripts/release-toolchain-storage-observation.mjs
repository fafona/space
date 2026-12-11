// Storage-only, synchronous invocation scope. No caller history, reader, paths,
// snapshot or serialized evidence can issue a history witness.
import {captureApplicationHistoryObservation} from './application-release-history-observation.mjs';

const scopes = new WeakMap();
const need = (value, code) => {if (!value) throw Error('storage_observation_' + code);};
const phases = new Set(['source-inspection', 'inspect', 'poll', 'daily', 'plan', 'preflight',
  'event-certificate', 'resource-snapshot', 'cache-capture', 'cache-reference-guard', 'cache-apply',
  'generation-final-verify', 'history-start', 'history-verify', 'history-finish', 'final-observation', 'complete-receipt']);
const emit = value => {try {console.error(JSON.stringify(value));} catch { /* Diagnostics confer no authority. */ }};

// Fixed phase names and local elapsed values only. Self CPU excludes subprocess
// CPU and is deliberately labelled; diagnostics never enter a proof/comparison.
export function measureStoragePhase(phase, work) {
  need(phases.has(phase) && typeof work === 'function', 'phase');
  const start = process.hrtime.bigint(), cpu = process.cpuUsage(); let success = false;
  emit({kind: 'storage-phase-timing-v1', phase, event: 'started'});
  try {const result = work(); need(!result || typeof result.then !== 'function', 'synchronous_phase'); success = true; return result;}
  finally {
    const elapsed = process.cpuUsage(cpu);
    emit({kind: 'storage-phase-timing-v1', phase, event: 'finished', success,
      wallMs: Number(process.hrtime.bigint() - start) / 1e6,
      selfCpuUserMs: elapsed.user / 1000, selfCpuSystemMs: elapsed.system / 1000, cpuScope: 'node-process-only'});
  }
}

function state(token) {
  const value = scopes.get(token);
  need(value && !value.finished && !value.failed, 'scope_inactive');
  return value;
}

export function withStorageHistoryObservation(work) {
  need(arguments.length === 1 && typeof work === 'function', 'callback');
  const observation = measureStoragePhase('history-start', () => captureApplicationHistoryObservation());
  const token = Object.freeze({}), value = {observation, finished: false, failed: false};
  scopes.set(token, value);
  try {
    const result = work(token);
    need(!result || typeof result.then !== 'function', 'synchronous_callback');
    need(value.finished && !value.failed, 'finish_required');
    return result;
  } finally {scopes.delete(token);}
}

export function readStorageHistoryObservation(token) {
  const value = state(token);
  try {
    measureStoragePhase('history-verify', () => value.observation.verify());
    return value.observation.history;
  } catch (error) {value.failed = true; throw error;}
}

export function finishStorageHistoryObservation(token) {
  const value = state(token);
  try {measureStoragePhase('history-finish', () => value.observation.finish()); value.finished = true;}
  catch (error) {value.failed = true; throw error;}
}
