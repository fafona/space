import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const workflow=readFileSync(new URL('../.github/workflows/release-toolchain.yml',import.meta.url),'utf8');
const isolatedRerun=readFileSync(new URL('../.github/workflows/release-evidence-rerun-isolated.yml',import.meta.url),'utf8');
const runner=readFileSync(new URL('../.github/scripts/template270-standalone-source-ci.mjs',import.meta.url),'utf8');
const splitName='      - name: Prepare Template270 Standalone Source\n';

test('only the existing protected-main push job produces and registers a source-only Template270 package',()=>{
 const sections=workflow.split(splitName);
 assert.equal(sections.length,2);
 const [unchanged,remaining]=sections;
 const tail=remaining.split('      - name: Prepare Template270 V2 Review Source\n')[0];
 assert.match(unchanged,/^on:\n  pull_request:\n/m);
 assert.match(unchanged,/^  push:\n    branches: \[main, master\]\n/m);
 assert.doesNotMatch(unchanged,/^  (?:workflow_dispatch|workflow_call|pull_request_target|workflow_run):/m);
 assert.equal([...workflow.matchAll(/^  ([a-z][a-z0-9_]*):\n    name:/gm)].map(m=>m[1]).join(','),'toolchain');
 assert.match(unchanged,/\n    name: Packaged Tools And Real Ingress Boundary\n/);
 assert.match(unchanged,/permissions:\n  actions: read\n  contents: read\n\njobs:/);
 const synthetic=unchanged.slice(unchanged.indexOf('      - name: Preserve Synthetic Reports\n'));
 assert.match(synthetic,/name: Preserve Synthetic Reports\n        if: always\(\)/);
 assert.ok(synthetic.includes("name: ${{ github.run_attempt == '1' && 'release-toolchain-ingress-evidence' || format('release-toolchain-ingress-evidence-r{0}-a{1}', github.run_id, github.run_attempt) }}"));
 assert.match(synthetic,/overwrite: false/);
 assert.doesNotMatch(synthetic,/overwrite: true|continue-on-error/);
 assert.match(tail,/\$\{\{ success\(\) && github\.event_name == 'push' && github\.repository == 'fafona\/space' &&\n +github\.ref == 'refs\/heads\/main' && github\.ref_protected \}\}/);
 assert.equal([...tail.matchAll(/^        if: \$\{\{ success\(\) && steps\.template270_pack\.outcome == 'success' \}\}$/gm)].length,4);
 assert.match(tail,/name: Read Back Template270 Standalone Source\n        if: >-\n          \$\{\{ success\(\) && steps\.template270_pack\.outcome == 'success' &&\n +steps\.template270_upload\.outputs\.artifact-id != '' && steps\.template270_upload\.outputs\.artifact-digest != '' \}\}/);
 assert.equal([...tail.matchAll(/^          overwrite: false$/gm)].length,2);
 assert.equal([...tail.matchAll(/^          if-no-files-found: error$/gm)].length,2);
 const readback=tail.split('      - name: Read Back Template270 Standalone Source\n')[1]
  .split('      - name: Register Template270 Standalone Source\n')[0];
 for(const field of ['GITHUB_TOKEN: ${{ github.token }}','ARTIFACT_KIND: template270-standalone-source',
  'SAVED_ARTIFACT_ID: ${{ steps.template270_upload.outputs.artifact-id }}',
  'SAVED_ARTIFACT_DIGEST: ${{ steps.template270_upload.outputs.artifact-digest }}','ARTIFACT_HEAD_SHA: ${{ github.sha }}',
  'ARTIFACT_SOURCE_PATH: ${{ steps.template270_pack.outputs.source_path }}',
  'ARTIFACT_DOWNLOAD_DIRECTORY: ${{ steps.template270_pack.outputs.download_directory }}',
  'run: node scripts/release-toolchain-artifact-download.mjs'])assert.ok(readback.includes(field),field);
 assert.doesNotMatch(readback,/uses:|artifact-ids:|merge-multiple:|continue-on-error|template270_v2_/);
 assert.doesNotMatch(tail,/permissions:|secrets\.|environment:|deploy|attestations:|workflow_dispatch|overwrite: true/);
 assert.equal([...tail.matchAll(/GITHUB_TOKEN: \$\{\{ github.token \}\}/g)].length,2);
 assert.match(tail,/ARTIFACT_KIND: template270-standalone-source/);
 assert.match(tail,/run: node scripts\/release-toolchain-artifact-readback\.mjs/);
});

