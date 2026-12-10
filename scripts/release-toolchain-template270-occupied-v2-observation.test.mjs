import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {deflateRawSync} from 'node:zlib';
import {buildTemplate270OccupiedV2Registration,TEMPLATE270_V2_REGISTRATION_CONTEXT}
 from './release-toolchain-template270-occupied-v2-registration-policy.mjs';
import {template270Canonical,template270Hash} from './ordinary-unpublished-template-closure-policy.mjs';
import {RELEASE_REPOSITORY,RELEASE_SAFETY_JOB} from './release-toolchain-source.mjs';
import {
 assertTemplate270OccupiedV2ArtifactObservation as validate,
 assertTemplate270OccupiedV2ObservationBytes as parseObservation,
 readTemplate270OccupiedV2ArchiveEntry as readEntry,
 TEMPLATE270_OCCUPIED_V2_OBSERVATION_STEPS as steps,
} from './release-toolchain-template270-occupied-v2-observation.mjs';

const canonical=x=>Buffer.from(template270Canonical(x)+'\n');
const base=Date.parse('2026-12-10T12:00:00Z');
const time=s=>new Date(base+s*1000).toISOString();
const repo='fafona/space',runId=47626269437,runAttempt=3,repositoryId=2748212,workflowId=1544616,jobId=742971404;
const runUrl=`https://api.github.com/repos/${repo}/actions/runs/${runId}`,attempt=`${runUrl}/attempts/${runAttempt}`;

// Small, actual one-entry ZIP archives. No fixture invokes provider APIs.
function zip(filename,bytes,{deflate=false,suffix=Buffer.alloc(0)}={}){
 const name=Buffer.from(filename),head=Buffer.alloc(30),central=Buffer.alloc(46),end=Buffer.alloc(22);
 const encoded=deflate?Buffer.concat([deflateRawSync(bytes),suffix]):bytes;
 const descriptor=deflate?Buffer.alloc(16):Buffer.alloc(0);
 let crc=-1;
 for(const byte of bytes){
  crc^=byte;
  for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
 }
 crc=(~crc)>>>0;
 head.writeUInt32LE(0x04034b50,0);head.writeUInt16LE(20,4);head.writeUInt16LE(33,12);head.writeUInt16LE(name.length,26);
 central.writeUInt32LE(0x02014b50,0);central.writeUInt16LE(20,4);central.writeUInt16LE(20,6);central.writeUInt16LE(33,14);
 if(deflate){
  head.writeUInt16LE(8,6);head.writeUInt16LE(8,8);central.writeUInt16LE(8,8);central.writeUInt16LE(8,10);
  central.writeUInt32LE(0x81800020,38);
  descriptor.writeUInt32LE(0x08074b50,0);descriptor.writeUInt32LE(crc,4);
  descriptor.writeUInt32LE(encoded.length,8);descriptor.writeUInt32LE(bytes.length,12);
 }else{
  head.writeUInt32LE(crc,14);head.writeUInt32LE(encoded.length,18);head.writeUInt32LE(bytes.length,22);
 }
 central.writeUInt32LE(crc,16);central.writeUInt32LE(encoded.length,20);central.writeUInt32LE(bytes.length,24);central.writeUInt16LE(name.length,28);
 end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(1,8);end.writeUInt16LE(1,10);end.writeUInt32LE(central.length+name.length,12);
 end.writeUInt32LE(head.length+name.length+encoded.length+descriptor.length,16);
 return Buffer.concat([head,name,encoded,descriptor,central,name,end]);
}

