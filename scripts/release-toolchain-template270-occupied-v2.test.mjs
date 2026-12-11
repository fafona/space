import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import * as fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {TEMPLATE270_V2_REVIEW_FILES} from './ordinary-unpublished-template-occupied-source-admission.mjs';
import {TEMPLATE270_STANDALONE_FILES} from './ordinary-unpublished-template-standalone-trust.mjs';
import {buildTemplate270StandaloneGitBundle} from './ordinary-unpublished-template-standalone-package.mjs';
import {template270Canonical} from './ordinary-unpublished-template-closure-policy.mjs';
import {assertTemplate270OccupiedV2Registration,assertTemplate270OccupiedV2RunnerIdentity,buildTemplate270OccupiedV2Registration,template270OccupiedV2ArtifactNames}
  from '../.github/scripts/template270-occupied-v2-source-ci.mjs';

const workflow=fs.readFileSync(new URL('../.github/workflows/release-toolchain.yml',import.meta.url),'utf8').replace(/\r\n/g,'\n');
const scriptUrl=new URL('../.github/scripts/template270-occupied-v2-source-ci.mjs',import.meta.url);
const runner=fs.readFileSync(scriptUrl,'utf8');
const entry=fileURLToPath(scriptUrl);
const titles=['Prepare Template270 V2 Review Source','Upload Template270 V2 Review Source',
 'Read Back Template270 V2 Review Source','Register Template270 V2 Review Source','Upload Template270 V2 Review Source Registration'];
const files=Object.freeze([
 'scripts/ordinary-unpublished-template-closure-fs.mjs',
 'scripts/ordinary-unpublished-template-closure-policy.mjs',
 'scripts/ordinary-unpublished-template-dual-nginx-anchor.mjs',
 'scripts/ordinary-unpublished-template-occupied-closure-review.mjs',
 'scripts/ordinary-unpublished-template-occupied-closure-store.mjs',
 'scripts/ordinary-unpublished-template-occupied-source-admission.mjs',
]);
const sha=b=>createHash('sha256').update(b).digest('hex');
const canonical=x=>Buffer.from(template270Canonical(x)+'\n');
const commit='a'.repeat(40),tree='b'.repeat(40),bundle='c'.repeat(64),archive='d'.repeat(64);
const trustedEnv=(revision=commit)=>({
 GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',RUNNER_OS:'Linux',
 GITHUB_SERVER_URL:'https://github.com',GITHUB_API_URL:'https://api.github.com',
 GITHUB_REPOSITORY:'fafona/space',GITHUB_REPOSITORY_ID:'177',GITHUB_EVENT_NAME:'push',
 GITHUB_REF:'refs/heads/main',GITHUB_REF_PROTECTED:'true',GITHUB_JOB:'toolchain',
 GITHUB_WORKFLOW_REF:'fafona/space/.github/workflows/release-toolchain.yml@refs/heads/main',
 GITHUB_SHA:revision,GITHUB_WORKFLOW_SHA:revision,GITHUB_RUN_ID:'4231',GITHUB_RUN_ATTEMPT:'2',
});

