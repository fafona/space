// GitHub-hosted CI only: real Next + PM2 + standard Nginx in private PID/network
// namespaces. Use the same pure admission, live-slot, version and rollback
// ownership guards as the published controller. No formal controller execution.
import assert from 'node:assert/strict';
import {spawn, spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import * as fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import {BOOKING_HANDOFF_PM2_PROVENANCE} from './booking-handoff-policy.mjs';
import {normalizeRetirementProcess, parseRetirementSockets} from './online-release-retirement.mjs';
import {inspectToolchainNginxProfile} from './release-toolchain-profiles.mjs';
import {onlineProxy} from './online-traffic-release-policy.mjs';
import {
  assertOnlineCandidateVersion, assertOnlineProxyRestoreOwnership,
  assertOrdinaryReleaseReservedSlot, assertOrdinaryReleaseReservedSlotAdmission, ordinaryReservedOnlineProxy,
} from './online-release-reserved-slot-publication-policy.mjs';
import {ORDINARY_RELEASE_RESERVED_PORT, selectOnlineCandidatePort} from './online-release-ordinary-slot-policy.mjs';
import {rehearseOrdinaryReleaseSlotWorker} from './release-toolchain-ordinary-slot-worker-acceptance.mjs';

const address = '127.0.0.1';
const nextConfigFile = 'next.config.js'; // The fixture package is CommonJS; Next rejects the .cjs suffix.
const baselineTarget = 'a'.repeat(40), rollbackTarget = 'b'.repeat(40), candidateTarget = 'e'.repeat(40);
const baselinePort = 3110, rollbackPort = 3109, ingressPort = 3120;
const candidatePort = ORDINARY_RELEASE_RESERVED_PORT;
const source = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const pidDir = pid => '/proc/' + pid;
const digest = value => createHash('sha256').update(value).digest('hex');
const requireFact = (ok, code) => {if (!ok) throw Error(code);};
const text = file => fs.readFileSync(file, 'utf8');
const put = (file, value) => fs.writeFileSync(file, value, {flag:'wx', mode:0o600});
const privateDir = file => fs.mkdirSync(file, {mode:0o700});
const atomically = (file, bytes) => {
  put(file + '.new', bytes);
  fs.renameSync(file + '.new', file);
};
const testName = target => 'merchant-space-online-' + target.slice(0,12);
const formalAnchors = [
  '/root/.pm2/pm2.pid', '/www/wwwroot/merchant-space',
  '/www/wwwroot/merchant-space.current', '/var/lib/faolla-online-release',
  '/var/lib/faolla-maintenance/merchant-space', '/var/lib/faolla-online-code',
];

function assertIsolatedRunner() {
  requireFact(process.platform === 'linux' && process.arch === 'x64' &&
    process.version === BOOKING_HANDOFF_PM2_PROVENANCE.nodeVersion &&
    process.getuid?.() === 0 && process.pid === 1 && process.argv.length === 2 &&
    process.env.GITHUB_ACTIONS === 'true' && process.env.RUNNER_ENVIRONMENT === 'github-hosted' &&
    process.env.RUNNER_OS === 'Linux' && process.env.GITHUB_WORKSPACE === source &&
    process.cwd() === source && candidatePort === 3111, 'slot_native_hosted_namespace_required');
  for (const anchor of formalAnchors) {
    try {fs.lstatSync(anchor); throw Error('slot_native_formal_anchor_present');}
    catch (error) {if (error.code !== 'ENOENT') throw error;}
  }
  const outer = process.env.FAOLLA_SLOT_OUTER_NETNS, inner = fs.readlinkSync('/proc/self/ns/net');
  requireFact(/^net:\[\d+\]$/.test(outer ?? '') && /^net:\[\d+\]$/.test(inner) && outer !== inner,
    'slot_native_network_namespace_required');
  const temp = process.env.RUNNER_TEMP, packages = process.env.FAOLLA_SLOT_PACKAGES;
  for (const item of [temp, packages]) {
    requireFact(typeof item === 'string' && /^\/[A-Za-z0-9._/-]+$/.test(item) && fs.realpathSync(item) === item,
      'slot_native_runner_path');
  }
  requireFact(path.dirname(packages) === temp && /^ordinary-slot-packages\.[A-Za-z0-9]{8}$/.test(path.basename(packages)),
    'slot_native_packages_path');
  return {temp, packages};
}

function fact(pid) {
  requireFact(Number.isSafeInteger(pid) && pid > 1, 'slot_native_process_identity');
  const dir = pidDir(pid), stat = text(dir + '/stat');
  const parts = stat.slice(stat.lastIndexOf(')') + 2).trim().split(/\s+/);
  if (parts[0] === 'Z') return null;
  requireFact(fs.lstatSync(dir).uid === 0 && /^\d+$/.test(parts[19]), 'slot_native_process_identity');
  return {pid, ppid:Number(parts[1]), startTicks:parts[19],
    executable:fs.realpathSync(dir + '/exe'), cwd:fs.realpathSync(dir + '/cwd')};
}

function currentFact(expected) {
  try {return fact(expected.pid);}
  catch (error) {if (['ENOENT', 'ESRCH'].includes(error.code)) return null; throw error;}
}

function sameProcess(expected) {
  const current = currentFact(expected);
  requireFact(current && current.pid === expected.pid && current.startTicks === expected.startTicks &&
    current.executable === expected.executable && current.cwd === expected.cwd, 'slot_native_process_identity');
}

async function until(read, code, timeout=8000) {
  const deadline = performance.now() + timeout;
  let latestError;
  do {
    let result;
    try {result = await read();} catch (error) {latestError = error;}
    if (result === true) return;
    await delay(50);
  } while (performance.now() < deadline);
  throw Error(code, {cause:latestError});
}

async function listen(port) {
  const server = net.createServer(socket => socket.destroy());
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen({host:address, port, exclusive:true}, resolve);
  });
  return server;
}

