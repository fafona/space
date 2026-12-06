import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {RELEASE_REPOSITORY,RELEASE_SAFETY_JOB} from './release-toolchain-source.mjs';
import {template270Canonical,template270Hash,TEMPLATE270_TARGET} from './ordinary-unpublished-template-closure-policy.mjs';
import {assertTemplate270ArtifactObservation,assertTemplate270ArtifactObservationBytes,assertTemplate270ArtifactRegistration,buildTemplate270ArtifactRegistration,
 template270ArtifactNames,TEMPLATE270_ARTIFACT_SOURCE_SCOPE,TEMPLATE270_ARTIFACT_STEPS,TEMPLATE270_ARTIFACT_WORKFLOW_PATH} from './release-toolchain-template270-artifact-registration.mjs';
import {createTemplate270IsolatedStandaloneFixture,verifyTemplate270ReviewedStandaloneSource} from './ordinary-unpublished-template-standalone-trust.mjs';

const canonical=x=>Buffer.from(template270Canonical(x)+'\n');
const at='2026-12-06T10:10:00Z';
function fixture(){
 const expected={commit:'a'.repeat(40),tree:'b'.repeat(40),repositoryId:1991,runId:43210,runAttempt:2,
  bundleSha256:'c'.repeat(64),artifactId:321,archiveSha256:'d'.repeat(64)};
 const {repositoryId,runId,runAttempt,commit,artifactId,archiveSha256}=expected,
  {artifactName,registrationName}=template270ArtifactNames(runId,runAttempt);
 const repo={id:repositoryId,full_name:RELEASE_REPOSITORY},run={id:runId,run_attempt:runAttempt,event:'push',head_branch:'main',head_sha:commit,
  path:TEMPLATE270_ARTIFACT_WORKFLOW_PATH,status:'completed',conclusion:'success',repository:{...repo},head_repository:{...repo},
  run_started_at:'2026-12-06T10:01:00Z',updated_at:'2026-12-06T10:08:00Z'};
 const boundaries=['10:03:00','10:04:30','10:05:10','10:05:20','10:05:50','10:06:40'].map(t=>'2026-12-06T'+t+'Z');
 const job={id:456,name:RELEASE_SAFETY_JOB,run_id:runId,head_sha:commit,status:'completed',conclusion:'success',
  started_at:'2026-12-06T10:02:00Z',completed_at:'2026-12-06T10:07:00Z',
  steps:TEMPLATE270_ARTIFACT_STEPS.map((name,i)=>({name,number:i+1,status:'completed',conclusion:'success',
   started_at:boundaries[i],completed_at:boundaries[i+1]}))};
 const create=(id,name,digest,created_at)=>({id,name,expired:false,size_in_bytes:456,digest:'sha256:'+digest,created_at,expires_at:'2026-12-20T10:00:00Z',
  workflow_run:{id:runId,repository_id:repositoryId,head_repository_id:repositoryId,head_sha:commit,head_branch:'main'}});
 const registrationArtifactId=322,registrationArchiveSha256='e'.repeat(64),registrationBytes=canonical(buildTemplate270ArtifactRegistration(expected));
 return {registrationBytes,expected,observation:{run,jobsEndpoint:`https://api.github.com/repos/${RELEASE_REPOSITORY}/actions/runs/${runId}/attempts/${runAttempt}/jobs`,
  job,bundleArtifact:create(artifactId,artifactName,archiveSha256,'2026-12-06T10:05:00Z'),
  registrationArtifact:create(registrationArtifactId,registrationName,registrationArchiveSha256,'2026-12-06T10:06:00Z')},
  registrationArtifactId,registrationArchiveSha256,nowMs:Date.parse(at)};
}

