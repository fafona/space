// Read-only historical preflight for admission to a *new* ordinary release.
// It neither opens a publication journal nor runs candidate/worker commands.
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {assertOnlineRetentionHeldLocks} from './online-release-retention-writer.mjs';
import {assertOrdinaryBookingCompatibleHistoryUnderPreparation,assertOrdinaryBookingCompatibleHistoryUnderStage} from './booking-handoff-pending.mjs';
import {createOnlineReleaseToolPlan, verifyOnlineReleaseTool, withOnlineToolPreparationLocks} from './prepare-online-release-tool.mjs';
import {bookingHostRead} from './booking-handoff-host-io.mjs';

const APP = '/www/wwwroot/merchant-space', ROOT = '/var/lib/faolla-online-release';
const MAINTENANCE = '/var/lib/faolla-maintenance/merchant-space';
const SHA = /^[a-f0-9]{40}(?![\s\S])/;
const need = (condition, code) => {if (!condition) throw Error(`application_history_${code}`);};

export function assertOrdinaryApplicationHistoryPreflight({target, baseline, lock}) {
  return checkHistory(target, baseline, () => assertOnlineRetentionHeldLocks(lock),
    () => assertOrdinaryBookingCompatibleHistoryUnderStage(lock,target));
}

function checkHistory(target, baseline, assertHeld, scan) {
  assertHeld();
  need(SHA.test(target ?? '') && SHA.test(baseline ?? '') && target !== baseline, 'identity');
  const marker = ROOT + '/active.json', initial = bookingHostRead(marker);
  need(JSON.parse(initial).target === baseline, 'baseline');
  // The target may be a pending continuation only through its existing
  // reviewed authority, not a way to filter its record out of this scan.
  scan();
  assertHeld();
  need(bookingHostRead(marker) === initial, 'baseline_changed');
  return true;
}

async function main(args) {
  const [target, baseline] = args;
  need(args.length === 2 && SHA.test(target ?? '') && SHA.test(baseline ?? '') && target !== baseline &&
    process.platform === 'linux' && process.getuid?.() === 0 && process.execPath === '/usr/bin/node' &&
    !process.execArgv.length && !process.env.NODE_OPTIONS && !process.env.NODE_PATH, 'invocation');
  const plan = createOnlineReleaseToolPlan(target);
  const self = plan.directory + '/scripts/application-release-history-preflight.mjs';
  need(process.cwd() === plan.directory && fileURLToPath(import.meta.url) === self && process.argv[1] === self, 'source');
  // This is the already-reviewed installed source, not a substitute bootstrap.
  // The protected installer uses a separate pre-import source check.
  verifyOnlineReleaseTool(plan);
  return withOnlineToolPreparationLocks({deployLock: `${APP}.deploy.lock`, maintenance: MAINTENANCE}, assertHeld => {
    verifyOnlineReleaseTool(plan);
    checkHistory(target, baseline, assertHeld,
      () => assertOrdinaryBookingCompatibleHistoryUnderPreparation(assertHeld,target));
    return {kind: 'ordinary-application-history-preflight', target, baseline, verified: true, publicationStarted: false};
  }, {existingDeployLock: true});
}

// Diagnostic output only; the fallback remains redacted. Allow the two exact
// Template270 codes rather than opening arbitrary digit-bearing error output.
export function applicationHistoryPreflightRefusalCode(code) {
  return typeof code === 'string' && (code === 'template270_closure_production_binding_missing' ||
    code === 'template270_closure_production_reader_not_qualified' || /^template270_native_[a-z_]{1,100}(?![\s\S])/u.test(code) || /^[a-z_]{1,160}(?![\s\S])/u.test(code))
    ? code : 'application_history_unconfirmed';
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main(process.argv.slice(2)).then(result => console.log(JSON.stringify(result)), error => {
    console.error(applicationHistoryPreflightRefusalCode(error?.message));
    process.exitCode = 1;
  });
}
