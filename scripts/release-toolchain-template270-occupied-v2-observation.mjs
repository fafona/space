import {isDeepStrictEqual as same} from 'node:util';
import {inflateRawSync} from 'node:zlib';
import {assertTemplate270OccupiedV2Registration,TEMPLATE270_V2_REGISTRATION_CONTEXT}
 from './release-toolchain-template270-occupied-v2-registration-policy.mjs';
import {template270Canonical,template270Hash} from './ordinary-unpublished-template-closure-policy.mjs';

export const TEMPLATE270_OCCUPIED_V2_OBSERVATION_STEPS=Object.freeze([
 'Prepare Template270 V2 Review Source',
 'Upload Template270 V2 Review Source',
 'Read Back Template270 V2 Review Source',
 'Register Template270 V2 Review Source',
 'Upload Template270 V2 Review Source Registration',
]);

const {repository:RELEASE_REPOSITORY,jobName:RELEASE_SAFETY_JOB,workflow:WORKFLOW}=TEMPLATE270_V2_REGISTRATION_CONTEXT;
const WORKFLOW_NAME='Release Toolchain Safety';
const LIMIT=Object.freeze({observation:256*1024,source:4*1024*1024,registration:64*1024,depth:24,nodes:20000,steps:512});
const FIELDS=['runAttemptEndpoint','jobsEndpoint','run','job','bundleArtifact','registrationArtifact'];
const INPUT=['registrationBytes','expected','observationBytes','observationSha256','workflowId','jobId',
 'registrationArtifactId','registrationArchiveSha256','bundleArchiveBytes','registrationArchiveBytes','nowMs'];
const need=(ok,code)=>{if(!ok)throw Error('template270_v2_observation_'+code);};
const positive=n=>Number.isSafeInteger(n)&&n>0;
const sha256=s=>typeof s==='string'&&s.length===64&&!/[^a-f0-9]/u.test(s);
const plain=o=>o!==null&&typeof o==='object'&&Object.getPrototypeOf(o)===Object.prototype;
const exact=(o,fields)=>plain(o)&&same(Object.keys(o).sort(),[...fields].sort());
const optional=(o,name,value)=>!Object.hasOwn(o,name)||o[name]===value;
const success=o=>plain(o)&&o.status==='completed'&&o.conclusion==='success';
const bytesBound=(bytes,max)=>Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=max&&
 !(bytes.buffer instanceof SharedArrayBuffer);

const archiveEntryLimits=Object.freeze({'bundle.json':2*1024*1024,'registration.json':16384});
const crc32Table=Object.freeze(Array.from({length:256},(_,value)=>{
 for(let i=0;i<8;i++)value=(value>>>1)^((value&1)?0xedb88320:0);
 return value>>>0;
}));
function crc32(bytes){
 let crc=0xffffffff;
 for(const byte of bytes)crc=(crc>>>8)^crc32Table[(crc^byte)&255];
 return (crc^0xffffffff)>>>0;
}

// Only the two exact GitHub one-file artifact profiles. No extraction to disk,
// alternate names, extra records, ZIP64, encryption, or unchecked decompression.
export function readTemplate270OccupiedV2ArchiveEntry(archive,name){
 need(arguments.length===2&&typeof name==='string'&&Object.hasOwn(archiveEntryLimits,name)&&
  bytesBound(archive,name==='bundle.json'?LIMIT.source:LIMIT.registration)&&archive.length>=98,'archive_entry');
 const filename=Buffer.from(name),n=filename.length,limit=archiveEntryLimits[name];
 const u16=i=>archive.readUInt16LE(i),u32=i=>archive.readUInt32LE(i);
 const end=archive.length-22;
 need(u32(end)===0x06054b50&&u16(end+4)===0&&u16(end+6)===0&&u16(end+8)===1&&u16(end+10)===1&&
  u32(end+12)===46+n&&u16(end+20)===0,'archive_entry');
 const center=u32(end+16);
 need(center>=30+n&&center===end-46-n&&u32(center)===0x02014b50&&u16(center+6)===20&&
  u16(center+28)===n&&u16(center+30)===0&&u16(center+32)===0&&u16(center+34)===0&&u32(center+42)===0&&
  archive.subarray(center+46,end).equals(filename),'archive_entry');
 const flags=u16(center+8),method=u16(center+10),attributes=u32(center+38),mode=attributes>>>16;
 need((flags&~0x0808)===0&&[0,8].includes(method)&&(attributes&0x18)===0&&
  (mode===0||(mode&0xf000)===0x8000),'archive_entry');
 const crc=u32(center+16),compressed=u32(center+20),size=u32(center+24);
 need(size>0&&size<=limit&&compressed>0&&u32(0)===0x04034b50&&u16(4)===u16(center+6)&&
  u16(6)===flags&&u16(8)===method&&u32(10)===u32(center+12)&&u16(26)===n&&u16(28)===0&&
  archive.subarray(30,30+n).equals(filename),'archive_entry');
 const dataEnd=30+n+compressed;
 if(flags&8){
  need(u32(14)===0&&u32(18)===0&&u32(22)===0&&dataEnd===center-16&&
   u32(dataEnd)===0x08074b50&&u32(dataEnd+4)===crc&&u32(dataEnd+8)===compressed&&
   u32(dataEnd+12)===size,'archive_entry');
 }else need(dataEnd===center&&u32(14)===crc&&u32(18)===compressed&&u32(22)===size,'archive_entry');
 const data=archive.subarray(30+n,dataEnd);
 let bytes;
 if(method===0){need(data.length===size,'archive_entry');bytes=data;}
 else{
  let inflated;
  try{inflated=inflateRawSync(data,{info:true,maxOutputLength:size});}catch{need(false,'archive_entry');}
  need(inflated.engine.bytesWritten===compressed,'archive_entry');
  bytes=inflated.buffer;
 }
 need(bytes.length===size&&crc32(bytes)===crc,'archive_entry');
 return Buffer.from(bytes);
}

