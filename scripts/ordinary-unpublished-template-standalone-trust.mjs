import {createHash} from 'node:crypto';
import {isDeepStrictEqual as same} from 'node:util';
import {RELEASE_REPOSITORY,RELEASE_REQUIRED_JOBS,RELEASE_SAFETY_JOB,validateReviewRuns} from './release-toolchain-source.mjs';
import {TEMPLATE270_TARGET,needTemplate270,template270Canonical,template270Hash} from './ordinary-unpublished-template-closure-policy.mjs';
import {assertTemplate270ArtifactObservation,assertTemplate270ArtifactObservationBytes,template270ArtifactNames,
 TEMPLATE270_ARTIFACT_SOURCE_SCOPE,TEMPLATE270_ARTIFACT_WORKFLOW_PATH} from './release-toolchain-template270-artifact-registration.mjs';

export const TEMPLATE270_STANDALONE_FILES=Object.freeze([
 'scripts/ordinary-unpublished-template-closure-bootstrap.mjs',
 'scripts/ordinary-unpublished-template-closure-fs.mjs',
 'scripts/ordinary-unpublished-template-closure-policy.mjs',
 'scripts/ordinary-unpublished-template-closure-reader.mjs',
 'scripts/ordinary-unpublished-template-closure.mjs',
]);
export const TEMPLATE270_STANDALONE_SCOPE=TEMPLATE270_ARTIFACT_SOURCE_SCOPE;
export const TEMPLATE270_STANDALONE_ARTIFACT='template270-standalone-source-v1';
const ISOLATED_KIND='template270-standalone-isolated-fixture';
const MAX_BYTES=2*1024*1024,MAX_SOURCE=256*1024,MAX_TTL=10*60*1000;
// Current historical CI artifacts only cover their own tested sources. No
// independently approved artifact / future reviewed source pin exists here.
// Never load this authority via cwd, user arguments, env, or a staged package.
const freezeData=value=>{
 if(value&&typeof value==='object'){Object.values(value).forEach(freezeData);Object.freeze(value);}
 return value;
};
const PRODUCTION_PIN=freezeData(null);

