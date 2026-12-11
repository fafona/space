// A durable server-owned ordinary application publication. The same reviewed
// command is reusable; only the manifest/commit changes for the next release.
import * as fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {spawn,spawnSync} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {APPLICATION_RELEASE_MANIFEST} from './application-release-policy.mjs';
import {inspectPinnedExecutionSource,collectRemoteReleaseReview,assertReviewFresh,ownedReleasePath} from './release-toolchain-source.mjs';
import {withApplicationPublicationLocks,withApplicationOrphanRecoveryLocks} from './online-release-retention-writer.mjs';
import {observeApplicationRelease} from './application-release-audit.mjs';
import {applicationPublicationProof} from './application-release-publication-proof.mjs';
import {readOnlineRetentionHistory} from './online-release-retention.mjs';
import {bookingHostRead,bookingHostWriteOnce,bookingHostSync,bookingHostEnvironment} from './booking-handoff-host-io.mjs';
import {captureProcessFact} from './check-production-runtime-supervision.mjs';
import {withApplicationCliLifetime} from './application-release-cli-lifetime.mjs';
import {APPLICATION_RELEASE_TIMEOUT_SECONDS as TIMEOUT} from './application-release-timeouts.mjs';
const ROOT='/var/lib/faolla-application-publications',RELEASE='/var/lib/faolla-online-release';
const need=(value,reason)=>{if(!value)throw Error('application_publication_'+reason);};
const digest=value=>createHash('sha256').update(value).digest('hex');
const state=target=>{try{return JSON.parse(bookingHostRead(RELEASE+'/'+target+'/state.json'));}catch(error){if(error.code==='ENOENT')return null;throw error;}};
const protectedJournalOwners=new WeakMap();
export function applicationPublicationServicePlan(target,baseline){
 need(/^[a-f0-9]{40}$/.test(target??'')&&/^[a-f0-9]{40}$/.test(baseline??'')&&target!==baseline,'identity');
 const source='/var/lib/faolla-online-code/'+target,entry=source+'/scripts/application-release-publish.mjs';
 return {unit:'faolla-application-publish-'+target,source,entry,
  properties:['Type=oneshot','Restart=no','TimeoutStartSec='+TIMEOUT.publisherStart,'TimeoutStopSec='+TIMEOUT.publisherStop,'KillMode=control-group',
   'WorkingDirectory='+source,'StandardOutput=journal','StandardError=journal',
   'ExecStopPost=/usr/bin/node '+entry+' recover '+target+' '+baseline],
  command:['/usr/bin/node',entry,'run',target,baseline]};
}
export function applicationPublicationLaunchArguments(target,baseline){
 const plan=applicationPublicationServicePlan(target,baseline);
 return['--no-block','--unit',plan.unit,'--collect',...plan.properties.flatMap(value=>['--property',value]),
  '--setenv=PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin','--setenv=HOME=/root','--setenv=PM2_HOME=/root/.pm2','--',...plan.command];
}
export function ordinaryPublicationSteps(target,baseline,current){
 applicationPublicationServicePlan(target,baseline);
 if(current===null)return{stage:['stage-application',target,baseline],activate:['activate',target]};
 need(current?.target===target&&current.baseline===baseline,'continuation_identity');
 if(current.status==='preparing')return{stage:['finish-stage',target],activate:['activate',target]};
 if(current.status==='ready-no-database')return{stage:null,activate:['activate',target]};
 if(current.status==='active')return{stage:null,activate:current.applicationCompletion?.status==='completed'?null:['finish-application',target]};
 throw Error('application_publication_continuation_requires_review');
}
function invocation(action,target,baseline){
 const plan=applicationPublicationServicePlan(target,baseline);
 need(process.platform==='linux'&&process.getuid?.()===0&&process.execPath==='/usr/bin/node'&&
  process.argv.length===5&&process.argv[2]===action&&fileURLToPath(import.meta.url)===plan.entry&&process.cwd()===plan.source,'invocation');
 const source=inspectPinnedExecutionSource({revision:target,directory:plan.source});
 const manifest=JSON.parse(fs.readFileSync(plan.source+'/'+APPLICATION_RELEASE_MANIFEST,'utf8'));
 need(manifest.baseline===baseline,'baseline');
 const owned=Object.freeze({...plan,inventorySha256:source.inventorySha256});
 protectedJournalOwners.set(owned,{action,target,baseline});return owned;
}
function directory(target){
 if(!fs.existsSync(ROOT)){ownedReleasePath('/var/lib',{directory:true});fs.mkdirSync(ROOT,{mode:0o700});bookingHostSync('/var/lib');}
 ownedReleasePath(ROOT,{directory:true,privateMode:true});const result=ROOT+'/'+target;
 if(!fs.existsSync(result)){fs.mkdirSync(result,{mode:0o700});bookingHostSync(ROOT);}ownedReleasePath(result,{directory:true,privateMode:true});return result;
}
function seal(root,name,value){
 const destination=root+'/'+name,temporary=destination+'.tmp-'+randomUUID();
 need(!fs.existsSync(destination),'record_exists');
 bookingHostWriteOnce(temporary,JSON.stringify(value)+'\n');
 need(!fs.existsSync(destination),'record_exists');fs.renameSync(temporary,destination);bookingHostSync(root);
 need(bookingHostRead(destination)===JSON.stringify(value)+'\n','record_readback');
}
function journalRoot(root,authority){
 const owner=protectedJournalOwners.get(authority);
 if(owner){need(root===ROOT+'/'+owner.target,'journal_root');return owner;}
 // The reusable controller can only write its test-format artifacts to an
 // owned CI root, never substitute adapter operations on a protected path.
 const outer=process.env.FAOLLA_SLOT_OUTER_NETNS;
 need(typeof root==='string'&&/^\/var\/lib\/faolla-ordinary-slot-lab-[A-Za-z0-9]{6}\/(?:publication|rollback)\/journal(?![\s\S])/.test(root)&&
  process.platform==='linux'&&process.getuid?.()===0&&process.pid===1&&process.env.GITHUB_ACTIONS==='true'&&
  process.env.RUNNER_ENVIRONMENT==='github-hosted'&&process.env.RUNNER_OS==='Linux'&&/^net:\[\d+\]$/.test(outer??'')&&
  fs.readlinkSync('/proc/self/ns/net')!==outer,'journal_root');
 return null;
}
function journalIdentity(root,target,baseline,inventorySha256,authority,action){
 applicationPublicationServicePlan(target,baseline);
 need(/^[a-f0-9]{64}(?![\s\S])/.test(inventorySha256??''),'journal_inventory');
 const owner=journalRoot(root,authority);
 if(owner)need(owner.action===action&&owner.target===target&&owner.baseline===baseline&&authority.inventorySha256===inventorySha256,'journal_identity');
 ownedReleasePath(root,{directory:true,privateMode:true});
}
function assertReservedSlotRecord(value,baseline){
 if(value===undefined)return;
 need(value&&Object.keys(value).sort().join(',')==='port,rollbackPort,rollbackTarget'&&value.port===3111&&
  Number.isSafeInteger(value.rollbackPort)&&value.rollbackPort>=3103&&value.rollbackPort<=3110&&value.rollbackTarget===baseline,'reserved_slot_record');
}
const receiptHash=value=>typeof value==='string'&&/^[a-f0-9]{64}(?![\s\S])/.test(value);
function completionProofIdentity(proof,target,baseline){
 return proof?.kind==='ordinary-application-release-readonly-verified'&&proof.target===target&&proof.baseline===baseline&&
  receiptHash(proof.certificateSha256)&&receiptHash(proof.manifestSha256);
}
export async function assertExistingOrdinaryApplicationCompletion(completed,{target,baseline,proof},verifyRetention){
 need(completed?.kind==='ordinary-application-publication-completed'&&completed.target===target&&completed.baseline===baseline&&completed.mailEnabled===false&&
  completionProofIdentity(completed.proof,target,baseline)&&completionProofIdentity(proof,target,baseline)&&
  completed.proof.manifestSha256===proof.manifestSha256,'completion_changed');
 const persisted=completed.proof.reservedSlot,current=proof.reservedSlot;
 assertReservedSlotRecord(persisted,baseline);assertReservedSlotRecord(current,baseline);
 need(persisted===undefined?current===undefined:current!==undefined&&persisted.rollbackPort===current.rollbackPort,'completion_changed');
 need(await verifyRetention(completed)===true,'completion_changed');
}
function completionInCurrentRetention(completed,current){
 const {introduced,manifestSha256,completionCertificates}=applicationPublicationProof(readOnlineRetentionHistory(),completed.target);
 return introduced.rollback.target===completed.baseline&&manifestSha256===completed.proof.manifestSha256&&
  completionCertificates.includes(completed.proof.certificateSha256)&&
  (current===undefined||completionCertificates.includes(current.applicationCompletion?.certificateSha256));
}
export function assertOrdinaryApplicationRecoveryTarget(result,{target,baseline}){
 need(typeof result?.actualTarget==='string'&&[target,baseline].includes(result.actualTarget),'independent_recovery_unconfirmed');
 return result;
}
export function readOrdinaryApplicationPublicationRecord(root,name,authority){
 journalRoot(root,authority);
 ownedReleasePath(root,{directory:true,privateMode:true});
 need(typeof name==='string'&&/^(?:completed\.json|recovery-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.json)(?![\s\S])/.test(name),'record_name');
 const persisted=bookingHostRead(root+'/'+name,{binary:true}),value=JSON.parse(persisted.toString('utf8'));
 need(persisted.equals(Buffer.from(JSON.stringify(value)+'\n')),'record_encoding');
 return {value,sha256:digest(persisted)};
}
export function ordinaryApplicationCompletionRecord({target,baseline,proof,recovered=false}){
 need(completionProofIdentity(proof,target,baseline),'completion_proof_identity');
 assertReservedSlotRecord(proof?.reservedSlot,baseline);
 // The event records audit completion, not the later journal write. Storage
 // maintenance requires the receipt and its attested proof to bind one time.
 const at=proof.at,parsed=typeof at==='string'&&at.length===24?Date.parse(at):NaN;
 need(Number.isFinite(parsed)&&parsed<=Date.now()&&new Date(parsed).toISOString()===at,'completion_proof_time');
 return{kind:'ordinary-application-publication-completed',target,baseline,proof,
  ...(recovered?{controllerReceiptRecoveredWithoutReplay:true}:{}),mailEnabled:false,at};
}
function completeRecord(root,context){
 seal(root,'completed.json',ordinaryApplicationCompletionRecord(context));
}
export function writeOrdinaryApplicationRecoveryRecord({root,target,baseline,inventorySha256,result,authority}){
 journalIdentity(root,target,baseline,inventorySha256,authority,'recover');
 need(result?.target===target&&[target,baseline].includes(result.actualTarget),'recovery_identity');
 assertReservedSlotRecord(result.reservedSlot,baseline);
 if(result.reservedSlot)need(result.actualTarget===baseline&&result.oldVersionsAndEvidenceRetained===true,'reserved_recovery_identity');
 const name='recovery-'+randomUUID()+'.json';
 seal(root,name,{kind:'ordinary-application-recovery-verified',target,sourceInventorySha256:inventorySha256,...result,at:new Date().toISOString()});
 return name;
}
function jobLock(root,work,{optional=false}={}){
 ownedReleasePath(root,{directory:true,privateMode:true});const file=root+'/controller.lock';
 const fd=fs.openSync(file,fs.constants.O_RDWR|fs.constants.O_CREAT|fs.constants.O_NOFOLLOW,0o600);
 let opened=true;const release=()=>{if(opened){opened=false;fs.closeSync(fd);}};
 try{
  const st=ownedReleasePath(file,{privateMode:true}),opened=fs.fstatSync(fd);need(st.dev===opened.dev&&st.ino===opened.ino,'job_lock_changed');
  const locked=spawnSync('flock',['--nonblock','3'],{stdio:['ignore','pipe','pipe',fd],env:bookingHostEnvironment(),timeout:10000});
  if(locked.status!==0||locked.signal||locked.error){release();if(optional)return null;throw Error('application_publication_already_running');}
  const result=work();if(result&&typeof result.then==='function')return result.finally(release);release();return result;
 }catch(error){try{release();}catch{}throw error;}
}
async function child(source,args,log,timeoutMs){
 const fd=fs.openSync(log,fs.constants.O_WRONLY|fs.constants.O_CREAT|fs.constants.O_EXCL|fs.constants.O_NOFOLLOW,0o600);
 try{
  const {waitForApplicationReleaseChild}=await import('./application-release-child-supervision.mjs');
  const actor=spawn('/usr/bin/node',[source+'/scripts/online-traffic-release.mjs',...args],{cwd:source,env:bookingHostEnvironment(),stdio:['ignore',fd,fd]});
  return await waitForApplicationReleaseChild(actor,{captureIdentity:captureProcessFact,timeoutMs});
 }finally{fs.fsyncSync(fd);fs.closeSync(fd);}
}

