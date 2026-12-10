import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {runInNewContext} from 'node:vm';
import {createApplicationReleaseManifest as original,applicationReleaseRole,applicationReleaseHash} from './application-release-policy.mjs';
import {createApplicationReleaseManifest,assertApplicationReleaseManifest,assertRecordedSchemaDatabase,
 RECORDED_APPLICATION_ARTIFACTS as records} from './application-release-compatibility.mjs';
import {APPLICATION_README_FILE as descriptor,readmeSchemaManifest} from './application-release-readme.mjs';
import {APPLICATION_VERIFICATION_FILE,verificationSchemaManifest} from './application-release-verification.mjs';
import {TEMPLATE_SCHEMA,templateGitBlob} from './application-release-template-contract.mjs';
import {GUEST_SCHEMA,guestSqlBytes,guestBlob} from './application-release-guest-chat-contract.mjs';
import {guestBaseManifest} from './application-release-guest-chat-manifest.mjs';
import {planApplicationReleaseManifest} from './application-release-manifest.mjs';
import {sourceApplicationIdentity,assertUnchangedApplicationSource,toolOnlySourcePath,sourceGit} from './release-toolchain-source.mjs';
const oid='a'.repeat(40),next='b'.repeat(40),base='c'.repeat(40),file=descriptor.file;
const row=(file,value=oid)=>({file,mode:'100644',oid:value});
const read=file=>fs.readFileSync(new URL(file,import.meta.url),'utf8');
function fixture(version=1){
 const input={baseline:base,purpose:'Publish reviewed application changes with exact root README documentation',
  focusedTests:['src/example.test.ts'],baselineRows:[row('src/example.ts'),row('src/example.test.ts'),row(file)],
  targetRows:[row('src/example.ts',next),row('src/example.test.ts',next),row(file,next)]};
 if(version>=2){
  input.baselineRows.push(...records.filter(r=>r.before).map(r=>({file:r.file,mode:r.before[0],oid:r.before[1]})));
  input.targetRows.push(...records.map(r=>({file:r.file,mode:r.after[0],oid:r.after[1]})));
 }
 if(version>=3)input.targetRows.push(row(TEMPLATE_SCHEMA.file,templateGitBlob(read('./supabase-migrations/202611100214_website_template_library.sql'))));
 if(version>=4){input.baselineRows.push(row(APPLICATION_VERIFICATION_FILE.file));input.targetRows.push(row(APPLICATION_VERIFICATION_FILE.file,next));}
 if(version>=5)input.targetRows.push(row(GUEST_SCHEMA.file,guestBlob(guestSqlBytes())),row('scripts/guest-chat-db-acceptance.mjs'),row('scripts/guest-chat-db-acceptance.sql'));
 return input;
}
const withoutReadme=input=>({...input,baselineRows:input.baselineRows.filter(r=>r.file!==file),targetRows:input.targetRows.filter(r=>r.file!==file)});

test('only existing root README content is classified and every mode/blob remains bound to the reviewed manifest',()=>{
 const input=fixture(),value=createApplicationReleaseManifest(input),proof=assertApplicationReleaseManifest(value,input);
 assert.equal(value.schemaVersion,6);assert.equal(value.readmeBaseSchemaVersion,1);assert.deepEqual(value.readmeFile,descriptor);
 assert.deepEqual(value.changes.find(r=>r.file===file),{file,role:'documentation',before:['100644',oid],after:['100644',next]});
 assert.equal(proof.readmeFileVerified,true);assert.equal(proof.changedPaths,3);assert.equal(proof.manifestSha256,applicationReleaseHash(value));
 assert.deepEqual(proof.applicationPaths,['src/example.ts']);assert.equal(value.database,'unchanged');
 assert.throws(()=>applicationReleaseRole(file),/unclassified_path/);assert.throws(()=>original(input),/unclassified_path/);
 assert.deepEqual(assertApplicationReleaseManifest(value,{baseline:base,baselineRows:input.baselineRows,targetRows:input.targetRows}),proof);
 for(const neighbor of ['readme.md','README.MD','README.mdx','README.md.bak','README.md/child','README','other/README.md']){
  assert.throws(()=>createApplicationReleaseManifest({...input,targetRows:[...input.targetRows,row(neighbor)]}),/unclassified_path/);
 }
 for(const name of ['docs/README.md','src/README.md','public/README.md']){
  const changed=createApplicationReleaseManifest({...input,targetRows:[...input.targetRows,row(name)]});
  assert.equal(changed.changes.find(r=>r.file===name).role,applicationReleaseRole(name));
 }
});

