// One reviewed, unbuilt card bridge. The original, hash-pinned ordinary
// publisher is not modified and its historical entry never admits this tool.
import * as fs from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {spawn,spawnSync} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {applicationPublicationServicePlan,ordinaryPublicationSteps,executeOrdinaryApplicationPublication} from './application-release-publish.mjs';
import {CARD_RECOVERY_TARGET as target,CARD_RECOVERY_BASELINE as baseline,CARD_RECOVERY_ORIGINAL_PR,assertInspectedCardRecoverySource,inspectReviewedCardRecoverySource} from './application-release-card-recovery-source.mjs';
import {ownedReleasePath} from './release-toolchain-source.mjs';
import {readBoundCardRetirementClosure} from './application-release-card-standby-recovery-policy.mjs';
import {withReviewedCardBridgeExecution} from './application-release-authority.mjs';
import {withApplicationPublicationLocks,withApplicationOrphanRecoveryLocks} from './online-release-retention-writer.mjs';
import {observeApplicationRelease} from './application-release-audit.mjs';
import {applicationPublicationProof} from './application-release-publication-proof.mjs';
import {readOnlineRetentionHistory} from './online-release-retention.mjs';
import {bookingHostRead,bookingHostWriteOnce,bookingHostSync,bookingHostEnvironment} from './booking-handoff-host-io.mjs';
import {captureProcessFact} from './check-production-runtime-supervision.mjs';
import {withApplicationCliLifetime} from './application-release-cli-lifetime.mjs';

const ROOT='/var/lib/faolla-application-publications',RELEASE='/var/lib/faolla-online-release';
const PUBLICATION=ROOT+'/'+target,OPERATION='/var/lib/faolla-maintenance/merchant-space/operation.lock';
const ENTRY='scripts/application-release-card-bridge-publish.mjs';
const need=(value,reason)=>{if(!value)throw Error('card_bridge_publication_'+reason);};
const hash=value=>createHash('sha256').update(value).digest('hex');
const now=()=>new Date().toISOString();
const exists=file=>{try{fs.lstatSync(file);return true;}catch(error){if(error.code!=='ENOENT')throw error;return false;}};
const state=()=>{try{return JSON.parse(bookingHostRead(RELEASE+'/'+target+'/state.json'));}catch(error){if(error.code==='ENOENT')return null;throw error;}};

