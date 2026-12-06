import {isDeepStrictEqual as same} from 'node:util';
import {RELEASE_REPOSITORY,RELEASE_SAFETY_JOB} from './release-toolchain-source.mjs';
import {needTemplate270,template270Canonical,template270Hash,TEMPLATE270_TARGET} from './ordinary-unpublished-template-closure-policy.mjs';

export const TEMPLATE270_ARTIFACT_SOURCE_SCOPE='exact-template270-private-candidate-closure-source-only';
export const TEMPLATE270_ARTIFACT_WORKFLOW_PATH='.github/workflows/release-toolchain.yml';
export const TEMPLATE270_ARTIFACT_STEPS=Object.freeze(['Prepare Template270 Standalone Source','Upload Template270 Standalone Source',
 'Read Back Template270 Standalone Source','Register Template270 Standalone Source','Upload Template270 Standalone Source Registration']);
const BUNDLE_NAME='template270-standalone-source-v1';
const REGISTRATION_NAME='template270-standalone-source-registration-v1';
const ARGS=Object.freeze(['commit','tree','repositoryId','runId','runAttempt','bundleSha256','artifactId','archiveSha256']);
const OBSERVATION_FIELDS=Object.freeze(['run','jobsEndpoint','job','bundleArtifact','registrationArtifact']);
const OBSERVATION_MAX_BYTES=256*1024;
const need=(ok,code)=>needTemplate270(ok,'artifact_registration_'+code);
const positive=n=>Number.isSafeInteger(n)&&n>0;
const sha1=s=>typeof s==='string'&&/^[a-f0-9]{40}(?![\s\S])/.test(s);
const sha256=s=>typeof s==='string'&&/^[a-f0-9]{64}(?![\s\S])/.test(s);
const plain=o=>!!o&&Object.getPrototypeOf(o)===Object.prototype;
const keys=(o,k)=>plain(o)&&same(Object.keys(o).sort(),[...k].sort());

export function template270ArtifactNames(runId,runAttempt){
 need(arguments.length===2&&positive(runId)&&positive(runAttempt),'run_invalid');
 const suffix=`-r${runId}-a${runAttempt}`;
 return Object.freeze({artifactName:BUNDLE_NAME+suffix,registrationName:REGISTRATION_NAME+suffix});
}

export function buildTemplate270ArtifactRegistration(input){
 need(arguments.length===1&&keys(input,ARGS),'input_shape');
 const {commit,tree,repositoryId,runId,runAttempt,bundleSha256,artifactId,archiveSha256}=input;
 need(sha1(commit)&&commit!==TEMPLATE270_TARGET&&sha1(tree)&&commit!==tree&&positive(repositoryId)&&positive(artifactId)&&
  sha256(bundleSha256)&&sha256(archiveSha256)&&bundleSha256!==archiveSha256,'identity_invalid');
 return Object.freeze({kind:REGISTRATION_NAME,schemaVersion:1,scope:TEMPLATE270_ARTIFACT_SOURCE_SCOPE,historicalTarget:TEMPLATE270_TARGET,
  repository:RELEASE_REPOSITORY,repositoryId,event:'push',ref:'refs/heads/main',protectedRef:true,workflowPath:TEMPLATE270_ARTIFACT_WORKFLOW_PATH,
  job:RELEASE_SAFETY_JOB,commit,tree,runId,runAttempt,bundleSha256,artifactId,archiveSha256,...template270ArtifactNames(runId,runAttempt),
  sourceOnly:true,productionEligible:false,closureAuthorized:false});
}

export function assertTemplate270ArtifactRegistration(bytes,expected){
 need(arguments.length===2&&Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=16384,'bytes_invalid');
 const wanted=buildTemplate270ArtifactRegistration(expected);
 // Compare canonical bytes, not just parsed JSON. This rejects duplicate or
 // extra keys, invalid UTF-8, non-canonical encoding and payload substitution.
 need(bytes.equals(Buffer.from(template270Canonical(wanted)+'\n')),'bytes_unbound');
 return wanted;
}

// Exact readback of a separately collected and independently pinned
// observation. This never grants authority or trusts a pin supplied by an
// artifact; the caller must obtain the expected digest out of band.
export function assertTemplate270ArtifactObservationBytes(bytes,expectedSha256){
 need(arguments.length===2&&Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=OBSERVATION_MAX_BYTES&&
  sha256(expectedSha256),'observation_bytes_invalid');
 need(template270Hash(bytes)===expectedSha256,'observation_checksum');
 let observation,canonical;
 try{
  observation=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  canonical=Buffer.from(template270Canonical(observation)+'\n');
 }catch{need(false,'observation_bytes_invalid');}
 need(keys(observation,OBSERVATION_FIELDS)&&canonical.equals(bytes),'observation_bytes_unbound');
 return observation;
}