const fail=reason=>needTemplate270(false,'standalone_'+reason);
const need=(ok,reason)=>needTemplate270(ok,'standalone_'+reason);
const sha256=s=>typeof s==='string'&&/^[a-f0-9]{64}(?![\s\S])/.test(s);
const sha1=s=>typeof s==='string'&&/^[a-f0-9]{40}(?![\s\S])/.test(s);
const positiveInt=n=>Number.isSafeInteger(n)&&n>0;
const plain=o=>!!o&&Object.getPrototypeOf(o)===Object.prototype;
const keys=(o,k)=>plain(o)&&same(Object.keys(o).sort(),[...k].sort());
const canonical=x=>Buffer.from(template270Canonical(x)+'\n');
const date=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
function parse(bytes){
 need(Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=MAX_BYTES,'bytes_invalid');
 let o;try{o=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{fail('invalid_json');}
 need(plain(o)&&canonical(o).equals(bytes),'noncanonical_bytes');return o;
}
const gitBlob=bytes=>createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');

function assertPin(pin,{isolated,nowMs}){
 if(!isolated)need(PRODUCTION_PIN!==null&&pin===PRODUCTION_PIN,'production_binding_missing');
 const productionFields=isolated?[]:['repositoryId','registrationSha256','registrationArtifactId','registrationArchiveSha256','observationSha256'];
 need(keys(pin,['kind','schemaVersion','repository','scope','historicalTarget','reviewedCommit','reviewedTree','approvalSha256','reviewSha256','artifact','files','notBefore','expiresAt',...productionFields]),
  'pin_shape');
 need(pin.kind===(isolated?ISOLATED_KIND:'template270-standalone-independent-production-pin')&&pin.schemaVersion===1&&
  pin.repository===RELEASE_REPOSITORY&&pin.scope===TEMPLATE270_STANDALONE_SCOPE&&pin.historicalTarget===TEMPLATE270_TARGET&&
  sha1(pin.reviewedCommit)&&sha1(pin.reviewedTree)&&pin.reviewedCommit!==TEMPLATE270_TARGET&&pin.reviewedTree!==pin.reviewedCommit&&
  sha256(pin.approvalSha256)&&sha256(pin.reviewSha256),'pin_identity');
 need(date(pin.notBefore)&&date(pin.expiresAt)&&Number.isSafeInteger(nowMs)&&Date.parse(pin.notBefore)<=nowMs&&
  nowMs<Date.parse(pin.expiresAt)&&Date.parse(pin.expiresAt)-Date.parse(pin.notBefore)<=MAX_TTL,'approval_expired_or_future');
 need(keys(pin.artifact,['name','id','workflowRunId','runAttempt','headSha','sha256',...(isolated?[]:['archiveSha256'])])&&
  positiveInt(pin.artifact.id)&&positiveInt(pin.artifact.workflowRunId)&&positiveInt(pin.artifact.runAttempt)&&
  pin.artifact.name===(isolated?TEMPLATE270_STANDALONE_ARTIFACT:template270ArtifactNames(pin.artifact.workflowRunId,pin.artifact.runAttempt).artifactName)&&
  pin.artifact.headSha===pin.reviewedCommit&&sha256(pin.artifact.sha256),'artifact_pin');
 if(!isolated)need(positiveInt(pin.repositoryId)&&sha256(pin.registrationSha256)&&sha256(pin.observationSha256)&&positiveInt(pin.registrationArtifactId)&&
  pin.registrationArtifactId!==pin.artifact.id&&sha256(pin.registrationArchiveSha256)&&sha256(pin.artifact.archiveSha256)&&
  new Set([pin.registrationSha256,pin.registrationArchiveSha256,pin.artifact.archiveSha256,pin.artifact.sha256,pin.observationSha256]).size===5,'registration_pin');
 need(Array.isArray(pin.files)&&pin.files.length===TEMPLATE270_STANDALONE_FILES.length&&pin.files.every((f,i)=>
  keys(f,['path','mode','gitBlob','sha256'])&&f.path===TEMPLATE270_STANDALONE_FILES[i]&&f.mode==='100644'&&sha1(f.gitBlob)&&sha256(f.sha256)),
 'source_inventory_pin');
 return pin;
}

function validateCiGroup(group,{pin,commit,branch,event,pr,nowMs}){
 need(keys(group,['runs','jobsByRun'])&&Array.isArray(group.runs)&&group.runs.length===2&&plain(group.jobsByRun)&&
  Object.keys(group.jobsByRun).length===2,'review_ci_shape');
 for(const r of group.runs)need(plain(r)&&r.head_sha===commit&&r.event===event&&r.head_branch===branch&&
   positiveInt(r.id)&&positiveInt(r.run_attempt),'review_ci_source');
 need(new Set(group.runs.map(r=>r.id)).size===2&&new Set(group.runs.map(r=>r.path)).size===2,'review_ci_duplicates');
 let recorded;try{recorded=validateReviewRuns({revision:commit,main:pin.reviewedCommit,runs:group.runs,jobsByRun:group.jobsByRun,production:!pr,nowMs});}
 catch{fail('review_ci_incomplete');}
 return recorded.runs;
}
function validateReview(review,pin,nowMs,isolated){
 need(keys(review,['kind','schemaVersion','repository','scope','historicalTarget','main','pullRequest','mainCi','artifact'])&&
  review.kind===(isolated?'isolated-ci-review-fixture':'packaged-source-reviewed-main-v1')&&review.schemaVersion===1&&
  review.repository===pin.repository&&review.scope===pin.scope&&review.historicalTarget===pin.historicalTarget&&
  keys(review.main,['head','tree'])&&review.main.head===pin.reviewedCommit&&review.main.tree===pin.reviewedTree&&
  same(review.artifact,pin.artifact),'review_source_binding');
 const pr=review.pullRequest;
 need(keys(pr,['number','head','tree','branch','ci'])&&positiveInt(pr.number)&&pr.number!==270&&sha1(pr.head)&&pr.head!==TEMPLATE270_TARGET&&
  pr.tree===pin.reviewedTree&&typeof pr.branch==='string'&&pr.branch!=='main'&&/^[a-zA-Z0-9][a-zA-Z0-9/_.-]{0,100}(?![\s\S])/.test(pr.branch),'review_pr_binding');
 const prRuns=validateCiGroup(pr.ci,{pin,commit:pr.head,branch:pr.branch,event:'pull_request',pr:true,nowMs});
 const mainRuns=validateCiGroup(review.mainCi,{pin,commit:pin.reviewedCommit,branch:'main',event:'push',pr:false,nowMs});
 need(!prRuns.some(r=>mainRuns.some(main=>r.runId===main.runId)),'review_ci_reused');
 const run=mainRuns.find(r=>r.workflow===TEMPLATE270_ARTIFACT_WORKFLOW_PATH);
 need(run.runId===pin.artifact.workflowRunId&&run.attempt===pin.artifact.runAttempt&&run.headSha===pin.artifact.headSha&&
  run.jobs.includes(RELEASE_SAFETY_JOB),'artifact_review_run_mismatch');
}
function validateBundle(bundle,pin,isolated){
 need(keys(bundle,['kind','schemaVersion','repository','scope','historicalTarget','reviewedCommit','reviewedTree','files'])&&
  bundle.kind===(isolated?'isolated-source-bytes-fixture':'packaged-template270-reviewed-source-v1')&&bundle.schemaVersion===1&&
  bundle.repository===pin.repository&&bundle.scope===pin.scope&&bundle.historicalTarget===pin.historicalTarget&&
  bundle.reviewedCommit===pin.reviewedCommit&&bundle.reviewedTree===pin.reviewedTree&&Array.isArray(bundle.files)&&bundle.files.length===pin.files.length,'bundle_identity');
 const contents=new Map();
 for(const [i,data] of bundle.files.entries()){
  const expected=pin.files[i];
  need(keys(data,['path','mode','gitBlob','sha256','base64'])&&data.path===expected.path&&data.mode===expected.mode&&
   data.gitBlob===expected.gitBlob&&data.sha256===expected.sha256&&typeof data.base64==='string'&&data.base64.length<=Math.ceil(MAX_SOURCE/3)*4,'bundle_inventory_mismatch');
  const bytes=Buffer.from(data.base64,'base64');
  need(bytes.length>0&&bytes.length<=MAX_SOURCE&&bytes.toString('base64')===data.base64&&
   gitBlob(bytes)===expected.gitBlob&&template270Hash(bytes)===expected.sha256,'bundle_file_digest');
  contents.set(expected.path,data.base64);
 }
 return contents;
}
function verify({reviewBytes,bundleBytes,approvalBytes,registrationBytes,observationBytes},pin,options){
 const {isolated,nowMs}=options;assertPin(pin,options);
 const limited=bytes=>Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=MAX_BYTES;
 need([reviewBytes,bundleBytes,approvalBytes].every(limited),'bytes_invalid');
 need(template270Hash(approvalBytes)===pin.approvalSha256,'independent_approval_checksum');
 need(template270Hash(reviewBytes)===pin.reviewSha256,'review_checksum');
 need(template270Hash(bundleBytes)===pin.artifact.sha256,'artifact_checksum');
 const approval=parse(approvalBytes);
 need(keys(approval,['kind','schemaVersion','receiptId','repository','scope','historicalTarget','reviewedCommit','reviewedTree','reviewSha256','artifactSha256','notBefore','expiresAt',...(isolated?[]:['registrationSha256','observationSha256'])])&&
  approval.kind===(isolated?'isolated-scope-approval-fixture':'independently-recorded-template270-scope-approval-v1')&&approval.schemaVersion===1&&
  typeof approval.receiptId==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9-]{5,90}(?![\s\S])/.test(approval.receiptId)&&
  ['repository','scope','historicalTarget','reviewedCommit','reviewedTree','reviewSha256','notBefore','expiresAt'].every(k=>approval[k]===pin[k])&&
  approval.artifactSha256===pin.artifact.sha256&&
  (isolated||approval.registrationSha256===pin.registrationSha256&&approval.observationSha256===pin.observationSha256),'approval_scope_mismatch');
 const review=parse(reviewBytes);validateReview(review,pin,nowMs,isolated);
 if(!isolated){
  need(limited(registrationBytes)&&template270Hash(registrationBytes)===pin.registrationSha256,'registration_checksum');
  const observation=assertTemplate270ArtifactObservationBytes(observationBytes,pin.observationSha256);
  assertTemplate270ArtifactObservation({registrationBytes,observation,nowMs,registrationArtifactId:pin.registrationArtifactId,
   registrationArchiveSha256:pin.registrationArchiveSha256,expected:{commit:pin.reviewedCommit,tree:pin.reviewedTree,repositoryId:pin.repositoryId,
    runId:pin.artifact.workflowRunId,runAttempt:pin.artifact.runAttempt,bundleSha256:pin.artifact.sha256,
    artifactId:pin.artifact.id,archiveSha256:pin.artifact.archiveSha256}});
  const jobs=review.mainCi.jobsByRun[pin.artifact.workflowRunId];
  need(jobs.find(j=>j.name===RELEASE_SAFETY_JOB)?.id===observation.job.id,'registration_review_job_mismatch');
 }
 const contents=validateBundle(parse(bundleBytes),pin,isolated);
 // Release and closure authority are deliberately absent from the returned
 // view. In particular it contains neither executable files nor credentials.
 const proof=Object.freeze({status:'source-verified-only',isolated,reviewedCommit:pin.reviewedCommit,artifactSha256:pin.artifact.sha256,
  fileCount:pin.files.length,productionEligible:false,payloadExecuted:false,closureAuthorized:false,filesWritten:0});
 return Object.freeze({proof,filenames:TEMPLATE270_STANDALONE_FILES,readBytes(name){
  need(arguments.length===1&&contents.has(name),'source_file_not_admitted');
  return Buffer.from(contents.get(name),'base64');
 }});
}