// Read-only reconciliation of an externally pinned *normalized* exact-attempt
// observation. There is intentionally no I/O, URL resolution, or GitHub trust
// decision here. Pinning offline bytes is not proof GitHub supplied them.
export function assertTemplate270OccupiedV2ObservationBytes(bytes,expectedSha256){
 need(arguments.length===2&&bytesBound(bytes,LIMIT.observation)&&sha256(expectedSha256),'bytes_invalid');
 need(template270Hash(bytes)===expectedSha256,'checksum');
 let record;
 try{record=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}
 catch{need(false,'encoding');}
 need(exact(record,FIELDS),'shape');
 const todo=[[record,0]];
 let count=0;
 while(todo.length){
  const [value,depth]=todo.pop();
  need(++count<=LIMIT.nodes&&depth<=LIMIT.depth,'complexity');
  if(value!==null&&typeof value==='object'){
   need(Array.isArray(value)||plain(value),'encoding');
   const children=Object.values(value);
   need(count+todo.length+children.length<=LIMIT.nodes,'complexity');
   for(const child of children)todo.push([child,depth+1]);
  }else need(value===null||typeof value==='string'||typeof value==='boolean'||Number.isSafeInteger(value),'encoding');
 }
 need(Buffer.from(template270Canonical(record)+'\n').equals(bytes),'noncanonical');
 return record;
}

function parseTime(value){
 const m=typeof value==='string'&&/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,3}))?(Z|([+-])(\d{2}):(\d{2}))(?![\s\S])/u.exec(value);
 if(!m)return NaN;
 const [,wall,fraction,zone,sign,hours,minutes]=m,canonical=wall+'.'+(fraction||'').padEnd(3,'0')+'Z';
 const asUtc=Date.parse(canonical);
 if(!Number.isFinite(asUtc)||new Date(asUtc).toISOString()!==canonical)return NaN;
 if(zone==='Z')return asUtc;
 if(+hours>23||+minutes>59||zone==='-00:00')return NaN;
 return asUtc-(sign==='+'?1:-1)*(+hours*60+ +minutes)*60000;
}

const repository=(r,id)=>plain(r)&&r.id===id&&r.full_name===RELEASE_REPOSITORY;
const canonicalUrl=(runId)=>`https://api.github.com/repos/${RELEASE_REPOSITORY}/actions/runs/${runId}`;

function validateArtifact(artifact,{id,name,sha,bytes,sizeLimit,runId,runAttempt,repositoryId,commit,step,nowMs}){
 need(plain(artifact)&&artifact.id===id&&artifact.name===name&&artifact.expired===false&&
  artifact.digest==='sha256:'+sha&&artifact.size_in_bytes===bytes.length,'artifact_identity');
 const run=artifact.workflow_run;
 need(plain(run)&&run.id===runId&&run.repository_id===repositoryId&&run.head_repository_id===repositoryId&&
  run.head_branch==='main'&&run.head_sha===commit&&optional(run,'run_attempt',runAttempt),'artifact_run');
 const created=parseTime(artifact.created_at),expires=parseTime(artifact.expires_at);
 need(created>=step.start&&created<=step.end&&expires>nowMs&&expires>created,'artifact_time');
 need(bytesBound(bytes,sizeLimit)&&bytes.length>=4&&bytes.readUInt32LE(0)===0x04034b50&&
  template270Hash(bytes)===sha,'archive_bytes');
 return {created,expires};
}

