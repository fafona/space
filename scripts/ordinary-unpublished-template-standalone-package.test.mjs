import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {test} from 'node:test';
import {toolOnlySourcePath} from './release-toolchain-source.mjs';
import {buildTemplate270StandaloneGitBundle} from './ordinary-unpublished-template-standalone-package.mjs';
import {TEMPLATE270_STANDALONE_FILES,createTemplate270IsolatedStandaloneFixture,openTemplate270IsolatedStandaloneFixture} from './ordinary-unpublished-template-standalone-trust.mjs';
import {template270Hash,TEMPLATE270_TARGET} from './ordinary-unpublished-template-closure-policy.mjs';

const gitEnv={PATH:process.env.PATH,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:process.platform==='win32'?'NUL':'/dev/null',
 GIT_ALLOW_PROTOCOL:'',GIT_AUTHOR_NAME:'Isolated Fixture',GIT_AUTHOR_EMAIL:'local@example.invalid',GIT_COMMITTER_NAME:'Isolated Fixture',GIT_COMMITTER_EMAIL:'local@example.invalid'};

test('a standalone package is reproducible from the exact committed blobs, independent of the working directory',()=>{
 const cwd=mkdtempSync(join(tmpdir(),'faolla-template270-package-'));
 const git=(...args)=>execFileSync('git',['-c','core.hooksPath='+gitEnv.GIT_CONFIG_GLOBAL,'-c','core.autocrlf=false',...args],{cwd,env:gitEnv,stdio:['ignore','pipe','pipe']}).toString().trim();
 try{
  git('init','-q','--object-format=sha1');
  for(const name of TEMPLATE270_STANDALONE_FILES){
   const file=join(cwd,name);mkdirSync(dirname(file),{recursive:true});writeFileSync(file,`// Committed ${name}\n`);
  }
  writeFileSync(join(cwd,'scripts','unused.mjs'),'// Not in package\n');
  git('add','.');git('commit','-qm','isolated source package test');
  const commit=git('rev-parse','HEAD'),expectedTree=git('rev-parse','HEAD^{tree}');
  const build=()=>buildTemplate270StandaloneGitBundle(cwd,commit,{isolated:true});
  const initial=build();
  writeFileSync(join(cwd,TEMPLATE270_STANDALONE_FILES[0]),'// Not committed\n');
  assert.deepEqual(build(),initial);
  const manifest=JSON.parse(initial);
  assert.equal(manifest.reviewedCommit,commit);assert.equal(manifest.reviewedTree,expectedTree);
  assert.deepEqual(manifest.files.map(row=>row.path),TEMPLATE270_STANDALONE_FILES);
  for(const row of manifest.files){
   assert.equal(row.gitBlob,git('rev-parse',commit+':'+row.path));
   assert.equal(Buffer.from(row.base64,'base64').toString(),`// Committed ${row.path}\n`);
  }
  const input=createTemplate270IsolatedStandaloneFixture({bundleBytes:initial});
  const payload=openTemplate270IsolatedStandaloneFixture(input,{expectedPinSha256:template270Hash(input.pinBytes)});
  assert.equal(payload.proof.reviewedCommit,commit);assert.equal(payload.proof.artifactSha256,template270Hash(initial));
  assert.throws(()=>buildTemplate270StandaloneGitBundle(cwd,'HEAD'),/standalone_package_revision_invalid/);
  assert.throws(()=>buildTemplate270StandaloneGitBundle(cwd,TEMPLATE270_TARGET),/standalone_package_revision_invalid/);
  assert.throws(()=>buildTemplate270StandaloneGitBundle(cwd,expectedTree),/standalone_package_revision_invalid/);
  git('update-index','--chmod=+x',TEMPLATE270_STANDALONE_FILES[0]);git('commit','-qm','invalid executable mode');
  assert.throws(()=>buildTemplate270StandaloneGitBundle(cwd,git('rev-parse','HEAD')),/standalone_package_inventory_invalid/);
 }finally{rmSync(cwd,{recursive:true,force:true});}
});

test('exact standalone files are tool-only; similar names and unapproved source stay in the application closure',()=>{
 for(const name of ['close-isolated','launcher','package','trust'])assert.equal(toolOnlySourcePath(`scripts/ordinary-unpublished-template-standalone-${name}.mjs`),true);
 for(const name of ['scripts/ordinary-unpublished-template-standalone-deploy.mjs','src/ordinary-unpublished-template-standalone-trust.mjs'])assert.equal(toolOnlySourcePath(name),false);
});