async function closeListener(server) {
  if (server?.listening) await new Promise((resolve, reject) =>
    server.close(error => error ? reject(error) : resolve()));
}

async function versionAt(port) {
  const response = await fetch('http://' + address + ':' + port + '/api/app-web-version',
    {redirect:'error', signal:AbortSignal.timeout(2500), headers:{Connection:'close'}});
  const body = await response.json();
  return {status:response.status, body, route:response.headers.get('x-faolla-card-release')};
}

function verifyVersion(response, target, routed=false) {
  assert.equal(response.status, 200);
  assert.equal(response.body?.ok, true);
  assert.equal(response.body?.synthetic, true);
  assertOnlineCandidateVersion(response.body, target);
  if (routed) assert.equal(response.route, target);
}

function privateVersionSource() {
  return `import fs from 'node:fs';
export default function observedRelease(_req,res) {
  const control = fs.readFileSync(process.env.ISOLATED_SLOT_STATE, 'utf8').trim();
  const label = control === 'wrong' ? ${JSON.stringify('f'.repeat(40))} : process.env.FAOLLA_WEB_BUILD_ID;
  const healthy = control === 'healthy' || control === 'wrong';
  return res.status(healthy ? 200 : 503).json({ok:healthy,buildId:label,synthetic:true});
}
`;
}