export function requireTemplate270StandaloneProductionPin(){
 need(arguments.length===0,'invocation_invalid');
 need(PRODUCTION_PIN!==null,'production_binding_missing');
 return PRODUCTION_PIN;
}
// For a future independently qualified read-only observer. Candidate bytes
// are untrusted; their digest and CI records can only match a separately
// pinned anchor. Today absence of that anchor stops before inspecting them.
export function verifyTemplate270ReviewedStandaloneSource(input){
 const trusted=requireTemplate270StandaloneProductionPin();
 need(arguments.length===1&&keys(input,['reviewBytes','bundleBytes','approvalBytes','registrationBytes','observationBytes']),'invocation_invalid');
 return verify(input,trusted,{isolated:false,nowMs:Date.now()}).proof;
}
export function openTemplate270IsolatedStandaloneFixture(input,{nowMs=Date.now(),expectedPinSha256}={}){
 need(keys(input,['pinBytes','reviewBytes','bundleBytes','approvalBytes']),'fixture_input');
 need(sha256(expectedPinSha256)&&Buffer.isBuffer(input.pinBytes)&&input.pinBytes.length>0&&input.pinBytes.length<=MAX_BYTES&&
  template270Hash(input.pinBytes)===expectedPinSha256,'isolated_anchor_mismatch');
 return verify(input,parse(input.pinBytes),{isolated:true,nowMs});
}
export function verifyTemplate270IsolatedStandaloneFixture(input,options){
 return openTemplate270IsolatedStandaloneFixture(input,options).proof;
}