test('README additions, deletions, renames, executable or symlink modes and invalid inventories remain denied',()=>{
 for(const mutate of [
  x=>x.baselineRows=x.baselineRows.filter(r=>r.file!==file),x=>x.targetRows=x.targetRows.filter(r=>r.file!==file),
  x=>x.targetRows.find(r=>r.file===file).file='readme.md',
  x=>x.targetRows.find(r=>r.file===file).mode='100755',x=>x.baselineRows.find(r=>r.file===file).mode='100755',
  x=>x.targetRows.find(r=>r.file===file).mode='120000',x=>x.targetRows.find(r=>r.file===file).mode='160000',
  x=>x.targetRows.find(r=>r.file===file).oid='invalid',x=>x.baselineRows.push(row(file)),x=>x.targetRows.push(row(file,next)),
 ]){const input=fixture();mutate(input);assert.throws(()=>createApplicationReleaseManifest(input));}
 const unchanged=fixture();unchanged.targetRows.find(r=>r.file===file).oid=oid;
 assert.deepEqual(createApplicationReleaseManifest(unchanged),original(unchanged));
 assert.throws(()=>assertApplicationReleaseManifest(createApplicationReleaseManifest(fixture()),unchanged),/unchanged_source/);
});

test('documentation never substitutes for application/tests or relaxes existing capabilities and path guards',()=>{
 const input=fixture(),manifest=createApplicationReleaseManifest(input);
 for(const mutate of [
  v=>v.changes.shift(),v=>v.changes.find(r=>r.file===file).after[1]='d'.repeat(40),
  v=>v.changes.find(r=>r.file===file).before[0]='100755',v=>v.changes.find(r=>r.file===file).role='verification',
  v=>v.changes.push({...v.changes[0]}),v=>v.extra=true,v=>v.mail='on',v=>v.database='changed',
  v=>v.dependencies='changed',v=>v.environment='new',v=>v.backgroundTasks='restart',v=>v.purpose='',
  v=>v.readmeFile.file='docs/README.md',v=>v.readmeFile.execute=true,v=>v.readmeBaseSchemaVersion=2,
  v=>v.readmeBaseSchemaVersion=6,v=>v.schemaVersion=1,v=>delete v.readmeFile,v=>delete v.readmeBaseSchemaVersion,
  v=>v.focusedTests=[file],v=>v.focusedTests=[],v=>v.focusedTests=['src/missing.test.ts'],
 ]){const bad=structuredClone(manifest);mutate(bad);assert.throws(()=>assertApplicationReleaseManifest(bad,input));}
 for(const name of ['scripts/supabase-migrations/other.sql','package-lock.json','.env.local','src/../secret.ts',
  'src/lib/merchantBookingDangerous.server.ts','scripts/arbitrary-runtime.mjs']){
  assert.throws(()=>createApplicationReleaseManifest({...input,targetRows:[...input.targetRows,row(name)]}));
 }
 for(const side of ['baselineRows','targetRows']){
  const bad=fixture();bad[side].find(r=>r.file===file).oid='d'.repeat(40);
  assert.throws(()=>assertApplicationReleaseManifest(manifest,bad),/scope_changed/);
 }
 for(const name of ['src/example.ts','src/example.test.ts']){
  const bad=fixture();bad.targetRows.find(r=>r.file===name).oid=oid;
  assert.throws(()=>createApplicationReleaseManifest(bad),/empty_application_or_verification/);
 }
});