export async function executeOrdinaryApplicationPublication(operations){
 await operations.admit();
 try{
  await operations.stage();await operations.activate();
  const proof=await operations.audit();await operations.complete(proof);return proof;
 }catch(error){
  // Evidence failure must not prevent the independently authorized recovery
  // from checking a possibly switched release. It still prevents completion.
  let failureRecordUnavailable=false,failureRecordError;
  try{await operations.failed(error);}catch(recordError){failureRecordUnavailable=true;failureRecordError=recordError;}
  const recovered=await operations.recover();
  if(failureRecordUnavailable)throw Error('application_publication_failure_record_unconfirmed',{cause:failureRecordError});
  // A verified rollback is safe, but is not a successful publication.
  if(recovered.actualTarget===operations.target){const proof=await operations.audit();await operations.complete(proof);return proof;}
  throw Error('application_publication_recovered_not_published');
 }
}

// The protected caller supplies the original audit result and fixed journal
// operations. This orchestration seam grants no filesystem or release authority.
export async function completeRecoveredOrdinaryApplicationPublication({target,baseline,result,preserveRecovery,
 readState,readActive,operationExists,readCompleted,verifyRetention,withControllerLock,writeCompletion}){
 applicationPublicationServicePlan(target,baseline);
 assertOrdinaryApplicationRecoveryTarget(result,{target,baseline});
 need(result.target===target,'recovery_identity');
 // Preserve the original recovery before attempting any completion receipt,
 // including when it verified a rollback or the parent still owns its lock.
 if(preserveRecovery)await preserveRecovery(result);
 if(result.actualTarget!==target)return {completed:false,reason:'baseline'};
 const proof=result.proof,record=ordinaryApplicationCompletionRecord({target,baseline,proof,recovered:true});
 need(Number.isSafeInteger(proof.workerPid)&&proof.workerPid>0&&proof.savedProcessConfigurationVerified===true&&
  proof.rollbackRetained===true&&proof.otherProcessesUnchanged===true&&proof.businessDataWrittenByAudit===false&&proof.mailEnabled===false,'completion_proof_identity');
 const current=()=>{
  need(!operationExists(),'completion_operation_pending');
  const value=readState(),active=readActive();
  need(value?.target===target&&value.baseline===baseline&&value.status==='active'&&
   value.applicationManifestSha256===proof.manifestSha256&&value.applicationCompletion?.status==='completed'&&
   value.applicationCompletion.workerPid===proof.workerPid&&receiptHash(value.applicationCompletion.certificateSha256)&&
   typeof value.name==='string'&&value.name.length>0&&typeof value.directory==='string'&&value.directory.length>0&&Number.isSafeInteger(value.port)&&value.port>0&&
   ['target','name','directory','port'].every(key=>value[key]===active?.[key]),'completion_changed');
  return value;
 };
 const identity=value=>JSON.stringify([value.target,value.baseline,value.status,value.name,value.directory,value.port,
  value.applicationManifestSha256,value.applicationCompletion]);
 const verifyExisting=async(completed,before)=>{
  await assertExistingOrdinaryApplicationCompletion(completed,{target,baseline,proof},value=>verifyRetention(value,before));
  need(identity(current())===identity(before),'completion_changed');
 };
 const before=current(),existing=readCompleted();
 // An existing receipt must still be verified when a parent owns the lock.
 if(existing!==undefined){await verifyExisting(existing,before);return {completed:true};}
 const completed=await withControllerLock(async()=>{
  const before=current(),existing=readCompleted();
  if(existing!==undefined)await verifyExisting(existing,before);
  else{
   need(await verifyRetention(record,before)===true,'completion_changed');
   need(identity(current())===identity(before),'completion_changed');
   await writeCompletion(record);
  }
  return true;
 });
 need(completed===true||completed===null,'completion_lock_unconfirmed');
 return completed===true?{completed:true}:{completed:false,reason:'controller-held'};
}

