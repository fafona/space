import assert from 'node:assert/strict';
import test from 'node:test';
import * as fs from 'node:fs';
import mutableFs from 'node:fs';
import {syncBuiltinESMExports} from 'node:module';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {downloadExactSourceArtifact as download,captureArtifactReadbackFiles,artifactBlobLocation,artifactDownloadFailure} from './release-toolchain-artifact-download.mjs';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
function zip(bytes){
 const name=Buffer.from('bundle.json'),head=Buffer.alloc(30),central=Buffer.alloc(46),end=Buffer.alloc(22);
 let crc=0xffffffff;for(const byte of bytes){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}crc=(crc^0xffffffff)>>>0;
 head.writeUInt32LE(0x04034b50,0);head.writeUInt16LE(20,4);head.writeUInt32LE(crc,14);head.writeUInt32LE(bytes.length,18);head.writeUInt32LE(bytes.length,22);head.writeUInt16LE(name.length,26);
 central.writeUInt32LE(0x02014b50,0);central.writeUInt16LE(20,4);central.writeUInt16LE(20,6);central.writeUInt32LE(crc,16);central.writeUInt32LE(bytes.length,20);central.writeUInt32LE(bytes.length,24);central.writeUInt16LE(name.length,28);
 end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(1,8);end.writeUInt16LE(1,10);end.writeUInt32LE(central.length+name.length,12);end.writeUInt32LE(head.length+name.length+bytes.length,16);
 return Buffer.concat([head,name,bytes,central,name,end]);
}
function fixture(){
 const bundle=Buffer.from('{"synthetic":"not production source"}\n'),archive=zip(bundle);
 const input={runId:'123',attempt:'2',artifactId:'456',repositoryId:'177',head:'b'.repeat(40),digest:hash(archive),
  token:'TOKEN_SECRET_SENTINEL',kind:'template270-standalone-source',bundleBytes:bundle};
 const run={id:123,run_attempt:2,head_sha:input.head,path:'.github/workflows/release-toolchain.yml',status:'in_progress',event:'push',head_branch:'main',
  repository:{id:177,full_name:'fafona/space'},head_repository:{id:177,full_name:'fafona/space'}};
 const artifact={id:456,name:'template270-standalone-source-v1-r123-a2',expired:false,digest:'sha256:'+input.digest,size_in_bytes:archive.length,
  workflow_run:{id:123,repository_id:177,head_repository_id:177,head_sha:input.head,head_branch:'main'}};
 const location='https://productionresultssa12.blob.core.windows.net/synthetic/archive.zip?sig=SIGNED_URL_SECRET_SENTINEL';
 return {input,run,artifact,archive,bundle,location};
}
const json=value=>new Response(JSON.stringify(value),{status:200});
function transport(f,overrides={}){
 const calls=[];let clock=0;
 return {calls,now:()=>clock,advance:ms=>{clock+=ms;},sleep:async ms=>{assert.equal(ms,2000);clock+=ms;},
  fetcher:async(url,options)=>{
   calls.push({url,options});
   if(overrides.all)return overrides.all(url,options);
   if(url.endsWith('/actions/runs/123'))return overrides.run?.()??json(f.run);
   if(url.endsWith('/actions/artifacts/456'))return overrides.metadata?.()??json(f.artifact);
   if(url.endsWith('/actions/artifacts/456/zip'))return overrides.archive?.()??new Response(null,{status:302,headers:{location:f.location}});
   assert.equal(url,f.location);return overrides.blob?.()??new Response(f.archive);
  }};
}

