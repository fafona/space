// Hosted, network-isolated acceptance. The production CLI and its credential
// configuration are never run. Use the real gate and scheduler with a disposable
// loopback job ledger, one real scheduler interval, and the actual candidate HTTP.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {setTimeout as delay} from 'node:timers/promises';
import {applicationRetentionFixture} from './test-support/application-release-retention-fixture.mjs';
import {assertBookingAtomicWorkerGate, runBookingAtomicWorkerLoop} from './booking-atomic-worker.mjs';
import {APPLICATION_RELEASE_LANE} from './application-release-policy.mjs';
import {buildOnlineRetentionReceipt} from './online-release-retention.mjs';
import {retentionHash} from './online-release-retention-policy.mjs';
import {ORDINARY_RELEASE_RESERVED_PORT} from './online-release-ordinary-slot-policy.mjs';

const digest = value => createHash('sha256').update(value).digest('hex');

export function ordinarySlotWorkerFixture(port = ORDINARY_RELEASE_RESERVED_PORT) {
  assert.equal(port, ORDINARY_RELEASE_RESERVED_PORT);
  const {before, history, target, recovery, original} = applicationRetentionFixture();
  const active = before.active;
  const process = {...active.process, port, args:['start', '-H', '127.0.0.1', '-p', String(port)]};
  before.active = {...active, process, port};
  before.processes = before.processes.map(p => p.name === active.name ? structuredClone(process) : p);
  before.activeFile.port = port;
  before.activeState.port = port;
  before.activeState.lane = APPLICATION_RELEASE_LANE;
  before.activeState.applicationManifestSha256 = before.applicationRelease.manifestSha256;
  const proof = before.releaseProofs.find(entry => entry.target === target);
  proof.state = structuredClone(before.activeState);
  proof.stateText = JSON.stringify(proof.state);
  proof.stateSha256 = digest(proof.stateText);
  before.listeners = before.listeners.map(item => item.pid === process.pid ? {...item, port} : item);
  const {certificate} = buildOnlineRetentionReceipt(before, structuredClone(before), recovery, history,
    {preparedAt:'2026-10-26T10:02:00.000Z',completedAt:'2026-10-26T10:02:01.000Z'});
  const accepted = {...history, entries:[...history.entries, certificate], headSha256:retentionHash(certificate)};
  const publication = original.certificate;
  const gate = {schemaVersion:1,kind:'booking-atomic-worker-gate',candidate:publication.active.target,
    toolRevision:publication.toolRevision,certificateSha256:retentionHash(publication),
    generation:publication.bookingHandoff.databaseAfter.generation,enabled:true};
  return {history:accepted, actualActive:before.activeFile, current:certificate.processes, gate, toolRevision:gate.toolRevision,
    rollback:before.rollback, target, activeSource:before.activeState};
}

export async function rehearseOrdinaryReleaseSlotWorker({loopbackPort=ORDINARY_RELEASE_RESERVED_PORT,candidateTarget,retention}={}) {
  assert.equal(process.platform, 'linux');
  assert.equal(loopbackPort,ORDINARY_RELEASE_RESERVED_PORT);
  const fixture = retention ?? ordinarySlotWorkerFixture(loopbackPort);
  assert.equal(fixture.target, candidateTarget);
  assert.equal(fixture.actualActive.port,loopbackPort);
  if(retention)assert.deepEqual(await retention.readHistory(),fixture.history);
  const statuses = [], waitMs = [], errors = [], events = [], jobs = ['isolated-booking-a', 'isolated-booking-b'];
  const applied = new Set(), dispatchedAt = [];
  let probes = 0, dispatches = 0, gateChecks = 0, stable = true;
  const server = createServer((request, response) => {
    const url = new URL(request.url, 'http://127.0.0.1');
    const json = (status, data) => response.writeHead(status, {'content-type':'application/json'}).end(JSON.stringify(data));
    if (request.method === 'GET' && url.pathname === '/probe') {
      events.push('probe'); probes++;
      return json(200, {protocol:2,generation:fixture.gate.generation});
    }
    if (request.method === 'POST' && url.pathname === '/tick') {
      events.push('tick'); dispatches++;
      const id = jobs.find(job => !applied.has(job));
      if (!id) return json(409, {code:'unexpected_dispatch'});
      applied.add(id); dispatchedAt.push(performance.now());
      return json(200, {id});
    }
    return json(404, {code:'unexpected_request'});
  });
  await new Promise((resolve,reject) => {server.once('error',reject); server.listen(0,'127.0.0.1',resolve);});
  const ledger = 'http://127.0.0.1:'+server.address().port;
  const read = async (url, method='GET') => {
    const res = await fetch(url,{method,signal:AbortSignal.timeout(3000),redirect:'error'});
    assert.equal(res.status,200); return res.json();
  };
  try {
    const result = await runBookingAtomicWorkerLoop({
      stopped:()=>!stable,
      gate:async()=>{
        events.push('gate'); gateChecks++;
        const live = await read('http://127.0.0.1:'+loopbackPort+'/api/app-web-version');
        assert.equal(live.buildId, fixture.actualActive.target); assert.equal(live.ok,true);
        const history=retention?await retention.readHistory():fixture.history;
        assert.deepEqual(history,fixture.history);
        return assertBookingAtomicWorkerGate({...fixture,history});
      },
      probe:()=>read(ledger+'/probe'),
      tick:()=>read(ledger+'/tick','POST'),
      status:value=>statuses.push(value),
      error:error=>errors.push(error),
      wait:async ms=>{waitMs.push(ms); await delay(ms);},
    },{maxCycles:2});
    assert.deepEqual(result,{cycles:2,stopped:false});
    assert.deepEqual(waitMs,[60_000]);
    assert.deepEqual(events,['gate','probe','gate','tick','gate','probe','gate','tick']);
    assert.deepEqual(statuses,['running','completed','running','completed']);
    assert.deepEqual(errors,[]);
    assert.deepEqual([...applied],jobs);
    assert.equal(dispatches,2);
    assert.ok(dispatchedAt[1] - dispatchedAt[0]>=59_900);
    return {scheduler:'authentic-booking-worker-loop-and-gate',syntheticLedger:true,productionCliExecuted:false,
      candidateHealthReadOnEveryGate:true,gateChecks,probes,completedCycles:2,pausedOrUnconfirmedCycles:0,
      dispatches,uniqueAppliedJobs:applied.size,duplicateJobs:0,schedulerIntervalMs:waitMs[0],
      retentionCertificateSha256:fixture.history.headSha256};
  } finally {
    stable=false;
    await new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve()));
  }
}