function completeRecoveryReceipt(plan,root,target,baseline,result,{recordRecovery=false}={}){
 journalIdentity(root,target,baseline,plan.inventorySha256,plan,'recover');
 return completeRecoveredOrdinaryApplicationPublication({target,baseline,result,
  preserveRecovery:recordRecovery?value=>writeOrdinaryApplicationRecoveryRecord({root,target,baseline,
   inventorySha256:plan.inventorySha256,result:value,authority:plan}):undefined,
  readState:()=>state(target),readActive:()=>JSON.parse(bookingHostRead(RELEASE+'/active.json')),
  operationExists:()=>fs.existsSync('/var/lib/faolla-maintenance/merchant-space/operation.lock'),
  readCompleted:()=>fs.existsSync(root+'/completed.json')?readOrdinaryApplicationPublicationRecord(root,'completed.json',plan).value:undefined,
  verifyRetention:completionInCurrentRetention,
  withControllerLock:work=>jobLock(root,work,{optional:true}),
  writeCompletion:()=>completeRecord(root,{target,baseline,proof:result.proof,recovered:true}),
 });
}

export async function recoverOrdinaryApplicationPublication(target,baseline){
 const plan=invocation('recover',target,baseline),current=state(target),root=directory(target);
 const operation='/var/lib/faolla-maintenance/merchant-space/operation.lock';
 if(!fs.existsSync(operation)&&current?.applicationCompletion?.status==='completed'&&current.status==='active'){
  const proof=await observeApplicationRelease(target);
  const result={kind:'ordinary-application-complete-no-replay',target,actualTarget:target,proof};
  await completeRecoveryReceipt(plan,root,target,baseline,result);
  return result;
 }
 const {recoverApplicationPublicationUnderLock}=await import('./online-traffic-release.mjs');
 const proof=fs.existsSync(operation)
  ?await withApplicationOrphanRecoveryLocks({target},lock=>recoverApplicationPublicationUnderLock(lock))
  :await withApplicationPublicationLocks({target,action:'recover'},lock=>recoverApplicationPublicationUnderLock(lock));
 const result=proof.result??proof;
 await completeRecoveryReceipt(plan,root,target,baseline,result,{recordRecovery:true});
 return result;
}