function fixture(){
 const bundle=canonical({fixture:'synthetic inner content, not a review source'}),bundleArchiveBytes=zip('bundle.json',bundle);
 const commit='aa'.repeat(20),tree='bb'.repeat(20),bundleSha256=template270Hash(bundle),artifactId=15977578662;
 const archiveSha256=template270Hash(bundleArchiveBytes);
 const expected={commit,tree,repositoryId,runId,runAttempt,bundleSha256,artifactId,archiveSha256};
 const registration=buildTemplate270OccupiedV2Registration(expected),registrationBytes=canonical(registration);
 const registrationArchiveBytes=zip('registration.json',registrationBytes),registrationArtifactId=15978655015;
 const registrationArchiveSha256=template270Hash(registrationArchiveBytes);
 const timestamps=(started,completed)=>({started_at:time(started),completed_at:time(completed)});
 const success={status:'completed',conclusion:'success'};
 const officialRepo={id:repositoryId,full_name:repo};
 const artifact=(id,name,sha,bytes,created)=>({id,name,digest:'sha256:'+sha,size_in_bytes:bytes.length,expired:false,
  created_at:time(created),expires_at:time(created+604800),workflow_run:{id:runId,repository_id:repositoryId,
   head_repository_id:repositoryId,head_branch:'main',head_sha:commit}});
 const observation={runAttemptEndpoint:attempt,jobsEndpoint:attempt+'/jobs',
  run:{...success,id:runId,run_attempt:runAttempt,workflow_id:workflowId,path:'.github/workflows/release-toolchain.yml',
   name:'Release Toolchain Safety',head_branch:'main',head_sha:commit,event:'push',repository:officialRepo,head_repository:officialRepo,
   created_at:time(0),run_started_at:time(2),updated_at:time(47)},
  job:{...success,id:jobId,run_id:runId,run_url:runUrl,name:'Packaged Tools And Real Ingress Boundary',head_sha:commit,
   workflow_name:'Release Toolchain Safety',head_branch:'main',...timestamps(4,44),
   steps:steps.map((name,i)=>({...success,name,number:4+i,...timestamps(10+i*5,13+i*5)}))},
  bundleArtifact:artifact(artifactId,registration.artifactName,archiveSha256,bundleArchiveBytes,16),
  registrationArtifact:artifact(registrationArtifactId,registration.registrationName,registrationArchiveSha256,registrationArchiveBytes,32)};
 const input={registrationBytes,expected,observationBytes:Buffer.alloc(0),observationSha256:'',workflowId,jobId,
  registrationArtifactId,registrationArchiveSha256,bundleArchiveBytes,registrationArchiveBytes,nowMs:base+60000};
 return {input,observation};
}

function bind({input,observation}){
 input.observationBytes=canonical(observation);
 input.observationSha256=template270Hash(input.observationBytes);
 return input;
}

test('binds exact protected push claims, attempt 3, five real names, two upload windows and raw archive hashes without authority',()=>{
 const f=fixture(),input=bind(f),actual=validate(input);
 assert.ok(Object.isFrozen(actual));
 assert.deepEqual(actual,{
  commit:input.expected.commit,tree:input.expected.tree,workflowId,jobId,runId,runAttempt,
  artifactId:input.expected.artifactId,registrationArtifactId:input.registrationArtifactId,archiveSha256:input.expected.archiveSha256,
  registrationArchiveSha256:input.registrationArchiveSha256,registrationSha256:template270Hash(input.registrationBytes),
  observationSha256:input.observationSha256,sourceCreatedAtMs:base+16000,sourceExpiresAtMs:base+(604800+16)*1000,
  registrationCreatedAtMs:base+32000,registrationExpiresAtMs:base+(604800+32)*1000,protectedPushClaimsMatched:true,
  registrationCanonicalBytesVerified:true,archiveBytesVerified:true,sourceBundleEntryMatchedToArchive:true,
  registrationEntryMatchedToArchive:true,innerArchiveEntryBytesVerified:true,sourceBundleSchemaAndInventoryVerified:false,
  protectedWorkflowSourceVerified:false,
  officialEvidenceAuthenticated:false,productionEligible:false,closureAuthorized:false,
 });
});

