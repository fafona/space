import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import test from 'node:test';

const workflow = readFileSync(new URL('../.github/workflows/ordinary-release-slot-isolated.yml', import.meta.url), 'utf8');
const entry = fileURLToPath(new URL('./release-toolchain-ordinary-slot-native.mjs', import.meta.url));

test('ordinary 3111 native acceptance is refused outside the owned CI namespaces even with runner flags', () => {
  const result = spawnSync(process.execPath, [entry], {
    env:{GITHUB_ACTIONS:'true', RUNNER_ENVIRONMENT:'github-hosted', RUNNER_OS:'Linux'},
    encoding:'utf8', windowsHide:true, timeout:5000, maxBuffer:65536,
  });
  assert.ifError(result.error);
  assert.equal(result.status,1);
  assert.equal(result.stdout,'');
  assert.deepEqual(JSON.parse(result.stderr), {
    kind:'ordinary-release-slot-isolated-refused', code:'slot_native_hosted_namespace_required',
    publicationAuthority:false,
  });
});

test('isolated Next build and all candidates use the same supported config name', () => {
  const harness = readFileSync(entry,'utf8');
  assert.match(harness,/const nextConfigFile = 'next\.config\.js';/);
  assert.match(harness,/put\(path\.join\(build, nextConfigFile\), 'module\.exports=/);
  assert.match(harness,/copyFileSync\(path\.join\(build, nextConfigFile\), path\.join\(cwd, nextConfigFile\)/);
  assert.doesNotMatch(harness,/'next\.config\.cjs'/);
});

test('isolated route changes require the previous worker birth to exit before proving either route', () => {
  const harness = readFileSync(entry,'utf8');
  assert.match(harness,/left\?\.pid === right\.pid && left\.startTicks === right\.startTicks/);
  assert.match(harness,/const prior = routerWorkers\(owned\);[\s\S]*?ngx\(owned,\['-s','reload'\]\);[\s\S]*?!sameBirth\(currentFact\(prior\[0\]\),prior\[0\]\)/);
  assert.match(harness,/atomically\(isolated\.file,routed\);\s+await reloadAndDrain\(isolated\);\s+await until/);
  assert.match(harness,/atomically\(isolated\.file,before\);[\s\S]*?await reloadAndDrain\(isolated\);[\s\S]*?verifyVersion\(restored,baselineTarget,true\)/);
  assert.match(harness,/assert\.equal\(unhealthy\.status,503\)/);
  assert.match(harness,/error\.message === 'application_publication_recovered_not_published'/);
  assert.match(harness,/assert\.equal\(failure\.errorSha256,digest\('slot_native_injected_routed_health_failure'\)\)/);
});

test('3111 workflow is unprivileged repository access and strips environment before the offline lab', () => {
  assert.match(workflow, /^on:\s*\n +pull_request:\s*\n +branches: \[main\]/m);
  assert.match(workflow, /^permissions:\s*\n +contents: read\s*$/m);
  assert.match(workflow, /^ +runs-on: ubuntu-24\.04$/m);
  assert.match(workflow, /^ +persist-credentials: false$/m);
  assert.match(workflow, /^ +node-version: 20\.20\.1$/m);
  assert.match(workflow, /unshare --net --pid --fork --mount-proc --kill-child=SIGKILL/);
  assert.match(workflow, /\/usr\/bin\/env -i .*LANG=C\.UTF-8/);
  assert.match(workflow, /\/usr\/sbin\/ip link set dev lo up/);
  assert.doesNotMatch(workflow, /pull_request_target|workflow_dispatch|secrets\.|contents:\s*write|\benvironment:|\bssh\b/i);
});

test('slot rehearsal runs for its shared source and package dependencies, not only the native entry', () => {
  const trigger = workflow.replace(/\r\n/g,'\n').split('\npermissions:')[0];
  const paths = [...trigger.matchAll(/^      - '([^']+)'$/gm)].map(match=>match[1]);
  const matches = file=>paths.some(pattern=>new RegExp('^'+pattern
    .replace(/[.+^${}()|[\]\\]/g,'\\$&').replace(/\*/g,'[^/]*')+'$').test(file));
  const directImports = [...readFileSync(entry,'utf8').matchAll(/from ['"]\.\/([^'"]+)['"]/g)]
    .map(match=>'scripts/'+match[1]);
  assert.ok(directImports.length>0,'the real harness imports must be inspected');
  for (const file of [...directImports, 'package.json', 'package-lock.json',
    'scripts/prepare-online-release-tool.mjs', 'scripts/booking-handoff-host-io.mjs',
    'scripts/production-maintenance-pm2-adapter.mjs', 'scripts/production-maintenance-pm2-dump.py',
    'scripts/release-toolchain-source.mjs', 'scripts/release-toolchain-profiles.mjs']) {
    assert.ok(matches(file),`${file} must trigger the isolated slot rehearsal`);
  }
  assert.equal(matches('docs/unrelated.md'),false);
});

test('isolated CI retains both actual writer records and the verified retention certificate, never whole workspaces or dumps', () => {
  const upload = workflow.slice(workflow.indexOf('uses: actions/upload-artifact@'));
  const fixture = readFileSync(entry,'utf8');
  for (const artifact of ['ordinary-release-slot-publication.json','ordinary-release-slot-recovery.json',
    'ordinary-release-slot-retention-certificate.json']) {
    assert.ok(upload.includes('/'+artifact),artifact);
    assert.ok(fixture.includes(artifact),artifact);
  }
  assert.doesNotMatch(upload,/\*|\.env|dump\.pm2/);
  assert.match(fixture,/runJournaledOrdinaryApplicationPublication\(\{/);
  assert.match(fixture,/writeOrdinaryApplicationRecoveryRecord\(\{/);
  assert.match(fixture,/readOrdinaryApplicationPublicationRecord\(isolated\.journalRoot,filename\)/);
  assert.match(fixture,/fs\.copyFileSync\(record\.source,destination,fs\.constants\.COPYFILE_EXCL\)/);
  assert.match(fixture,/productionHostBoundEntryExecuted:false/);
});