// The protected host entry and the isolated integration lab use the same
// locked, durable coordinator. Only host operations differ; the CLI still
// requires its fixed production invocation and never accepts adapter inputs.
export async function runJournaledOrdinaryApplicationPublication({root,target,baseline,inventorySha256,readState,review,
 afterAdmission,stage,activate,audit,verifyExistingCompletion,recover,authority}){
 journalIdentity(root,target,baseline,inventorySha256,authority,'run');
 return jobLock(root,()=>{
 const selected=ordinaryPublicationSteps(target,baseline,readState()),attemptId=randomUUID(),directory=root+'/attempt-'+attemptId;
 const attempt=Object.freeze({attemptId,directory});
 fs.mkdirSync(directory,{mode:0o700});bookingHostSync(root);
 return executeOrdinaryApplicationPublication({target,
  admit:async()=>{const approved=await review();seal(directory,'admission.json',{kind:'ordinary-application-publication-admitted',target,baseline,attemptId,selected,review:approved,inventorySha256,mailEnabled:false,at:new Date().toISOString()});
   await afterAdmission?.(attempt);
  },
  stage:async()=>{
   const args=ordinaryPublicationSteps(target,baseline,readState()).stage;
   if(args)await stage(args,attempt);
   need(['ready-no-database','active'].includes(readState()?.status),'stage_incomplete');
  },
  activate:async()=>{const args=ordinaryPublicationSteps(target,baseline,readState()).activate;if(args)await activate(args,attempt);},
  audit,
  complete:async proof=>{
   if(fs.existsSync(root+'/completed.json')){
    await assertExistingOrdinaryApplicationCompletion(readOrdinaryApplicationPublicationRecord(root,'completed.json',authority).value,
     {target,baseline,proof},verifyExistingCompletion);return;
   }
   completeRecord(root,{target,baseline,proof});
  },
  failed:async error=>seal(directory,'controller-failure.json',{kind:'ordinary-application-controller-failed',target,attemptId,errorSha256:digest(String(error?.message)),originalFailureRetained:true,at:new Date().toISOString()}),
  recover:async()=>assertOrdinaryApplicationRecoveryTarget(await recover(attempt),{target,baseline}),
 });});
}

