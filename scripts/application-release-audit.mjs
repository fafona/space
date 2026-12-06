// Independent read-only acceptance. No process control, RPC mutation, database
// write, lock cleanup, route replacement or success-marker creation is exposed.
import * as fs from 'node:fs';
import {latestBookingVerifierCertificate,REBOOT_WORKER_NAME} from './release-toolchain-host-reboot-contract.mjs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash,randomUUID} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {APPLICATION_RELEASE_LANE,APPLICATION_RELEASE_MANIFEST,assertApplicationReleaseManifest,assertRecordedSchemaDatabase} from './application-release-compatibility.mjs';
import {applicationPublicationProof} from './application-release-publication-proof.mjs';
import {inspectPinnedExecutionSource,parseSourceTree,sourceGit,ownedReleasePath} from './release-toolchain-source.mjs';
import {captureApplicationHistoryObservation} from './application-release-history-observation.mjs';
import {reviewedNavigationApplicationSource,reviewedStartupApplicationSource,reviewedChatApplicationSource,reviewedCardBridgeSource} from './application-release-authority.mjs';
import {chatCycleAfter} from './application-release-chat-policy.mjs';
import {withApplicationCliLifetime} from './application-release-cli-lifetime.mjs';
import {observeApplicationFinalization} from './application-release-finalization-diagnostics.mjs';
import {inspectOnlineRetentionWindow} from './online-release-retention-policy.mjs';
import {assertOnlineRetentionPersistedProcesses} from './online-release-retention-writer.mjs';
import {withPinnedFormalPm2Process} from './release-toolchain-proc-witness.mjs';
import {collectFormalBookingPm2Registry} from './release-toolchain-pm2-observation.mjs';
import {normalizeResurrectedRetirementProcess as normalizeRetirementProcess} from './release-toolchain-process-observation.mjs';
import {assertBookingAtomicWorkerGate,assertBookingAtomicWorkerEnvironment} from './booking-atomic-worker.mjs';
import {assertBookingWorkerExecutionRevision} from './release-toolchain-worker-release-contract.mjs';
import {readNaturalWorkerCycle} from './release-toolchain-worker-release-host.mjs';
import {proveRecoveryTargets} from './release-toolchain-recovery-probe.mjs';
import {bookingHostRead,bookingHostRun} from './booking-handoff-host-io.mjs';
import {assertApplicationSlotWorkerReady} from './application-release-slot-worker.mjs';
import {ORDINARY_RELEASE_RESERVED_PORT} from './online-release-ordinary-slot-policy.mjs';
import {assertOrdinaryReleaseReservedSlot} from './online-release-reserved-slot-publication-policy.mjs';
import {parseRetirementSockets} from './online-release-retirement.mjs';
import {captureProcessFact} from './check-production-runtime-supervision.mjs';
import {WEB_RELEASE_PROXY,WEB_RELEASE_FILES} from './web-presentation-release-policy.mjs';
const ROOT='/var/lib/faolla-online-release',REPOSITORY='/www/wwwroot/merchant-space';
const need=(value,reason)=>{if(!value)throw Error('application_release_audit_'+reason);};
const same=(a,b,reason)=>need(isDeepStrictEqual(a,b),reason);
const read=file=>JSON.parse(bookingHostRead(file));
const digest=text=>createHash('sha256').update(text).digest('hex');
const location=value=>Object.fromEntries(['target','name','directory','port'].map(key=>[key,value[key]]));

