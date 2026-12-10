import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import * as fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {exportRehearsalEvidence} from './release-toolchain-rehearsal-evidence-export.mjs';

const repo='fafona/space',runId=812,attempt=2,revision='a'.repeat(40),prefix=`repos/${repo}/actions/runs/${runId}`;
const archive=Buffer.concat([Buffer.from([0x50,0x4b,3,4]),Buffer.from('synthetic archive bytes')]);
const digest=createHash('sha256').update(archive).digest('hex');
const upload='Upload the synthetic artifact with the real release naming rule';

function fixture(t){
 const parent=fs.realpathSync(os.tmpdir());
 const root=fs.mkdtempSync(path.join(parent,'faolla-evidence-export-test-'));
 t.after(()=>{
  const resolved=fs.realpathSync(root);
  assert.equal(path.dirname(resolved),parent);
  assert.match(path.basename(resolved),/^faolla-evidence-export-test-[A-Za-z0-9]+$/u);
  fs.rmSync(resolved,{recursive:true});
 });
 const run={id:runId,path:'.github/workflows/release-evidence-rerun-isolated.yml',event:'pull_request',run_attempt:attempt,
  repository:{full_name:repo},head_repository:{full_name:repo},head_sha:revision,status:'completed',conclusion:'success'};
 const step={name:upload,status:'completed',conclusion:'success',started_at:'2026-12-10T09:00:00Z',completed_at:'2026-12-10T09:00:02Z'};
 const job={id:21,name:'Synthetic Artifact Preservation',run_id:runId,run_attempt:attempt,head_sha:revision,status:'completed',steps:[step]};
 const artifact={id:31,name:`release-toolchain-ingress-evidence-r${runId}-a${attempt}`,expired:false,size_in_bytes:archive.length,
  digest:'sha256:'+digest,created_at:'2026-12-10T09:00:01Z',workflow_run:{id:runId,head_sha:revision}};
 const listing={total_count:1,artifacts:[artifact]};
 const input={runId,attempt,revision,root};
 const get=uri=>{
  if(uri===prefix)return run;
  if(uri===`${prefix}/attempts/${attempt}/jobs?per_page=100`)return {total_count:1,jobs:[job]};
  if(uri===`${prefix}/artifacts?per_page=100`)return listing;
  assert.fail('Unexpected endpoint');
 };
 const getZip=uri=>{assert.equal(uri,`repos/${repo}/actions/artifacts/${artifact.id}/zip`);return Buffer.from(archive);};
 return {input,root,run,job,step,artifact,listing,get,getZip};
}

test('exports and independently reads back the archive bytes without authorizing release or overwriting',t=>{
 const f=fixture(t),report=exportRehearsalEvidence(f.input,f);
 assert.deepEqual(fs.readFileSync(path.join(report.directory,'original.zip')),archive);
 const {directory,...details}=report;
 assert.deepEqual(JSON.parse(fs.readFileSync(path.join(directory,'verified.json'),'utf8')),details);
 assert.equal(report.archiveSha256,digest);
 assert.equal(report.currentAttemptVerifiedAfterArchiveReadback,true);
 assert.deepEqual(fs.readdirSync(directory).sort(),['original.zip','verified.json']);
 assert.equal(report.innerArchiveContentsVerified,false);
 assert.equal(report.productionEligibilityVerified,false);
 assert.equal(report.publicationAuthority,false);
 assert.throws(()=>exportRehearsalEvidence(f.input,{...f,getZip:()=>assert.fail('downloaded over an existing entry')}),/target_exists/u);
});

test('missing, old, partial, mistimed or foreign evidence does not reach the download',async t=>{
 const cases=[f=>f.run.run_attempt++,f=>f.run.path='.github/workflows/deploy.yml',f=>f.run.head_repository.full_name='other/space',
  f=>f.job.run_attempt--,f=>f.job.head_sha='b'.repeat(40),f=>f.step.conclusion='skipped',f=>f.artifact.name='release-toolchain-ingress-evidence',
  f=>f.artifact.expired=true,f=>f.artifact.created_at='2026-12-10T08:59:59Z',f=>f.artifact.workflow_run.id++,
  f=>f.listing.total_count++,f=>f.listing.artifacts.push({...f.artifact,id:32})];
 for(const [index,mutate] of cases.entries())await t.test(`refusal ${index+1}`,child=>{
  const f=fixture(child);mutate(f);
  assert.throws(()=>exportRehearsalEvidence(f.input,{...f,getZip:()=>assert.fail('downloaded unconfirmed ZIP')}),/rehearsal_evidence_export_/u);
  assert.deepEqual(fs.readdirSync(f.root),[]);
 });
});

test('the exact attempt jobs API can omit attempt and head fields without weakening the run binding',t=>{
 const f=fixture(t);
 delete f.job.run_attempt;
 delete f.job.head_sha;
 assert.equal(exportRehearsalEvidence(f.input,f).attempt,attempt);
});

test('a concurrent rerun while the ZIP is persisted keeps the ZIP but publishes no completion marker',t=>{
 const f=fixture(t);
 const directory=path.join(f.root,`faolla-release-r${runId}-a${attempt}-artifact-${f.artifact.id}`);
 const get=uri=>{
  if(uri===prefix&&fs.existsSync(path.join(directory,'original.zip')))f.run.run_attempt++;
  return f.get(uri);
 };
 assert.throws(()=>exportRehearsalEvidence(f.input,{...f,get}),/_run$/u);
 assert.deepEqual(fs.readdirSync(directory),['original.zip']);
 assert.deepEqual(fs.readFileSync(path.join(directory,'original.zip')),archive);
});

test('a completion marker that appears during export is never overwritten',t=>{
 const f=fixture(t);
 const directory=path.join(f.root,`faolla-release-r${runId}-a${attempt}-artifact-${f.artifact.id}`);
 const marker=path.join(directory,'verified.json');
 const get=uri=>{
  if(uri===prefix&&fs.existsSync(path.join(directory,'original.zip')))fs.writeFileSync(marker,'existing\n',{flag:'wx'});
  return f.get(uri);
 };
 assert.throws(()=>exportRehearsalEvidence(f.input,{...f,get}),{code:'EEXIST'});
 assert.equal(fs.readFileSync(marker,'utf8'),'existing\n');
 assert.equal(JSON.parse(fs.readFileSync(path.join(directory,'verified.pending'),'utf8')).archiveSha256,digest);
});

test('bytes that do not match the digest and a changed run or digest after download cannot produce a local verified marker',t=>{
 const f=fixture(t);
 assert.throws(()=>exportRehearsalEvidence(f.input,{...f,getZip:()=>Buffer.from(archive).fill(0,6,7)}),/archive_integrity/u);
 assert.throws(()=>exportRehearsalEvidence(f.input,{...f,getZip:uri=>{
  const bytes=f.getZip(uri);f.artifact.digest='sha256:'+'1'.repeat(64);return bytes;
 }}),/source_changed/u);
 f.artifact.digest='sha256:'+digest;
 assert.throws(()=>exportRehearsalEvidence(f.input,{...f,getZip:uri=>{const bytes=f.getZip(uri);f.run.run_attempt++;return bytes;}}),/_run$/u);
 assert.deepEqual(fs.readdirSync(f.root),[]);
});