for(const version of [1,2,3,4,5])test(`README v6 preserves exact v${version} manifest and every nested prior guard`,()=>{
 const input=fixture(version),manifest=createApplicationReleaseManifest(input),proof=assertApplicationReleaseManifest(manifest,input);
 assert.equal(manifest.readmeBaseSchemaVersion,version);
 assert.deepEqual(readmeSchemaManifest(manifest),createApplicationReleaseManifest(withoutReadme(input)));
 const unchanged=structuredClone(input);unchanged.targetRows.find(r=>r.file===file).oid=oid;
 assert.deepEqual(createApplicationReleaseManifest(unchanged),createApplicationReleaseManifest(withoutReadme(input)));
 assert.equal(proof.readmeFileVerified,true);
 for(const [condition,key] of [[version>=2,'recordedSchema'],[version>=3,'templateSchema'],[version>=5,'guestSchema']]){
  if(!condition)continue;
  assert.equal(proof[key+'Verified'],true);assert.equal(manifest[key].databaseExecution,'forbidden');
  const bad=structuredClone(manifest);bad[key].databaseExecution='allow';
  assert.throws(()=>assertApplicationReleaseManifest(bad,input));
 }
 if(version>=4){
  assert.equal(proof.verificationFileVerified,true);
  const bad=structuredClone(manifest);bad.verificationFile.file='scripts/arbitrary.mjs';
  assert.throws(()=>assertApplicationReleaseManifest(bad,input));
 }
 if(version>=2){
  const bad=structuredClone(input);bad.targetRows.find(r=>r.file===records[0].file).oid=next;
  assert.throws(()=>createApplicationReleaseManifest(bad),/artifact_changed/);
 }
 if(version>=3){
  const bad=structuredClone(input);bad.targetRows.find(r=>r.file===TEMPLATE_SCHEMA.file).oid=next;
  assert.throws(()=>createApplicationReleaseManifest(bad),/source_blob/);
 }
 if(version>=5){
  const bad=structuredClone(input);bad.targetRows.find(r=>r.file===GUEST_SCHEMA.file).oid=next;
  assert.throws(()=>createApplicationReleaseManifest(bad),/source_blob/);
  const nested=verificationSchemaManifest(guestBaseManifest(readmeSchemaManifest(manifest)));
  assert.equal(nested.schemaVersion,3);assert.equal(nested.baseSchemaVersion,2);
 }
});

test('database dispatch unwraps README and invokes old descriptors for recorded, template, verifier and guest manifests',()=>{
 const one=createApplicationReleaseManifest(fixture());assert.equal(assertRecordedSchemaDatabase(one),null);
 assert.equal(assertRecordedSchemaDatabase(readmeSchemaManifest(one)),null);
 for(const [version,key,error] of [[2,'recordedSchema',/application_recorded_schema_descriptor/],
  [3,'templateSchema',/application_template_descriptor/],[4,'templateSchema',/application_template_descriptor/],
  [5,'guestSchema',/application_guest_chat_descriptor/]]){
  const value=createApplicationReleaseManifest(fixture(version));
  // Invalid descriptor must be rejected before any filesystem/DB access. A skipped
  // outer version would return null and make this regression fail.
  value[key].kind='unreviewed';
  assert.throws(()=>assertRecordedSchemaDatabase(value),error);
  assert.throws(()=>assertRecordedSchemaDatabase(readmeSchemaManifest(value)),error);
 }
 for(const mutate of [v=>v.readmeBaseSchemaVersion=6,v=>v.schemaVersion=5,v=>delete v.changes,v=>v.readmeFile.role='application']){
  const bad=structuredClone(one);mutate(bad);assert.throws(()=>readmeSchemaManifest(bad));
 }
 const source=read('./online-traffic-release.mjs'),start=source.indexOf('const closure=applicationReleaseClosure(s.target,s.baseline);');
 const end=source.indexOf('if(closure.manifestSha256',start);assert.ok(start>0&&end>start);
 const snippet=source.slice(start,end);
 for(const version of [1,2,3,4,5,6]){
  const manifest={schemaVersion:version},calls=[];
  const context={s:{target:'reviewed',baseline:'prior'},applicationReleaseClosure:(target,baseline)=>{
   assert.deepEqual([target,baseline],['reviewed','prior']);return{manifest};
  },assertRecordedSchemaDatabase:value=>{calls.push(value);throw Error('readonly_gate_refused');}};
  assert.throws(()=>runInNewContext(snippet,context),/readonly_gate_refused/);
  assert.deepEqual(calls,[manifest]);
 }
});