function parseTime(value){
 const m=typeof value==='string'&&/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,3}))?(Z|([+-])(\d{2}):(\d{2}))(?![\s\S])/.exec(value);
 if(!m)return NaN;
 const [,wall,fraction,zone,sign,hours,minutes]=m,canonical=wall+'.'+(fraction||'').padEnd(3,'0')+'Z';
 const asUtc=Date.parse(canonical);
 if(!Number.isFinite(asUtc)||new Date(asUtc).toISOString()!==canonical)return NaN;
 if(zone==='Z')return asUtc;
 if(+hours>23||+minutes>59||zone==='-00:00')return NaN;
 return asUtc-(sign==='+'?1:-1)*(+hours*60+ +minutes)*60000;
}
const officialRepository=(r,id)=>plain(r)&&r.id===id&&r.full_name===RELEASE_REPOSITORY;
function officialArtifact(a,{id,name,archiveSha256,runId,repositoryId,commit,started,completed,nowMs}){
 need(plain(a)&&positive(a.id)&&(!id||a.id===id)&&a.name===name&&a.expired===false&&positive(a.size_in_bytes)&&
  typeof a.digest==='string'&&a.digest.startsWith('sha256:')&&sha256(a.digest.slice(7))&&
  (!archiveSha256||a.digest==='sha256:'+archiveSha256),'official_artifact_unbound');
 const meta=a.workflow_run;
 need(plain(meta)&&meta.id===runId&&meta.repository_id===repositoryId&&meta.head_repository_id===repositoryId&&
  meta.head_sha===commit&&meta.head_branch==='main','official_artifact_wrong_source');
 const created=parseTime(a.created_at),expires=parseTime(a.expires_at);
 need(created>=started&&created<=completed&&expires>nowMs&&expires>created,'official_artifact_time');
 return {id:a.id,created,archiveSha256:a.digest.slice(7)};
}

// Reconcile independently obtained official REST records. This is a pure
// observation test, NOT authentication of caller-supplied JSON. A formal
// caller must separately pin source, canonical record and archive digest.
export function assertTemplate270ArtifactObservation({registrationBytes,expected,observation,registrationArtifactId,registrationArchiveSha256,nowMs=Date.now()}={}){
 need(arguments.length===1&&Number.isSafeInteger(nowMs)&&nowMs>0&&
  (registrationArtifactId===undefined||positive(registrationArtifactId))&&
  (registrationArchiveSha256===undefined||sha256(registrationArchiveSha256)),'observation_input');
 const registration=assertTemplate270ArtifactRegistration(registrationBytes,expected),
  {repositoryId,runId,runAttempt,commit,artifactName,registrationName,artifactId,archiveSha256}=registration;
 need(keys(observation,OBSERVATION_FIELDS),'observation_shape');
 const {run,jobsEndpoint,job,bundleArtifact,registrationArtifact}=observation;
 need(plain(run)&&run.id===runId&&run.run_attempt===runAttempt&&run.event==='push'&&run.head_branch==='main'&&
  run.head_sha===commit&&run.path===TEMPLATE270_ARTIFACT_WORKFLOW_PATH&&run.status==='completed'&&run.conclusion==='success'&&
  officialRepository(run.repository,repositoryId)&&officialRepository(run.head_repository,repositoryId),'official_run_unbound');
 // GitHub's exact-attempt jobs listing does not always return a per-job
 // run_attempt field. The independent collector must retain the real endpoint
 // it used (this validator never makes a request to a supplied URL).
 need(jobsEndpoint===`https://api.github.com/repos/${RELEASE_REPOSITORY}/actions/runs/${runId}/attempts/${runAttempt}/jobs`,'official_jobs_endpoint_unbound');
 need(plain(job)&&positive(job.id)&&job.name===RELEASE_SAFETY_JOB&&job.run_id===runId&&
  (!Object.hasOwn(job,'run_attempt')||job.run_attempt===runAttempt)&&
  job.head_sha===commit&&job.status==='completed'&&job.conclusion==='success','official_job_unbound');
 const runStart=parseTime(run.run_started_at),runEnd=parseTime(run.updated_at),started=parseTime(job.started_at),completed=parseTime(job.completed_at);
 need(runStart<=started&&started<completed&&completed<=runEnd&&runEnd<=nowMs,'official_attempt_time');
 need(Array.isArray(job.steps)&&job.steps.length<=512,'official_job_steps');
 let priorNumber=0,priorEnd=started;
 const publicationSteps=TEMPLATE270_ARTIFACT_STEPS.map(name=>{
  const rows=job.steps.filter(s=>s?.name===name),step=rows[0];
  need(rows.length===1&&plain(step)&&positive(step.number)&&step.number>priorNumber&&
   step.status==='completed'&&step.conclusion==='success','official_job_steps');
  const start=parseTime(step.started_at),end=parseTime(step.completed_at);
  need(start>=priorEnd&&end>=start&&end<=completed,'official_step_time');
  priorNumber=step.number;priorEnd=end;return {started:start,completed:end};
 });
 const common={runId,repositoryId,commit,nowMs};
 const source=officialArtifact(bundleArtifact,{...common,...publicationSteps[1],id:artifactId,name:artifactName,archiveSha256});
 const publicRecord=officialArtifact(registrationArtifact,{...common,...publicationSteps[4],id:registrationArtifactId,name:registrationName,archiveSha256:registrationArchiveSha256});
 need(source.id!==publicRecord.id&&source.archiveSha256!==publicRecord.archiveSha256&&source.created<=publicRecord.created,'official_artifact_sequence');
 return Object.freeze({sourceRegistrationVerified:true,productionEligible:false,closureAuthorized:false,
  registrationSha256:template270Hash(registrationBytes),registrationArtifactId:publicRecord.id,
  registrationArchiveSha256:publicRecord.archiveSha256,artifactId:source.id,runId,runAttempt});
}