export async function runOrdinaryApplicationPublication(target,baseline){
 const plan=invocation('run',target,baseline),root=directory(target);
 return runJournaledOrdinaryApplicationPublication({root,target,baseline,inventorySha256:plan.inventorySha256,readState:()=>state(target),authority:plan,
  review:async()=>{const review=await collectRemoteReleaseReview(target);assertReviewFresh(review,target);return review;},
  afterAdmission:({directory})=>{
   const log=directory+'/host-boot.log',fd=fs.openSync(log,fs.constants.O_WRONLY|fs.constants.O_CREAT|fs.constants.O_EXCL|fs.constants.O_NOFOLLOW,0o600);
   try{const result=spawnSync('/usr/bin/node',[plan.source+'/scripts/application-release-host-reboot.mjs','reconcile'],{cwd:plan.source,env:bookingHostEnvironment(),stdio:['ignore',fd,fd],timeout:TIMEOUT.hostBoot*1000});need(result.status===0&&!result.signal&&!result.error,'host_boot_recovery_unconfirmed');}finally{fs.fsyncSync(fd);fs.closeSync(fd);}
  },
  stage:(args,{directory})=>child(plan.source,args,directory+'/stage.log',TIMEOUT.stage*1000),
  activate:(args,{directory})=>child(plan.source,args,directory+'/activate.log',TIMEOUT.activate*1000),
  audit:()=>observeApplicationRelease(target),
  verifyExistingCompletion:completionInCurrentRetention,
  recover:async({directory})=>{
   // A fresh node has the immutable recovery invocation, independent of this
   // controller's event loop, argv and failed child's operation token.
   const log=directory+'/controller-recovery.log',fd=fs.openSync(log,fs.constants.O_WRONLY|fs.constants.O_CREAT|fs.constants.O_EXCL|fs.constants.O_NOFOLLOW,0o600);
   try{const result=spawnSync('/usr/bin/node',[plan.entry,'recover',target,baseline],{cwd:plan.source,env:bookingHostEnvironment(),stdio:['ignore',fd,fd],timeout:TIMEOUT.recovery*1000});need(result.status===0&&!result.signal&&!result.error,'independent_recovery_unconfirmed');}
   finally{fs.fsyncSync(fd);fs.closeSync(fd);}
   const current=JSON.parse(bookingHostRead(RELEASE+'/active.json'));return{actualTarget:current.target};
  },
 });
}