test('runner writes only a new temporary package and registration and never treats the upload digest as the bundle hash',()=>{
 for(const guard of ['GITHUB_REF_PROTECTED','GITHUB_WORKFLOW_SHA','GITHUB_WORKFLOW_REF','GITHUB_EVENT_PATH','event.forced===false',
  "'--untracked-files=no'",'fs.mkdtempSync',"flag:'wx'",'O_NOFOLLOW','TEMPLATE270_ARTIFACT_ID','TEMPLATE270_ARCHIVE_SHA256',
  "readOwned(downloaded+'/bundle.json').equals(bytes)", 'bundleSha256:template270Hash(bytes)', 'buildTemplate270ArtifactRegistration({...plan,artifactId,archiveSha256})'])
  assert.ok(runner.includes(guard),guard);
 assert.doesNotMatch(runner,/\b(?:fetch|install|deploy|readTemplate270ClosureReceipt|GITHUB_TOKEN|production_binding)\b/);
});

test('PR-only artifact rehearsal exercises the same pinned upload name and never authorizes release',()=>{
 const productionUpload=workflow.split('      - name: Preserve Synthetic Reports\n')[1].split('      - name: Prepare Template270 Standalone Source\n')[0];
 const isolationUpload=isolatedRerun.split('      - name: Upload the synthetic artifact with the real release naming rule\n')[1].split('      - name: Read back this attempt by exact artifact ID\n')[0];
 for(const field of ['uses','name','overwrite']){
  const fieldLine=new RegExp(`^ +${field}: .+$`,'m');
  assert.equal(isolationUpload.match(fieldLine)?.[0],productionUpload.match(fieldLine)?.[0],field);
 }
 assert.match(isolatedRerun,/^on:\n  pull_request:\n    branches: \[main\]/m);
 assert.doesNotMatch(isolatedRerun,/^  (?:push|workflow_dispatch|workflow_call|pull_request_target|workflow_run|schedule):|^    environment:|secrets\.|overwrite: true/m);
 assert.match(isolatedRerun,/permissions:\n  actions: read\n  contents: read/);
 assert.match(isolatedRerun,/github\.head_ref == 'review\/release-rerun-evidence-20261210'/);
 assert.match(isolatedRerun,/artifact-ids: \$\{\{ steps\.artifact\.outputs\.artifact-id \}\}/);
 const readback=isolatedRerun.split('      - name: Read back this attempt by exact artifact ID\n')[1]
  .split('      - name: Confirm the saved bytes belong to this attempt\n')[0];
 for(const field of ['github-token: ${{ github.token }}','repository: ${{ github.repository }}','run-id: ${{ github.run_id }}'])
  assert.ok(readback.includes(field),field);
 assert.ok(isolatedRerun.includes('scripts/release-toolchain-rehearsal-evidence-export.test.mjs'));
 const visible=isolatedRerun.split('      - name: Wait for the exact artifact metadata to become visible\n')[1].split('      - name: Read back this attempt by exact artifact ID\n')[0];
 assert.match(visible,/run: node scripts\/release-toolchain-artifact-readback\.mjs/);
 assert.ok(visible.includes('ARTIFACT_HEAD_SHA: ${{ github.event.pull_request.head.sha }}'));
 assert.doesNotMatch(visible,/continue-on-error|if: always/);
 assert.match(isolatedRerun,/cmp "\$RUNNER_TEMP\/synthetic-rerun-proof\.txt" "\$RUNNER_TEMP\/synthetic-rerun-readback\/synthetic-rerun-proof\.txt"/);
});