test('V2 remains a source-only sibling with exact read-only artifact access',()=>{
 const sections=workflow.split(`      - name: ${titles[0]}\n`);
 assert.equal(sections.length,2);
 const [prefix,tail]=sections, allBlocks=(titles[0]+'\n'+tail).split(/^      - name: /mu);
 assert.equal(allBlocks.length,6);
 const visibility=allBlocks.filter(block=>block.startsWith('Wait For Template270 V2 Review Source Visibility\n'));
 assert.equal(visibility.length,1);
 assert.match(visibility[0],/ARTIFACT_KIND: template270-occupied-v2-source/);
 assert.match(visibility[0],/run: node scripts\/release-toolchain-artifact-readback\.mjs/);
 const blocks=allBlocks.filter(block=>!visibility.includes(block));
 assert.equal(blocks.length,5);
 for(const [i,title] of titles.entries())assert.ok(blocks[i].startsWith(title+'\n'),title);
 assert.match(prefix,/^on:\n  pull_request:\n/mu);
 assert.match(prefix,/^  push:\n    branches: \[main, master\]$/mu);
 assert.doesNotMatch(prefix,/^  (?:workflow_dispatch|workflow_call|pull_request_target|workflow_run|repository_dispatch):/mu);
 assert.deepEqual([...workflow.matchAll(/^  ([a-z][a-z0-9_]*):\n    name:/gmu)].map(m=>m[1]),['toolchain']);
 assert.match(prefix,/^permissions:\n  actions: read\n  contents: read\n\njobs:/mu);
 assert.match(prefix,/      - name: Upload Template270 Standalone Source Registration\n/u);
 assert.match(blocks[0],/\$\{\{\s*success\(\) && github\.event_name == 'push' && github\.repository == 'fafona\/space' &&\s*github\.ref == 'refs\/heads\/main' && github\.ref_protected\s*\}\}/u);
 for(const [i,id] of ['template270_v2_pack','template270_v2_upload','template270_v2_readback','template270_v2_register'].entries())
  assert.match(blocks[i],new RegExp(`^        id: ${id}$`,'mu'));
 assert.match(blocks[1],/steps\.template270_v2_pack\.outcome == 'success'/u);
 assert.match(blocks[2],/steps\.template270_v2_upload\.outputs\.artifact-id != ''[\s\S]*steps\.template270_v2_upload\.outputs\.artifact-digest != ''/u);
 for(const field of ['GITHUB_TOKEN: ${{ github.token }}','ARTIFACT_KIND: template270-occupied-v2-source',
  'SAVED_ARTIFACT_ID: ${{ steps.template270_v2_upload.outputs.artifact-id }}',
  'SAVED_ARTIFACT_DIGEST: ${{ steps.template270_v2_upload.outputs.artifact-digest }}','ARTIFACT_HEAD_SHA: ${{ github.sha }}',
  'ARTIFACT_SOURCE_PATH: ${{ steps.template270_v2_pack.outputs.source_path }}',
  'ARTIFACT_DOWNLOAD_DIRECTORY: ${{ steps.template270_v2_pack.outputs.download_directory }}',
  'run: node scripts/release-toolchain-artifact-download.mjs'])assert.ok(blocks[2].includes(field),field);
 assert.doesNotMatch(blocks[2],/uses:|artifact-ids:|merge-multiple:|continue-on-error/u);
 for(const output of ['artifact-id','artifact-digest'])
  assert.ok(blocks[3].includes(`steps.template270_v2_upload.outputs.${output}`),output);
 assert.match(blocks[4],/steps\.template270_v2_register\.outcome == 'success'/u);
 for(const i of [1,4]){
  assert.match(blocks[i],/actions\/upload-artifact@ea165f8d65b6e75b540449e92b4886f43607fa02/u);
  for(const field of ['if-no-files-found: error','overwrite: false','retention-days: 7'])assert.ok(blocks[i].includes(field),field);
 }
 assert.doesNotMatch(tail,/permissions:|secrets\.|environment:|\bdeploy\b|attestations:|workflow_dispatch|overwrite: true/u);
 assert.equal([...tail.matchAll(/GITHUB_TOKEN: \$\{\{ github.token \}\}/gu)].length,2);
 assert.doesNotMatch(tail,/steps\.template270_(?:pack|upload)\./u,'V2 may never reuse V1 output');
 assert.match(runner,/makeTemplate270V2LocalSourceBundle/u);
});

