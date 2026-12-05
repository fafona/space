// Source evidence only. A compatible source is not authorization to replace,
// start or restart a worker. The caller binds both file readers to verified trees.
import {createHash} from 'node:crypto';

export const APPLICATION_SLOT_WORKER_INPUTS = Object.freeze([
  'scripts/application-release-policy.mjs',
  'scripts/application-release-worker-compatibility.mjs',
  'scripts/booking-atomic-worker.mjs',
  'scripts/booking-handoff-policy.mjs',
  'scripts/booking-handoff-retention.mjs',
  'scripts/online-release-retention.mjs',
  'scripts/online-release-retention-policy.mjs',
  'scripts/online-release-retirement-policy.mjs',
  'scripts/online-release-rolling.mjs',
  'scripts/online-release-rolling-policy.mjs',
  'scripts/online-release-ordinary-slot-policy.mjs',
  'scripts/release-toolchain-host-reboot-contract.mjs',
  'scripts/release-toolchain-pm2-observation.mjs',
  'scripts/release-toolchain-proc-witness.mjs',
  'scripts/release-toolchain-process-observation.mjs',
  'scripts/release-toolchain-worker-release-contract.mjs',
]);

const sha = value => typeof value === 'string' && /^[a-f0-9]{40}(?![\s\S])/.test(value);
const digest = value => createHash('sha256').update(value).digest('hex');
const refuse = () => {throw Error('application_release_3111_worker_compatibility_required');};

export function assertApplicationSlotWorkerReady({certificate, worker, revision, readInstalled, readReviewed}) {
  const workerRevision = certificate?.toolRevision;
  const name = certificate?.workerRelease?.priorWorker?.name ?? 'merchant-space-booking-atomic-f274ad615550';
  const installedPath = `/var/lib/faolla-online-code/${workerRevision}/scripts/booking-atomic-worker.mjs`;
  if (!sha(revision) || !sha(workerRevision) || !['booking-worker', 'host-reboot'].includes(certificate?.kind) ||
      !Number.isSafeInteger(worker?.pid) || worker.pid <= 0 || worker.name !== name ||
      worker.pm2_env?.status !== 'online' || worker.pm2_env.pm_exec_path !== installedPath ||
      typeof readInstalled !== 'function' || typeof readReviewed !== 'function') refuse();
  const expected = certificate.processes?.find(row => row.name === name);
  if (expected?.pid !== worker.pid || expected.pmId !== worker.pm_id || expected.executable !== installedPath) refuse();

  const verified = APPLICATION_SLOT_WORKER_INPUTS.map(file => {
    let installed, reviewed;
    try {installed = readInstalled(file); reviewed = readReviewed(file);} catch {refuse();}
    if (!Buffer.isBuffer(installed) || installed.length === 0 || !Buffer.isBuffer(reviewed) || !installed.equals(reviewed)) refuse();
    return [file, digest(installed)];
  });
  return Object.freeze({workerRevision, controllerRevision:revision, workerPid:worker.pid,
    workerClosureSha256:digest(JSON.stringify(verified))});
}

// `rows` comes from the existing log reader after source/time filtering. The
// two tail cycles must be adjacent; a paused or incomplete cycle cannot be
// skipped to collect two convenient completion messages further apart.
export function ordinarySlotConsecutiveWorkerCycles(rows) {
  if (!Array.isArray(rows) || rows.length < 4) return null;
  const [start, first, next, second] = rows.slice(-4);
  if ([start.status, first.status, next.status, second.status].join(',') !== 'running,completed,running,completed') return null;
  const times = [start, first, next, second].map(row => Date.parse(row.at));
  if (!times.every(Number.isFinite) || times[1] < times[0] || times[3] < times[2] || times[2] - times[1] < 60_000) return null;
  return {firstCompletedAt:first.at, at:second.at, completedCyclesObserved:2, consecutiveCyclesVerified:true};
}
