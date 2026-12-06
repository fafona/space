// First-class worker-only successor. Does not route/rebuild the website, edit
// the original gate/certificate, execute activation SQL, or enable email.
import * as fs from 'node:fs';import path from 'node:path';import {randomUUID} from 'node:crypto';import {spawnSync} from 'node:child_process';import {fileURLToPath} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
import {withReviewedRetainedBookingExecution,reviewedBookingExecution} from './release-toolchain-authority.mjs';
import {collectRemoteReleaseReview,inspectPinnedExecutionSource,ownedReleasePath} from './release-toolchain-source.mjs';
import {withOnlineRetentionLocks,assertOnlineRetentionHeldLocks,createOnlineRetentionJournal,withBookingWorkerDatabaseLocks,archiveBookingWorkerDatabaseOperation,releaseBookingWorkerDatabaseOperation,withBookingWorkerApplicationLocks,archiveBookingWorkerApplicationOperation,releaseBookingWorkerApplicationOperation} from './online-release-retention-writer.mjs';
import {WORKER_DATABASE_INCIDENT as DATABASE,workerDatabaseIncidentSha256} from './release-toolchain-worker-database-contract.mjs';
import {WORKER_APPLICATION_INCIDENT as APPLICATION_INCIDENT,workerApplicationIncidentSha256} from './release-toolchain-worker-application-contract.mjs';
import {readOnlineRetentionHistory,buildOnlineRetentionPreparation,buildOnlineRetentionReceipt} from './online-release-retention.mjs';
import {retentionHash,inspectOnlineRetentionWindow} from './online-release-retention-policy.mjs';
import {assertBookingWorkerReleaseCompletion,assertBookingWorkerOnlyDelta,assertBookingWorkerExecutionRevision} from './release-toolchain-worker-release-contract.mjs';
import {verifyWorkerEntryCiArtifact} from './release-toolchain-worker-release-ci.mjs';
import {collectFormalBookingPm2Registry} from './release-toolchain-pm2-observation.mjs';
import {normalizeRetirementProcess} from './online-release-retirement.mjs';
import {captureProcessFact} from './check-production-runtime-supervision.mjs';
import {stablePm2RegistryRow,assertCompletePm2DumpSet} from './release-toolchain-pm2-transition.mjs';
import {activeBookingWorkerObservation,waitForActiveBookingWorkerSettlement} from './release-toolchain-active-generation-worker-settlement.mjs';
import {bookingReadyWorkerConfiguration,assertBookingReadyWorkerRawTransition} from './booking-ready-worker.mjs';
import {bookingLegacyRpcExpected} from './booking-handoff-legacy.mjs';
import {assertBookingAtomicWorkerEnvironment,assertBookingAtomicWorkerGate} from './booking-atomic-worker.mjs';
import {ordinarySlotConsecutiveWorkerCycles} from './application-release-slot-worker.mjs';
import {captureTrustedPython,verifyTrustedPython} from './production-maintenance-trusted-python.mjs';
import {capturePm2DumpTarget,persistPm2Dump,verifyPm2Dump,inspectPm2Registry} from './production-maintenance-pm2-adapter.mjs';
import {observeBookingReadyApplication} from './booking-ready-backup.mjs';
import {WEB_RELEASE_FILES,WEB_RELEASE_PROXY,WEB_RELEASE_MARKER} from './web-presentation-release-policy.mjs';
import {bookingHostRead,bookingHostWriteOnce,bookingHostSync} from './booking-handoff-host-io.mjs';
import {canonicalJson,sha256,requireToolchain as need} from './release-toolchain-contracts.mjs';
import {proveRecoveryTargets} from './release-toolchain-recovery-probe.mjs';
import {withRetainedApplicationAttestation} from './release-toolchain-application-attestation.mjs';
import {withPinnedFormalPm2Process} from './release-toolchain-proc-witness.mjs';
const C='f274ad615550c83717aa7af2ad32339608e6f8aa',OLD='09f1c93c6d0fdf7eb78da12832cd5b9b57653d46',NAME='merchant-space-booking-atomic-'+C.slice(0,12),ROOT='/var/lib/faolla-booking-worker-releases',HANDOFF='/var/lib/faolla-booking-handoff/'+C,RELEASE='/var/lib/faolla-online-release';
const PUB='/var/lib/faolla-booking-active-publications/'+C+'/4ed45a51-f484-4fc5-8dfc-45495389de12';
const same=(a,b)=>need(isDeepStrictEqual(a,b),'observation_mismatch'),read=p=>JSON.parse(bookingHostRead(p)),seal=(d,n,v)=>bookingHostWriteOnce(d+'/'+n,canonicalJson(v)+'\n'),pause=ms=>new Promise(r=>setTimeout(r,ms));
const source=path.dirname(path.dirname(fileURLToPath(import.meta.url))),revision=path.basename(source);
function invocation(ordinary=false){need(process.platform==='linux'&&process.getuid?.()===0&&process.execPath==='/usr/bin/node'&&source==='/var/lib/faolla-online-code/'+revision&&/^[a-f0-9]{40}$/.test(revision)&&process.cwd()===source&&process.argv.length===3&&process.argv[2]==='publish','unsupported_runtime');same(captureProcessFact(process.pid).commandLine,['/usr/bin/node',source+'/scripts/'+(ordinary?'application-release-worker-entry.mjs':'release-toolchain-worker-release-entry.mjs'),'publish']);}
function raw(pid){return Object.fromEntries(fs.readFileSync('/proc/'+pid+'/environ','utf8').split('\0').filter(Boolean).map(row=>{const i=row.indexOf('=');need(i>0,'evidence_invalid');return[row.slice(0,i),row.slice(i+1)];}));}
function identity(pid){const p='/proc/'+pid,text=fs.readFileSync(p+'/stat','utf8'),parts=text.slice(text.lastIndexOf(')')+2).trim().split(/\s+/);need(fs.lstatSync(p).uid===0&&parts[0]!=='Z','owned_resource_changed');return{pid,uid:0,startTicks:parts[19],parentPid:Number(parts[1]),cwd:fs.realpathSync(p+'/cwd'),executable:fs.realpathSync(p+'/exe'),commandSha256:sha256(fs.readFileSync(p+'/cmdline')),environmentSha256:sha256(fs.readFileSync(p+'/environ'))};}
function peer(pid){const p=identity(pid),st=fs.statSync('/proc/'+pid+'/exe',{bigint:true});return{pid,uid:0,startTicks:p.startTicks,bootId:fs.readFileSync('/proc/sys/kernel/random/boot_id','utf8').trim(),executable:p.executable,executableIdentity:['dev','ino','size','mtimeNs','ctimeNs','nlink','uid','mode'].map(k=>String(st[k])).join(':')};}
export function bookingWorkerProtectedFilePlan(){
 return [...[RELEASE+'/active.json',RELEASE+'/'+C+'/state.json',HANDOFF+'/worker-enabled.json',HANDOFF+'/worker-runtime.json',PUB+'/publication-completed.json'].map(file=>({file,privateMode:true})),
  ...[...WEB_RELEASE_FILES.map(name=>WEB_RELEASE_PROXY+'/'+name),WEB_RELEASE_MARKER].map(file=>({file,privateMode:false}))];
}
function physical(){
 const snapshot=collectFormalBookingPm2Registry(),worker=snapshot.rows.find(v=>v.name===NAME);need(worker?.pm_id===27&&worker.pid>0&&worker.pm2_env.status==='online','operation_unconfirmed');assertBookingAtomicWorkerEnvironment(worker.pm2_env.env);assertBookingAtomicWorkerEnvironment(raw(worker.pid));
 const protectedHost={files:Object.fromEntries(bookingWorkerProtectedFilePlan().map(({file,privateMode})=>[file,sha256(bookingHostRead(file,{privateMode}))])),application:observeBookingReadyApplication(),daemon:snapshot.daemonPeer,others:snapshot.rows.filter(v=>v.name!==NAME).map(v=>({row:stablePm2RegistryRow(v),...(v.pid>0?{identity:identity(v.pid)}:{})}))};
 return{snapshot,worker,processes:snapshot.rows.map(normalizeRetirementProcess).sort((a,b)=>a.pmId-b.pmId),workerIdentity:identity(worker.pid),protectedHost,protectedHostSha256:sha256(canonicalJson(protectedHost)),raw:raw(worker.pid),configured:bookingReadyWorkerConfiguration(worker.pm2_env)};
}
export {physical as observeBookingWorkerPhysical};
async function verifyBefore(){
 need(revision!==OLD,'source_changed');const prior='/var/lib/faolla-online-code/'+OLD;
 same(inspectPinnedExecutionSource({revision:OLD,directory:prior}).inventorySha256,'6dff49fd554033c8c0d626e833a612370843e92ead5e47ce51fc96f9d9f9ccea');
 const receipt=read(PUB+'/publication-completed.json');need(receipt.toolRevision===OLD&&receipt.certificateSha256==='c4c3ec223af9e6af4d33f1fd7b54517310fdc8e25257b255a9b1223cb24505e7'&&receipt.mailEnabled===false,'evidence_invalid');
 let databaseContinuation=null,databasePreflight=null;
 if(readOnlineRetentionHistory().headSha256===APPLICATION_INCIDENT.head){
  const scope=await import('./release-toolchain-worker-application.mjs');databaseContinuation=await scope.observeWorkerApplicationIncident();await scope.verifyWorkerApplicationPublicRoute(databaseContinuation);databasePreflight=await scope.probeWorkerApplicationBeforeRestart(source,physical().raw);
 }else if(readOnlineRetentionHistory().headSha256===DATABASE.head){
  const scope=await import('./release-toolchain-worker-database.mjs');databaseContinuation=await scope.observeWorkerDatabaseIncident();await scope.verifyWorkerDatabasePublicRoute(databaseContinuation);databasePreflight=await scope.probeWorkerDatabaseBeforeRestart(source,physical().raw);
 }else await(await import('file://'+prior+'/scripts/release-toolchain-active-generation-publication.mjs')).auditReleasedActiveBookingPublication(receipt);
 const review=await collectRemoteReleaseReview(revision),ci=await verifyWorkerEntryCiArtifact({revision,review,file:'/var/lib/faolla-booking-worker-admissions/'+revision+'/ci-evidence.zip',source});
 return{application:observeBookingReadyApplication(),workerReleaseAdmission:{receipt,review,ci,priorHistoryHead:readOnlineRetentionHistory().headSha256,databaseContinuation,databasePreflight}};
}
function withWorkerReleaseLocks(authority,work){
 const continuation=authority.prepared.workerReleaseAdmission.databaseContinuation;
 if(continuation?.kind==='booking-worker-application-incident-observed'){need(continuation.incidentSha256===workerApplicationIncidentSha256(),'scope_changed');return withBookingWorkerApplicationLocks({toolRevision:revision},work);}
 if(continuation){need(continuation.incidentSha256===workerDatabaseIncidentSha256(),'scope_changed');return withBookingWorkerDatabaseLocks({toolRevision:revision},work);}
 return withOnlineRetentionLocks(work);
}
async function verifyApplicationWorkerPreparation(){
 const history=readOnlineRetentionHistory(),prior=history.entries.at(-1),actual=physical();
 need(prior?.kind==='booking-worker'&&prior.active.target===C&&prior.toolRevision!==revision,'scope_changed');
 same(actual.processes,prior.processes);same(actual.protectedHostSha256,prior.workerRelease.protectedHostSha256);
 const gate=read(HANDOFF+'/worker-enabled.json');
 assertBookingAtomicWorkerGate({gate,history,actualActive:read(RELEASE+'/active.json'),current:actual.processes,toolRevision:gate.toolRevision});
 assertBookingWorkerExecutionRevision({gate,history,toolRevision:prior.toolRevision});
 const priorSource=inspectPinnedExecutionSource({revision:prior.toolRevision,directory:'/var/lib/faolla-online-code/'+prior.toolRevision});
 same(priorSource.inventorySha256,prior.workerRelease.inventorySha256);
 const review=await collectRemoteReleaseReview(revision),ci=await verifyWorkerEntryCiArtifact({revision,review,file:'/var/lib/faolla-booking-worker-admissions/'+revision+'/ci-evidence.zip',source});
 return{application:observeBookingReadyApplication(),workerReleaseAdmission:{receipt:read(PUB+'/publication-completed.json'),review,ci,priorHistoryHead:history.headSha256,
  priorWorkerToolRevision:prior.toolRevision,ordinaryApplicationPreparation:true,databaseContinuation:null,databasePreflight:null}};
}
function held(lock,authority,window){assertOnlineRetentionHeldLocks(lock);need(reviewedBookingExecution(revision)===authority,'source_changed');if(window)need(Date.now()>=Date.parse(window.startedAt)&&Date.now()<Date.parse(window.deadlineAt),'evidence_stale');}
export async function publishBookingWorkerSuccessor(){
 return publishWorker(false);
}
export async function publishApplicationCompatibleBookingWorker(){return publishWorker(true);}
async function publishWorker(ordinary){
 invocation(ordinary);return withReviewedRetainedBookingExecution({applicationRevision:C,preparationRevision:OLD,verifyPreparation:ordinary?verifyApplicationWorkerPreparation:verifyBefore},authority=>withRetainedApplicationAttestation(()=>withWorkerReleaseLocks(authority,async(lock,lockContext)=>{
  held(lock,authority);const history=readOnlineRetentionHistory(),prior=history.entries.at(-1),databaseContinuation=authority.prepared.workerReleaseAdmission.databaseContinuation,applicationContinuation=databaseContinuation?.kind==='booking-worker-application-incident-observed',incident=applicationContinuation?APPLICATION_INCIDENT:DATABASE;same(history.headSha256,authority.prepared.workerReleaseAdmission.priorHistoryHead);
  if(ordinary)need(prior.kind==='booking-worker'&&prior.toolRevision===authority.prepared.workerReleaseAdmission.priorWorkerToolRevision,'scope_changed');
  else need(prior.kind===(databaseContinuation?'booking-worker':'booking-handoff')&&prior.toolRevision===(databaseContinuation?incident.tool:OLD),'scope_changed');
  const original=physical();same(original.processes,prior.processes);const gateText=bookingHostRead(HANDOFF+'/worker-enabled.json'),gate=JSON.parse(gateText),startedAt=new Date().toISOString(),window=lockContext?.window??{id:randomUUID(),startedAt,deadlineAt:new Date(Date.parse(startedAt)+600000).toISOString()};
  const r={version:1,kind:'booking-worker-source-only',candidate:C,toolRevision:revision,priorToolRevision:prior.toolRevision,priorWorker:original.processes.find(p=>p.name===NAME),gateSha256:sha256(gateText),publicationCertificateSha256:gate.certificateSha256,inventorySha256:authority.tool.inventorySha256,nativeEvidenceSha256:sha256(canonicalJson(authority.prepared.workerReleaseAdmission.ci)),protectedHostSha256:original.protectedHostSha256,window,mailEnabled:false};
  const before={...Object.fromEntries(['version','policy','legacySha256','rollingHeadSha256','rollingHistorySha256','active','rollback','victim'].map(k=>[k,structuredClone(prior[k])])),kind:'booking-worker',sequence:history.entries.length+1,previousSha256:history.headSha256,toolRevision:revision,workerRelease:r,processes:original.processes,workerIdentity:original.workerIdentity,protectedHostSha256:original.protectedHostSha256,persistenceSha256:null};
  if(!fs.existsSync(ROOT)){ownedReleasePath('/var/lib',{directory:true});fs.mkdirSync(ROOT,{mode:0o700});bookingHostSync('/var/lib');}ownedReleasePath(ROOT,{directory:true,privateMode:true});const directory=ROOT+'/'+revision;need(!fs.existsSync(directory),'attempt_replay_forbidden');fs.mkdirSync(directory,{mode:0o700});bookingHostSync(ROOT);
  const preparedAt=new Date().toISOString(),recovery={version:2,process:null},preparation=buildOnlineRetentionPreparation(before,recovery,history,preparedAt),journal=createOnlineRetentionJournal(history);let mutationPossible=false,phase='preflight',committed=null;
  const check=()=>{held(lock,authority,window);same(bookingHostRead(HANDOFF+'/worker-enabled.json'),gateText);same(physical().protectedHostSha256,original.protectedHostSha256);};
  try{
   check();seal(directory,'admission.json',{kind:'booking-worker-release-admitted',revision,inventorySha256:authority.tool.inventorySha256,ci:authority.prepared.workerReleaseAdmission.ci,review:authority.prepared.workerReleaseAdmission.review,before,at:preparedAt,mailEnabled:false,publicationAuthority:false});
   if(databaseContinuation)seal(directory,'database-preflight.json',authority.prepared.workerReleaseAdmission.databasePreflight);
   const expected=bookingLegacyRpcExpected({...original.worker,pm2_env:{...original.worker.pm2_env,args:original.worker.pm2_env.args??[],node_args:original.worker.pm2_env.node_args??[]}}),attempt={kind:'booking-worker-source-restart-attempt',toolRevision:revision,workerRelease:r,controller:captureProcessFact(process.pid),before:{rpcExpected:expected,process:before.workerRelease.priorWorker,raw:original.raw,configured:original.configured},at:new Date().toISOString()};
   seal(directory,'worker-attempt.json',attempt);check();journal.begin();journal.write('prepared.json',preparation.preparedText);journal.write('before.json',preparation.beforeText);journal.write('recovery-pm2.json',preparation.recoveryText);
   phase='worker-restart';const python=captureTrustedPython();verifyTrustedPython(python);mutationPossible=true;
   const result=spawnSync(python.target.path,['-I','-S','-B',source+'/scripts/release-toolchain-worker-release-pm2.py'],{input:canonicalJson({daemon:original.snapshot.daemonPeer,process:peer(original.worker.pid),expected,revision,attemptSha256:sha256(bookingHostRead(directory+'/worker-attempt.json'))}),encoding:'utf8',timeout:35000,maxBuffer:262144,stdio:['pipe','pipe','pipe',lock.deployFd],env:{PATH:'/usr/bin:/bin',LANG:'C',LC_ALL:'C'},cwd:source,windowsHide:true});
   verifyTrustedPython(python);need(result.status===0&&!result.error&&!result.signal&&result.stderr==='','attempt_unknown');need(JSON.parse(result.stdout).acknowledged===true,'attempt_unknown');seal(directory,'worker-rpc-ack.json',JSON.parse(result.stdout));
   phase='worker-settlement';let settled;await waitForActiveBookingWorkerSettlement({before:activeBookingWorkerObservation(original.worker,original.raw,original.workerIdentity),script:source+'/scripts/booking-atomic-worker.mjs',observe:()=>{check();const actual=physical();settled=actual;return activeBookingWorkerObservation(actual.worker,actual.raw,actual.workerIdentity);}});check();assertBookingWorkerOnlyDelta(original.processes,settled.processes,r);assertBookingReadyWorkerRawTransition(original.raw,settled.raw,original.configured,settled.configured);
   seal(directory,'worker-settled.json',{before:before.workerRelease.priorWorker,after:settled.processes.find(p=>p.name===NAME),identity:settled.workerIdentity,otherProcessesUnchanged:true,gateUnchanged:true,at:new Date().toISOString()});
   phase='process-persistence';const {commandLine,...daemon}=captureProcessFact(original.snapshot.daemonPeer.pid),bootId=original.snapshot.daemonPeer.bootId;same(commandLine,['PM2 v6.0.14: God Daemon (/root/.pm2)']);const registry=await inspectPm2Registry(daemon,bootId);same(registry,settled.snapshot.filteredRegistry);assertCompletePm2DumpSet(settled.snapshot.rows,registry);const target=await capturePm2DumpTarget(daemon,bootId);
   for(const [name,key]of [['dump.pm2','dump'],['dump.pm2.bak','backup']]){const text=bookingHostRead('/root/.pm2/'+name,{privateMode:false});same(sha256(text),target[key].sha256);bookingHostWriteOnce(directory+'/'+name+'.before',text);}check();same(journal.prefix(),history);
   seal(directory,'persistence-attempt.json',{daemon,bootId,registry,target,at:new Date().toISOString()});const dumpReceipt=await persistPm2Dump(daemon,bootId,registry,target);need(await verifyPm2Dump(daemon,bootId,registry,dumpReceipt)===true,'operation_unconfirmed');check();same(await inspectPm2Registry(daemon,bootId),registry);const persisted={kind:'booking-worker-processes-persisted',receipt:dumpReceipt,daemon,bootId,registry,at:new Date().toISOString(),mailEnabled:false};seal(directory,'persistence-completed.json',persisted);
   phase='certificate';const actual=physical(),after={...structuredClone(before),processes:actual.processes,workerIdentity:actual.workerIdentity,persistenceSha256:sha256(bookingHostRead(directory+'/persistence-completed.json'))};assertBookingWorkerReleaseCompletion(before,after,history);check();same(journal.prefix(),history);
   const receipt=buildOnlineRetentionReceipt(before,after,recovery,history,{preparedAt,completedAt:new Date().toISOString()});journal.write('after.json',receipt.files.get('after.json'));journal.write('certificate.json',receipt.files.get('certificate.json'));committed=journal.complete(receipt.certificate);seal(directory,'worker-release-committed.json',{kind:'booking-worker-release-committed',toolRevision:revision,certificateSha256:retentionHash(receipt.certificate),historyHeadSha256:committed.headSha256,completedAt:new Date().toISOString(),gateUnchanged:true,websiteUnchanged:true,mailEnabled:false});
   phase='natural-cycle';let completed=null;const started=Date.now();while(Date.now()-started<160000){check();same(readOnlineRetentionHistory(),committed);completed=readNaturalWorkerCycle(actual.worker,Date.parse(receipt.certificate.completedAt),databaseContinuation?2:1);if(completed)break;await pause(1000);}need(completed,'operation_unconfirmed');
   const publicProof=await proveRecoveryTargets({origins:['https://faolla.com','https://launch.faolla.com'],target:C,operationId:window.id,verify:check,deadlineAtMs:Math.min(Date.now()+30000,Date.parse(window.deadlineAt))});
   check();const end=physical();same(end.processes,actual.processes);assertBookingAtomicWorkerGate({gate,history:committed,actualActive:read(RELEASE+'/active.json'),current:end.processes,toolRevision:gate.toolRevision});assertBookingWorkerExecutionRevision({gate,history:committed,toolRevision:revision});need(await verifyPm2Dump(daemon,bootId,registry,dumpReceipt)===true,'operation_unconfirmed');
   const done={kind:'booking-worker-only-release-completed',toolRevision:revision,directory,certificateSha256:committed.headSha256,publicationCertificateSha256:gate.certificateSha256,workerPid:end.worker.pid,workerRestarts:end.worker.pm2_env.restart_time,naturalCycle:completed,publicProof,websiteUnchanged:true,originalGateUnchanged:true,otherProcessesUnchanged:true,applicationRebuilt:false,mailEnabled:false,completedAt:new Date().toISOString()};seal(directory,'completed.json',done);
   if(databaseContinuation){
    phase=applicationContinuation?'application-continuation-closure':'database-continuation-closure';seal(directory,applicationContinuation?'application-closure.json':'database-closure.json',{kind:applicationContinuation?'booking-worker-application-closure':'booking-worker-database-closure',incidentSha256:applicationContinuation?workerApplicationIncidentSha256():workerDatabaseIncidentSha256(),completedSha256:sha256(bookingHostRead(directory+'/completed.json')),certificateSha256:committed.headSha256,databasePreflightSha256:sha256(bookingHostRead(directory+'/database-preflight.json')),sourceEnvironmentSha256:incident.environmentSha256,mailEnabled:false,publicationAuthority:false,at:new Date().toISOString()});
    const archive=await(applicationContinuation?archiveBookingWorkerApplicationOperation:archiveBookingWorkerDatabaseOperation)({lock,toolRevision:revision,window});seal(directory,'reconciliation-completed.json',{kind:applicationContinuation?'booking-worker-application-reconciled':'booking-worker-database-reconciled',closureSha256:archive.closureSha256,archiveSha256:sha256(bookingHostRead(directory+'/operation-archived.json')),publicationAuthority:false});await(applicationContinuation?releaseBookingWorkerApplicationOperation:releaseBookingWorkerDatabaseOperation)({lock,toolRevision:revision,window});
   }return done;
  }catch(error){try{seal(directory,'unconfirmed.json',{kind:'booking-worker-release-unconfirmed',phase,mutationPossible,certificateCommitted:!!committed,errorSha256:sha256(String(error?.message)),automaticRetryAllowed:false,websiteNotRolledBack:true,mailEnabled:false,at:new Date().toISOString()});}catch{}if(mutationPossible){console.error(canonicalJson({kind:'booking-worker-release-unconfirmed',phase,evidenceRetained:true,automaticRetryAllowed:false,websiteUnchanged:true}));process.exit(1);}throw error;}
 })));
}
export function readNaturalWorkerCycle(worker,afterMs,minimumCompleted=1,{strictConsecutive=false}={}){
 need([1,2].includes(minimumCompleted),'evidence_invalid');
 const file=worker.pm2_env.pm_out_log_path;need(typeof file==='string'&&file.startsWith('/root/.pm2/logs/')&&file.endsWith('.log'),'owned_resource_changed');const st=ownedReleasePath(file);need(st.size<=64*1024**2,'evidence_invalid');const fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);let text;
 try{const opened=fs.fstatSync(fd);same([opened.dev,opened.ino,opened.uid,opened.nlink],[st.dev,st.ino,0,1]);const bytes=Buffer.alloc(Math.min(st.size,262144)),n=fs.readSync(fd,bytes,0,bytes.length,Math.max(0,st.size-bytes.length));text=bytes.subarray(0,n).toString('utf8');}finally{fs.closeSync(fd);}
 const rows=[];for(const line of text.split(/\r?\n/)){let row;try{row=JSON.parse(line);}catch{continue;}const at=Date.parse(row?.at);if(row?.kind==='booking-atomic-worker'&&Number.isFinite(at)&&at>=afterMs&&at<=Date.now()&&new Date(at).toISOString()===row.at)rows.push(row);}
 need(!rows.some(row=>row.status==='unconfirmed'),'operation_unconfirmed');
 if(strictConsecutive){
  need(minimumCompleted===2,'evidence_invalid');
  const result=ordinarySlotConsecutiveWorkerCycles(rows);
  return result?{...result,status:'completed',observedScheduledCycle:true,tickDispatchedByAuditor:false}:null;
 }
 const completed=rows.filter(row=>row.status==='completed'),last=completed.at(-1);if(!last||new Set(completed.map(row=>row.at)).size<minimumCompleted)return null;
 if(minimumCompleted===2&&Date.parse(last.at)-Date.parse(completed[0].at)<60000)return null;
 return{status:'completed',at:last.at,observedScheduledCycle:true,tickDispatchedByAuditor:false,...(minimumCompleted===2?{completedCyclesObserved:completed.length,firstCompletedAt:completed[0].at}:{})};
}
export async function auditBookingWorkerSuccessor(){
 return withPinnedFormalPm2Process(()=>withRetainedApplicationAttestation(async()=>{
  need(!fs.existsSync('/var/lib/faolla-maintenance/merchant-space/operation.lock'),'operation_unconfirmed');const directory=ROOT+'/'+revision,done=read(directory+'/completed.json'),history=readOnlineRetentionHistory(),certificate=history.entries.at(-1),actual=physical(),gate=read(HANDOFF+'/worker-enabled.json');
  need(done.kind==='booking-worker-only-release-completed'&&done.toolRevision===revision&&done.mailEnabled===false&&certificate.kind==='booking-worker'&&certificate.toolRevision===revision&&done.certificateSha256===history.headSha256&&retentionHash(certificate)===history.headSha256,'evidence_invalid');
  same(actual.processes,certificate.processes);same(actual.protectedHostSha256,certificate.workerRelease.protectedHostSha256);same(actual.worker.pid,done.workerPid);same(actual.worker.pm2_env.restart_time,done.workerRestarts);need(actual.worker.pm2_env.pm_exec_path===source+'/scripts/booking-atomic-worker.mjs','source_changed');
  const tool=inspectPinnedExecutionSource({revision,directory:source});same(tool.inventorySha256,certificate.workerRelease.inventorySha256);same(sha256(bookingHostRead(HANDOFF+'/worker-enabled.json')),certificate.workerRelease.gateSha256);
  const saved=read(directory+'/persistence-completed.json'),after=read('/var/lib/faolla-online-retention/'+String(certificate.sequence).padStart(6,'0')+'/after.json');same(sha256(bookingHostRead(directory+'/persistence-completed.json')),after.persistenceSha256);need(await verifyPm2Dump(saved.daemon,saved.bootId,saved.registry,saved.receipt)===true,'operation_unconfirmed');same(actual.snapshot.filteredRegistry,saved.registry);
  const prior=history.entries.find(c=>c.kind==='booking-handoff'&&retentionHash(c)===done.publicationCertificateSha256);need(prior&&done.publicationCertificateSha256==='c4c3ec223af9e6af4d33f1fd7b54517310fdc8e25257b255a9b1223cb24505e7','evidence_invalid');
  assertBookingAtomicWorkerGate({gate,history,actualActive:read(RELEASE+'/active.json'),current:actual.processes,toolRevision:gate.toolRevision});assertBookingWorkerExecutionRevision({gate,history,toolRevision:revision});need(inspectOnlineRetentionWindow({history,actualActive:read(RELEASE+'/active.json'),current:actual.processes}).phase==='stable','operation_unconfirmed');const cycle=readNaturalWorkerCycle(actual.worker,Date.parse(certificate.completedAt),done.naturalCycle.completedCyclesObserved?2:1);need(cycle,'operation_unconfirmed');
  const verify=()=>{need(!fs.existsSync('/var/lib/faolla-maintenance/merchant-space/operation.lock'),'operation_unconfirmed');same(readOnlineRetentionHistory(),history);const current=physical();same(current.processes,actual.processes);same(current.protectedHostSha256,actual.protectedHostSha256);};
  const publicProof=await proveRecoveryTargets({origins:['https://faolla.com','https://launch.faolla.com'],target:C,operationId:certificate.workerRelease.window.id,verify,deadlineAtMs:Date.now()+30000});verify();return{kind:'booking-worker-release-independent-readonly-audited',toolRevision:revision,actualRoute:C,workerPid:actual.worker.pid,naturalCycle:cycle,certificateSha256:history.headSha256,originalPublicationCertificateSha256:done.publicationCertificateSha256,publicProof,originalGateUnchanged:true,otherProcessesUnchanged:true,savedProcessConfigurationVerified:true,applicationRebuilt:false,mailEnabled:false,businessDataWrittenByAudit:false,publicationAuthority:false,at:new Date().toISOString()};
 }));
}