export function cardBridgePublicationServicePlan(toolRevision){
 need(/^[a-f0-9]{40}$/.test(toolRevision??'')&&![target,baseline,CARD_RECOVERY_ORIGINAL_PR.head].includes(toolRevision),'tool');
 const source='/var/lib/faolla-online-code/'+toolRevision,entry=source+'/'+ENTRY;
 const ordinary=applicationPublicationServicePlan(target,baseline);
 return {source,entry,unit:ordinary.unit,properties:ordinary.properties.map(property=>
  property.startsWith('WorkingDirectory=')?'WorkingDirectory='+source:
   property.startsWith('ExecStopPost=')?'ExecStopPost=/usr/bin/node '+entry+' card-bridge-recover':property),
  command:['/usr/bin/node',entry,'card-bridge-run']};
}
function invocation(action,source){
 const proof=assertInspectedCardRecoverySource(source);
 need(proof.target===target&&proof.baseline===baseline&&proof.action==='card-bridge-'+action,'invocation');
 const plan=cardBridgePublicationServicePlan(proof.toolRevision);
 need(proof.tool.directory===plan.source&&fileURLToPath(import.meta.url)===plan.entry,'source');
 // The audit's authority immediately rechecks this same binding before doing
 // any acceptance work. Don't scan the entire history a third time in the
 // same audit process (its original 180-second deadline still applies).
 if(action!=='audit')readBoundCardRetirementClosure(proof,{bridgeRecovery:action==='recover'});
 return {...plan,inventorySha256:proof.application.inventorySha256};
}
function directory({create=false}={}){
 if(!exists(ROOT)){ownedReleasePath('/var/lib',{directory:true});fs.mkdirSync(ROOT,{mode:0o700});bookingHostSync('/var/lib');}
 ownedReleasePath(ROOT,{directory:true,privateMode:true});
 if(create||!exists(PUBLICATION)){fs.mkdirSync(PUBLICATION,{mode:0o700});bookingHostSync(ROOT);}
 ownedReleasePath(PUBLICATION,{directory:true,privateMode:true});return PUBLICATION;
}
function seal(root,name,value){
 const destination=root+'/'+name,temporary=destination+'.tmp-'+randomUUID(),text=JSON.stringify(value)+'\n';
 need(!exists(destination),'record_exists');bookingHostWriteOnce(temporary,text);
 need(!exists(destination),'record_exists');fs.renameSync(temporary,destination);bookingHostSync(root);
 need(bookingHostRead(destination)===text,'record_readback');
}
function jobLock(root,work,{optional=false}={}){
 ownedReleasePath(root,{directory:true,privateMode:true});const file=root+'/controller.lock';
 const fd=fs.openSync(file,fs.constants.O_RDWR|fs.constants.O_CREAT|fs.constants.O_NOFOLLOW,0o600);
 let open=true;const release=()=>{if(open){open=false;fs.closeSync(fd);}};
 try{
  const path=ownedReleasePath(file,{privateMode:true}),descriptor=fs.fstatSync(fd);need(path.dev===descriptor.dev&&path.ino===descriptor.ino,'job_lock_changed');
  const lock=spawnSync('flock',['--nonblock','3'],{stdio:['ignore','pipe','pipe',fd],env:bookingHostEnvironment(),timeout:10000});
  if(lock.status!==0||lock.signal||lock.error){release();if(optional)return null;throw Error('card_bridge_publication_already_running');}
  const result=work();if(result&&typeof result.then==='function')return result.finally(release);release();return result;
 }catch(error){try{release();}catch{}throw error;}
}
function logChild(plan,key,args,log,timeout,reason){
 const fd=fs.openSync(log,fs.constants.O_WRONLY|fs.constants.O_CREAT|fs.constants.O_EXCL|fs.constants.O_NOFOLLOW,0o600);
 try{
  const result=spawnSync('/usr/bin/node',[plan.source+'/scripts/'+key,...args],{cwd:plan.source,env:bookingHostEnvironment(),stdio:['ignore',fd,fd],timeout});
  need(result.status===0&&!result.signal&&!result.error,reason);
 }finally{fs.fsyncSync(fd);fs.closeSync(fd);}
}
export function assertCardBridgeHostPreflightReceipt(text){
 need(text===JSON.stringify({kind:'host-boot-stable',changed:false})+'\n','host_boot_receipt');
}
async function controllerChild(plan,args,log,timeout){
 const fd=fs.openSync(log,fs.constants.O_WRONLY|fs.constants.O_CREAT|fs.constants.O_EXCL|fs.constants.O_NOFOLLOW,0o600);
 try{
  const actor=spawn('/usr/bin/node',[plan.source+'/scripts/online-traffic-release.mjs',...args],{cwd:plan.source,env:bookingHostEnvironment(),stdio:['ignore',fd,fd]});
  const done=new Promise((resolve,reject)=>{actor.once('error',reject);actor.once('close',(code,signal)=>resolve({code,signal}));});
  let original;
  try{original=captureProcessFact(actor.pid);}catch(error){await done;if(!['ENOENT','ESRCH'].includes(error.code))throw error;throw Error('card_bridge_publication_controller_exited_before_witness');}
  let killer;
  const signal=value=>{try{const current=captureProcessFact(actor.pid);if(current.startTicks===original.startTicks&&current.uid===0)actor.kill(value);}catch(error){if(!['ENOENT','ESRCH'].includes(error.code))throw error;}};
  const timer=setTimeout(()=>{signal('SIGTERM');killer=setTimeout(()=>signal('SIGKILL'),15000);},timeout);
  try{const result=await done;need(result.code===0&&!result.signal,'controller_refused');}
  finally{clearTimeout(timer);clearTimeout(killer);}
 }finally{fs.fsyncSync(fd);fs.closeSync(fd);}
}
const readOnlyAudit=source=>withReviewedCardBridgeExecution({source,readOnly:true},()=>observeApplicationRelease(target));
function independentAudit(plan,attempt){
 const result=spawnSync('/usr/bin/node',[plan.entry,'card-bridge-audit'],{cwd:plan.source,env:bookingHostEnvironment(),encoding:'utf8',timeout:180000,maxBuffer:1048576});
 seal(attempt,'independent-audit-'+randomUUID()+'.json',{status:result.status,signal:result.signal??null,stdout:result.stdout??'',stderr:result.stderr??'',at:now()});
 need(result.status===0&&!result.signal&&!result.error,'independent_audit_unconfirmed');
 const proof=JSON.parse(result.stdout);
 need(proof.kind==='ordinary-application-release-readonly-verified'&&proof.target===target&&proof.baseline===baseline&&proof.mailEnabled===false,'independent_audit_identity');
 return proof;
}
async function recover(source){
 const plan=invocation('recover',source),current=state(),root=directory();
 if(!exists(OPERATION)&&current?.applicationCompletion?.status==='completed'&&current.status==='active'){
  const proof=await readOnlyAudit(source);
  if(!exists(root+'/completed.json'))jobLock(root,()=>{
   if(!exists(root+'/completed.json'))seal(root,'completed.json',{kind:'ordinary-application-publication-completed',target,baseline,proof,
    controllerReceiptRecoveredWithoutReplay:true,mailEnabled:false,at:now()});
  },{optional:true});
  return{kind:'ordinary-application-complete-no-replay',target,actualTarget:target,proof};
 }
 const {recoverApplicationPublicationUnderLock}=await import('./online-traffic-release.mjs');
 const recoverUnderLock=lock=>withReviewedCardBridgeExecution({lock,source},()=>recoverApplicationPublicationUnderLock(lock));
 const proof=exists(OPERATION)
  ?await withApplicationOrphanRecoveryLocks({target,cardBridge:source},recoverUnderLock)
  :await withApplicationPublicationLocks({target,action:'recover',cardBridge:source},recoverUnderLock);
 const result=proof.result??proof;
 seal(root,'recovery-'+randomUUID()+'.json',{kind:'ordinary-application-recovery-verified',target,sourceInventorySha256:plan.inventorySha256,...result,at:now()});
 return result;
}
async function run(source){
 const plan=invocation('run',source);
 need(state()===null&&!exists(PUBLICATION)&&!exists(OPERATION),'already_attempted');
 const root=directory({create:true});
 return jobLock(root,()=>{
  need(state()===null,'already_attempted');
  const selected=ordinaryPublicationSteps(target,baseline,null),attemptId=randomUUID(),attempt=root+'/attempt-'+attemptId;
  fs.mkdirSync(attempt,{mode:0o700});bookingHostSync(root);
  return executeOrdinaryApplicationPublication({target,
   admit:async()=>{
    const {review,originalMainReview,originalPrReview,toolRevision}=assertInspectedCardRecoverySource(source);
    seal(attempt,'admission.json',{kind:'ordinary-application-publication-admitted',target,baseline,attemptId,selected,review,
     inventorySha256:plan.inventorySha256,mailEnabled:false,at:now(),cardBridge:{toolRevision,originalMainReview,originalPrReview}});
    const log=attempt+'/host-boot.log';
    logChild(plan,'application-release-host-reboot.mjs',['card-bridge-preflight'],log,900000,'host_boot_recovery_unconfirmed');
    assertCardBridgeHostPreflightReceipt(bookingHostRead(log));
   },
   stage:async()=>{
    await controllerChild(plan,selected.stage,attempt+'/stage.log',1500000);
    need(state()?.status==='ready-no-database','stage_incomplete');
   },
   activate:async()=>{
    const args=ordinaryPublicationSteps(target,baseline,state()).activate;
    need(args?.[0]==='activate'&&args.length===2&&args[1]===target,'activation_state');
    await controllerChild(plan,args,attempt+'/activate.log',600000);
   },
   audit:()=>independentAudit(plan,attempt),
   complete:async proof=>{
    if(exists(root+'/completed.json')){
     const completed=JSON.parse(bookingHostRead(root+'/completed.json'));
     need(completed.target===target&&applicationPublicationProof(readOnlineRetentionHistory(),target).completionCertificates.includes(completed.proof.certificateSha256),'completion_changed');return;
    }
    seal(root,'completed.json',{kind:'ordinary-application-publication-completed',target,baseline,proof,mailEnabled:false,at:now()});
   },
   failed:async error=>seal(attempt,'controller-failure.json',{kind:'ordinary-application-controller-failed',target,attemptId,errorSha256:hash(String(error?.message)),originalFailureRetained:true,at:now()}),
   recover:async()=>{
    logChild(plan,'application-release-card-bridge-publish.mjs',['card-bridge-recover'],attempt+'/controller-recovery.log',1500000,'independent_recovery_unconfirmed');
    return{actualTarget:JSON.parse(bookingHostRead(RELEASE+'/active.json')).target};
   },
  });
 });
}
function start(source){
 const plan=invocation('start',source);
 need(!exists(PUBLICATION)&&state()===null&&!exists(OPERATION),'already_attempted');
 const args=['--no-block','--unit',plan.unit,'--collect',...plan.properties.flatMap(property=>['--property',property]),
  '--setenv=PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin','--setenv=HOME=/root','--setenv=PM2_HOME=/root/.pm2','--',...plan.command];
 const result=spawnSync('/usr/bin/systemd-run',args,{cwd:plan.source,env:bookingHostEnvironment(),encoding:'utf8',timeout:20000,maxBuffer:65536});
 need(result.status===0&&!result.signal&&!result.error,'service_start_unconfirmed');
 return{kind:'card-bridge-publication-service-started',target,toolRevision:source.toolRevision,unit:plan.unit,publicationCompleted:false};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await withApplicationCliLifetime(async()=>{
 const source=await inspectReviewedCardRecoverySource();
 if(source.action==='card-bridge-start')return start(source);
 if(source.action==='card-bridge-run')return run(source);
 if(source.action==='card-bridge-recover')return recover(source);
 if(source.action==='card-bridge-audit'){invocation('audit',source);return readOnlyAudit(source);}
 throw Error('card_bridge_publication_invocation');
}).then(value=>console.log(JSON.stringify(value)),error=>{
 console.error(JSON.stringify({kind:'card-bridge-publication-refused',code:/^[a-z_]{1,160}$/.test(error?.message??'')?error.message:'operation_unconfirmed',publicationCompleted:false}));process.exitCode=1;
});