async function runNative() {
  const {temp, packages} = assertIsolatedRunner();
  const root = fs.mkdtempSync(path.join(temp, 'ordinary-slot-native.'));
  fs.chmodSync(root, 0o700);
  const {resolvedBinary: nginx} = inspectToolchainNginxProfile('/usr/sbin/nginx');
  const node = fs.realpathSync(process.execPath);
  const pm2Dir = path.join(packages, 'node_modules/pm2'), pm2Entry = path.join(pm2Dir, 'bin/pm2');
  const framework = BOOKING_HANDOFF_PM2_PROVENANCE;
  assert.equal(JSON.parse(text(path.join(pm2Dir, 'package.json'))).version, framework.managerVersion);
  for (const [file, hash] of Object.entries(framework.frameworkSources)) {
    assert.equal(digest(fs.readFileSync(path.join(pm2Dir, file))), hash);
  }
  const moduleRoot = path.join(source, 'node_modules');
  assert.equal(JSON.parse(text(path.join(moduleRoot, 'next/package.json'))).version, '16.3.4');
  const pm2Home = path.join(root, 'pm2'), router = path.join(root, 'router');
  for (const dir of [pm2Home, router]) privateDir(dir);
  const env = {PATH:'/usr/sbin:/usr/bin:/sbin:/bin', HOME:root, PM2_HOME:pm2Home, LANG:'C.UTF-8',
    LC_ALL:'C.UTF-8', NODE_OPTIONS:'', NODE_PATH:'', NEXT_TELEMETRY_DISABLED:'1'};
  const events = [];
  let step = 'isolation', pm2Daemon, nginxMaster, nginxChild, nginxClosed, workerEvidence, scenarioCompleted = false;
  const heldListeners = [];
  const progress = code => {step = code; events.push(code); console.log(JSON.stringify({step:code}));};
  function run(binary, args, {cwd=root, timeout=12000}={}) {
    const result = spawnSync(binary, args, {cwd, env, encoding:'utf8', timeout, killSignal:'SIGKILL',
      maxBuffer:4*1024*1024, stdio:['ignore','pipe','pipe']});
    if (result.error || result.status !== 0 || result.signal) {
      console.error(JSON.stringify({kind:'ordinary-release-slot-owned-command-failure',step,
        binary:path.basename(binary),exitCode:result.status,signal:result.signal,
        errorCode:/^[A-Z0-9_]+$/.test(result.error?.code??'')?result.error.code:null}));
      throw Error('slot_native_owned_command_failed');
    }
    return result.stdout;
  }
  function assertLoopbackNetwork() {
    const links = JSON.parse(run('/usr/sbin/ip', ['-j','link','show']));
    requireFact(links.length === 1 && links[0].ifname === 'lo' && links[0].flags.includes('UP'),
      'slot_native_non_loopback_interface');
    for (const family of ['-4','-6']) {
      assert.deepEqual(JSON.parse(run('/usr/sbin/ip', ['-j', family, 'route','show','default'])), []);
    }
  }
  const rawPm2 = args => run(node, [pm2Entry, ...args]);
  function assertDaemon() {
    sameProcess(pm2Daemon);
    requireFact(pm2Daemon.executable === node && pm2Daemon.ppid === 1 &&
      text(pidDir(pm2Daemon.pid) + '/cmdline').replace(/\0+$/, '') ===
        'PM2 v' + framework.managerVersion + ': God Daemon (' + pm2Home + ')',
    'slot_native_daemon_identity');
  }
  function pm2(args) {
    assertDaemon();
    return rawPm2(args);
  }
  function registry() {
    const rows = JSON.parse(pm2(['jlist'])).map(normalizeRetirementProcess);
    requireFact(rows.length <= 3 && new Set(rows.map(row => row.pmId)).size === rows.length,
      'slot_native_registry_identity');
    for (const row of rows.filter(item => item.status === 'online')) {
      const current = fact(row.pid);
      requireFact(current && current.ppid === pm2Daemon.pid && current.executable === node &&
        current.cwd === row.cwd && path.dirname(row.cwd) === root, 'slot_native_application_identity');
    }
    return rows;
  }
  const sockets = () => parseRetirementSockets(run('/usr/bin/ss', ['-ltnpH']), run('/usr/bin/ss', ['-tnpH']));
  const occupied = () => new Set(sockets().listeners.map(row => row.port));
  const nginxFile = path.join(router, 'nginx.conf'), nginxPid = path.join(router, 'nginx.pid');
  const ngx = args => run(nginx, ['-p', router+'/', '-c', nginxFile, ...args], {cwd:router});
  const observeSlot = (phase, expected) => {
    const {listeners, established:connections} = sockets();
    return assertOrdinaryReleaseReservedSlot({phase, expected, listeners, connections,
      processes:registry(), nginxText:ngx(['-T'])});
  };
  function reload() {
    sameProcess(nginxMaster);
    assert.equal(text(nginxPid).trim(), String(nginxMaster.pid));
    ngx(['-t']);
    ngx(['-s','reload']);
  }
  function installFixtureModules(cwd) {
    const destination = path.join(cwd, 'node_modules');
    privateDir(destination);
    for (const name of fs.readdirSync(moduleRoot)) {
      const input = path.join(moduleRoot, name), output = path.join(destination, name);
      // Real Next executables stay inside each release's path, as in production.
      if (name === 'next') fs.cpSync(input, output, {recursive:true, force:false, errorOnExist:true});
      else fs.symlinkSync(input,output);
    }
  }
  function buildArtifact() {
    const build = path.join(root, 'build');
    privateDir(build);
    privateDir(path.join(build, 'pages'));
    privateDir(path.join(build, 'pages/api'));
    put(path.join(build, 'pages/index.js'), "export default function Page(){return 'Isolated release slot fixture';}\n");
    put(path.join(build, 'pages/api/app-web-version.js'), privateVersionSource());
    put(path.join(build, 'package.json'), '{"name":"isolated-release-slot-next","private":true}\n');
    put(path.join(build, nextConfigFile), 'module.exports={experimental:{cpus:2}};\n');
    installFixtureModules(build);
    run(node, [path.join(build, 'node_modules/next/dist/bin/next'), 'build','--webpack'], {cwd:build, timeout:125000});
    const builtId = text(path.join(build, '.next/BUILD_ID'));
    requireFact(/^[A-Za-z0-9_-]+\n?$/.test(builtId) && builtId.trim() !== candidateTarget, 'slot_native_build_id');
    return build;
  }
  const where = target => path.join(root, target.slice(0,12) + '-online');
  const control = target => path.join(where(target), 'controlled-status');
  function writeApplication(build, target, port) {
    const cwd = where(target);
    privateDir(cwd);
    fs.cpSync(path.join(build, '.next'), path.join(cwd, '.next'), {recursive:true, errorOnExist:true, force:false});
    fs.copyFileSync(path.join(build, 'package.json'), path.join(cwd, 'package.json'), fs.constants.COPYFILE_EXCL);
    fs.copyFileSync(path.join(build, nextConfigFile), path.join(cwd, nextConfigFile), fs.constants.COPYFILE_EXCL);
    installFixtureModules(cwd);
    put(control(target), 'healthy\n');
    return {name:testName(target), cwd, script:path.join(cwd, 'node_modules/next/dist/bin/next'),
      interpreter:node, args:['start','-H',address,'-p',String(port)], exec_mode:'fork', instances:1,
      autorestart:false, watch:false, kill_timeout:1600, env:{...env, NODE_ENV:'production',
        PORT:String(port), FAOLLA_WEB_BUILD_ID:target, ISOLATED_SLOT_STATE:control(target),
        FAOLLA_BACKGROUND_JOBS_PAUSED:'1', MERCHANT_BOOKING_NOTIFICATION_WORKER_ENABLED:'0',
        MERCHANT_ENTERPRISE_AUTOMATION_WORKER_ENABLED:'0', MERCHANT_ENTERPRISE_INVITATION_WORKER_ENABLED:'0'}};
  }
  const nginxOriginal = `user root; worker_processes 1; working_directory ${router};
pid ${nginxPid}; error_log ${router}/nginx-error.log notice;
events {worker_connections 32;}
http {access_log off; client_body_temp_path ${router}/client; proxy_temp_path ${router}/proxy;
fastcgi_temp_path ${router}/fastcgi; uwsgi_temp_path ${router}/uwsgi; scgi_temp_path ${router}/scgi;
server {listen ${address}:${ingressPort}; server_name localhost;
add_header X-Faolla-Card-Release "${baselineTarget}" always;
location / {proxy_pass http://${address}:${baselinePort}; proxy_set_header Connection close;}
}}
`;

  try {
    assertLoopbackNetwork();
    progress('isolated_next_build');
    const build = buildArtifact();
    const baseline = writeApplication(build, baselineTarget, baselinePort);
    const rollback = writeApplication(build, rollbackTarget, rollbackPort);
    const candidate = writeApplication(build, candidateTarget, candidatePort);
    const legacyPm2 = path.join(root, 'legacy.config.cjs'), candidatePm2 = path.join(root, 'candidate.config.cjs');
    put(legacyPm2, 'module.exports=' + JSON.stringify({apps:[baseline, rollback]}) + ';\n');
    put(candidatePm2, 'module.exports=' + JSON.stringify({apps:[candidate]}) + ';\n');
    progress('legacy_routes_ready');
    assert.deepEqual(fs.readdirSync(pm2Home), []);
    rawPm2(['ping']);
    pm2Daemon = fact(Number(text(path.join(pm2Home, 'pm2.pid')).trim()));
    assert.deepEqual(registry(), []);
    pm2(['start', legacyPm2]);
    for (const [port,target] of [[baselinePort,baselineTarget],[rollbackPort,rollbackTarget]]) {
      await until(async()=>{verifyVersion(await versionAt(port),target);return true;}, 'slot_native_legacy_not_ready');
    }
    const legacy = registry();
    assert.deepEqual(legacy.map(row=>row.port).sort(), [rollbackPort,baselinePort]);
    const legacyFacts = legacy.map(row=>fact(row.pid));
    const confirmLegacy = async () => {
      for (const row of legacyFacts) sameProcess(row);
      assert.deepEqual(registry().filter(row=>row.name!==candidate.name), legacy);
      verifyVersion(await versionAt(baselinePort), baselineTarget);
      verifyVersion(await versionAt(rollbackPort), rollbackTarget);
    };
    for (let port=3103; port<=3108; port++) heldListeners.push(await listen(port));
    put(nginxFile, nginxOriginal);
    ngx(['-t']);
    const fd = fs.openSync(path.join(router, 'nginx-process.log'), 'wx', 0o600);
    try {nginxChild = spawn(nginx, ['-p',router+'/', '-c',nginxFile,'-g','daemon off;'],
      {cwd:router, env, stdio:['ignore',fd,fd]});} finally {fs.closeSync(fd);}
    nginxClosed = new Promise(resolve=>nginxChild.once('close', (code,signal)=>resolve({code,signal})));
    await new Promise((resolve,reject)=>{nginxChild.once('spawn',resolve); nginxChild.once('error',reject);});
    nginxMaster = fact(nginxChild.pid);
    requireFact(nginxMaster?.executable === nginx && nginxMaster.cwd === router, 'slot_native_router_identity');
    await until(async()=>{
      assert.equal(text(nginxPid).trim(), String(nginxMaster.pid));
      verifyVersion(await versionAt(ingressPort), baselineTarget, true); return true;
    }, 'slot_native_legacy_ingress_not_ready');
    const before = fs.readFileSync(nginxFile);
    assert.equal(before.toString(), nginxOriginal);

    progress('occupied_reserved_slot_refused');
    assert.equal(selectOnlineCandidatePort({occupiedPorts:occupied(), ordinary:true, allowReserved:false}),null);
    assert.equal(selectOnlineCandidatePort({occupiedPorts:occupied(), ordinary:false, allowReserved:true}),null);
    const blocker = await listen(candidatePort);
    heldListeners.push(blocker);
    assert.equal(selectOnlineCandidatePort({occupiedPorts:occupied(), ordinary:true,allowReserved:true}),null);
    assert.throws(()=>observeSlot('vacant'), /ordinary_release_reserved_slot_port_occupied$/);
    assert.equal(registry().some(row=>row.name===candidate.name), false);
    verifyVersion(await versionAt(ingressPort), baselineTarget, true);
    assert.deepEqual(fs.readFileSync(nginxFile), before);
    await closeListener(blocker);
    assert.equal(selectOnlineCandidatePort({occupiedPorts:occupied(), ordinary:true,allowReserved:true}),candidatePort);
    observeSlot('vacant');

    progress('owned_candidate_private');
    const binding = {target:candidateTarget,baseline:baselineTarget,controller:'d'.repeat(40),retentionHeadSha256:'c'.repeat(64)};
    const admission = {schemaVersion:1,kind:'ordinary-release-reserved-slot-admission',...binding,address,port:candidatePort};
    assert.equal(assertOrdinaryReleaseReservedSlotAdmission(JSON.stringify(admission)+'\n',binding).admission.port,candidatePort);
    pm2(['start', candidatePm2]);
    await until(async()=>{verifyVersion(await versionAt(candidatePort),candidateTarget);return true;},
      'slot_native_candidate_not_ready');
    const registered = registry().find(row=>row.name === candidate.name);
    const identity = {name:registered.name, pmId:registered.pmId, pid:registered.pid, cwd:registered.cwd};
    observeSlot('private', identity);
    assert.throws(()=>observeSlot('private',{...identity,pid:identity.pid+100000}), /ordinary_release_reserved_slot_candidate_identity$/);

    progress('invalid_private_version_keeps_legacy_route');
    atomically(control(candidateTarget), 'wrong\n');
    const wrong = await versionAt(candidatePort);
    assert.equal(wrong.status,200); assert.equal(wrong.body?.synthetic,true);
    assert.throws(()=>assertOnlineCandidateVersion(wrong.body,candidateTarget), /candidate_version_mismatch$/);
    verifyVersion(await versionAt(ingressPort), baselineTarget, true);
    assert.deepEqual(fs.readFileSync(nginxFile), before);
    atomically(control(candidateTarget), 'healthy\n');
    verifyVersion(await versionAt(candidatePort), candidateTarget);
    observeSlot('private', identity);

    progress('candidate_routed_and_worker_gate_verified');
    assert.throws(()=>onlineProxy(nginxOriginal, baselinePort,candidatePort,candidateTarget), /online_proxy_identity_invalid$/);
    const after = ordinaryReservedOnlineProxy(nginxOriginal, baselinePort,candidatePort,candidateTarget);
    const receipt = {oldHash:digest(before),newHash:digest(after)};
    assertOnlineProxyRestoreOwnership(fs.readFileSync(nginxFile), receipt);
    atomically(nginxFile, after);
    reload();
    await until(async()=>{verifyVersion(await versionAt(ingressPort),candidateTarget,true);return true;},
      'slot_native_candidate_ingress_not_ready');
    observeSlot('routed',identity);
    workerEvidence = await rehearseOrdinaryReleaseSlotWorker({loopbackPort:candidatePort,candidateTarget});
    assert.equal(workerEvidence.completedCycles, 2);
    await confirmLegacy();
    verifyVersion(await versionAt(ingressPort),candidateTarget,true);

    progress('post_switch_failure_restores_byte_exact_legacy_route');
    atomically(control(candidateTarget), 'unhealthy\n');
    const unhealthy = await versionAt(ingressPort);
    assert.equal(unhealthy.status,503);
    assert.equal(unhealthy.route,candidateTarget);
    assertOnlineCandidateVersion(unhealthy.body,candidateTarget);
    const installed = fs.readFileSync(nginxFile);
    assert.equal(digest(installed), receipt.newHash);
    assert.throws(()=>assertOnlineProxyRestoreOwnership(Buffer.concat([installed,Buffer.from('# foreign drift\n')]),receipt),
      /rollback_proxy_not_owned$/);
    assertOnlineProxyRestoreOwnership(installed,receipt);
    atomically(nginxFile,before);
    reload();
    await until(async()=>{verifyVersion(await versionAt(ingressPort),baselineTarget,true);return true;},
      'slot_native_rollback_unconfirmed');
    assert.equal(digest(fs.readFileSync(nginxFile)),receipt.oldHash);
    await confirmLegacy();
    observeSlot('private',identity);
    assert.equal((await versionAt(candidatePort)).status,503);
    assertLoopbackNetwork();
    scenarioCompleted = true;
  } catch (error) {
    const ownCode = typeof error.message === 'string' && /^slot_native_[a-z0-9_]+$/.test(error.message);
    console.error(JSON.stringify({kind:'ordinary-release-slot-isolated-failure',
      step,code:ownCode?error.message:(error.code==='ERR_ASSERTION'?'assertion_failed':'unconfirmed'),
      fileFrame:String(error.stack??'').split('\n').slice(1).map(line=>line.match(/\b(?:release-toolchain-ordinary-slot-[a-z-]+|online-traffic-release-policy)\.mjs:\d+:\d+\b/)?.[0]).find(Boolean)??null,
      publicationAuthority:false}));
    throw error;
  } finally {
    const cleanupFailures = [];
    for (const listener of heldListeners) {
      try {await closeListener(listener);} catch {cleanupFailures.push('fixture_listener');}
    }
    if (nginxMaster) {
      try {
        sameProcess(nginxMaster);
        assert.equal(text(nginxPid).trim(), String(nginxMaster.pid));
        ngx(['-s','quit']);
        await until(()=>currentFact(nginxMaster)===null,'slot_native_router_cleanup');
        const closed = await Promise.race([nginxClosed, delay(2000, null)]);
        requireFact(closed?.code === 0 && !closed.signal, 'slot_native_router_cleanup');
      } catch {cleanupFailures.push('router');}
    }
    if (pm2Daemon) {
      try {
        const saved = registry().filter(row=>row.status==='online').map(row=>fact(row.pid));
        pm2(['kill']);
        await until(()=>[pm2Daemon,...saved].every(p=>currentFact(p)===null), 'slot_native_manager_cleanup');
      } catch {cleanupFailures.push('manager');}
    }
    if (cleanupFailures.length) {
      console.error(JSON.stringify({kind:'ordinary-release-slot-isolated-cleanup-failure',stages:cleanupFailures}));
      throw Error('slot_native_cleanup_unconfirmed');
    }
  }
  assert.equal(scenarioCompleted,true);
  assert.deepEqual(sockets().listeners,[]);
  console.log(JSON.stringify({kind:'ordinary-release-slot-isolated-acceptance',slot:'127.0.0.1:3111',
    realPm2:true,realNext:true,realNginx:true,authenticatedProductionCredentialsLoaded:false,
    productionConnected:false,fullProductionControllerExecuted:false,publicationAuthority:false,
    scopedIngressOnly:true,blockedPrivateSlotKeptLegacy:true,
    wrongPrivateVersionKeptLegacy:true,postSwitchHealthFailureRestoredLegacy:true,
    approvedLegacyProcessesUnchanged:true,allPrivateListenersStopped:true,workerEvidence,events}));
}

await runNative().catch(error=>{
  // No raw fixture HTTP, paths, command arguments, process env, or credentials.
  const short = /^slot_native_[a-z0-9_]+$/.test(error.message??'') ? error.message : 'slot_native_unconfirmed';
  console.error(JSON.stringify({kind:'ordinary-release-slot-isolated-refused',code:short,publicationAuthority:false}));
  process.exitCode = 1;
});