test('exact canonical JSON is source-only; names bind run+attempt and preserve previous versions',()=>{
 const f=fixture(),t=assertTemplate270ArtifactRegistration(f.registrationBytes,f.expected);
 assert.deepEqual(template270ArtifactNames(43210,2),{artifactName:'template270-standalone-source-v1-r43210-a2',
  registrationName:'template270-standalone-source-registration-v1-r43210-a2'});
 assert.notEqual(template270ArtifactNames(43210,1).artifactName,t.artifactName);
 assert.equal(t.scope,TEMPLATE270_ARTIFACT_SOURCE_SCOPE);assert.equal(t.historicalTarget,TEMPLATE270_TARGET);
 assert.equal(t.repository,RELEASE_REPOSITORY);assert.equal(t.event,'push');assert.equal(t.ref,'refs/heads/main');assert.equal(t.protectedRef,true);
 assert.equal(t.workflowPath,TEMPLATE270_ARTIFACT_WORKFLOW_PATH);assert.equal(t.job,RELEASE_SAFETY_JOB);
 assert.equal(t.sourceOnly,true);assert.equal(t.productionEligible,false);assert.equal(t.closureAuthorized,false);
 assert.equal(t.bundleSha256,f.expected.bundleSha256);assert.equal(t.archiveSha256,f.expected.archiveSha256);
 assert.equal(Object.isFrozen(t),true);
});

test('bad input, reordered or duplicate registration and re-used records reject',()=>{
 const f=fixture(),one=JSON.parse(f.registrationBytes);
 for(const invalid of [{...f.expected,commit:TEMPLATE270_TARGET},{...f.expected,tree:f.expected.commit},{...f.expected,runId:'43210'},
  {...f.expected,runAttempt:1.5},{...f.expected,artifactId:Number.MAX_SAFE_INTEGER+1},{...f.expected,archiveSha256:'sha256:'+f.expected.archiveSha256},
  {...f.expected,bundleSha256:f.expected.archiveSha256},{...f.expected,ref:'refs/heads/another'}])assert.throws(()=>buildTemplate270ArtifactRegistration(invalid),/artifact_registration_/);
 for(const b of [Buffer.concat([f.registrationBytes,Buffer.from(' ')]),Buffer.from('{"runId":43210,'+f.registrationBytes.toString().slice(1)),
  Buffer.from(JSON.stringify(one,null,2)),canonical({...one,productionEligible:true}),canonical({...one,registrationName:'other'})])
  assert.throws(()=>assertTemplate270ArtifactRegistration(b,f.expected),/artifact_registration_bytes_unbound/);
 assert.throws(()=>assertTemplate270ArtifactRegistration(f.registrationBytes,{...f.expected,runAttempt:3}),/artifact_registration_bytes_unbound/);
 assert.throws(()=>assertTemplate270ArtifactRegistration(f.registrationBytes,{...f.expected,tree:'9'.repeat(40)}),/artifact_registration_bytes_unbound/);
});

test('separately collected observation reconciles artifacts but never authorizes close or production',()=>{
 const f=fixture(),actual=assertTemplate270ArtifactObservation(f);
 assert.deepEqual(actual,{sourceRegistrationVerified:true,productionEligible:false,closureAuthorized:false,
  registrationSha256:template270Hash(f.registrationBytes),registrationArtifactId:f.registrationArtifactId,
  registrationArchiveSha256:f.registrationArchiveSha256,artifactId:f.expected.artifactId,runId:f.expected.runId,runAttempt:f.expected.runAttempt});
 delete f.registrationArtifactId;delete f.registrationArchiveSha256;
 assert.deepEqual(assertTemplate270ArtifactObservation(f),actual);
});

test('pinned canonical observation readback rejects replayed, modified, malformed or oversized bytes',()=>{
 const f=fixture(),bytes=canonical(f.observation),pinned=template270Hash(bytes);
 const observed=assertTemplate270ArtifactObservationBytes(bytes,pinned);
 assert.deepEqual(observed,f.observation);
 assert.notEqual(observed,f.observation);
 assert.deepEqual(assertTemplate270ArtifactObservation({...f,observation:observed}),assertTemplate270ArtifactObservation(f));
 f.observation.registrationArtifact.expires_at='2026-12-22T10:00:00Z';
 assert.throws(()=>assertTemplate270ArtifactObservationBytes(canonical(f.observation),pinned),/artifact_registration_observation_checksum/);
 for(const b of [Buffer.concat([bytes,Buffer.from(' ')]),Buffer.from('{"run":{},'+bytes.toString().slice(1)),canonical({...observed,extra:true})])
  assert.throws(()=>assertTemplate270ArtifactObservationBytes(b,template270Hash(b)),/artifact_registration_observation_bytes_unbound/);
 for(const b of [Buffer.from('["'),Buffer.from([0xff]),Buffer.alloc(262145),Buffer.from('['.repeat(15000)+']'.repeat(15000))])
  assert.throws(()=>assertTemplate270ArtifactObservationBytes(b,template270Hash(b)),/artifact_registration_observation_bytes_invalid/);
});