// All expected identity and digest pins must come from the independent reviewer,
// not from the artifact under review. No caller-supplied "approved" boolean is
// recognized. The archive entries must be the exact registered bytes, but
// this still does not determine the reviewer's external trust or permission.
export function assertTemplate270OccupiedV2ArtifactObservation(input){
 need(arguments.length===1&&exact(input,INPUT),'input');
 const {registrationBytes,expected,observationBytes,observationSha256,workflowId,jobId,
  registrationArtifactId,registrationArchiveSha256,bundleArchiveBytes,registrationArchiveBytes,nowMs}=input;
 need(positive(nowMs)&&positive(workflowId)&&positive(jobId)&&positive(registrationArtifactId)&&
  sha256(registrationArchiveSha256)&&bytesBound(registrationBytes,LIMIT.registration)&&
  bytesBound(bundleArchiveBytes,LIMIT.source)&&bytesBound(registrationArchiveBytes,LIMIT.registration),'input');
 const registration=assertTemplate270OccupiedV2Registration(registrationBytes,expected);
 const {commit,tree,repositoryId,runId,runAttempt,artifactId,archiveSha256,artifactName,registrationName}=registration;
 need(artifactId!==registrationArtifactId&&archiveSha256!==registrationArchiveSha256,'distinct_artifacts');
 const {runAttemptEndpoint,jobsEndpoint,run,job,bundleArtifact,registrationArtifact}=
  assertTemplate270OccupiedV2ObservationBytes(observationBytes,observationSha256);
 const attempt=canonicalUrl(runId)+`/attempts/${runAttempt}`;
 need(runAttemptEndpoint===attempt&&jobsEndpoint===attempt+'/jobs','attempt_endpoints');
 need(success(run)&&run.id===runId&&run.run_attempt===runAttempt&&run.workflow_id===workflowId&&
  run.path===WORKFLOW&&optional(run,'name',WORKFLOW_NAME)&&run.event==='push'&&run.head_branch==='main'&&run.head_sha===commit&&
  repository(run.repository,repositoryId)&&repository(run.head_repository,repositoryId),'run_identity');
 // GitHub's exact-attempt jobs response need not repeat run_attempt, but any
 // supplied value must agree; a generic latest-attempt endpoint never suffices.
 need(success(job)&&job.id===jobId&&job.name===RELEASE_SAFETY_JOB&&job.run_id===runId&&job.head_sha===commit&&
  optional(job,'run_attempt',runAttempt)&&optional(job,'run_url',canonicalUrl(runId))&&optional(job,'workflow_name',WORKFLOW_NAME)&&
  optional(job,'head_branch','main'),'job_identity');
 const created=parseTime(run.created_at),runStart=parseTime(run.run_started_at),runEnd=parseTime(run.updated_at),
  jobStart=parseTime(job.started_at),jobEnd=parseTime(job.completed_at);
 need(created<=runStart&&runStart<=jobStart&&jobStart<jobEnd&&jobEnd<=runEnd&&runEnd<=nowMs,'attempt_time');
 need(Array.isArray(job.steps)&&job.steps.length>=TEMPLATE270_OCCUPIED_V2_OBSERVATION_STEPS.length&&
  job.steps.length<=LIMIT.steps&&job.steps.every(step=>plain(step)&&positive(step.number)&&typeof step.name==='string')&&
  new Set(job.steps.map(step=>step.number)).size===job.steps.length,'job_steps');
 let priorNumber=0,priorEnd=jobStart;
 const steps=TEMPLATE270_OCCUPIED_V2_OBSERVATION_STEPS.map(name=>{
  const matches=job.steps.filter(s=>s.name===name),step=matches[0];
  need(matches.length===1&&success(step)&&step.number>priorNumber,'job_steps');
  const start=parseTime(step.started_at),end=parseTime(step.completed_at);
  need(start>=priorEnd&&end>=start&&end<=jobEnd,'step_time');
  priorEnd=end;priorNumber=step.number;
  return {start,end};
 });
 const common={runId,runAttempt,repositoryId,commit,nowMs};
 const source=validateArtifact(bundleArtifact,{...common,id:artifactId,name:artifactName,sha:archiveSha256,
  bytes:bundleArchiveBytes,sizeLimit:LIMIT.source,step:steps[1]});
 const record=validateArtifact(registrationArtifact,{...common,id:registrationArtifactId,name:registrationName,
  sha:registrationArchiveSha256,bytes:registrationArchiveBytes,sizeLimit:LIMIT.registration,step:steps[4]});
 need(source.created<=record.created,'artifact_sequence');
 need(template270Hash(readTemplate270OccupiedV2ArchiveEntry(bundleArchiveBytes,'bundle.json'))===registration.bundleSha256&&
  readTemplate270OccupiedV2ArchiveEntry(registrationArchiveBytes,'registration.json').equals(registrationBytes),'archive_entry_binding');
 return Object.freeze({commit,tree,workflowId,jobId,runId,runAttempt,artifactId,registrationArtifactId,archiveSha256,
  registrationArchiveSha256,registrationSha256:template270Hash(registrationBytes),observationSha256,
  sourceCreatedAtMs:source.created,sourceExpiresAtMs:source.expires,
  registrationCreatedAtMs:record.created,registrationExpiresAtMs:record.expires,
  protectedPushClaimsMatched:true,registrationCanonicalBytesVerified:true,archiveBytesVerified:true,
  sourceBundleEntryMatchedToArchive:true,registrationEntryMatchedToArchive:true,innerArchiveEntryBytesVerified:true,
  sourceBundleSchemaAndInventoryVerified:false,
  protectedWorkflowSourceVerified:false,officialEvidenceAuthenticated:false,productionEligible:false,closureAuthorized:false});
}