test('the offline verifier dependency closure contains no CI producer, filesystem, network or process runner',()=>{
 const expectedImports={
  'release-toolchain-template270-occupied-v2-observation.mjs':['node:util','node:zlib','./release-toolchain-template270-occupied-v2-registration-policy.mjs','./ordinary-unpublished-template-closure-policy.mjs'],
  'release-toolchain-template270-occupied-v2-registration-policy.mjs':['node:util','./ordinary-unpublished-template-closure-policy.mjs'],
  'ordinary-unpublished-template-closure-policy.mjs':['node:crypto','node:util'],
 };
 for(const [file,imports] of Object.entries(expectedImports)){
  const source=readFileSync(new URL('./'+file,import.meta.url),'utf8');
  assert.deepEqual([...source.matchAll(/\bfrom\s+'([^']+)'/gu)].map(match=>match[1]),imports);
  assert.doesNotMatch(source,/\b(?:fetch|require|import)\s*\(|process\.env/u);
 }
 assert.equal(TEMPLATE270_V2_REGISTRATION_CONTEXT.repository,RELEASE_REPOSITORY);
 assert.equal(TEMPLATE270_V2_REGISTRATION_CONTEXT.jobName,RELEASE_SAFETY_JOB);
});

test('reads the GitHub deflate-plus-descriptor form without accepting another entry or excess output',()=>{
 const body=canonical({source:'fixed entry'}),valid=zip('bundle.json',body,{deflate:true});
 assert.deepEqual(readEntry(valid,'bundle.json'),body);
 const end=valid.length-22,central=valid.readUInt32LE(end+16);
 for(const mutate of [
  a=>a.writeUInt16LE(2,end+10), // multiple entries
  a=>a.writeUInt16LE(9,central+8), // encryption bit
  a=>a.writeUInt32LE(0xa1ff0000,central+38), // symlink mode
  a=>a.writeUInt32LE(1,central+42), // arbitrary local offset
  a=>{a[30]^=1;}, // local and central names differ
  a=>{a[central-12]^=1;}, // descriptor and central CRC differ
  a=>{a.writeUInt32LE(1,central+24);a.writeUInt32LE(1,central-4);}, // inflate exceeds the declared body
  a=>{a.writeUInt32LE(0x200001,central+24);a.writeUInt32LE(0x200001,central-4);},
 ]){
  const bad=Buffer.from(valid);mutate(bad);
  assert.throws(()=>readEntry(bad,'bundle.json'),/template270_v2_observation_archive_entry$/u);
 }
 assert.throws(()=>readEntry(zip('../out.json',body),'bundle.json'),/template270_v2_observation_archive_entry$/u);
 assert.throws(()=>readEntry(zip('bundle.json',body,{deflate:true,suffix:Buffer.from([0])}),'bundle.json'),/template270_v2_observation_archive_entry$/u);
 assert.throws(()=>readEntry(Buffer.concat([valid,Buffer.from([0])]),'bundle.json'),/template270_v2_observation_archive_entry$/u);
});

test('rejects unrelated JSON inside digest-matching ZIPs even with otherwise valid registration and metadata',()=>{
 function replaceRegistration(f,bytes){
  const archive=zip('registration.json',bytes);
  f.input.registrationArchiveSha256=template270Hash(archive);f.input.registrationArchiveBytes=archive;
  f.observation.registrationArtifact.digest='sha256:'+f.input.registrationArchiveSha256;
  f.observation.registrationArtifact.size_in_bytes=archive.length;
 }
 const wrongRegistration=fixture();
 replaceRegistration(wrongRegistration,canonical({unrelated:true}));
 assert.throws(()=>validate(bind(wrongRegistration)),/template270_v2_observation_archive_entry_binding$/u);

 const wrongBundle=fixture(),archive=zip('bundle.json',canonical({unrelated:true}));
 wrongBundle.input.bundleArchiveBytes=archive;wrongBundle.input.expected.archiveSha256=template270Hash(archive);
 wrongBundle.observation.bundleArtifact.digest='sha256:'+wrongBundle.input.expected.archiveSha256;
 wrongBundle.observation.bundleArtifact.size_in_bytes=archive.length;
 wrongBundle.input.registrationBytes=canonical(buildTemplate270OccupiedV2Registration(wrongBundle.input.expected));
 replaceRegistration(wrongBundle,wrongBundle.input.registrationBytes);
 assert.throws(()=>validate(bind(wrongBundle)),/template270_v2_observation_archive_entry_binding$/u);
});

test('same-second upload boundaries and different RFC3339 zone encodings remain valid',()=>{
 const f=fixture();
 f.observation.bundleArtifact.created_at='2026-12-10T13:00:15+01:00';
 f.observation.registrationArtifact.created_at='2026-12-10T12:00:33Z';
 f.observation.job.run_attempt=runAttempt;
 f.observation.bundleArtifact.workflow_run.run_attempt=runAttempt;
 assert.equal(validate(bind(f)).sourceCreatedAtMs,base+15000);
});

const cases=[
 ['draft PR',f=>{f.observation.run.event='pull_request';},'run_identity'],
 ['manual run',f=>{f.observation.run.event='workflow_dispatch';},'run_identity'],
 ['other workflow path',f=>{f.observation.run.path+='.unexpected';},'run_identity'],
 ['other workflow ID',f=>{f.input.workflowId++;},'run_identity'],
 ['other branch',f=>{f.observation.run.head_branch='test';},'run_identity'],
 ['fork as head repository',f=>{f.observation.run.head_repository={id:repositoryId,full_name:'wrong/space'};},'run_identity'],
 ['other attempt on run record',f=>{f.observation.run.run_attempt--;},'run_identity'],
 ['other attempt endpoint on run',f=>{f.observation.runAttemptEndpoint=runUrl+'/attempts/2';},'attempt_endpoints'],
 ['generic latest job endpoint',f=>{f.observation.jobsEndpoint=runUrl+'/jobs';},'attempt_endpoints'],
 ['other attempt on job record',f=>{f.observation.job.run_attempt=runAttempt-1;},'job_identity'],
 ['other job ID',f=>{f.input.jobId++;},'job_identity'],
 ['wrong job commit',f=>{f.observation.job.head_sha='de'.repeat(20);},'job_identity'],
 ['wrong job number in run URL',f=>{f.observation.job.run_url+='7';},'job_identity'],
 ['job ending after run',f=>{f.observation.job.completed_at=time(48);},'attempt_time'],
 ['time ahead of independent review',f=>{f.input.nowMs=base+46000;},'attempt_time'],
 ['invalid Gregorian timestamp',f=>{f.observation.run.created_at='2026-11-31T12:00:00Z';},'attempt_time'],
 ['V2 registration skipped',f=>{f.observation.job.steps[3].conclusion='skipped';},'job_steps'],
 ['V1 upload passed in place of V2',f=>{f.observation.job.steps[1].name='Upload Template270 Standalone Source';},'job_steps'],
 ['duplicate step name',f=>{f.observation.job.steps.push({...f.observation.job.steps[1],number:9});},'job_steps'],
 ['duplicate step number',f=>{f.observation.job.steps[2].number=f.observation.job.steps[1].number;},'job_steps'],
 ['substituted step order',f=>{const [a,b]=f.observation.job.steps;[a.number,b.number]=[b.number,a.number];},'job_steps'],
 ['overlapping step execution',f=>{f.observation.job.steps[2].started_at=time(17);},'step_time'],
 ['source uploaded in prepare step',f=>{f.observation.bundleArtifact.created_at=time(12);},'artifact_time'],
 ['registration uploaded in register step',f=>{f.observation.registrationArtifact.created_at=time(26);},'artifact_time'],
 ['reported expired',f=>{f.observation.bundleArtifact.expired=true;},'artifact_identity'],
 ['actual expiry despite provider flag',f=>{f.observation.registrationArtifact.expires_at=time(60);},'artifact_time'],
 ['wrong artifact run',f=>{f.observation.bundleArtifact.workflow_run.id--;},'artifact_run'],
 ['wrong artifact attempt provenance',f=>{f.observation.registrationArtifact.workflow_run.run_attempt=runAttempt-1;},'artifact_run'],
 ['wrong attempt in artifact name',f=>{f.observation.bundleArtifact.name=f.observation.bundleArtifact.name.replace('-a3','-a2');},'artifact_identity'],
 ['wrong artifact digest',f=>{f.observation.bundleArtifact.digest='sha256:'+'cd'.repeat(32);},'artifact_identity'],
 ['wrong registration artifact digest pin',f=>{f.input.registrationArchiveSha256='cd'.repeat(32);},'artifact_identity'],
 ['wrong byte count in API record',f=>{f.observation.registrationArtifact.size_in_bytes++;},'artifact_identity'],
 ['wrong artifact ID',f=>{f.observation.bundleArtifact.id++;},'artifact_identity'],
 ['one ID reused',f=>{f.input.registrationArtifactId=f.input.expected.artifactId;},'distinct_artifacts'],
 ['one digest reused',f=>{f.input.registrationArchiveSha256=f.input.expected.archiveSha256;},'distinct_artifacts'],
 ['raw source changed after collection',f=>{f.input.bundleArchiveBytes[40]^=1;},'archive_bytes'],
 ['raw registration changed after collection',f=>{f.input.registrationArchiveBytes[40]^=1;},'archive_bytes'],
 ['one raw ZIP absent',f=>{f.input.bundleArchiveBytes=undefined;},'input'],
 ['oversized registration ZIP',f=>{f.input.registrationArchiveBytes=Buffer.alloc(65537);},'input'],
 ['self-declared permission',f=>{f.input.productionEligible=true;},'input'],
 ['invalid out-of-band digest',f=>{f.input.registrationArchiveSha256+='\n';},'input'],
];

for(const [title,mutate,code] of cases)test(`rejects ${title}`,()=>{
 const f=fixture();mutate(f);
 assert.throws(()=>validate(bind(f)),new RegExp(`^Error: template270_v2_observation_${code}$`,'u'));
});

test('requires canonical registration bytes and exact independently expected tree/digests',()=>{
 const f=fixture(),input=bind(f);
 const wrongTree={...input.expected,tree:'fa'.repeat(20)};
 assert.throws(()=>validate({...input,expected:wrongTree}),/template270_v2_source_ci_registration_unbound/u);
 assert.throws(()=>validate({...input,registrationBytes:Buffer.concat([input.registrationBytes,Buffer.from('\n')])}),/template270_v2_source_ci_registration_unbound/u);
 const wrongInner={...input.expected,bundleSha256:'ef'.repeat(32)};
 assert.throws(()=>validate({...input,expected:wrongInner}),/template270_v2_source_ci_registration_unbound/u);
});

test('requires a separate observation checksum and canonical UTF-8 with no duplicate keys',()=>{
 const {input,observation}=fixture();bind({input,observation});
 assert.throws(()=>parseObservation(input.observationBytes,'31'.repeat(32)),/template270_v2_observation_checksum/u);
 const duplicate=Buffer.from(input.observationBytes.toString('utf8').replace('{','{"job":null,'));
 assert.throws(()=>parseObservation(duplicate,template270Hash(duplicate)),/template270_v2_observation_noncanonical/u);
 const invalid=Buffer.from([0xc3,0x28]);
 assert.throws(()=>parseObservation(invalid,template270Hash(invalid)),/template270_v2_observation_encoding/u);
});

test('rejects parsed observations beyond size, nesting or item budget before canonical recursion',()=>{
 const tooLarge=Buffer.alloc(256*1024+1,32);
 assert.throws(()=>parseObservation(tooLarge,template270Hash(tooLarge)),/template270_v2_observation_bytes_invalid/u);
 const nested=fixture().observation;nested.job.extra='x';
 for(let i=0;i<25;i++)nested.job.extra=[nested.job.extra];
 const nestedBytes=Buffer.from(JSON.stringify(nested));
 assert.throws(()=>parseObservation(nestedBytes,template270Hash(nestedBytes)),/template270_v2_observation_complexity/u);
 const broad=fixture().observation;broad.job.extra=Array.from({length:20001},()=>true);
 const broadBytes=Buffer.from(JSON.stringify(broad));
 assert.throws(()=>parseObservation(broadBytes,template270Hash(broadBytes)),/template270_v2_observation_complexity/u);
});