// An explicit fixture constructor. No real review metadata, production
// evidence, source credential, key, or proof is synthesized by this entry.
export function createTemplate270IsolatedStandaloneFixture({nowMs=Date.now(),files,bundleBytes:suppliedBundle}={}){
 need(Number.isSafeInteger(nowMs)&&nowMs>1,'fixture_time');
 need(files===undefined||suppliedBundle===undefined,'fixture_files');
 if(files!==undefined)need(files instanceof Map&&files.size===TEMPLATE270_STANDALONE_FILES.length&&
  TEMPLATE270_STANDALONE_FILES.every(f=>Buffer.isBuffer(files.get(f))&&files.get(f).length>0&&files.get(f).length<=MAX_SOURCE),'fixture_files');
 const packageInput=suppliedBundle===undefined?null:parse(suppliedBundle);
 const repository=RELEASE_REPOSITORY,historicalTarget=TEMPLATE270_TARGET,scope=TEMPLATE270_STANDALONE_SCOPE,
  reviewedCommit=packageInput?.reviewedCommit??'a'.repeat(40),reviewedTree=packageInput?.reviewedTree??'b'.repeat(40),
  prHead=(reviewedCommit==='c'.repeat(40)?'d':'c').repeat(40);
 if(packageInput)need(packageInput.kind==='isolated-source-bytes-fixture'&&Array.isArray(packageInput.files)&&
  packageInput.files.length===TEMPLATE270_STANDALONE_FILES.length,'fixture_bundle');
 const fileData=packageInput?.files??TEMPLATE270_STANDALONE_FILES.map(path=>{
  const bytes=files===undefined?Buffer.from('throw new Error('+JSON.stringify('Synthetic source cannot be executed: '+path)+');\n'):Buffer.from(files.get(path));
  return {path,mode:'100644',gitBlob:gitBlob(bytes),sha256:template270Hash(bytes),base64:bytes.toString('base64')};
 });
 const identity={schemaVersion:1,repository,scope,historicalTarget,reviewedCommit,reviewedTree};
 const bundleBytes=packageInput?Buffer.from(suppliedBundle):canonical({kind:'isolated-source-bytes-fixture',...identity,files:fileData});
 const artifact={name:TEMPLATE270_STANDALONE_ARTIFACT,id:500,workflowRunId:302,runAttempt:2,headSha:reviewedCommit,sha256:template270Hash(bundleBytes)};
 const ci=(head,event,branch,x)=>{
  const workflows=[['.github/workflows/ci.yml',RELEASE_REQUIRED_JOBS],['.github/workflows/release-toolchain.yml',[RELEASE_SAFETY_JOB]]];
  const repos={repository:{full_name:repository},head_repository:{full_name:repository}};
  const runs=workflows.map(([path],i)=>({id:x+i,head_sha:head,path,...repos,event,head_branch:branch,run_attempt:2,status:'completed',conclusion:'success'}));
  return {runs,jobsByRun:Object.fromEntries(runs.map((r,i)=>[r.id,workflows[i][1].map(name=>({name,status:'completed',conclusion:'success',run_attempt:r.run_attempt}))]))};
 };
 const mainCi=ci(reviewedCommit,'push','main',301),branch='synthetic-reviewed-source';
 const reviewBytes=canonical({kind:'isolated-ci-review-fixture',schemaVersion:1,repository,scope,historicalTarget,
  main:{head:reviewedCommit,tree:reviewedTree},pullRequest:{number:600,head:prHead,tree:reviewedTree,branch,ci:ci(prHead,'pull_request',branch,401)},mainCi,artifact});
 const time={notBefore:new Date(nowMs-1).toISOString(),expiresAt:new Date(nowMs+MAX_TTL-1).toISOString()},reviewSha256=template270Hash(reviewBytes);
 const approvalBytes=canonical({kind:'isolated-scope-approval-fixture',receiptId:'fixture-not-production',...identity,...time,
  reviewSha256,artifactSha256:artifact.sha256});
 const pinBytes=canonical({kind:ISOLATED_KIND,...identity,...time,approvalSha256:template270Hash(approvalBytes),reviewSha256,artifact,
  files:fileData.map(({base64,...row})=>row)});
 const result={pinBytes,reviewBytes,bundleBytes,approvalBytes};
 verify(result,parse(pinBytes),{nowMs,isolated:true});
 return result;
}