export async function startOrdinaryApplicationPublication(target,baseline){
 const plan=invocation('start',target,baseline),review=await collectRemoteReleaseReview(target);assertReviewFresh(review,target);
 ordinaryPublicationSteps(target,baseline,state(target));
 const args=applicationPublicationLaunchArguments(target,baseline);
 const result=spawnSync('systemd-run',args,{cwd:plan.source,env:bookingHostEnvironment(),encoding:'utf8',timeout:20000,maxBuffer:65536});
 need(result.status===0&&!result.signal&&!result.error,'service_start_unconfirmed');
 return{kind:'ordinary-application-publication-service-started',target,baseline,unit:plan.unit,source:plan.source,sshDisconnectSafe:true,publicationCompleted:false};
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
 const [action,target,baseline,...extra]=process.argv.slice(2);
 const run=action==='start'?startOrdinaryApplicationPublication:action==='run'?runOrdinaryApplicationPublication:action==='recover'?recoverOrdinaryApplicationPublication:null;
 if(!run||extra.length)throw Error('application_publication_invocation');
 await withApplicationCliLifetime(()=>run(target,baseline)).then(value=>console.log(JSON.stringify(value)),error=>{console.error(JSON.stringify({kind:'ordinary-application-publication-refused',code:/^[a-z_]{1,160}$/.test(error?.message??'')?error.message:'operation_unconfirmed',publicationCompleted:false}));process.exitCode=1;});
}
