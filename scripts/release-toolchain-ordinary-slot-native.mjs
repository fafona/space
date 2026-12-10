// GitHub-hosted CI only: real Next + PM2 + standard Nginx in private PID/network
// namespaces. Use the same pure admission, live-slot, version and rollback
// ownership guards as the published controller. No formal controller execution.
import assert from 'node:assert/strict';
import {spawn, spawnSync} from 'node:child_process';
import {createHash, randomUUID} from 'node:crypto';
import * as fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import {BOOKING_HANDOFF_PM2_PROVENANCE} from './booking-handoff-policy.mjs';
import {
  readOrdinaryApplicationPublicationRecord, runJournaledOrdinaryApplicationPublication, writeOrdinaryApplicationRecoveryRecord,
} from './application-release-publish.mjs';
import {readApplicationPriorStates} from './application-release-authority.mjs';
import {bookingHostRead, bookingHostWriteOnce} from './booking-handoff-host-io.mjs';
import {assertOnlineToolNoPending} from './prepare-online-release-tool.mjs';
import {normalizeRetirementProcess, parseRetirementSockets} from './online-release-retirement.mjs';
import {inspectToolchainNginxProfile} from './release-toolchain-profiles.mjs';
import {onlineProxy} from './online-traffic-release-policy.mjs';
import {readReservedSlotAdmissionFromDirectory, RESERVED_SLOT_ADMISSIONS_DIRECTORY} from './online-traffic-release.mjs';
import {
  assertOnlineCandidateVersion, assertOnlineProxyRestoreOwnership,
  assertOrdinaryReleaseReservedSlot, ordinaryReservedOnlineProxy,
} from './online-release-reserved-slot-publication-policy.mjs';
import {ORDINARY_RELEASE_RESERVED_PORT, STANDARD_ONLINE_CANDIDATE_PORTS, selectOnlineCandidatePort} from './online-release-ordinary-slot-policy.mjs';
import {sealIsolatedOrdinaryReleaseSlotRetention} from './release-toolchain-ordinary-slot-retention-native.mjs';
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
  RESERVED_SLOT_ADMISSIONS_DIRECTORY,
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