test('exact runner facts permit only protected main push and never manufacture authority',()=>{
 assert.deepEqual(assertTemplate270OccupiedV2RunnerIdentity(trustedEnv()),{repositoryId:177,runId:4231,runAttempt:2,commit});
 for(const changed of [{GITHUB_EVENT_NAME:'pull_request'},{GITHUB_EVENT_NAME:'pull_request_target'},
  {GITHUB_EVENT_NAME:'workflow_dispatch'},{GITHUB_EVENT_NAME:'workflow_run'},{GITHUB_REF:'refs/heads/master'},
  {GITHUB_REF:'refs/heads/review/draft'},{GITHUB_REF_PROTECTED:'false'},{GITHUB_REPOSITORY:'other/space'},
  {RUNNER_ENVIRONMENT:'self-hosted'},{RUNNER_OS:'Windows'},{GITHUB_JOB:'different'},
  {GITHUB_WORKFLOW_SHA:tree},{GITHUB_WORKFLOW_REF:'fafona/space/.github/workflows/ci.yml@refs/heads/main'},
  {GITHUB_RUN_ATTEMPT:'0'},{GITHUB_RUN_ATTEMPT:'02'},{GITHUB_RUN_ATTEMPT:'2.0'},{GITHUB_RUN_ID:'9007199254740992'}])
  assert.throws(()=>assertTemplate270OccupiedV2RunnerIdentity({...trustedEnv(),...changed}));
});

test('canonical registry uses independent V2 run/attempt names and reports action metadata without claiming raw ZIP verification',()=>{
 const names={artifactName:'template270-occupied-v2-review-source-r4231-a2',registrationName:'template270-occupied-v2-review-registration-r4231-a2'};
 assert.deepEqual(template270OccupiedV2ArtifactNames(4231,2),names);
 assert.notEqual(template270OccupiedV2ArtifactNames(4231,1).artifactName,names.artifactName);
 assert.notEqual(template270OccupiedV2ArtifactNames(4232,2).registrationName,names.registrationName);
 assert.throws(()=>template270OccupiedV2ArtifactNames(4231,0));
 const input={commit,tree,repositoryId:177,runId:4231,runAttempt:2,bundleSha256:bundle,artifactId:10203,archiveSha256:archive};
 const r=buildTemplate270OccupiedV2Registration(input);
 for(const [name,value] of Object.entries({...input,...names,schemaVersion:2,repository:'fafona/space',
  ref:'refs/heads/main',event:'push',workflowPath:'.github/workflows/release-toolchain.yml',sourceOnly:true,
  isolatedOnly:true,archiveBytesVerified:false,productionEligible:false,closureAuthorized:false}))assert.equal(r[name],value,name);
 assert.equal(Object.isFrozen(r),true);
 for(const changed of [{runAttempt:0},{runAttempt:1.5},{archiveSha256:bundle},{artifactId:'10203'},
  {archiveSha256:'sha256:'+archive},{tree:commit},{productionEligible:true},{closureAuthorized:true}])
  assert.throws(()=>buildTemplate270OccupiedV2Registration({...input,...changed}));
});

test('registry readback rejects non-canonical bytes, swapped attempts and promotion to production authority',()=>{
 const input={commit,tree,repositoryId:177,runId:4231,runAttempt:2,bundleSha256:bundle,artifactId:10203,archiveSha256:archive};
 const record=buildTemplate270OccupiedV2Registration(input), wire=canonical(record);
 assert.deepEqual(assertTemplate270OccupiedV2Registration(wire,input),record);
 for(const b of [Buffer.concat([wire,Buffer.from(' ')]),Buffer.from('{"runId":4231,'+wire.toString('utf8').slice(1)),
  canonical({...record,closureAuthorized:true}),canonical({...record,archiveBytesVerified:true}),
  canonical({...record,kind:'template270-standalone-source-registration-v1',schemaVersion:1})])
  assert.throws(()=>assertTemplate270OccupiedV2Registration(b,input),/registration_unbound/u);
 assert.throws(()=>assertTemplate270OccupiedV2Registration(wire,{...input,runAttempt:1}),/registration_unbound/u);
 assert.throws(()=>assertTemplate270OccupiedV2Registration(wire,{...input,archiveSha256:'e'.repeat(64)}),/registration_unbound/u);
});

