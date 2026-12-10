import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {exportRehearsalEvidence} from './release-toolchain-rehearsal-evidence-export.mjs';

const repo='fafona/space',runId=812,attempt=2,revision='a'.repeat(40),prefix=`repos/${repo}/actions/runs/${runId}`;
const archive=Buffer.concat([Buffer.from([0x50,0x4b,3,4]),Buffer.from('synthetic archive bytes')]);
const digest=createHash('sha256').update(archive).digest('hex');
const upload='Upload the synthetic artifact with the real release naming rule';
const durableFilesystem={skip:process.platform==='win32'?'requires filesystem directory fsync':false};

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

test('exports and independently reads back the archive bytes without authorizing release or overwriting',durableFilesystem,t=>{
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

test('missing, old, partial, mistimed or foreign evidence does not reach the download',durableFilesystem,async t=>{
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

test('the exact attempt jobs API can omit attempt and head fields without weakening the run binding',durableFilesystem,t=>{
 const f=fixture(t);
 delete f.job.run_attempt;
 delete f.job.head_sha;
 assert.equal(exportRehearsalEvidence(f.input,f).attempt,attempt);
});

test('a concurrent rerun while the ZIP is persisted keeps the ZIP but publishes no completion marker',durableFilesystem,t=>{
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

test('a completion marker that appears during export is never overwritten',durableFilesystem,t=>{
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

test('bytes that do not match the digest and a changed run or digest after download cannot produce a local verified marker',durableFilesystem,t=>{
 const f=fixture(t);
 assert.throws(()=>exportRehearsalEvidence(f.input,{...f,getZip:()=>Buffer.from(archive).fill(0,6,7)}),/archive_integrity/u);
 assert.throws(()=>exportRehearsalEvidence(f.input,{...f,getZip:uri=>{
  const bytes=f.getZip(uri);f.artifact.digest='sha256:'+'1'.repeat(64);return bytes;
 }}),/source_changed/u);
 f.artifact.digest='sha256:'+digest;
 assert.throws(()=>exportRehearsalEvidence(f.input,{...f,getZip:uri=>{const bytes=f.getZip(uri);f.run.run_attempt++;return bytes;}}),/_run$/u);
 assert.deepEqual(fs.readdirSync(f.root),[]);
});

test('a filesystem without directory fsync refuses before GitHub reads, downloads or destination writes',t=>{
 const f=fixture(t),original=fs.fsyncSync;
 t.mock.method(fs,'fsyncSync',fd=>{
  if(fs.fstatSync(fd).isDirectory())throw Object.assign(Error('unsupported directory sync'),{code:'EINVAL'});
  return original(fd);
 });
 assert.throws(()=>exportRehearsalEvidence(f.input,{
  get:()=>assert.fail('read GitHub without durable destination support'),
  getZip:()=>assert.fail('downloaded without durable destination support'),
 }),/rehearsal_evidence_export_directory_sync/u);
 assert.deepEqual(fs.readdirSync(f.root),[]);
});

test('archive and marker data and each directory mutation are synced in publication order',durableFilesystem,t=>{
 const f=fixture(t),events=[],sync=fs.fsyncSync,link=fs.linkSync,unlink=fs.unlinkSync,mkdir=fs.mkdirSync;
 const label=fd=>{
  const stat=fs.fstatSync(fd);
  if(stat.isDirectory())return stat.ino===fs.statSync(f.root).ino?'root':'directory';
  const zip=path.join(f.root,fs.readdirSync(f.root)[0],'original.zip');
  return stat.ino===fs.statSync(zip).ino?'archive':'marker';
 };
 t.mock.method(fs,'fsyncSync',fd=>{events.push('sync-'+label(fd));return sync(fd);});
 t.mock.method(fs,'mkdirSync',(...args)=>{events.push('mkdir');return mkdir(...args);});
 t.mock.method(fs,'linkSync',(...args)=>{events.push('link');return link(...args);});
 t.mock.method(fs,'unlinkSync',(...args)=>{events.push('unlink');return unlink(...args);});
 exportRehearsalEvidence(f.input,f);
 assert.deepEqual(events,['sync-root','sync-directory','mkdir','sync-root','sync-archive','sync-directory',
  'sync-marker','sync-directory','link','sync-directory','unlink','sync-directory']);
});

test('every file or directory sync error refuses success and retains original or partial evidence',durableFilesystem,async t=>{
 for(let failAt=1;failAt<=9;failAt++)await t.test(`sync failure ${failAt}`,child=>{
  const f=fixture(child),sync=fs.fsyncSync;let syncs=0;
  child.mock.method(fs,'fsyncSync',fd=>{
   if(++syncs===failAt)throw Object.assign(Error('injected sync failure'),{code:'EIO'});
   return sync(fd);
  });
  assert.throws(()=>exportRehearsalEvidence(f.input,f));
  assert.equal(syncs,failAt,'must stop after the failed persistence boundary');
  const entries=fs.readdirSync(f.root);
  if(failAt<=2)assert.deepEqual(entries,[]);
  else{
   assert.equal(entries.length,1);
   const directory=path.join(f.root,entries[0]),zip=path.join(directory,'original.zip');
   if(failAt>=4)assert.deepEqual(fs.readFileSync(zip),archive);
   if(failAt<=7)assert.equal(fs.existsSync(path.join(directory,'verified.json')),false);
   // After link/unlink a failed directory sync is an unknown publication,
   // not success. Preserve all names and require the caller to stop.
   if(failAt===8)assert.deepEqual(fs.readdirSync(directory).sort(),['original.zip','verified.json','verified.pending']);
   if(failAt===9)assert.deepEqual(fs.readdirSync(directory).sort(),['original.zip','verified.json']);
  }
 });
});

test('the real CLI downloads a ZIP over HTTP, persists it and independently reads its exact bytes',{...durableFilesystem,timeout:20000},async t=>{
 const f=fixture(t),bytes=Buffer.from('UEsDBBQAAAAAANSeil2QY3ieKAAAACgAAAANAAAAc3ludGhldGljLnR4dEZhb2xsYSBzeW50aGV0aWMgSFRUUCBleHBvcnQgYWNjZXB0YW5jZQpQSwECFAAUAAAAAADUnopdkGN4nigAAAAoAAAADQAAAAAAAAAAAAAAgAEAAAAAc3ludGhldGljLnR4dFBLBQYAAAAAAQABADsAAABTAAAAAAA=','base64');
 f.artifact.digest='sha256:'+createHash('sha256').update(bytes).digest('hex');f.artifact.size_in_bytes=bytes.length;
 const requests=[],server=createServer((request,response)=>{
  const route=decodeURIComponent(request.url.slice(1));requests.push(route);
  if(request.method!=='GET'){response.writeHead(405);response.end();return;}
  if(route===`repos/${repo}/actions/artifacts/${f.artifact.id}/zip`){response.writeHead(200,{'Content-Type':'application/zip'});response.end(bytes);return;}
  try{response.writeHead(200,{'Content-Type':'application/json'});response.end(JSON.stringify(f.get(route)));}
  catch{response.writeHead(404);response.end();}
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 const transport=fixture(t),bin=path.join(transport.root,'gh');
 // Only the test supplies this GitHub CLI stand-in. The production exporter
 // still calls the normal gh executable; no alternate endpoint is accepted.
 fs.writeFileSync(bin,`#!/usr/bin/env node
const http=require('node:http');
const args=process.argv.slice(2);
if(args.length!==4||args[0]!=='api'||args[1]!=='--hostname'||args[2]!=='github.com')process.exit(2);
const request=http.get('http://127.0.0.1:${server.address().port}/'+args[3],response=>{
 if(response.statusCode!==200){response.resume();process.exitCode=3;return;}
 response.pipe(process.stdout);
});request.setTimeout(3000,()=>request.destroy(Error('timeout')));request.on('error',()=>{process.exitCode=4;});
`,{mode:0o700,flag:'wx'});
 const cli=fileURLToPath(new URL('./release-toolchain-rehearsal-evidence-export.mjs',import.meta.url));
 const child=spawn(process.execPath,[cli,String(runId),String(attempt),revision,f.root],{
  env:{...process.env,PATH:transport.root+path.delimiter+process.env.PATH},stdio:['ignore','pipe','pipe'],windowsHide:true,
 });
 let stdout='',stderr='';child.stdout.setEncoding('utf8');child.stderr.setEncoding('utf8');
 child.stdout.on('data',data=>{stdout+=data;});child.stderr.on('data',data=>{stderr+=data;});
 const [code,signal]=await once(child,'close');assert.equal(code,0,stderr);assert.equal(signal,null);
 const {directory,...saved}=JSON.parse(stdout);
 assert.deepEqual(fs.readFileSync(path.join(directory,'original.zip')),bytes);
 assert.deepEqual(JSON.parse(fs.readFileSync(path.join(directory,'verified.json'),'utf8')),saved);
 assert.equal(saved.archiveSha256,f.artifact.digest.slice(7));assert.equal(saved.publicationAuthority,false);
 assert.equal(requests.filter(route=>route===prefix).length,3);
 assert.equal(requests.filter(route=>route.endsWith('/zip')).length,1);
 assert.equal(requests.length,10,'three exact-attempt inspections and one original ZIP download');
});