function rehearseAdmissionStorage(root, progress) {
  const releaseRoot = path.join(root,'faolla-online-release');
  const maintenance = path.join(root,'maintenance');
  const directory = path.join(root,path.basename(RESERVED_SLOT_ADMISSIONS_DIRECTORY));
  assert.equal(path.dirname(directory), path.dirname(releaseRoot));
  assert.notEqual(directory, releaseRoot);
  privateDir(releaseRoot);
  privateDir(maintenance);
  put(path.join(maintenance,'state.json'), JSON.stringify({phase:'ended'}));
  const active = path.join(releaseRoot,'active.json');
  put(active, JSON.stringify({target:baselineTarget,port:baselinePort}));
  for (const [target,status] of [[baselineTarget,'active'],[rollbackTarget,'rolled-back']]) {
    const operation = path.join(releaseRoot,target);
    privateDir(operation);
    put(path.join(operation,'state.json'),JSON.stringify({target,status}));
  }
  const binding = {target:candidateTarget,baseline:baselineTarget,controller:candidateTarget,retentionHeadSha256:'c'.repeat(64)};
  const admission = {schemaVersion:1,kind:'ordinary-release-reserved-slot-admission',...binding,address,port:candidatePort};
  const raw = JSON.stringify(admission)+'\n';
  const states = readApplicationPriorStates(candidateTarget, releaseRoot);
  assert.equal(states.rows.length,2);
  const activeBefore = bookingHostRead(active);
  const standardBusy = [baselinePort,rollbackPort];
  const expectedStandard = STANDARD_ONLINE_CANDIDATE_PORTS.find(port=>!standardBusy.includes(port));
  assert.ok(expectedStandard && expectedStandard!==candidatePort);
  function unchangedOrdinary(allowReserved=false) {
    assertOnlineToolNoPending({maintenance,releaseRoot});
    assert.deepEqual(readApplicationPriorStates(candidateTarget,releaseRoot),states);
    assert.equal(bookingHostRead(active),activeBefore);
    assert.equal(selectOnlineCandidatePort({occupiedPorts:standardBusy,ordinary:true,allowReserved}),expectedStandard);
  }
  unchangedOrdinary();
  assert.equal(readReservedSlotAdmissionFromDirectory(directory,binding),null);
  privateDir(directory);
  assert.equal(readReservedSlotAdmissionFromDirectory(directory,binding),null);
  progress('ordinary_preflights_pass_without_reserved_receipt');

  const receipt = path.join(directory,candidateTarget+'.json');
  bookingHostWriteOnce(receipt,raw);
  const proof = readReservedSlotAdmissionFromDirectory(directory,binding);
  assert.deepEqual(proof,{admission,sha256:digest(raw)});
  assert.equal(bookingHostRead(receipt),raw);
  unchangedOrdinary(true);
  progress('sibling_receipt_read_back_ordinary_preflights_unchanged');

  const mismatchedTarget = 'f'.repeat(40);
  bookingHostWriteOnce(path.join(directory,mismatchedTarget+'.json'),raw);
  assert.throws(()=>readReservedSlotAdmissionFromDirectory(directory,{...binding,target:mismatchedTarget,controller:mismatchedTarget}),
    /ordinary_release_reserved_slot_admission_invalid$/);
  assert.throws(()=>readReservedSlotAdmissionFromDirectory(directory,{...binding,controller:rollbackTarget}),
    /ordinary_release_reserved_slot_admission_invalid$/);
  const malformedTarget = 'd'.repeat(40);
  bookingHostWriteOnce(path.join(directory,malformedTarget+'.json'),'{"invalid":true}\n');
  assert.throws(()=>readReservedSlotAdmissionFromDirectory(directory,{...binding,target:malformedTarget,controller:malformedTarget}),
    /ordinary_release_reserved_slot_admission_invalid$/);
  const linkedTarget = '1'.repeat(40);
  fs.symlinkSync(receipt,path.join(directory,linkedTarget+'.json'));
  assert.throws(()=>readReservedSlotAdmissionFromDirectory(directory,{...binding,target:linkedTarget,controller:linkedTarget}),
    /online_tool_unsafe_path$/);
  unchangedOrdinary();
  const oldCollision = path.join(releaseRoot,'reserved-slot-admissions');
  privateDir(oldCollision);
  assert.throws(()=>assertOnlineToolNoPending({maintenance,releaseRoot}),/online_tool_release_entry_invalid$/);
  assert.throws(()=>readApplicationPriorStates(candidateTarget,releaseRoot),/application_release_authority_prior_entry$/);
  fs.rmdirSync(oldCollision); // Empty rehearsal fixture only.
  unchangedOrdinary(true);
  progress('invalid_and_wrong_version_receipts_refused_journal_guards_unchanged');
  return {directory,binding,proof};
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

const sameBirth = (left,right) => left?.pid === right.pid && left.startTicks === right.startTicks;

function sameProcess(expected) {
  const current = currentFact(expected);
  requireFact(current && sameBirth(current,expected) &&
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
  const {temp,packages} = assertIsolatedRunner();
  // The actual journal writer checks every ancestor. RUNNER_TEMP is runner
  // owned, so only root-owned directories in this disposable namespace qualify.
  const root = fs.mkdtempSync('/var/lib/faolla-ordinary-slot-lab-');
  fs.chmodSync(root, 0o700);
  const rehearsalId = randomUUID();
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
  const pm2Home = path.join(root, 'pm2');
  privateDir(pm2Home);
  const env = {PATH:'/usr/sbin:/usr/bin:/sbin:/bin', HOME:root, PM2_HOME:pm2Home, LANG:'C.UTF-8',
    LC_ALL:'C.UTF-8', NODE_OPTIONS:'', NODE_PATH:'', NEXT_TELEMETRY_DISABLED:'1'};
  const events = [];
  let step = 'isolation', pm2Daemon, router, workerEvidence, journalEvidence, scenarioCompleted = false;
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
  const ngx = (owned,args) => run(nginx, ['-p', owned.directory+'/', '-c', owned.file, ...args], {cwd:owned.directory});
  const observeSlot = (phase, expected) => {
    const {listeners, established:connections} = sockets();
    return assertOrdinaryReleaseReservedSlot({phase, expected, listeners, connections,
      processes:registry(), nginxText:ngx(router,['-T'])});
  };
  function routerWorkers(owned) {
    const master = owned.master;
    sameProcess(master);
    assert.equal(text(owned.pid).trim(),String(master.pid));
    const children = text(pidDir(master.pid)+'/task/'+master.pid+'/children').trim().split(/\s+/).filter(Boolean).map(Number);
    const workers = [];
    for (const pid of children) {
      try {
        const command = text(pidDir(pid)+'/cmdline').replace(/\0+$/,'');
        const worker = fact(pid);
        if (!worker) continue;
        requireFact(worker.ppid === master.pid && worker.executable === nginx && worker.cwd === owned.directory &&
          /^nginx: worker process(?: is shutting down)?$/.test(command),'slot_native_router_worker_identity');
        workers.push({...worker,draining:command !== 'nginx: worker process'});
      } catch (error) {if (!['ENOENT','ESRCH'].includes(error.code)) throw error;}
    }
    sameProcess(master);
    return workers;
  }
  async function reloadAndDrain(owned) {
    ngx(owned,['-t']);
    const prior = routerWorkers(owned);
    requireFact(prior.length === 1 && !prior[0].draining,'slot_native_router_initial_generation');
    ngx(owned,['-s','reload']);
    // A successful HTTP probe after HUP is not proof that the previous worker
    // stopped handling requests. This fixture owns one worker and no external clients.
    await until(()=>{
      const current = routerWorkers(owned);
      return current.length === 1 && !current[0].draining && !sameBirth(current[0],prior[0]) &&
        !sameBirth(currentFact(prior[0]),prior[0]);
    },'slot_native_router_generation_unconfirmed');
  }
  async function stopRouter() {
    if (!router) return;
    if (router.master) {
      sameProcess(router.master);
      assert.equal(text(router.pid).trim(), String(router.master.pid));
      ngx(router,['-s','quit']);
      await until(()=>currentFact(router.master)===null,'slot_native_router_cleanup');
      const closed = await Promise.race([router.closed, delay(2000, null)]);
      requireFact(closed?.code === 0 && !closed.signal, 'slot_native_router_cleanup');
    }
    router = undefined;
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
  async function startRouter(label) {
    requireFact(!router && ['publication','rollback'].includes(label), 'slot_native_router_case');
    const directory = path.join(root,label), journalRoot = path.join(directory,'journal');
    privateDir(directory);
    privateDir(journalRoot);
    router = {directory,journalRoot,file:path.join(directory,'nginx.conf'),pid:path.join(directory,'nginx.pid')};
    router.original = `user root; worker_processes 1; working_directory ${directory};
pid ${router.pid}; error_log ${directory}/nginx-error.log notice;
events {worker_connections 32;}
http {access_log off; client_body_temp_path ${directory}/client; proxy_temp_path ${directory}/proxy;
fastcgi_temp_path ${directory}/fastcgi; uwsgi_temp_path ${directory}/uwsgi; scgi_temp_path ${directory}/scgi;
server {listen ${address}:${ingressPort}; server_name localhost;
add_header X-Faolla-Card-Release "${baselineTarget}" always;
location / {proxy_pass http://${address}:${baselinePort}; proxy_set_header Connection close;}
}}
`;
    put(router.file,router.original);
    ngx(router,['-t']);
    const fd = fs.openSync(path.join(directory, 'nginx-process.log'), 'wx', 0o600);
    let child;
    try {child = spawn(nginx, ['-p',directory+'/', '-c',router.file,'-g','daemon off;'],
      {cwd:directory, env, stdio:['ignore',fd,fd]});} finally {fs.closeSync(fd);}
    router.closed = new Promise(resolve=>child.once('close', (code,signal)=>resolve({code,signal})));
    await new Promise((resolve,reject)=>{child.once('spawn',resolve); child.once('error',reject);});
    router.master = fact(child.pid);
    requireFact(router.master?.executable === nginx && router.master.cwd === directory, 'slot_native_router_identity');
    await until(async()=>{
      assert.equal(text(router.pid).trim(), String(router.master.pid));
      verifyVersion(await versionAt(ingressPort), baselineTarget, true); return true;
    }, 'slot_native_legacy_ingress_not_ready');
    assert.equal(text(router.file),router.original);
  }

  const reservedSlot = Object.freeze({port:candidatePort, rollbackPort:baselinePort, rollbackTarget:baselineTarget});
  const inventorySha256 = digest(fs.readFileSync(fileURLToPath(import.meta.url)));
  async function journalCase({failAfterSwitch,identity,confirmLegacy}) {
    const isolated = router, before = fs.readFileSync(isolated.file);
    assert.throws(()=>onlineProxy(isolated.original,baselinePort,candidatePort,candidateTarget), /online_proxy_identity_invalid$/);
    const routed = ordinaryReservedOnlineProxy(isolated.original,baselinePort,candidatePort,candidateTarget);
    const receipt = {oldHash:digest(before),newHash:digest(routed)};
    let adapterState = null, attempt, sealed, recoveryName, observedFault = false, foreignDriftRejected = false;
    let rollbackPhase = 'before_failure';
    const identityState = status => {adapterState = {target:candidateTarget,baseline:baselineTarget,status};};
    const execute = runJournaledOrdinaryApplicationPublication({
      root:isolated.journalRoot,target:candidateTarget,baseline:baselineTarget,inventorySha256,
      readState:()=>adapterState,
      review:async()=>{
        await confirmLegacy();
        verifyVersion(await versionAt(ingressPort),baselineTarget,true);
        assert.deepEqual(fs.readFileSync(isolated.file),before);
        return {kind:'ordinary-slot-isolated-loopback-only-review',formalReviewClaimed:false,fixtureOnly:true};
      },
      afterAdmission:received=>{
        assert.equal(path.dirname(received.directory),isolated.journalRoot);
        attempt = received;
      },
      stage:async(args,owned)=>{
        assert.equal(owned,attempt);
        assert.deepEqual(args,['stage-application',candidateTarget,baselineTarget]);
        identityState('preparing');
        observeSlot('private',identity);
        verifyVersion(await versionAt(candidatePort),candidateTarget);
        verifyVersion(await versionAt(ingressPort),baselineTarget,true);
        assert.deepEqual(fs.readFileSync(isolated.file),before);
        identityState('ready-no-database');
      },
      activate:async(args,owned)=>{
        assert.equal(owned,attempt);
        assert.deepEqual(args,['activate',candidateTarget]);
        assertOnlineProxyRestoreOwnership(fs.readFileSync(isolated.file),receipt);
        identityState('activating');
        atomically(isolated.file,routed);
        await reloadAndDrain(isolated);
        await until(async()=>{verifyVersion(await versionAt(ingressPort),candidateTarget,true);return true;},
          'slot_native_candidate_ingress_not_ready');
        observeSlot('routed',identity);
        if (failAfterSwitch) {
          atomically(control(candidateTarget),'unhealthy\n');
          const unhealthy = await versionAt(ingressPort);
          assert.equal(unhealthy.status,503);
          assert.equal(unhealthy.route,candidateTarget);
          assertOnlineCandidateVersion(unhealthy.body,candidateTarget);
          observedFault = true;
          throw Error('slot_native_injected_routed_health_failure');
        }
        await confirmLegacy();
        identityState('active');
      },
      audit:async()=>{
        assert.equal(failAfterSwitch,false);
        assert.equal(adapterState?.status,'active');
        const observed = await versionAt(ingressPort);
        verifyVersion(observed,candidateTarget,true);
        assert.equal(digest(fs.readFileSync(isolated.file)),receipt.newHash);
        observeSlot('routed',identity);
        const retentionRoot = path.join(isolated.directory,'retention-records');
        privateDir(retentionRoot);
        sealed = await sealIsolatedOrdinaryReleaseSlotRetention({root:retentionRoot,baselineTarget,baselinePort});
        assert.equal(sealed.target,candidateTarget);
        assert.equal(sealed.actualActive.port,candidatePort);
        assert.equal(sealed.certificate.rollback.target,baselineTarget);
        assert.equal(sealed.certificate.rollback.port,baselinePort);
        assert.equal(sealed.history.headSha256,sealed.certSha256);
        workerEvidence = await rehearseOrdinaryReleaseSlotWorker({loopbackPort:candidatePort,candidateTarget,retention:sealed});
        assert.equal(workerEvidence.completedCycles,2);
        assert.equal(workerEvidence.retentionCertificateSha256,sealed.certSha256);
        verifyVersion(await versionAt(ingressPort),candidateTarget,true);
        observeSlot('routed',identity);
        await confirmLegacy();
        return {kind:'ordinary-application-release-readonly-verified',target:candidateTarget,baseline:baselineTarget,
          certificateSha256:sealed.certSha256,manifestSha256:sealed.certificate.applicationRelease.manifestSha256,
          naturalCycle:workerEvidence,reservedSlot,loopbackProof:{status:observed.status,target:observed.body.buildId,
            route:observed.route,configSha256:receipt.newHash},
          isolatedFixture:true,isolatedRehearsalId:rehearsalId,isolatedAttemptId:attempt.attemptId,
          formalHostAdapterExecuted:false,publicationAuthority:false,at:new Date().toISOString()};
      },
      verifyExistingCompletion:()=>false, // This case owns a fresh root; an existing completion is an error.
      recover:async owned=>{
        rollbackPhase = 'verify_config_ownership';
        assert.equal(owned,attempt);
        const installed = fs.readFileSync(isolated.file), hash = digest(installed);
        if (observedFault) {
          assert.equal(hash,receipt.newHash);
          assert.throws(()=>assertOnlineProxyRestoreOwnership(Buffer.concat([installed,Buffer.from('# foreign drift\n')]),receipt),
            /rollback_proxy_not_owned$/);
          foreignDriftRejected = true;
        }
        assertOnlineProxyRestoreOwnership(installed,receipt);
        if (hash!==receipt.oldHash) {
          atomically(isolated.file,before);
          rollbackPhase = 'reload_and_verify_worker_exit';
          await reloadAndDrain(isolated);
        }
        rollbackPhase = 'verify_restored_ingress';
        await until(async()=>{verifyVersion(await versionAt(ingressPort),baselineTarget,true);return true;},
          'slot_native_rollback_unconfirmed');
        const restored = await versionAt(ingressPort);
        verifyVersion(restored,baselineTarget,true);
        assert.deepEqual(fs.readFileSync(isolated.file),before);
        rollbackPhase = 'verify_retained_processes_and_slot';
        await confirmLegacy();
        observeSlot('private',identity);
        identityState('rolled-back');
        const result = {kind:'ordinary-application-verified-rollback',target:candidateTarget,actualTarget:restored.body.buildId,
          reservedSlot,loopbackProof:{status:restored.status,route:restored.route,restoredConfigSha256:receipt.oldHash},
          oldVersionsAndEvidenceRetained:true,mailEnabled:false,isolatedFixture:true,
          isolatedRehearsalId:rehearsalId,isolatedAttemptId:attempt.attemptId,
          formalHostAdapterExecuted:false,publicationAuthority:false};
        rollbackPhase = 'write_recovery_record';
        recoveryName = writeOrdinaryApplicationRecoveryRecord({root:isolated.journalRoot,target:candidateTarget,baseline:baselineTarget,
          inventorySha256,result});
        return result;
      },
    });
    const completedPath = path.join(isolated.journalRoot,'completed.json');
    let filename, recorded, certificateCopy;
    if (failAfterSwitch) {
      await assert.rejects(execute,error=>{
        if (error.message === 'application_publication_recovered_not_published') return true;
        const code = error.code === 'ERR_ASSERTION' ? 'assertion_failed' :
          /^(?:slot_native|application_publication|ordinary_release_reserved_slot)_[a-z0-9_]+$/.test(error.message??'') ?
            error.message : 'unconfirmed';
        console.error(JSON.stringify({kind:'ordinary-release-slot-rollback-refused',phase:rollbackPhase,
          code,observedFault,publicationAuthority:false}));
        return false;
      });
      assert.equal(observedFault,true);
      assert.equal(foreignDriftRejected,true);
      assert.equal(adapterState?.status,'rolled-back');
      assert.equal(fs.existsSync(completedPath),false);
      assert.equal((await versionAt(candidatePort)).status,503);
      filename = recoveryName;
      recorded = readOrdinaryApplicationPublicationRecord(isolated.journalRoot,filename);
      assert.equal(recorded.value.kind,'ordinary-application-verified-rollback');
      assert.equal(recorded.value.target,candidateTarget);
      assert.equal(recorded.value.actualTarget,baselineTarget);
      assert.deepEqual(recorded.value.reservedSlot,reservedSlot);
      assert.equal(recorded.value.loopbackProof.restoredConfigSha256,receipt.oldHash);
      assert.equal(recorded.value.loopbackProof.status,200);
      assert.equal(recorded.value.loopbackProof.route,baselineTarget);
      assert.equal(recorded.value.publicationAuthority,false);
      assert.equal(recorded.value.formalHostAdapterExecuted,false);
      assert.equal(recorded.value.isolatedRehearsalId,rehearsalId);
      assert.equal(recorded.value.isolatedAttemptId,attempt.attemptId);
      const failure = JSON.parse(bookingHostRead(path.join(attempt.directory,'controller-failure.json')));
      assert.equal(failure.kind,'ordinary-application-controller-failed');
      assert.equal(failure.target,candidateTarget);
      assert.equal(failure.attemptId,attempt.attemptId);
      assert.equal(failure.errorSha256,digest('slot_native_injected_routed_health_failure'));
      assert.equal(failure.originalFailureRetained,true);
    } else {
      const proof = await execute;
      assert.equal(adapterState?.status,'active');
      assert.equal(recoveryName,undefined);
      assert.equal(fs.existsSync(path.join(attempt.directory,'controller-failure.json')),false);
      filename = 'completed.json';
      recorded = readOrdinaryApplicationPublicationRecord(isolated.journalRoot,filename);
      assert.equal(recorded.value.kind,'ordinary-application-publication-completed');
      assert.equal(recorded.value.at,recorded.value.proof.at);
      assert.equal(recorded.value.target,candidateTarget);
      assert.equal(recorded.value.baseline,baselineTarget);
      assert.equal(recorded.value.mailEnabled,false);
      assert.deepEqual(recorded.value.proof,proof);
      assert.deepEqual(recorded.value.proof.reservedSlot,reservedSlot);
      assert.equal(proof.certificateSha256,sealed.certSha256);
      assert.equal(proof.loopbackProof.configSha256,receipt.newHash);
      assert.equal(proof.loopbackProof.status,200);
      assert.equal(proof.loopbackProof.route,candidateTarget);
      assert.equal(proof.publicationAuthority,false);
      assert.equal(proof.formalHostAdapterExecuted,false);
      assert.equal(proof.isolatedRehearsalId,rehearsalId);
      assert.equal(proof.isolatedAttemptId,attempt.attemptId);
      assert.ok(sealed.certificateFile.startsWith(isolated.directory+'/retention-records/'));
      const certificateBytes = bookingHostRead(sealed.certificateFile);
      assert.deepEqual(JSON.parse(certificateBytes),sealed.certificate);
      certificateCopy = {source:sealed.certificateFile,sha256:digest(certificateBytes),canonicalSha256:sealed.certSha256};
    }
    const admitted = JSON.parse(bookingHostRead(path.join(attempt.directory,'admission.json')));
    assert.equal(admitted.kind,'ordinary-application-publication-admitted');
    assert.equal(admitted.target,candidateTarget);
    assert.equal(admitted.baseline,baselineTarget);
    assert.equal(admitted.attemptId,attempt.attemptId);
    assert.equal(admitted.inventorySha256,inventorySha256);
    assert.deepEqual(admitted.selected,{stage:['stage-application',candidateTarget,baselineTarget],activate:['activate',candidateTarget]});
    assert.equal(admitted.review.formalReviewClaimed,false);
    return {attemptId:attempt.attemptId,state:adapterState.status,sha256:recorded.sha256,
      name:filename,kind:recorded.value.kind,source:path.join(isolated.journalRoot,filename),certificateCopy};
  }

  function exportFixtureEvidence(output, record) {
    assert.match(output,/^ordinary-release-slot-(?:publication|recovery|retention-certificate)\.json$/);
    const destination = path.join(temp,output);
    const bytes = fs.readFileSync(record.source);
    assert.equal(digest(bytes),record.sha256);
    fs.copyFileSync(record.source,destination,fs.constants.COPYFILE_EXCL);
    // The exported JSON is exclusively synthetic. The original remains 0600
    // and is read back by the actual private record readers before this copy.
    fs.chmodSync(destination,0o644);
    assert.deepEqual(fs.readFileSync(destination),bytes);
    return {filename:output,sha256:record.sha256};
  }

  try {
    assertLoopbackNetwork();
    const admissionStorage = rehearseAdmissionStorage(root,progress);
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
    await startRouter('publication');
    const before = fs.readFileSync(router.file);

    progress('occupied_reserved_slot_refused');
    assert.equal(selectOnlineCandidatePort({occupiedPorts:occupied(), ordinary:true, allowReserved:false}),null);
    assert.equal(selectOnlineCandidatePort({occupiedPorts:occupied(), ordinary:false, allowReserved:true}),null);
    const blocker = await listen(candidatePort);
    heldListeners.push(blocker);
    assert.equal(selectOnlineCandidatePort({occupiedPorts:occupied(), ordinary:true,allowReserved:true}),null);
    assert.throws(()=>observeSlot('vacant'), /ordinary_release_reserved_slot_port_occupied$/);
    assert.equal(registry().some(row=>row.name===candidate.name), false);
    verifyVersion(await versionAt(ingressPort), baselineTarget, true);
    assert.deepEqual(fs.readFileSync(router.file), before);
    await closeListener(blocker);
    assert.equal(selectOnlineCandidatePort({occupiedPorts:occupied(), ordinary:true,allowReserved:true}),candidatePort);
    observeSlot('vacant');

    progress('owned_candidate_private');
    assert.deepEqual(readReservedSlotAdmissionFromDirectory(admissionStorage.directory,admissionStorage.binding),admissionStorage.proof);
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
    assert.deepEqual(fs.readFileSync(router.file), before);
    atomically(control(candidateTarget), 'healthy\n');
    verifyVersion(await versionAt(candidatePort), candidateTarget);
    observeSlot('private', identity);

    progress('journaled_candidate_routed_and_worker_gate_verified');
    const publication = await journalCase({failAfterSwitch:false,identity,confirmLegacy});
    verifyVersion(await versionAt(ingressPort),candidateTarget,true);
    await stopRouter();

    progress('journaled_post_switch_failure_restores_byte_exact_legacy_route');
    await startRouter('rollback');
    const rollbackEvidence = await journalCase({failAfterSwitch:true,identity,confirmLegacy});
    assert.notEqual(publication.attemptId,rollbackEvidence.attemptId);
    assert.notEqual(publication.sha256,rollbackEvidence.sha256);
    assert.notEqual(path.dirname(publication.source),path.dirname(rollbackEvidence.source));
    verifyVersion(await versionAt(ingressPort),baselineTarget,true);
    await confirmLegacy();
    await stopRouter();
    assertLoopbackNetwork();
    journalEvidence = {publication, rollback:rollbackEvidence};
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
    try {await stopRouter();} catch {cleanupFailures.push('router');}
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
  const publication = exportFixtureEvidence('ordinary-release-slot-publication.json',journalEvidence.publication);
  const recovery = exportFixtureEvidence('ordinary-release-slot-recovery.json',journalEvidence.rollback);
  const retention = {...exportFixtureEvidence('ordinary-release-slot-retention-certificate.json',journalEvidence.publication.certificateCopy),
    canonicalSha256:journalEvidence.publication.certificateCopy.canonicalSha256};
  console.log(JSON.stringify({kind:'ordinary-release-slot-isolated-acceptance',slot:'127.0.0.1:3111',rehearsalId,
    realPm2:true,realNext:true,realNginx:true,authenticatedProductionCredentialsLoaded:false,
    productionConnected:false,fullProductionControllerExecuted:false,publicationAuthority:false,
    actualOrdinaryPublicationCoordinatorExecuted:true, actualOrdinaryPublicationJournalExecuted:true,
    hostApplicationStateJournalExecuted:false, productionHostBoundEntryExecuted:false,
    cases:{publication:{attemptId:journalEvidence.publication.attemptId,state:journalEvidence.publication.state,...publication},
      rollback:{attemptId:journalEvidence.rollback.attemptId,state:journalEvidence.rollback.state,...recovery},retention},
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