// Invoke the actual file producer with a tiny owned Git tree. GitHub context
// is deliberately synthetic here; the test does not claim an authentic run.
function fixture(t){
 const root=fs.mkdtempSync('/tmp/faolla-template270-v2-ci-fixture-');
 t.after(()=>{
  assert.ok(/^\/tmp\/faolla-template270-v2-ci-fixture-[A-Za-z0-9]{6}$/u.test(root)&&fs.realpathSync(root)===root);
  fs.rmSync(root,{recursive:true,force:true});
 });
 const workspace=root+'/repo',temp=root+'/runner',event=temp+'/event.json',output=temp+'/output';
 for(const d of [workspace,temp])fs.mkdirSync(d,{mode:0o700});
 const envBase={PATH:'/usr/bin:/bin',LC_ALL:'C',HOME:root,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',
  GIT_AUTHOR_NAME:'offline-fixture',GIT_AUTHOR_EMAIL:'offline@example.invalid',
  GIT_COMMITTER_NAME:'offline-fixture',GIT_COMMITTER_EMAIL:'offline@example.invalid'};
 const git=(...args)=>execFileSync('/usr/bin/git',['-c','core.hooksPath=/dev/null',...args],{env:envBase,cwd:workspace,encoding:'utf8'}).trim();
 git('init','-q');fs.mkdirSync(workspace+'/scripts',{mode:0o700});
 const expected=new Map();
 for(const f of new Set([...files,...TEMPLATE270_STANDALONE_FILES])){
  const b=Buffer.from(`// Source-only offline fixture for ${f}\n`);
  fs.writeFileSync(workspace+'/'+f,b,{flag:'wx',mode:0o600});expected.set(f,b);
 }
 git('add','--','scripts');git('commit','-qm','owned source-only test tree');
 const target=git('rev-parse','HEAD'),tree=git('rev-parse','HEAD^{tree}');
 const eventBody={ref:'refs/heads/main',after:target,created:false,deleted:false,forced:false,repository:{id:177,full_name:'fafona/space'}};
 fs.writeFileSync(event,JSON.stringify(eventBody),{flag:'wx',mode:0o600});fs.writeFileSync(output,'',{flag:'wx',mode:0o600});
 const env={...envBase,...trustedEnv(target),GITHUB_EVENT_PATH:event,GITHUB_OUTPUT:output,GITHUB_WORKSPACE:workspace,RUNNER_TEMP:temp,
  TEMPLATE270_V2_ARTIFACT_ID:'10203',TEMPLATE270_V2_ARCHIVE_SHA256:archive};
 const run=(args,patch={})=>spawnSync(process.execPath,[entry,...args],{env:{...env,...patch},cwd:workspace,
  encoding:'utf8',timeout:8500,maxBuffer:64000});
 function checked(result,worked){
  assert.ifError(result.error);assert.equal(result.signal,null);
  assert.equal(result.status,worked?0:1,result.stderr);
  if(worked)assert.equal(result.stderr,'');
 }
 function prepare(){
  checked(run(['prepare']),true);
  const lines=fs.readFileSync(output,'utf8').trim().split('\n');
  const values=Object.fromEntries(lines.map(line=>{const i=line.indexOf('=');assert.ok(i>0);return [line.slice(0,i),line.slice(i+1)];}));
  assert.equal(lines.length,6);
  assert.deepEqual(Object.keys(values).sort(),['artifact_name','directory','download_directory','registration_name','registration_path','source_path'].sort());
  assert.equal(path.dirname(values.directory),temp);
  assert.equal(values.source_path,values.directory+'/bundle.json');
  assert.equal(values.download_directory,values.directory+'/downloaded');
  assert.equal(values.registration_path,values.directory+'/registration.json');
  assert.deepEqual({artifactName:values.artifact_name,registrationName:values.registration_name},template270OccupiedV2ArtifactNames(4231,2));
  const bytes=fs.readFileSync(values.source_path),b=JSON.parse(bytes);
  assert.equal(b.sourceCommit,target);assert.equal(b.sourceTree,tree);
  assert.equal(b.sourceOnly,true);assert.deepEqual(TEMPLATE270_V2_REVIEW_FILES,files);
  assert.deepEqual(b.files.map(f=>f.path),files);
  for(const f of b.files){
   const bytes=expected.get(f.path); assert.equal(f.mode,'100644');assert.equal(f.base64,bytes.toString('base64'));
   assert.equal(f.sha256,sha(bytes));assert.equal(f.gitBlob,git('rev-parse',target+':'+f.path));
  }
  fs.mkdirSync(values.download_directory,{mode:0o700});
  return {values,bytes,readback:values.download_directory+'/bundle.json'};
 }
 return {run,checked,prepare,temp,event,eventBody,workspace,target,tree};
}