test('real REST step timestamp offsets work, including same-second boundaries',()=>{
 const f=fixture(),actual=assertTemplate270ArtifactObservation(f),{job}=f.observation;
 job.run_attempt=f.expected.runAttempt;
 job.steps[1].started_at='2026-12-06T02:04:30.000-08:00';
 job.steps[1].completed_at='2026-12-06T11:05:10.0+01:00';
 assert.deepEqual(assertTemplate270ArtifactObservation(f),actual);
});

for(const [name,mutate,reason] of [
 ['PR run',f=>f.observation.run.event='pull_request','official_run_unbound'],
 ['manual run',f=>f.observation.run.event='workflow_dispatch','official_run_unbound'],
 ['other branch',f=>f.observation.run.head_branch='master','official_run_unbound'],
 ['fork repository',f=>f.observation.run.head_repository.full_name='other/space','official_run_unbound'],
 ['same path but wrong repository ID',f=>f.observation.run.repository.id++,'official_run_unbound'],
 ['another workflow',f=>f.observation.run.path='.github/workflows/ci.yml','official_run_unbound'],
 ['wrong commit',f=>f.observation.run.head_sha='f'.repeat(40),'official_run_unbound'],
 ['not finished',f=>f.observation.run.status='in_progress','official_run_unbound'],
 ['failed run',f=>f.observation.run.conclusion='failure','official_run_unbound'],
 ['prior attempt',f=>f.observation.run.run_attempt--,'official_run_unbound'],
 ['missing exact attempt-specific jobs endpoint',f=>delete f.observation.jobsEndpoint,'observation_shape'],
 ['general jobs endpoint',f=>f.observation.jobsEndpoint=f.observation.jobsEndpoint.replace('/attempts/2',''),'official_jobs_endpoint_unbound'],
 ['jobs endpoint of a previous attempt',f=>f.observation.jobsEndpoint=f.observation.jobsEndpoint.replace('/attempts/2','/attempts/1'),'official_jobs_endpoint_unbound'],
 ['untrusted jobs endpoint',f=>f.observation.jobsEndpoint=f.observation.jobsEndpoint.replace('api.github.com','example.com'),'official_jobs_endpoint_unbound'],
 ['job in another run',f=>f.observation.job.run_id--,'official_job_unbound'],
 ['job in another attempt',f=>f.observation.job.run_attempt=f.expected.runAttempt+1,'official_job_unbound'],
 ['unrelated job',f=>f.observation.job.name='Quality','official_job_unbound'],
 ['failed job',f=>f.observation.job.conclusion='failure','official_job_unbound'],
 ['job from other commit',f=>f.observation.job.head_sha='f'.repeat(40),'official_job_unbound'],
 ['missing readback stage',f=>f.observation.job.steps.splice(2,1),'official_job_steps'],
 ['duplicate upload stage',f=>f.observation.job.steps.push(f.observation.job.steps[1]),'official_job_steps'],
 ['skipped registration upload',f=>f.observation.job.steps[4].conclusion='skipped','official_job_steps'],
 ['reversed upload order',f=>f.observation.job.steps[4].number=1,'official_job_steps'],
 ['overlapping registration stage',f=>f.observation.job.steps[3].started_at='2026-12-06T10:05:15Z','official_step_time'],
 ['unknown offset is not an absolute time',f=>f.observation.job.steps[3].started_at='2026-12-06T10:05:20-00:00','official_step_time'],
 ['nonexistent offset',f=>f.observation.job.steps[3].started_at='2026-12-06T10:05:20+00:60','official_step_time'],
 ['malformed time has trailing bytes',f=>f.observation.job.steps[3].started_at='2026-12-06T10:05:20Z\n','official_step_time'],
 ['invalid calendar date with offset',f=>f.observation.job.steps[3].started_at='2026-11-31T02:05:20-08:00','official_step_time'],
 ['malformed time',f=>f.observation.job.started_at='2026-02-31T10:05:00Z','official_attempt_time'],
 ['job ended before attempt started',f=>f.observation.run.run_started_at='2026-12-06T10:09:00Z','official_attempt_time'],
 ['system time precedes completion',f=>f.nowMs=Date.parse('2026-12-06T10:01:00Z'),'official_attempt_time'],
 ['wrong bundle digest',f=>f.observation.bundleArtifact.digest='sha256:'+'f'.repeat(64),'official_artifact_unbound'],
 ['wrong registration digest',f=>f.observation.registrationArtifact.digest='sha256:'+'f'.repeat(64),'official_artifact_unbound'],
 ['malformed API checksum',f=>f.observation.registrationArtifact.digest='sha1:'+f.registrationArchiveSha256,'official_artifact_unbound'],
 ['no API checksum',f=>delete f.observation.registrationArtifact.digest,'official_artifact_unbound'],
 ['other bundle artifact id',f=>f.observation.bundleArtifact.id++,'official_artifact_unbound'],
 ['other registration id',f=>f.observation.registrationArtifact.id++,'official_artifact_unbound'],
 ['expired artifact',f=>f.observation.registrationArtifact.expired=true,'official_artifact_unbound'],
 ['artifact from differently named attempt',f=>f.observation.bundleArtifact.name=template270ArtifactNames(43210,1).artifactName,'official_artifact_unbound'],
 ['wrong artifact origin repository',f=>f.observation.bundleArtifact.workflow_run.repository_id++,'official_artifact_wrong_source'],
 ['wrong artifact head repository',f=>f.observation.bundleArtifact.workflow_run.head_repository_id++,'official_artifact_wrong_source'],
 ['artifact from wrong commit',f=>f.observation.registrationArtifact.workflow_run.head_sha='f'.repeat(40),'official_artifact_wrong_source'],
 ['artifact from another run',f=>f.observation.registrationArtifact.workflow_run.id++,'official_artifact_wrong_source'],
 ['same-name replay before exact job',f=>f.observation.registrationArtifact.created_at='2026-12-06T10:01:00Z','official_artifact_time'],
 ['artifact after exact job completed',f=>f.observation.registrationArtifact.created_at='2026-12-06T10:07:01Z','official_artifact_time'],
 ['metadata expiry despite expired=false',f=>f.observation.registrationArtifact.expires_at='2026-12-06T10:06:01Z','official_artifact_time'],
 ['registration uploaded before its exact step',f=>f.observation.registrationArtifact.created_at='2026-12-06T10:04:59Z','official_artifact_time'],
 ['bundle uploaded during registration stage',f=>f.observation.bundleArtifact.created_at='2026-12-06T10:05:30Z','official_artifact_time'],
 ['both artifact names point to same ID',f=>{f.observation.registrationArtifact.id=f.expected.artifactId;delete f.registrationArtifactId;},'official_artifact_sequence'],
 ['both artifact archives have the same digest',f=>{f.observation.registrationArtifact.digest=f.observation.bundleArtifact.digest;delete f.registrationArchiveSha256;},'official_artifact_sequence'],
])test('reject '+name,()=>{const f=fixture();mutate(f);assert.throws(()=>assertTemplate270ArtifactObservation(f),new RegExp(`artifact_registration_${reason}`));});

test('observation is not the independent production approval, and no networking occurs',()=>{
 const f=fixture(),{reviewBytes,bundleBytes,approvalBytes}=createTemplate270IsolatedStandaloneFixture();
 assert.equal(assertTemplate270ArtifactObservation(f).productionEligible,false);
 assert.throws(()=>verifyTemplate270ReviewedStandaloneSource({reviewBytes,bundleBytes,approvalBytes,
  registrationBytes:f.registrationBytes,observationBytes:canonical(f.observation)}),/standalone_production_binding_missing/);
 const source=readFileSync(new URL('./release-toolchain-template270-artifact-registration.mjs',import.meta.url),'utf8');
 assert.doesNotMatch(source,/\b(?:fetch|spawnSync|execFileSync|writeFileSync|readFileSync|requireTemplate270StandaloneProductionPin)\b/);
});