test('real HTTP streams retry only the same API/blob 404 and never forward the token across hosts',async t=>{
 const f=fixture(),requests=[];let zipRequests=0,blobRequests=0;
 const server=createServer((request,response)=>{
  requests.push({url:request.url,method:request.method,authorization:request.headers.authorization,cookie:request.headers.cookie});
  if(request.url==='/api/actions/runs/123'){response.end(JSON.stringify(f.run));return;}
  if(request.url==='/api/actions/artifacts/456'){response.end(JSON.stringify(f.artifact));return;}
  if(request.url==='/api/actions/artifacts/456/zip'){
   zipRequests++;response.writeHead(zipRequests===1?404:302,zipRequests===1?{}:{Location:f.location});response.end();return;
  }
  assert.equal(request.url,'/blob');blobRequests++;
  if(blobRequests===1){response.writeHead(404);response.end('transient body is not evidence');return;}
  response.writeHead(200,{'Content-Type':'application/zip'});response.write(f.archive.subarray(0,17));setImmediate(()=>response.end(f.archive.subarray(17)));
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(resolve=>server.close(resolve)));
 let clock=0;const api='https://api.github.com/repos/fafona/space';
 const result=await download(f.input,{now:()=>clock,sleep:async ms=>{clock+=ms;},fetcher:(url,options)=>{
  const suffix=url.startsWith(api)?'/api'+url.slice(api.length):'/blob';
  if(suffix==='/blob')assert.equal(url,f.location);
  return fetch(`http://127.0.0.1:${server.address().port}${suffix}`,options);
 }});
 assert.deepEqual(result.bundle,f.bundle);assert.equal(result.proof.attempts,3);
 assert.deepEqual(result.proof.transient404,[{attempt:1,stage:'archive-api',status:404},{attempt:2,stage:'blob',status:404}]);
 assert.equal(requests.filter(row=>row.url==='/api/actions/runs/123').length,4);
 assert.equal(requests.filter(row=>row.url==='/api/actions/artifacts/456').length,4);
 for(const row of requests){assert.equal(row.method,'GET');assert.equal(row.cookie,undefined);assert.equal(row.authorization,row.url==='/blob'?undefined:'Bearer '+f.input.token);}
 assert.doesNotMatch(JSON.stringify(result.proof),/SECRET_SENTINEL|archive\.zip|Authorization/u);
});

test('persistent ZIP 404 is bounded and retains fixed failure counts',async()=>{
 const f=fixture(),io=transport(f,{archive:()=>new Response(null,{status:404})});
 await assert.rejects(download(f.input,io),error=>{
  assert.match(error.message,/visibility_timeout/u);const diagnostic=artifactDownloadFailure(error);
  assert.equal(diagnostic.attempts,30);assert.equal(diagnostic.transient404.length,30);
  assert.doesNotMatch(JSON.stringify(diagnostic),/SECRET_SENTINEL|https:/u);return true;
 });
 assert.equal(io.calls.filter(row=>row.url.endsWith('/zip')).length,30);
});

test('real HTTP failure streams retain bounded 404 failures and refuse corrupt bytes or redirects immediately',async t=>{
 let f=fixture(),mode='404',zipCalls=0,clock=0;
 const server=createServer((request,response)=>{
  if(request.url==='/api/actions/runs/123'){response.end(JSON.stringify(f.run));return;}
  if(request.url==='/api/actions/artifacts/456'){response.end(JSON.stringify(f.artifact));return;}
  if(request.url==='/api/actions/artifacts/456/zip'){
   zipCalls++;response.writeHead(mode==='404'?404:302,mode==='404'?{}:{Location:mode==='redirect'?'https://untrusted.invalid/private':f.location});response.end();return;
  }
  assert.equal(request.url,'/blob');assert.equal(request.headers.authorization,undefined);
  response.writeHead(mode==='403'?403:200);response.write(f.archive.subarray(0,40));setImmediate(()=>response.end(f.archive.subarray(40)));
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(resolve=>server.close(resolve)));
 const api='https://api.github.com/repos/fafona/space';
 for(const selected of ['404','sha','crc','bundle','redirect','403']){
  f=fixture();mode=selected;zipCalls=0;clock=0;
  if(mode==='sha')f.archive=Buffer.from(f.archive).fill(1,45,46);
  if(mode==='crc'){f.archive=Buffer.from(f.archive);f.archive[14]^=1;f.archive[30+11+f.bundle.length+16]^=1;}
  if(mode==='bundle')f.archive=zip(Buffer.from('different source'));
  if(['crc','bundle'].includes(mode)){f.input.digest=hash(f.archive);f.artifact.digest='sha256:'+f.input.digest;f.artifact.size_in_bytes=f.archive.length;}
  const expected={404:'visibility_timeout',sha:'archive_integrity',crc:'archive_entry',bundle:'bundle_changed',redirect:'redirect',403:'blob_status'}[mode];
  await assert.rejects(download(f.input,{now:()=>clock,sleep:async ms=>{clock+=ms;},fetcher:async(url,options)=>{
   const suffix=url.startsWith(api)?'/api'+url.slice(api.length):'/blob';
   const response=await fetch(`http://127.0.0.1:${server.address().port}${suffix}`,options);
   if(mode==='404'&&suffix.endsWith('/zip'))clock+=28000;
   return response;
  }}),new RegExp('artifact_download_'+expected,'u'));
  assert.equal(zipCalls,mode==='404'?3:1);
 }
});

test('monotonic deadline covers fetch and body completion, including late successful bytes',async()=>{
 const f=fixture();
 for(const phase of ['fetch','body']){
  const io=transport(f,{blob:()=>{
   if(phase==='fetch'){io.advance(90000);return new Response(f.archive);}
   let count=0;return {status:200,body:{getReader:()=>({read:async()=>{
    if(count++)return {done:true};io.advance(90000);return {done:false,value:f.archive};},cancel:async()=>{}})}};
  }});
  await assert.rejects(download(f.input,io),/artifact_download_deadline/u);
  assert.equal(io.calls.filter(row=>row.url.endsWith('/zip')).length,1);
 }
 const io=transport(f,{archive:()=>{io.advance(28000);return new Response(null,{status:404});}});
 await assert.rejects(download(f.input,io),/artifact_download_visibility_timeout/u);
 assert.equal(io.calls.filter(row=>row.url.endsWith('/zip')).length,3);
});

test('metadata denial and mismatched exact identities never retry or download',async t=>{
 for(const status of [403,404])await t.test('metadata '+status,async()=>{
  const f=fixture(),io=transport(f,{metadata:()=>new Response(null,{status})});
  await assert.rejects(download(f.input,io),/metadata_api/u);assert.equal(io.calls.length,2);
 });
 for(const patch of [{id:457},{name:'another-attempt'},{digest:'sha256:'+'c'.repeat(64)},{size_in_bytes:0},{expired:true},
  {workflow_run:{id:123,repository_id:178,head_repository_id:177,head_sha:'b'.repeat(40),head_branch:'main'}}]){
  const f=fixture();Object.assign(f.artifact,patch);const io=transport(f);
  await assert.rejects(download(f.input,io),/artifact_identity/u);assert.equal(io.calls.length,2);
 }
 for(const patch of [{run_attempt:1},{head_sha:'c'.repeat(40)},{event:'pull_request'},{path:'.github/workflows/ci.yml'},
  {repository:{id:177,full_name:'attacker/space'}},{status:'completed'}]){
  const f=fixture();Object.assign(f.run,patch);const io=transport(f);
  await assert.rejects(download(f.input,io),/run_identity/u);assert.equal(io.calls.length,1);
 }
});

test('download statuses, transport exceptions and untrusted redirects fail immediately without reflecting secrets',async()=>{
 const f=fixture();
 for(const status of [401,403,429,500]){
  const io=transport(f,{blob:()=>new Response('SECRET_SENTINEL',{status})});
  await assert.rejects(download(f.input,io),error=>{assert.match(error.message,/blob_status/u);assert.equal(artifactDownloadFailure(error).attempts,1);return true;});
 }
 const io=transport(f,{archive:()=>{throw Error('https://secret.invalid/?TOKEN_SECRET_SENTINEL');}});
 await assert.rejects(download(f.input,io),error=>{assert.equal(error.message,'artifact_download_network');assert.doesNotMatch(JSON.stringify(artifactDownloadFailure(error)),/SECRET_SENTINEL|https:/u);return true;});
 for(const location of ['https://evil.invalid/archive','http://abc.blob.core.windows.net/a','https://user:pass@abc.blob.core.windows.net/a',
  'https://abc.blob.core.windows.net:444/a','https://abc.blob.core.windows.net.evil.invalid/a','https://abc.blob.core.windows.net/a#fragment','not-a-url']){
  const next=transport(f,{archive:()=>new Response(null,{status:302,headers:{location}})});
  await assert.rejects(download(f.input,next),/artifact_download_redirect/u);assert.equal(next.calls.length,3);
 }
 assert.equal(artifactBlobLocation('https://productionresultssa4.blob.core.windows.net/a?sig=x'),'https://productionresultssa4.blob.core.windows.net/a?sig=x');
 assert.deepEqual(artifactDownloadFailure(Error('artifact_download_secret')),{code:'artifact_download_unconfirmed'});
});

test('actual ZIP SHA, size, CRC, unique entry and original bundle are mandatory before success',async()=>{
 for(const defect of ['sha','size','crc','entry','bundle']){
  const f=fixture();
  if(defect==='sha')f.archive=Buffer.from(f.archive).fill(1,45,46);
  if(defect==='size')f.artifact.size_in_bytes++;
  if(defect==='crc'){f.archive=Buffer.from(f.archive);f.archive[14]^=1;f.archive[30+11+f.bundle.length+16]^=1;}
  if(defect==='entry'){f.archive=Buffer.from(f.archive);f.archive[30]=0x78;}
  if(defect==='bundle')f.archive=zip(Buffer.from('different source bytes'));
  if(['crc','entry','bundle'].includes(defect)){f.input.digest=hash(f.archive);f.artifact.digest='sha256:'+f.input.digest;f.artifact.size_in_bytes=f.archive.length;}
  const io=transport(f);await assert.rejects(download(f.input,io),new RegExp('artifact_download_'+(['sha','size'].includes(defect)?'archive_integrity':defect==='bundle'?'bundle_changed':'archive_entry'),'u'));
  assert.equal(io.calls.filter(row=>row.url.endsWith('/zip')).length,1);
 }
});

test('metadata changes after a 404 or after successful ZIP bytes cannot substitute a different artifact',async()=>{
 for(const after404 of [true,false]){
  const f=fixture();let observations=0,zipCalls=0;
  const io=transport(f,{metadata:()=>json({...f.artifact,size_in_bytes:f.artifact.size_in_bytes+(++observations===2?1:0)}),
   archive:()=>new Response(null,{status:after404&&++zipCalls===1?404:302,headers:{location:f.location}})});
  await assert.rejects(download(f.input,io),/metadata_changed/u);
  assert.equal(io.calls.filter(row=>row.url.endsWith('/zip')).length,1);
 }
});

test('the expected bundle is snapshotted before asynchronous reads and V2 keeps its own exact name',async()=>{
 const f=fixture(),original=Buffer.from(f.bundle);let changed=false;
 const io=transport(f,{run:()=>{if(!changed){f.input.bundleBytes.fill(0);changed=true;}return json(f.run);}});
 assert.deepEqual((await download(f.input,io)).bundle,original);
 const v2=fixture();v2.input.kind='template270-occupied-v2-source';v2.artifact.name='template270-occupied-v2-review-source-r123-a2';
 assert.equal((await download(v2.input,transport(v2))).proof.name,v2.artifact.name);
});

const linux={skip:process.platform!=='linux'};
function localFixture(t){
 const f=fixture(),temporaryRoot=fs.mkdtempSync(path.join(os.tmpdir(),'artifact-readback-test-'));
 t.after(()=>fs.rmSync(temporaryRoot,{recursive:true,force:true}));
 const directory=fs.mkdtempSync(temporaryRoot+'/template270-source-'),sourcePath=directory+'/bundle.json';
 const plan={commit:f.input.head,tree:'c'.repeat(40),repositoryId:177,runId:123,runAttempt:2,bundleSha256:hash(f.bundle)};
 fs.writeFileSync(sourcePath,f.bundle,{flag:'wx',mode:0o600});fs.writeFileSync(directory+'/plan.json',JSON.stringify(plan)+'\n',{flag:'wx',mode:0o600});
 return {...f,temporaryRoot,directory,input:{...f.input,temporaryRoot,sourcePath,downloadDirectory:directory+'/downloaded'}};
}
test('real owned filesystem publication is exclusive, durable and contains only the exact bundle',linux,t=>{
 const f=localFixture(t),files=captureArtifactReadbackFiles(f.input);assert.deepEqual(files.bytes,f.bundle);files.publish(f.bundle);
 assert.deepEqual(fs.readdirSync(f.directory).sort(),['bundle.json','downloaded','plan.json']);
 assert.deepEqual(fs.readdirSync(f.input.downloadDirectory),['bundle.json']);
 assert.deepEqual(fs.readFileSync(f.input.downloadDirectory+'/bundle.json'),f.bundle);
 assert.equal(fs.statSync(f.input.downloadDirectory).mode&0o777,0o700);assert.equal(fs.statSync(f.input.downloadDirectory+'/bundle.json').mode&0o777,0o600);
 assert.throws(()=>files.publish(f.bundle),/local_changed/u);
});
test('changed preparation and an existing destination refuse without replacement',linux,t=>{
 const f=localFixture(t),files=captureArtifactReadbackFiles(f.input);fs.writeFileSync(f.input.sourcePath,'changed');
 assert.throws(()=>files.publish(f.bundle),/local_changed/u);assert.equal(fs.existsSync(f.input.downloadDirectory),false);
 const g=localFixture(t);fs.mkdirSync(g.input.downloadDirectory,{mode:0o700});fs.writeFileSync(g.input.downloadDirectory+'/sentinel','keep');
 assert.throws(()=>captureArtifactReadbackFiles(g.input),/local_inventory/u);assert.equal(fs.readFileSync(g.input.downloadDirectory+'/sentinel','utf8'),'keep');
});
test('preparation drift during output and a failed fsync retain partial evidence and refuse',linux,t=>{
 for(const mode of ['late-source','fsync']){
  const f=localFixture(t),files=captureArtifactReadbackFiles(f.input),original=mutableFs.fsyncSync;let syncs=0;
  mutableFs.fsyncSync=fd=>{syncs++;const result=original(fd);if(syncs===2){
   if(mode==='fsync')throw Error('synthetic I/O failure');fs.writeFileSync(f.input.sourcePath,'changed after output write');
  }return result;};syncBuiltinESMExports();
  try{assert.throws(()=>files.publish(f.bundle));}
  finally{mutableFs.fsyncSync=original;syncBuiltinESMExports();}
  assert.equal(fs.existsSync(f.input.downloadDirectory+'/bundle.json'),true,'partial output must not be deleted or mistaken for success');
 }
});