export async function observeApplicationRelease(target,{requireCompletion=true}={}){
 need(process.platform==='linux'&&process.getuid?.()===0&&/^[a-f0-9]{40}$/.test(target??''),'invocation');
 return observeApplicationFinalization(target,'audit',async mark=>{
 mark('audit-source');
 const source=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
 const retained=reviewedNavigationApplicationSource()??reviewedStartupApplicationSource()??reviewedChatApplicationSource()??reviewedCardBridgeSource();
 need(source==='/var/lib/faolla-online-code/'+target||retained?.target===target&&source===retained.tool.directory,'source');
 const tool=retained?.application??inspectPinnedExecutionSource({revision:target,directory:source});
 return withPinnedFormalPm2Process(async verify=>{
  mark('audit-history');
  const historyObservation=captureApplicationHistoryObservation();
  mark('audit-state');
  const state=read(ROOT+'/'+target+'/state.json'),history=historyObservation.history,certificate=history.entries.at(-1),active=read(ROOT+'/active.json');
  need(state.target===target&&state.status==='active'&&state.lane===APPLICATION_RELEASE_LANE&&certificate?.active.target===target,'not_active');
  same(location(state),active,'metadata');
  need(sourceGit(state.directory,['rev-parse','HEAD']).toString().trim()===target&&
    !sourceGit(state.directory,['status','--porcelain=v1','--untracked-files=all']).toString().trim(),'candidate_source');
  mark('audit-build');const build=read(ROOT+'/'+target+'/attendance-build-proof.json');
  need(digest(bookingHostRead(ROOT+'/'+target+'/attendance-build-proof.json'))===state.applicationBuildProofSha256&&build.target===target&&
    build.buildId===bookingHostRead(state.directory+'/.next/BUILD_ID',{privateMode:false}).trim()&&build.memoryBytes===4*1024**3&&
    build.heapMiB===3072&&build.cpuQuotaPercent===100&&build.tasks===128&&build.seconds===1200&&build.swapBytes===0&&build.privateNetworkVerified===true,'build_proof');
  mark('audit-runtime');need(digest(bookingHostRead(ROOT+'/'+target+'/runtime.json'))===state.applicationRuntimeSha256&&
    digest(bookingHostRead(state.directory+'/.env.local'))===state.applicationEnvironmentFileSha256,'runtime');
  mark('audit-manifest');const manifest=JSON.parse(sourceGit(REPOSITORY,['show',target+':'+APPLICATION_RELEASE_MANIFEST]));
  const proof=assertApplicationReleaseManifest(manifest,{baseline:state.baseline,baselineRows:parseSourceTree(sourceGit(REPOSITORY,['ls-tree','-r','-z',state.baseline])),targetRows:tool.rows});
  const recordedSchema=assertRecordedSchemaDatabase(manifest);
  const publication=applicationPublicationProof(history,target);
  need(publication.manifestSha256===proof.manifestSha256&&state.applicationManifestSha256===proof.manifestSha256,'manifest');
  if(requireCompletion)need(state.applicationCompletion?.status==='completed'&&publication.completionCertificates.includes(state.applicationCompletion.certificateSha256)&&state.applicationCompletion.workerPid>0,'completion_missing');
  mark('audit-retention');const snapshot=collectFormalBookingPm2Registry(),current=snapshot.rows.map(normalizeRetirementProcess);
  const window=inspectOnlineRetentionWindow({history,actualActive:active,current});
  need(window.phase==='stable'&&window.active.target===target&&window.stableRollback.target===state.baseline,'retained_window');
  mark('audit-worker');const workerCertificate=latestBookingVerifierCertificate(history);
  need(workerCertificate,'worker_certificate');
  const worker=snapshot.rows.find(row=>row.name===(workerCertificate.workerRelease?.priorWorker.name??REBOOT_WORKER_NAME));
  need(worker?.pid>0&&worker.pm2_env.status==='online'&&worker.pm2_env.pm_exec_path==='/var/lib/faolla-online-code/'+workerCertificate.toolRevision+'/scripts/booking-atomic-worker.mjs','worker');
  assertBookingAtomicWorkerEnvironment(worker.pm2_env);
  const gateFile='/var/lib/faolla-booking-handoff/'+(workerCertificate.workerRelease?.candidate??'f274ad615550c83717aa7af2ad32339608e6f8aa')+'/worker-enabled.json';
  const gate=read(gateFile);assertBookingWorkerExecutionRevision({gate,history,toolRevision:workerCertificate.toolRevision});
  assertBookingAtomicWorkerGate({gate,history,actualActive:active,current,toolRevision:gate.toolRevision});
  const verifierContext=workerCertificate.workerRelease??workerCertificate.hostReboot;
  need(digest(bookingHostRead(gateFile))===verifierContext.gateSha256,'worker_gate');
  const workerSource=inspectPinnedExecutionSource({revision:workerCertificate.toolRevision,directory:'/var/lib/faolla-online-code/'+workerCertificate.toolRevision});
  need(workerSource.inventorySha256===(verifierContext.inventorySha256??verifierContext.sourceInventorySha256),'worker_source');
  const reserved=[window.active.port,window.stableRollback.port].includes(ORDINARY_RELEASE_RESERVED_PORT);
  if(reserved)assertApplicationSlotWorkerReady({certificate:workerCertificate,worker,revision:target,
   readInstalled:file=>bookingHostRead('/var/lib/faolla-online-code/'+workerCertificate.toolRevision+'/'+file,{privateMode:false,binary:true}),
   readReviewed:file=>sourceGit(REPOSITORY,['show',target+':'+file])});
  const reservedRelease=[window.active,window.stableRollback].find(row=>row.port===ORDINARY_RELEASE_RESERVED_PORT);
  const reservedProcess=reservedRelease&&current.find(row=>row.name===reservedRelease.name);
  const checkReserved=()=>{
   if(!reserved)return;
   need(reservedProcess?.pid>0&&reservedProcess.status==='online','reserved_process');
   const fact=captureProcessFact(reservedProcess.pid);
   need(fact.uid===0&&fact.parentPid===snapshot.daemon.pid&&fact.cwd===reservedRelease.directory&&fact.executable==='/usr/bin/node','reserved_process_identity');
   const {listeners,established}=parseRetirementSockets(bookingHostRun('ss',['-ltnpH']),bookingHostRun('ss',['-tnpH']));
   assertOrdinaryReleaseReservedSlot({phase:'routed',listeners,connections:established,processes:current,
    expected:{name:reservedProcess.name,pid:reservedProcess.pid,pmId:reservedProcess.pmId,cwd:reservedRelease.directory}});
   return fact.startTicks;
  };
  const reservedBirth=checkReserved();
  mark('audit-routing');for(const file of WEB_RELEASE_FILES)need(digest(bookingHostRead(WEB_RELEASE_PROXY+'/'+file,{privateMode:false}))===state.configs[file]?.newHash,'routing');
  mark('audit-persistence');
  const dump=read('/root/.pm2/dump.pm2');assertOnlineRetentionPersistedProcesses(snapshot.rows,dump,{processes:current.slice().sort((a,b)=>a.pmId-b.pmId)});
  const identity=fs.readFileSync('/proc/'+worker.pid+'/stat','utf8').split(')').slice(1).join(')').trim().split(/\s+/)[19];
  ownedReleasePath('/proc/'+worker.pid,{directory:true});
  const verifyRuntime=()=>{
   verify();same(read(ROOT+'/active.json'),active,'active_changed');
   same(collectFormalBookingPm2Registry().rows.map(normalizeRetirementProcess),current,'processes_changed');
   need(fs.readFileSync('/proc/'+worker.pid+'/stat','utf8').split(')').slice(1).join(')').trim().split(/\s+/)[19]===identity,'worker_replaced');
   if(reserved)need(checkReserved()===reservedBirth,'reserved_process_changed');
  };
  const verifyUnchanged=()=>{historyObservation.verify();verifyRuntime();};
  mark('audit-public-probe');const publicProof=await proveRecoveryTargets({origins:['https://faolla.com','https://launch.faolla.com'],target,operationId:randomUUID(),verify:verifyUnchanged,deadlineAtMs:Date.now()+30000});
  mark('audit-worker-cycles');
  const cycle=reviewedChatApplicationSource()?readNaturalWorkerCycle(worker,chatCycleAfter(state,certificate),2):readNaturalWorkerCycle(worker,Date.parse(certificate.completedAt),2,{strictConsecutive:reserved});
  need(cycle,'worker_cycles_pending');verifyUnchanged();
  if(requireCompletion)need(state.applicationCompletion.workerPid===worker.pid,'completion_worker');
  mark('audit-history-final');historyObservation.finish();verifyRuntime();
  const reservedSlot=state.port===ORDINARY_RELEASE_RESERVED_PORT?{port:state.port,rollbackPort:window.stableRollback.port,rollbackTarget:window.stableRollback.target}:undefined;
  return{kind:'ordinary-application-release-readonly-verified',target,baseline:state.baseline,certificateSha256:history.headSha256,
   manifestSha256:proof.manifestSha256,workerPid:worker.pid,naturalCycle:cycle,publicProof,savedProcessConfigurationVerified:true,
   rollbackRetained:true,otherProcessesUnchanged:true,businessDataWrittenByAudit:false,mailEnabled:false,recordedSchema,
   ...(reservedSlot?{reservedSlot}:{}),at:new Date().toISOString()};
 });
 },{emit:reviewedChatApplicationSource()?value=>console.error(JSON.stringify(value)):undefined});
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
 const [target,...extra]=process.argv.slice(2);
 if(extra.length)throw Error('application_release_audit_invocation');
 await withApplicationCliLifetime(()=>observeApplicationRelease(target)).then(value=>console.log(JSON.stringify(value)),error=>{console.error(JSON.stringify({kind:'application-release-audit-refused',code:/^[a-z_]{1,160}$/.test(error?.message??'')?error.message:'unconfirmed'}));process.exitCode=1;});
}