test('real CLI keeps draft/manual/forced or mismatched main contexts from writing a source component',
 {skip:process.platform!=='linux'},t=>{
 const f=fixture(t);
 for(const patch of [{GITHUB_EVENT_NAME:'pull_request'},{GITHUB_EVENT_NAME:'workflow_dispatch'},
  {GITHUB_REF_PROTECTED:'false'},{GITHUB_REF:'refs/heads/review/draft'},{GITHUB_SHA:commit,GITHUB_WORKFLOW_SHA:commit}])
  f.checked(f.run(['prepare'],patch),false);
 for(const delta of [{forced:true},{after:commit},{created:true},{pull_request:{draft:true},ref:'refs/pull/999/merge'}]){
  fs.writeFileSync(f.event,JSON.stringify({...f.eventBody,...delta}));
  f.checked(f.run(['prepare']),false);
 }
 assert.deepEqual(fs.readdirSync(f.temp).sort(),['event.json','output']);
 assert.equal(fs.readFileSync(f.temp+'/output','utf8'),'');
});

test('real CLI reopens exact six-file source, verifies sole readback, and creates a non-authorizing separate registry',
 {skip:process.platform!=='linux'},t=>{
 const f=fixture(t),{values,bytes,readback}=f.prepare();
 fs.writeFileSync(readback,bytes,{flag:'wx',mode:0o600});
 f.checked(f.run(['register',values.directory]),true);
 const registered=fs.readFileSync(values.registration_path),b=JSON.parse(registered);
 const expected=buildTemplate270OccupiedV2Registration({commit:f.target,tree:f.tree,repositoryId:177,runId:4231,runAttempt:2,
  bundleSha256:sha(bytes),artifactId:10203,archiveSha256:archive});
 assert.deepEqual(b,expected); assert.equal(fs.statSync(values.registration_path).mode&0o777,0o600);
 f.checked(f.run(['register',values.directory]),false);
 assert.ok(fs.readFileSync(values.registration_path).equals(registered),'repeated register cannot overwrite');
});

test('real register refuses V1 substitution, byte drift, stale attempt or absent ZIP metadata without registering',
 {skip:process.platform!=='linux'},t=>{
 const f=fixture(t),{values,bytes,readback}=f.prepare();
 const legacy=buildTemplate270StandaloneGitBundle(f.workspace,f.target);
 const register=(patch={})=>f.checked(f.run(['register',values.directory],patch),false);
 register(); // readback missing
 fs.writeFileSync(readback,legacy,{flag:'wx',mode:0o600});register();
 fs.writeFileSync(readback,Buffer.concat([bytes,Buffer.from(' ')]));register();
 fs.writeFileSync(readback,bytes);
 register({GITHUB_RUN_ATTEMPT:'3'});register({GITHUB_RUN_ID:'4232'});
 register({TEMPLATE270_V2_ARTIFACT_ID:''});register({TEMPLATE270_V2_ARCHIVE_SHA256:''});
 register({TEMPLATE270_V2_ARCHIVE_SHA256:sha(bytes)});
 fs.writeFileSync(values.download_directory+'/unexpected','disallowed\n',{flag:'wx',mode:0o600});register();
 assert.equal(fs.existsSync(values.registration_path),false);
 assert.ok(fs.readFileSync(values.source_path).equals(bytes));
});
