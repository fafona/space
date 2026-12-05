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