test('README remains part of historical application identity; documentation admission cannot alter worker fingerprints',()=>{
 const rows=['README.md','src/example.ts','package.json','package-lock.json','docs/a.md'].map(name=>row(name));
 const before=sourceApplicationIdentity(base,rows);
 assert.equal(toolOnlySourcePath(file),false);
 assert.equal(before.source.value,'c7282400eaaaf64bff5d4d10f34f8222cdc50b24386d3f1b84e7bbf9cc3b4fa2');
 assert.equal(before.dependencies.value,'94e48a93a70e47001342fade0a5fd4eb935b21c28bf6e92ac6661d9e3734e1dd');
 assert.equal(before.migrations.value,'4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945');
 const after=rows.map(r=>r.file===file?{...r,oid:next}:r);
 assert.notEqual(sourceApplicationIdentity(base,after).source.value,before.source.value);
 assert.throws(()=>assertUnchangedApplicationSource(base,rows,after),/source_changed/);
 const onlyTools=[...rows,row('scripts/application-release-readme.mjs'),row('scripts/application-release-readme.test.mjs')];
 assert.deepEqual(sourceApplicationIdentity(base,onlyTools),before);
 assert.equal(assertUnchangedApplicationSource(base,rows,onlyTools).source.value,before.source.value);
 const source=read('./application-release-readme.mjs');
 assert.deepEqual([...source.matchAll(/from '([^']+)'/g)].map(r=>r[1]),['node:util','./application-release-policy.mjs']);
 assert.doesNotMatch(source,/\b(?:exec|spawn|fetch|writeFile|process\.env|process\.kill)\s*\(/);
});

test('real Git manifest planner binds exact README blobs and cannot accept a later different committed document',()=>{
 const parent=fs.realpathSync(os.tmpdir()),directory=fs.mkdtempSync(path.join(parent,'faolla-readme-manifest-'));
 const git=args=>sourceGit(directory,args).toString().trim();let passed=false;
 try{
  git(['init','--initial-branch=main']);fs.mkdirSync(path.join(directory,'src'));
  fs.writeFileSync(path.join(directory,'package.json'),JSON.stringify({name:'readme-manifest-fixture',scripts:{test:'node --test'}}));
  for(const name of ['README.md','src/example.ts','src/example.test.ts'])fs.writeFileSync(path.join(directory,name),'before\n');
  const commit=message=>{git(['add','--all']);git(['-c','user.name=Manifest Fixture','-c','user.email=fixture@example.invalid','commit','-m',message]);return git(['rev-parse','HEAD']);};
  const baseline=commit('baseline');
  for(const name of ['README.md','src/example.ts','src/example.test.ts'])fs.writeFileSync(path.join(directory,name),'after\n');
  const target=commit('reviewed content');
  const value=planApplicationReleaseManifest({directory,baseline,target,purpose:'Bind real Git documentation content',focusedTests:['src/example.test.ts']});
  assert.equal(value.schemaVersion,6);assert.equal(value.readmeBaseSchemaVersion,1);
  assert.deepEqual(value.changes.find(r=>r.file===file),{file,role:'documentation',
   before:['100644',git(['rev-parse',baseline+':README.md'])],after:['100644',git(['rev-parse',target+':README.md'])]});
  fs.mkdirSync(path.join(directory,'release'));
  fs.writeFileSync(path.join(directory,'release/application-release.json'),JSON.stringify(value));
  const manifestCommit=commit('save reviewed manifest');
  assert.deepEqual(planApplicationReleaseManifest({directory,baseline,target:manifestCommit,purpose:value.purpose,focusedTests:value.focusedTests}),value);
  fs.writeFileSync(path.join(directory,'README.md'),'later unreviewed content\n');
  const later=commit('later document');
  const revised=planApplicationReleaseManifest({directory,baseline,target:later,purpose:value.purpose,focusedTests:value.focusedTests});
  assert.notEqual(applicationReleaseHash(revised),applicationReleaseHash(value));
  assert.notEqual(revised.changes.find(r=>r.file===file).after[1],value.changes.find(r=>r.file===file).after[1]);
  passed=true;
 }finally{
  if(passed){
   assert.equal(fs.realpathSync(directory),path.resolve(directory));assert.equal(path.dirname(directory),parent);
   assert.match(path.basename(directory),/^faolla-readme-manifest-/);fs.rmSync(directory,{recursive:true});
  }
 }
});
