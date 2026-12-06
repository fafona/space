import {APPLICATION_RELEASE_LANE,APPLICATION_RELEASE_MANIFEST,assertApplicationReleaseManifest,assertApplicationReleasePackage,assertRecordedSchemaDatabase} from './application-release-compatibility.mjs';
import {applicationPublicationProof} from './application-release-publication-proof.mjs';
import {parseSourceTree,sourceGit,assertReviewFresh,inspectPinnedExecutionSource,ownedReleasePath} from './release-toolchain-source.mjs';
import {commitApplicationRetention} from './application-release-retention.mjs';
import {applicationReleaseProbeFetch} from './application-release-probe.mjs';
import {observeApplicationRelease} from './application-release-audit.mjs';
import {observeApplicationFinalization} from './application-release-finalization-diagnostics.mjs';
import {assertApplicationSlotWorkerReady} from './application-release-slot-worker.mjs';
import {ORDINARY_RELEASE_RESERVED_PORT,STANDARD_ONLINE_CANDIDATE_PORTS,selectOnlineCandidatePort} from './online-release-ordinary-slot-policy.mjs';
import {assertOnlineCandidateVersion,assertOnlineProxyRestoreOwnership,assertOrdinaryReleaseReservedSlot,assertOrdinaryReleaseReservedSlotAdmission,ordinaryReservedOnlineProxy} from './online-release-reserved-slot-publication-policy.mjs';
import {captureApplicationHistoryObservation} from './application-release-history-observation.mjs';
import {readNaturalWorkerCycle} from './release-toolchain-worker-release-host.mjs';
import {proveRecoveryTargets} from './release-toolchain-recovery-probe.mjs';
import {withReviewedApplicationExecution,reviewedApplicationExecution,reviewedNavigationApplicationSource,reviewedStartupApplicationSource,reviewedChatApplicationSource,withReviewedCardBridgeExecution,reviewedCardBridgeSource} from './application-release-authority.mjs';
import {CARD_RECOVERY_TARGET,CARD_RECOVERY_BASELINE,inspectReviewedCardRecoverySource} from './application-release-card-recovery-source.mjs';
import {CHAT_TARGET,CHAT_BASELINE,chatContinuationPhase,chatCycleAfter} from './application-release-chat-policy.mjs';
import {STARTUP_TARGET,STARTUP_BASELINE,startupContinuationPhase,startupRollbackHeadBinding} from './application-release-startup-policy.mjs';
import {bookingHostRead,bookingHostWriteOnce,bookingHostReplace} from './booking-handoff-host-io.mjs';
import {NAVIGATION_TARGET,NAVIGATION_BASELINE,navigationContinuationPhase} from './application-release-navigation-policy.mjs';
import {assertBookingReadyClosure as assertBookingHandoffToolClosure} from './booking-ready-policy.mjs';
import {BOOKING_RELEASE_LANE,BOOKING_RELEASE_BASELINE,BOOKING_FOCUSED_TESTS,assertBookingReleaseClosure,bookingProtectedEnvironment,assertBookingCompatibilityEnvironment,bookingCandidateOverrides,buildBookingReleaseCandidate} from './booking-publication-policy.mjs';
import {installInactiveBookingSchema,verifyInactiveBookingSchema} from './booking-publication-database.mjs';
import {BOOKING_HANDOFF_CANDIDATE,BOOKING_HANDOFF_TOOL_FILES,BOOKING_HANDOFF_ATTENDANCE_FIX_TESTS,assertBookingHandoffCandidateClosure,assertBookingReviewedStageIdentity} from './booking-handoff-policy.mjs';
import {prepareBookingHandoffRollback} from './booking-handoff-build.mjs';
import {bookingReleaseProbeFetch} from './booking-release-probe.mjs';
import {assertBookingBuiltSmokeCandidate,executeBookingBuiltSmokeContinuation} from './booking-built-smoke-repair.mjs';
import {RECORDS_UI_RELEASE_LANE,RECORDS_UI_FOCUSED_TESTS,assertRecordsUiReleaseClosure,buildRecordsUiReleaseCandidate} from './attendance-records-ui-release-policy.mjs';
import {GOOGLE_TRANSITION_RELEASE_LANE,GOOGLE_TRANSITION_RELEASE_BASELINE,GOOGLE_TRANSITION_FOCUSED_TESTS,assertGoogleTransitionReleaseClosure,buildGoogleTransitionReleaseCandidate,assertGoogleTransitionFirstPaint,readGoogleTransitionCallbackHtml} from './google-oauth-transition-release-policy.mjs';
import {SCOPE_NAV_RELEASE_LANE,SCOPE_NAV_RELEASE_BASELINE,SCOPE_NAV_FOCUSED_TESTS,assertScopeNavigationReleaseClosure,buildScopeNavigationReleaseCandidate} from './attendance-scope-navigation-release-policy.mjs';
import {GOOGLE_LOGIN_RELEASE_LANE,GOOGLE_LOGIN_RELEASE_BASELINE,GOOGLE_LOGIN_FOCUSED_TESTS,assertGoogleLoginReleaseClosure,buildGoogleLoginReleaseCandidate} from './google-login-release-policy.mjs';
import {LOGIN_RELEASE_LANE,LOGIN_RELEASE_BASELINE,LOGIN_FOCUSED_TESTS,assertLoginReleaseClosure,loginProtectedEnvironment,assertLoginEnvironment,loginCandidateOverrides,loginCandidateEnvironmentText,buildLoginReleaseCandidate} from './merchant-login-release-policy.mjs';
import {merchantLoginReleaseProbeFetch} from './merchant-login-release-probe.mjs';
import {LOGIN_UNBUILT_REPAIR,loginUnitTestEnvironment,resumeLoginUnbuiltCandidate,assertLoginUnbuiltRepairCandidate} from './merchant-login-unbuilt-repair.mjs';
import {spawnSync} from 'node:child_process';
import {latestBookingVerifierCertificate,REBOOT_WORKER_NAME} from './release-toolchain-host-reboot-contract.mjs';
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {existsSync,readFileSync,writeFileSync,mkdirSync,renameSync,realpathSync,lstatSync,readdirSync,readlinkSync,copyFileSync,constants,statfsSync} from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {webReleaseRuntimeEnvironment,WEB_RELEASE_FILES,WEB_RELEASE_PROXY as proxy,WEB_RELEASE_MARKER as marker} from './web-presentation-release-policy.mjs';
import {ONLINE_ROOT as root,onlineReleaseStageStatus,onlineReleaseActivationStatus,assertOnlineReleaseDatabaseAllowed,onlineReleaseMigrationTarget,assertPendingOnlineReleaseMigrations,assertOrderAttentionReleaseProof,onlineProxy,hasExpectedCardWebsite,STATIC_RECOVERY_TOOL_FILES,assertStaticRecoveryToolScope,assertCatalogStaticRecoveryState} from './online-traffic-release-policy.mjs';
import {onlinePublicationLane} from './online-traffic-publication-policy.mjs';
import {planStaticPermissionRecovery} from './online-static-recovery.mjs';
import {applyProductionDatabaseMigrations} from './apply-production-database-migrations.mjs';
import {createProductionDatabaseBackup} from './create-production-database-backup.mjs';
import {verifyProductionDatabaseBackup} from './verify-production-database-backup.mjs';
import {readOnlineRetirementCertificates,parseRetirementSockets} from './online-release-retirement.mjs';
import {normalizeResurrectedRetirementProcess as normalizeRetirementProcess} from './release-toolchain-process-observation.mjs';
import {assertRetainedOnlineProcesses} from './online-release-retirement-policy.mjs';
import {readOnlineRollingRetentions,assertRollingRetainedProcesses,assertRollingStateHistory} from './online-release-rolling.mjs';
import {readOnlineRetentionHistory} from './online-release-retention.mjs';
import {snapshotOnlineRetentionPublication,assertOnlineRetentionPublication,inspectOnlineRetentionWindow} from './online-release-retention-policy.mjs';
import {assertOnlineRetentionHeldLocks,withOnlineRetentionLocks,withApplicationPublicationLocks,runOnlineRetentionUnderHeldLocks} from './online-release-retention-writer.mjs';
import {completePublicationRetention} from './online-release-retention-publication.mjs';
import {reclaimPublicationArtifacts} from './online-release-artifact-cleanup.mjs';
import {BOOKING_MERGE_CPU_FOCUSED_TESTS,BOOKING_STAGE_RESUME,BOOKING_STAGE_PROBE_RESUME,BOOKING_STAGE_RESUME_TOOL_FILES,assertBookingStageResumeToolScope,assertBookingStageResumeState} from './online-traffic-release-policy.mjs';
import {CUSTOMER_CODE_PERFORMANCE_FOCUSED_TESTS} from './online-traffic-release-policy.mjs';
import {ATTENDANCE_RELEASE_SCOPE,ATTENDANCE_RELEASE_SCOPE_FILE,ATTENDANCE_RELEASE_FOCUSED_TESTS,attendanceCandidateEnvironment,assertAttendanceCandidateEnvironment,assertAttendanceDatabaseReadyProof} from './online-traffic-release-policy.mjs';
import {verifyAttendanceProductionDatabaseReady} from './attendance-production-database-migrations.mjs';
import {buildAttendanceOnlineCandidate,assertAttendanceBuildAdmission} from './attendance-online-build.mjs';
import {CONTACT_WECHAT_RELEASE_BASELINE,CONTACT_WECHAT_APPROVED_SUPPORT_FILES,assertContactWechatApprovedClosure} from './contact-wechat-release-policy.mjs';
import {buildContactWechatOnlineCandidate,assertContactWechatBuildEnvironmentKeys} from './contact-wechat-online-build.mjs';
import {contactWechatReleaseProbeFetch} from './contact-wechat-release-probe-transport.mjs';
import {CONTACT_WECHAT_STAGED_REPAIR} from './contact-wechat-staged-tool-repair-policy.mjs';
import {assertContactWechatStagedRepairCandidate} from './contact-wechat-staged-tool-repair.mjs';
import {BACKUP_RELEASE_LANE,BACKUP_RELEASE_BASELINE,BACKUP_FOCUSED_TESTS,assertBackupReleaseClosure,backupProtectedEnvironment,assertBackupEnvironment,backupCandidateOverrides,backupCandidateEnvironmentText,buildBackupReleaseCandidate} from './super-admin-backup-release-policy.mjs';

export {RESERVED_SLOT_ADMISSIONS_DIRECTORY,readReservedSlotAdmissionFromDirectory};

const app='/www/wwwroot/merchant-space', nginx='/www/server/nginx/sbin/nginx';
const controllerModuleUrl=import.meta.url;
const chatEntry=process.argv[1]?.endsWith('/scripts/application-release-chat-continuation.mjs');
const startupEntry=process.argv[1]?.endsWith('/scripts/application-release-startup-continuation.mjs');
const navigationEntry=process.argv[1]?.endsWith('/scripts/application-release-navigation-continuation.mjs');
const cardBridgeRecoveryEntry=process.argv[1]?.endsWith('/scripts/application-release-card-bridge-publish.mjs')&&process.argv[2]==='card-bridge-recover';
const [requestedAction,target,baseline]=cardBridgeRecoveryEntry?['recover',CARD_RECOVERY_TARGET,CARD_RECOVERY_BASELINE]:chatEntry?[process.argv[2],CHAT_TARGET,CHAT_BASELINE]:navigationEntry?[process.argv[2],NAVIGATION_TARGET,NAVIGATION_BASELINE]:startupEntry?[process.argv[2],STARTUP_TARGET,STARTUP_BASELINE]:process.argv.slice(2);
const action=['stage-booking-reviewed-candidate','stage-application'].includes(requestedAction)?'stage':requestedAction;
const envBase={...process.env,PM2_HOME:'/root/.pm2'};
const read=p=>readFileSync(p,'utf8'),hash=v=>createHash('sha256').update(v).digest('hex');
const fail=m=>{throw Error(m);};
function run(command,args,options={}) {
 const r=spawnSync(command,args,{encoding:'utf8',env:envBase,timeout:60000,maxBuffer:4*1024*1024,...options});
 if(r.status!==0)fail(`online_command_failed:${command}:${r.status}:${r.signal??r.error?.code??'exit'}`);return r.stdout;
}
function privateDirectory(path){mkdirSync(path,{recursive:true,mode:0o700});const s=lstatSync(path);if(s.isSymbolicLink()||!s.isDirectory()||s.uid!==0||(s.mode&0o077))fail('unsafe_state_directory');}
function safeFile(path){const st=lstatSync(path);if(!st.isFile()||st.isSymbolicLink())fail('unexpected_file_type');return read(path);}
function atomic(path,value){const tmp=`${path}.${process.pid}.tmp`;writeFileSync(tmp,value,{mode:0o600,flag:'wx'});renameSync(tmp,path);}
const pm=()=>JSON.parse(run('pm2',['jlist']));
const operation=`${root}/${target}`,stateFile=`${operation}/state.json`,activeFile=`${root}/active.json`;
const save=s=>atomic(stateFile,JSON.stringify(s,null,2));
const protectedBaseProcesses=['merchant-space','merchant-space-enterprise-automation-worker','merchant-space-contact-card','merchant-space-web-live'];
function verifyRetainedProcesses(s,all,verifiedRetention){
 const retention=verifiedRetention??readOnlineRetentionHistory();
 if(retention.entries.length||Object.hasOwn(s,'retentionHeadSha256')){
  return assertOnlineRetentionPublication({history:retention,state:s,actualActive:JSON.parse(safeFile(activeFile)),current:all.map(normalizeRetirementProcess),action});
 }
 const history=readOnlineRollingRetentions();
 if(history.entries.length||Object.hasOwn(s,'rollingRetentionHeadSha256')){
  if(!history.entries.length)fail('rolling_retention_history_changed');
  if(action==='rollback'&&s.status==='active')assertRollingStateHistory({history,activeTarget:s.target,destinationTarget:s.baseline,recordedHead:s.rollingRetentionHeadSha256});
  else if(s.rollingRetentionHeadSha256!==history.headSha256)fail('rolling_retention_history_changed');
  assertRollingRetainedProcesses({saved:s.processes,current:all.map(normalizeRetirementProcess),history,activeTarget:s.target,
   protectedNames:[...protectedBaseProcesses,s.name,s.oldName].filter(Boolean)});
  return;
 }
 const certificates=readOnlineRetirementCertificates();
 if(!certificates.length){
  for(const saved of s.processes){const p=all.find(p=>p.name===saved.name);if(!p||p.pid!==saved.pid||p.pm2_env.pm_cwd!==saved.cwd||p.pm2_env.status!=='online')fail('existing_process_changed');}
  return;
 }
 assertRetainedOnlineProcesses({saved:s.processes,current:all.map(normalizeRetirementProcess),certificates,activeTarget:s.target,
  protectedNames:[...protectedBaseProcesses,s.name,s.oldName].filter(Boolean)});
}
function snapshotRetainedProcesses(all,releaseTarget,oldName,history=readOnlineRollingRetentions()){
 if(history.entries.length){
  if(history.entries.at(-1).nextTarget!==releaseTarget)fail('rolling_retention_stage_target_invalid');
  const saved=all.filter(p=>p.pm2_env.status==='online').map(normalizeRetirementProcess);
  assertRollingRetainedProcesses({saved,current:all.map(normalizeRetirementProcess),history,activeTarget:releaseTarget,
   protectedNames:[...protectedBaseProcesses,oldName,`merchant-space-online-${releaseTarget.slice(0,12)}`]});
  return saved;
 }
 const certificates=readOnlineRetirementCertificates();
 if(!certificates.length)return all.map(p=>({name:p.name,pid:p.pid,cwd:p.pm2_env.pm_cwd}));
 const saved=all.filter(p=>p.pm2_env.status==='online').map(p=>({name:p.name,pid:p.pid,cwd:p.pm2_env.pm_cwd}));
 assertRetainedOnlineProcesses({saved,current:all.map(normalizeRetirementProcess),certificates,activeTarget:releaseTarget,
  protectedNames:[...protectedBaseProcesses,oldName,`merchant-space-online-${releaseTarget.slice(0,12)}`]});
 return saved;
}
function snapshotOnlineRetention(all,releaseTarget,oldName){
 const retention=readOnlineRetentionHistory();
 if(retention.entries.length){
  const actualActive=JSON.parse(safeFile(activeFile));
  if(actualActive.name!==oldName)fail('online_retention_baseline_changed');
  return snapshotOnlineRetentionPublication({history:retention,actualActive,current:all.map(normalizeRetirementProcess),releaseTarget,
   rollbackProof:readRetentionRollbackProof(retention,actualActive)});
 }
 const history=readOnlineRollingRetentions();
 return {processes:snapshotRetainedProcesses(all,releaseTarget,oldName,history),
  ...(history.entries.length?{rollingRetentionHeadSha256:history.headSha256}:{})};
}
function readRetentionRollbackProof(history,actualActive){
 const prior=history.entries.at(-1);
 if(!prior||actualActive.target===prior.active.target)return null;
 if(actualActive.target!==prior.rollback.target)fail('online_retention_active_outside_window');
 const failedOperation=`${root}/${prior.active.target}`,failedStateText=safeFile(`${failedOperation}/state.json`),failedState=JSON.parse(failedStateText);
 const identity=value=>Object.fromEntries(['target','name','directory','port'].map(key=>[key,value[key]]));
 return {version:1,historyHeadSha256:failedState.retentionRollbackHeadSha256,from:identity(prior.active),to:identity(prior.rollback),activeFile:actualActive,
  failedStateText,failedStateSha256:hash(failedStateText),
  proxyFiles:Object.fromEntries(WEB_RELEASE_FILES.map(file=>[file,{beforeText:safeFile(`${failedOperation}/before-${file}`),afterText:safeFile(`${failedOperation}/after-${file}`)}])),
  proxyHashes:Object.fromEntries(WEB_RELEASE_FILES.map(file=>[file,hash(safeFile(`${proxy}/${file}`))]))};
}
async function settleOnlineRetention(s,heldLock){
 if(s.lane===APPLICATION_RELEASE_LANE){
  if(s.status!=='active')fail('application_release_not_active');
  const toolDirectory=fileURLToPath(new URL('..',controllerModuleUrl)).replace(/\/$/,'');
  const toolRevision=run('git',['rev-parse','HEAD'],{cwd:toolDirectory}).trim();
  if(reviewedNavigationApplicationSource()??reviewedStartupApplicationSource()??reviewedChatApplicationSource()){
   const prior=readOnlineRetentionHistory(),publication=applicationPublicationProof(prior,s.target);
   if(publication.introduced.toolRevision!==s.target||publication.manifestSha256!==s.applicationManifestSha256||prior.headSha256!==s.retentionRollbackHeadSha256)fail('navigation_continuation_retention_changed');
  }else await commitApplicationRetention({target:s.target,operation,toolRevision,lock:heldLock});
  const history=readOnlineRetentionHistory();
  const window=inspectOnlineRetentionWindow({history,actualActive:JSON.parse(safeFile(activeFile)),current:pm().map(normalizeRetirementProcess)});
  if(window.phase!=='stable'||window.active.target!==s.target||applicationPublicationProof(history,s.target).manifestSha256!==s.applicationManifestSha256)fail('application_release_retention_incomplete');
  // Preserve every previous process; retirement is a different authorized action.
  s.applicationRetention={status:'completed',certificateSha256:history.headSha256,retired:null,at:new Date().toISOString()};save(s);
  return s.applicationRetention;
 }
 if(s.lane===BOOKING_RELEASE_LANE){
  if(s.status!=='active')fail('booking_publication_bookkeeping_not_active');
  const prior=readOnlineRetentionHistory().entries.at(-1);
  if(!prior)return {status:'not-enabled',retired:null};
  if(prior.active.target!==s.target){
   const directory=fileURLToPath(new URL('..',controllerModuleUrl)).replace(/\/$/,'');
   const toolRevision=run('git',['rev-parse','HEAD'],{cwd:directory}).trim();
   await runOnlineRetentionUnderHeldLocks({kind:'converge',activeTarget:s.target,victimTarget:null,toolRevision,lock:heldLock});
  }
  const window=inspectOnlineRetentionWindow({history:readOnlineRetentionHistory(),actualActive:JSON.parse(safeFile(activeFile)),current:pm().map(normalizeRetirementProcess)});
  if(window.phase!=='stable'||window.active.target!==s.target)fail('booking_publication_bookkeeping_window_changed');
  return {status:'completed',retired:null};
 }
 if((s.lane===GOOGLE_TRANSITION_RELEASE_LANE||s.lane===RECORDS_UI_RELEASE_LANE)){
  try{
   if(s.status!=='active')fail('google_transition_bookkeeping_not_active');
   const prior=readOnlineRetentionHistory().entries.at(-1);
   if(!prior)return {status:'not-enabled',retired:null};
   if(prior.active.target!==s.target){
    const directory=fileURLToPath(new URL('..',controllerModuleUrl)).replace(/\/$/,'');
    const toolRevision=run('git',['rev-parse','HEAD'],{cwd:directory}).trim();
    await runOnlineRetentionUnderHeldLocks({kind:'converge',activeTarget:s.target,victimTarget:null,toolRevision,lock:heldLock});
   }
   const window=inspectOnlineRetentionWindow({history:readOnlineRetentionHistory(),actualActive:JSON.parse(safeFile(activeFile)),current:pm().map(normalizeRetirementProcess)});
   if(window.phase!=='stable'||window.active.target!==s.target)fail('google_transition_bookkeeping_window_changed');
   return {status:'completed',retired:null};
  }catch{console.error('online_retention_pending:google_transition_bookkeeping_unverified');return {status:'pending',reason:'google_transition_bookkeeping_unverified',retired:null};}
 }
 if(s.lane===SCOPE_NAV_RELEASE_LANE){
  try{
   if(s.status!=='active')fail('scope_navigation_bookkeeping_not_active');
   const prior=readOnlineRetentionHistory().entries.at(-1);
   if(!prior)return {status:'not-enabled',retired:null};
   if(prior.active.target!==s.target){
    const directory=fileURLToPath(new URL('..',controllerModuleUrl)).replace(/\/$/,'');
    const toolRevision=run('git',['rev-parse','HEAD'],{cwd:directory}).trim();
    await runOnlineRetentionUnderHeldLocks({kind:'converge',activeTarget:s.target,victimTarget:null,toolRevision,lock:heldLock});
   }
   const window=inspectOnlineRetentionWindow({history:readOnlineRetentionHistory(),actualActive:JSON.parse(safeFile(activeFile)),current:pm().map(normalizeRetirementProcess)});
   if(window.phase!=='stable'||window.active.target!==s.target)fail('scope_navigation_bookkeeping_window_changed');
   return {status:'completed',retired:null};
  }catch{console.error('online_retention_pending:scope_navigation_bookkeeping_unverified');return {status:'pending',reason:'scope_navigation_bookkeeping_unverified',retired:null};}
 }
 if(s.lane===GOOGLE_LOGIN_RELEASE_LANE){
  try{
   if(s.status!=='active')fail('google_login_bookkeeping_not_active');
   const prior=readOnlineRetentionHistory().entries.at(-1);
   if(!prior)return {status:'not-enabled',retired:null};
   if(prior.active.target!==s.target){
    const directory=fileURLToPath(new URL('..',controllerModuleUrl)).replace(/\/$/,'');
    const toolRevision=run('git',['rev-parse','HEAD'],{cwd:directory}).trim();
    await runOnlineRetentionUnderHeldLocks({kind:'converge',activeTarget:s.target,victimTarget:null,toolRevision,lock:heldLock});
   }
   const window=inspectOnlineRetentionWindow({history:readOnlineRetentionHistory(),actualActive:JSON.parse(safeFile(activeFile)),current:pm().map(normalizeRetirementProcess)});
   if(window.phase!=='stable'||window.active.target!==s.target)fail('google_login_bookkeeping_window_changed');
   return {status:'completed',retired:null};
  }catch{console.error('online_retention_pending:google_login_bookkeeping_unverified');return {status:'pending',reason:'google_login_bookkeeping_unverified',retired:null};}
 }
 if(s.lane===LOGIN_RELEASE_LANE){
  try{
   if(s.status!=='active')fail('merchant_login_bookkeeping_not_active');
   const prior=readOnlineRetentionHistory().entries.at(-1);
   if(!prior)return {status:'not-enabled',retired:null};
   if(prior.active.target!==s.target){
    const directory=fileURLToPath(new URL('..',controllerModuleUrl)).replace(/\/$/,'');
    const toolRevision=run('git',['rev-parse','HEAD'],{cwd:directory}).trim();
    await runOnlineRetentionUnderHeldLocks({kind:'converge',activeTarget:s.target,victimTarget:null,toolRevision,lock:heldLock});
   }
   const window=inspectOnlineRetentionWindow({history:readOnlineRetentionHistory(),actualActive:JSON.parse(safeFile(activeFile)),current:pm().map(normalizeRetirementProcess)});
   if(window.phase!=='stable'||window.active.target!==s.target)fail('merchant_login_bookkeeping_window_changed');
   return {status:'completed',retired:null};
  }catch{console.error('online_retention_pending:merchant_login_bookkeeping_unverified');return {status:'pending',reason:'merchant_login_bookkeeping_unverified',retired:null};}
 }
 if(s.lane===BACKUP_RELEASE_LANE){
  try{
   if(s.status!=='active')fail('super_admin_backup_bookkeeping_not_active');
   const prior=readOnlineRetentionHistory().entries.at(-1);
   if(!prior)return {status:'not-enabled',retired:null};
   if(prior.active.target!==s.target){
    const directory=fileURLToPath(new URL('..',controllerModuleUrl)).replace(/\/$/,'');
    const toolRevision=run('git',['rev-parse','HEAD'],{cwd:directory}).trim();
    await runOnlineRetentionUnderHeldLocks({kind:'converge',activeTarget:s.target,victimTarget:null,toolRevision,lock:heldLock});
   }
   const window=inspectOnlineRetentionWindow({history:readOnlineRetentionHistory(),actualActive:JSON.parse(safeFile(activeFile)),current:pm().map(normalizeRetirementProcess)});
   if(window.phase!=='stable'||window.active.target!==s.target)fail('super_admin_backup_bookkeeping_window_changed');
   return {status:'completed',retired:null};
  }catch{console.error('online_retention_pending:super_admin_backup_bookkeeping_unverified');return {status:'pending',reason:'super_admin_backup_bookkeeping_unverified',retired:null};}
 }
 if(s.lane==='contact-wechat-code-only'){
  try{
   if(s.status!=='active')fail('contact_wechat_bookkeeping_not_active');
   const history=readOnlineRetentionHistory(),prior=history.entries.at(-1);
   if(!prior)return {status:'not-enabled',retired:null};
   if(prior.active.target!==s.target){
    const directory=fileURLToPath(new URL('..',controllerModuleUrl)).replace(/\/$/,'');
    const toolRevision=run('git',['rev-parse','HEAD'],{cwd:directory}).trim();
    await runOnlineRetentionUnderHeldLocks({kind:'converge',activeTarget:s.target,victimTarget:null,toolRevision,lock:heldLock});
   }
   const window=inspectOnlineRetentionWindow({history:readOnlineRetentionHistory(),actualActive:JSON.parse(safeFile(activeFile)),current:pm().map(normalizeRetirementProcess)});
   if(window.phase!=='stable'||window.active.target!==s.target)fail('contact_wechat_bookkeeping_window_changed');
   return {status:'completed',retired:null};
  }catch{console.error('online_retention_pending:contact_wechat_bookkeeping_unverified');return {status:'pending',reason:'contact_wechat_bookkeeping_unverified',retired:null};}
 }
 const result=await completePublicationRetention(s,{
  history:()=>readOnlineRetentionHistory(),
  window:history=>inspectOnlineRetentionWindow({history,actualActive:JSON.parse(safeFile(activeFile)),current:pm().map(normalizeRetirementProcess)}),
  run:options=>{
   const directory=fileURLToPath(new URL('..',controllerModuleUrl)).replace(/\/$/,'');
   const toolRevision=run('git',['rev-parse','HEAD'],{cwd:directory}).trim();
   return runOnlineRetentionUnderHeldLocks({...options,toolRevision,lock:heldLock});
  },
 });
 // Deliberately outside activateCandidate's rollback catch. Never rewrite the
 // pinned active state or make a successful application release look failed.
 if(result.status==='pending')console.error(`online_retention_pending:${result.reason}`);
 if(result.status==='completed'&&result.retired){
  try{
   const directory=fileURLToPath(new URL('..',controllerModuleUrl)).replace(/\/$/,'');
   const toolRevision=directory.split('/').at(-1);
   const artifacts=reclaimPublicationArtifacts({state:s,retentionResult:result,toolRevision,lock:heldLock});
   console.error(`online_artifact_housekeeping:${JSON.stringify(artifacts)}`);
  }catch{console.error('online_artifact_housekeeping:{"status":"pending","reason":"online_artifact_check_failed"}');}
 }
 return result;
}
async function request(url,statuses=[200],host='www.faolla.com',headers={}){
 const requestHeaders=new Headers({Host:host,...headers});requestHeaders.set('Connection','close');
 let r;
 try{r=await fetch(url,{redirect:'manual',headers:requestHeaders,signal:AbortSignal.timeout(20000)});}
 catch(error){
  const safe=value=>typeof value==='string'&&/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(value)?value:'unknown';
  fail(`online_fetch_failed:${new URL(url).pathname}:${safe(error?.cause?.code)}:${safe(error?.cause?.name??error?.name)}`);
 }
 if(!statuses.includes(r.status))fail(`online_http:${r.status}:${new URL(url).pathname}`);return r;
}
async function verifyBase(s,historyObservation){
 if(hash(safeFile('/var/lib/faolla-maintenance/merchant-space/state.json'))!==s.maintenanceHash||JSON.parse(read('/var/lib/faolla-maintenance/merchant-space/state.json')).phase!=='ended')fail('maintenance_state_changed');
 if(hash(safeFile(marker))!==s.markerHash)fail('legacy_guard_changed');
 if(realpathSync(`${app}.current`)!==s.baseDirectory)fail('baseline_link_changed');
 if(historyObservation)historyObservation.verify();
 const retention=verifyRetainedProcesses(s,pm(),historyObservation?.history);
 const baselineProbe=retention?.baseline??{port:s.oldPort,target:s.baseline};
 if((await(await request(`http://127.0.0.1:${baselineProbe.port}/api/app-web-version`)).json()).buildId!==baselineProbe.target)fail('baseline_version_changed');
}
function configUnchanged(s,active=false){for(const file of WEB_RELEASE_FILES)if(hash(safeFile(`${proxy}/${file}`))!==s.configs[file][active?'newHash':'oldHash'])fail('proxy_configuration_changed');}
function readRuntimePerformanceSavedConfigs(s,includeAfter){
 if(s.lane===BOOKING_RELEASE_LANE){
  const saved=new Map();for(const file of WEB_RELEASE_FILES){const before=safeFile(`${operation}/before-${file}`),after=includeAfter?safeFile(`${operation}/after-${file}`):null;
   if(hash(before)!==s.configs[file]?.oldHash||(includeAfter&&hash(after)!==s.configs[file]?.newHash))fail('booking_publication_saved_proxy_changed');saved.set(file,{before,after});}return saved;
 }
 if(s.lane!==APPLICATION_RELEASE_LANE&&(s.lane!==GOOGLE_TRANSITION_RELEASE_LANE&&s.lane!==RECORDS_UI_RELEASE_LANE)&&s.lane!==SCOPE_NAV_RELEASE_LANE&&s.lane!==GOOGLE_LOGIN_RELEASE_LANE&&s.lane!==LOGIN_RELEASE_LANE&&s.lane!==BACKUP_RELEASE_LANE&&s.lane!=='runtime-performance'&&s.lane!=='booking-merge-cpu'&&s.lane!=='customer-code-performance'&&s.lane!=='contact-wechat-code-only')return null;
 const error=s.lane===LOGIN_RELEASE_LANE?'merchant_login_saved_proxy_changed':s.lane==='contact-wechat-code-only'?'contact_wechat_saved_proxy_changed':s.lane==='customer-code-performance'?'customer_code_performance_saved_proxy_changed':s.lane==='booking-merge-cpu'?'booking_merge_cpu_saved_proxy_changed':'runtime_performance_saved_proxy_changed';
 const saved=new Map();
 for(const file of WEB_RELEASE_FILES){
  const before=safeFile(`${operation}/before-${file}`);
  if(hash(before)!==s.configs[file]?.oldHash)fail(error);
  const after=includeAfter?safeFile(`${operation}/after-${file}`):null;
  if(includeAfter&&hash(after)!==s.configs[file]?.newHash)fail(error);
  saved.set(file,{before,after});
 }
 return saved;
}
function verifyCandidate(s){
 if(s.lane===APPLICATION_RELEASE_LANE)verifyApplicationRelease(s,true);
 if(s.lane===BOOKING_RELEASE_LANE)verifyBookingPublication(s,true);
 if((s.lane===GOOGLE_TRANSITION_RELEASE_LANE||s.lane===RECORDS_UI_RELEASE_LANE))verifyGoogleTransitionRelease(s,true);
 if(s.lane===SCOPE_NAV_RELEASE_LANE)verifyScopeNavigationRelease(s,true);
 if(s.lane===GOOGLE_LOGIN_RELEASE_LANE)verifyGoogleLoginRelease(s,true);
 if(s.lane===LOGIN_RELEASE_LANE)verifyLoginRelease(s,true);
 if(s.lane===BACKUP_RELEASE_LANE)verifyBackupRelease(s,true);
 verifyRuntimePerformanceSource(s);
 if(s.lane==='attendance')verifyAttendanceSource(s);
 if(s.lane==='contact-wechat-code-only')verifyContactWechatSource(s,true);
 const p=pm().find(p=>p.name===s.name);if(!p||p.pm2_env.status!=='online'||p.pm2_env.pm_cwd!==s.directory||p.pm2_env.FAOLLA_BACKGROUND_JOBS_PAUSED!=='1'||p.pm2_env.FAOLLA_SUPER_ADMIN_ORIGIN!=='https://console.faolla.com')fail('candidate_identity_invalid');
 if(s.lane===APPLICATION_RELEASE_LANE)verifyApplicationRelease(s,true,p);
 if(s.lane===BOOKING_RELEASE_LANE)verifyBookingPublication(s,true,p);
 if((s.lane===GOOGLE_TRANSITION_RELEASE_LANE||s.lane===RECORDS_UI_RELEASE_LANE))verifyGoogleTransitionRelease(s,true,p);
 if(s.lane===SCOPE_NAV_RELEASE_LANE)verifyScopeNavigationRelease(s,true,p);
 if(s.lane===GOOGLE_LOGIN_RELEASE_LANE)verifyGoogleLoginRelease(s,true,p);
 if(s.lane===LOGIN_RELEASE_LANE)verifyLoginRelease(s,true,p);
 if(s.lane===BACKUP_RELEASE_LANE)verifyBackupRelease(s,true,p);
 if(s.lane==='attendance')verifyAttendanceCandidateSettings(s,p);
 if(s.lane==='contact-wechat-code-only')verifyContactWechatSettings(s,p);
 if(s.lane==='order-attention'&&p.pm2_env.FAOLLA_ORDER_ATTENTION_PILOT_SITE_ID!==(s.orderAttentionEnabled?'10000000':'0'))fail('order_attention_candidate_flag_invalid');
 if(s.lane==='bounded-lists'&&(p.pm2_env.FAOLLA_ORDER_ATTENTION_PILOT_SITE_ID!=='10000000'||p.pm2_env.FAOLLA_TRAFFIC_ENABLED!=='1'||p.pm2_env.FAOLLA_TRAFFIC_SIGNING_SECRET!==candidateEnvironment(s).FAOLLA_TRAFFIC_SIGNING_SECRET))fail('bounded_lists_baseline_features_changed');
 if(s.lane==='read-index'&&(p.pm2_env.FAOLLA_ORDER_ATTENTION_PILOT_SITE_ID!=='10000000'||p.pm2_env.FAOLLA_TRAFFIC_ENABLED!=='1'||!p.pm2_env.FAOLLA_TRAFFIC_SIGNING_SECRET||p.pm2_env.FAOLLA_TRAFFIC_SIGNING_SECRET!==candidateEnvironment(s).FAOLLA_TRAFFIC_SIGNING_SECRET))fail('read_index_baseline_features_changed');
 if(s.lane==='runtime-performance'&&(p.pm2_env.FAOLLA_ORDER_ATTENTION_PILOT_SITE_ID!=='10000000'||p.pm2_env.FAOLLA_TRAFFIC_ENABLED!=='1'||!p.pm2_env.FAOLLA_TRAFFIC_SIGNING_SECRET||p.pm2_env.FAOLLA_TRAFFIC_SIGNING_SECRET!==candidateEnvironment(s).FAOLLA_TRAFFIC_SIGNING_SECRET))fail('runtime_performance_baseline_features_changed');
 if(s.lane==='booking-merge-cpu'){
  const env=candidateEnvironment(s);
  if(p.pm2_env.FAOLLA_ORDER_ATTENTION_PILOT_SITE_ID!=='10000000'||p.pm2_env.FAOLLA_TRAFFIC_ENABLED!=='1'||!p.pm2_env.FAOLLA_TRAFFIC_SIGNING_SECRET||p.pm2_env.FAOLLA_TRAFFIC_SIGNING_SECRET!==env.FAOLLA_TRAFFIC_SIGNING_SECRET||p.pm2_env.FAOLLA_TRAFFIC_RETENTION_ENABLED!==env.FAOLLA_TRAFFIC_RETENTION_ENABLED||p.pm2_env.MERCHANT_ENTERPRISE_AUTOMATION_WORKER_ENABLED!=='0'||p.pm2_env.MERCHANT_ENTERPRISE_INVITATION_WORKER_ENABLED!=='0')fail('booking_merge_cpu_baseline_features_changed');
 }
 if(s.lane==='customer-code-performance'){
  const env=verifyCustomerCodeCandidateSettings(s);
  const actual=webReleaseRuntimeEnvironment(read(`/proc/${p.pid}/environ`));
  assertCustomerCodeProjectionOff(p.pm2_env);assertCustomerCodeProjectionOff(actual);
  for(const values of [p.pm2_env,actual]){
   if(values.FAOLLA_ORDER_ATTENTION_PILOT_SITE_ID!=='10000000'||values.FAOLLA_TRAFFIC_ENABLED!=='1'||!values.FAOLLA_TRAFFIC_SIGNING_SECRET||values.FAOLLA_TRAFFIC_SIGNING_SECRET!==env.FAOLLA_TRAFFIC_SIGNING_SECRET||values.FAOLLA_TRAFFIC_RETENTION_ENABLED!==env.FAOLLA_TRAFFIC_RETENTION_ENABLED||values.MERCHANT_ENTERPRISE_AUTOMATION_WORKER_ENABLED!=='0'||values.MERCHANT_ENTERPRISE_INVITATION_WORKER_ENABLED!=='0'||values.FAOLLA_BACKGROUND_JOBS_PAUSED!=='1')fail('customer_code_performance_baseline_features_changed');
  }
 }
 if(s.lane==='public-catalog-batch'&&(p.pm2_env.FAOLLA_ORDER_ATTENTION_PILOT_SITE_ID!=='10000000'||p.pm2_env.FAOLLA_TRAFFIC_ENABLED!=='1'||!p.pm2_env.FAOLLA_TRAFFIC_SIGNING_SECRET||p.pm2_env.FAOLLA_TRAFFIC_SIGNING_SECRET!==candidateEnvironment(s).FAOLLA_TRAFFIC_SIGNING_SECRET))fail('public_catalog_batch_baseline_features_changed');
 return p;
}
function verifyRuntimePerformanceSource(s){
 if(s.lane!=='runtime-performance'&&s.lane!=='booking-merge-cpu'&&s.lane!=='customer-code-performance')return;
 if(run('git',['rev-parse','HEAD'],{cwd:s.directory}).trim()!==s.target||run('git',['status','--porcelain=v1','--untracked-files=all'],{cwd:s.directory}).trim())fail(s.lane==='customer-code-performance'?'customer_code_performance_candidate_source_changed':s.lane==='booking-merge-cpu'?'booking_merge_cpu_candidate_source_changed':'runtime_performance_candidate_source_changed');
}
function publishStatic(source,destination){
 const files=[];function walk(dir,rel=''){for(const e of readdirSync(dir,{withFileTypes:true})){const key=rel?`${rel}/${e.name}`:e.name;if(e.isSymbolicLink())fail('static_symlink');if(e.isDirectory())walk(`${dir}/${e.name}`,key);else if(e.isFile())files.push(key);else fail('static_type_invalid');}}
 walk(source);
 for(const key of files){const path=`${destination}/${key}`;if(existsSync(path)&&(lstatSync(path).isSymbolicLink()||hash(readFileSync(path))!==hash(readFileSync(`${source}/${key}`))))fail('static_collision');}
 for(const key of files){const path=`${destination}/${key}`;if(!existsSync(path)){mkdirSync(path.slice(0,path.lastIndexOf('/')),{recursive:true,mode:0o755});copyFileSync(`${source}/${key}`,path,constants.COPYFILE_EXCL);}}
 return files.length;
}
async function smoke(s,publicMode=false){
 const origin=publicMode?'https://www.faolla.com':`http://127.0.0.1:${s.port}`;
 if((await(await request(`${origin}/api/app-web-version?release=${s.target}`)).json()).buildId!==s.target)fail('candidate_version_mismatch');
 for(const path of ['/','/login','/admin','/super-admin'])await request(origin+path,[200,301,302,303,307,308]);
 const card=await(await request(`${origin}/card/luis-gpyv6u`)).text();
 if(!hasExpectedCardWebsite(card))fail('card_website_regression');
 const contactResponse=await request(`${origin}/card/luis-gpyv6u/contact`);
 const contact=await contactResponse.text();
 if(!contact.includes('URL:https://www.haoyouduosevilla.com/'))fail('vcard_website_regression');
 if(s.lane===BOOKING_RELEASE_LANE){
  assertContactWechatResponse(s,card,contactResponse,contact);
  await contactWechatAttendanceSmoke(origin,publicMode);
  const portal=publicMode?'https://launch.faolla.com':origin;
  const bookingProbe=async(path,status,host)=>{
   if(publicMode)return request((host==='console.faolla.com'?'https://console.faolla.com':portal)+path,[status],host);
   const response=await bookingReleaseProbeFetch(origin+path,{redirect:'manual',headers:{Host:host,Connection:'close'},signal:AbortSignal.timeout(20000)});
   if(response.status!==status)fail(`booking_probe_http:${response.status}:${path.split('?')[0]}`);return response;
  };
  await bookingProbe('/booking-manage',200,'launch.faolla.com');
  await bookingProbe('/api/bookings?siteId=10000000',401,'launch.faolla.com');
  await bookingProbe('/api/super-admin/data-backups',401,'console.faolla.com');
  assertGoogleTransitionFirstPaint(publicMode?await(await request(portal+'/login?oauth=google&accountType=merchant',[200],'launch.faolla.com')).text():await readGoogleTransitionCallbackHtml(s.port));
 }
 if(s.lane==='contact-wechat-code-only')assertContactWechatResponse(s,card,contactResponse,contact);
 if((s.lane===GOOGLE_TRANSITION_RELEASE_LANE||s.lane===RECORDS_UI_RELEASE_LANE)){
  assertContactWechatResponse(s,card,contactResponse,contact);
  const transitionHtml=publicMode?await(await request('https://launch.faolla.com/login?oauth=google&accountType=merchant',[200],'launch.faolla.com')).text():await readGoogleTransitionCallbackHtml(s.port);
  assertGoogleTransitionFirstPaint(transitionHtml);
  await request(`${publicMode?'https://console.faolla.com':origin}/api/super-admin/data-backups`,[401],'console.faolla.com');
  await contactWechatAttendanceSmoke(origin,publicMode);
  const session=publicMode?await request('https://launch.faolla.com/api/auth/merchant-session',[401],'launch.faolla.com'):await merchantLoginReleaseProbeFetch(`${origin}/api/auth/merchant-session`,{redirect:'manual',headers:{Host:'launch.faolla.com',Connection:'close'},signal:AbortSignal.timeout(20000)});
  if(session.status!==401||(await session.json()).authenticated!==false)fail('google_transition_unauthenticated_probe_failed');
  if(publicMode){
   await request('https://faolla.com/api/auth/merchant-session',[421],'faolla.com');
   const response=await request('https://faolla.com/card/luis-gpyv6u/contact');
   assertContactWechatResponse(s,await(await request('https://faolla.com/card/luis-gpyv6u')).text(),response,await response.text());
  }
 }
 if(s.lane===SCOPE_NAV_RELEASE_LANE){
  assertContactWechatResponse(s,card,contactResponse,contact);
  await request(`${publicMode?'https://console.faolla.com':origin}/api/super-admin/data-backups`,[401],'console.faolla.com');
  await contactWechatAttendanceSmoke(origin,publicMode);
  const session=publicMode?await request('https://launch.faolla.com/api/auth/merchant-session',[401],'launch.faolla.com'):await merchantLoginReleaseProbeFetch(`${origin}/api/auth/merchant-session`,{redirect:'manual',headers:{Host:'launch.faolla.com',Connection:'close'},signal:AbortSignal.timeout(20000)});
  if(session.status!==401||(await session.json()).authenticated!==false)fail('scope_navigation_unauthenticated_probe_failed');
  if(publicMode){
   await request('https://faolla.com/api/auth/merchant-session',[421],'faolla.com');
   const response=await request('https://faolla.com/card/luis-gpyv6u/contact');
   assertContactWechatResponse(s,await(await request('https://faolla.com/card/luis-gpyv6u')).text(),response,await response.text());
  }
 }
 if(s.lane===GOOGLE_LOGIN_RELEASE_LANE){
  assertContactWechatResponse(s,card,contactResponse,contact);
  await request(`${publicMode?'https://console.faolla.com':origin}/api/super-admin/data-backups`,[401],'console.faolla.com');
  await contactWechatAttendanceSmoke(origin,publicMode);
  const session=publicMode?await request('https://launch.faolla.com/api/auth/merchant-session',[401],'launch.faolla.com'):await merchantLoginReleaseProbeFetch(`${origin}/api/auth/merchant-session`,{redirect:'manual',headers:{Host:'launch.faolla.com',Connection:'close'},signal:AbortSignal.timeout(20000)});
  if(session.status!==401||(await session.json()).authenticated!==false)fail('google_login_unauthenticated_probe_failed');
  if(publicMode){
   await request('https://faolla.com/api/auth/merchant-session',[421],'faolla.com');
   const response=await request('https://faolla.com/card/luis-gpyv6u/contact');
   assertContactWechatResponse(s,await(await request('https://faolla.com/card/luis-gpyv6u')).text(),response,await response.text());
  }
 }
 if(s.lane===LOGIN_RELEASE_LANE){
  assertContactWechatResponse(s,card,contactResponse,contact);
  await request(`${publicMode?'https://console.faolla.com':origin}/api/super-admin/data-backups`,[401],'console.faolla.com');
  await contactWechatAttendanceSmoke(origin,publicMode);
  const session=publicMode?await request('https://launch.faolla.com/api/auth/merchant-session',[401],'launch.faolla.com'):await merchantLoginReleaseProbeFetch(`${origin}/api/auth/merchant-session`,{redirect:'manual',headers:{Host:'launch.faolla.com',Connection:'close'},signal:AbortSignal.timeout(20000)});
  if(session.status!==401||(await session.json()).authenticated!==false)fail('merchant_login_unauthenticated_probe_failed');
  if(publicMode){
   await request('https://faolla.com/api/auth/merchant-session',[421],'faolla.com');
   const response=await request('https://faolla.com/card/luis-gpyv6u/contact');
   assertContactWechatResponse(s,await(await request('https://faolla.com/card/luis-gpyv6u')).text(),response,await response.text());
  }
 }
 if(s.lane===APPLICATION_RELEASE_LANE){
  const probe=async(path,status,host='launch.faolla.com')=>{
   const response=publicMode?await request(`https://${host}${path}`,[status],host):await applicationReleaseProbeFetch(origin+path,{redirect:'manual',headers:{Host:host,Connection:'close'},signal:AbortSignal.timeout(5000)});
   if(response.status!==status)fail('application_release_smoke_status');return response;
  };
  for(const path of ['/login','/admin'])await probe(path,200);
  for(const path of ['/api/auth/merchant-session','/api/auth/merchant-session?reauth=1']){
   const response=await probe(path,401);if((await response.json()).authenticated!==false)fail('application_release_session_smoke');
  }
  for(const path of ['/api/merchant-enterprise/overview?siteId=10000000','/api/merchant-enterprise/attendance/records?siteId=10000000','/api/bookings?siteId=10000000'])await probe(path,401);
  for(const path of ['/test-harness/enterprise','/test-harness/employee-workspace'])await probe(path,404);
  await probe('/api/super-admin/data-backups',401,'console.faolla.com');
  if(publicMode)for(const host of ['faolla.com','launch.faolla.com']){
   const response=await probe('/api/app-web-version',200,host);
   if((await response.json()).buildId!==s.target)fail('application_release_public_build');
  }
 }
 if(s.lane===BACKUP_RELEASE_LANE){
  assertContactWechatResponse(s,card,contactResponse,contact);
  await request(`${publicMode?'https://console.faolla.com':origin}/api/super-admin/data-backups`,[401],'console.faolla.com');
  await contactWechatAttendanceSmoke(origin,publicMode);
 }
 await request(`${origin}/traffic-card-v1.js`);
 await request(`${origin}/api/super-admin/platform-merchant-snapshot`,[401]);
 await request(`${publicMode?'https://console.faolla.com':origin}/api/super-admin/traffic?siteId=10000000`,[401],'console.faolla.com');
 if(s.lane==='customer-code-performance'){
  await request(`${origin}/api/merchant-customers?siteId=10000000`,[401]);
  await request(`${origin}/api/merchant-customers?siteId=10000000&view=manager-v1`,[401]);
 }
 if(s.lane==='attendance'){
  const portal=publicMode?'https://launch.faolla.com':origin;
  for(const entry of ['/api/merchant-enterprise/attendance/admin','/api/merchant-enterprise/attendance/self','/api/merchant-enterprise/attendance/records'])await request(`${portal}${entry}?siteId=10000000`,[s.attendanceEnabled?401:404],'launch.faolla.com');
  for(const entry of ['/test-harness/enterprise','/test-harness/employee-workspace'])await request(portal+entry,[404],'launch.faolla.com');
 }
 if(s.lane==='contact-wechat-code-only'){
  await contactWechatAttendanceSmoke(origin,publicMode);
  if(publicMode){
   const canonicalCard=await(await request('https://faolla.com/card/luis-gpyv6u')).text(),canonicalContact=await request('https://faolla.com/card/luis-gpyv6u/contact');
   assertContactWechatResponse(s,canonicalCard,canonicalContact,await canonicalContact.text());
  }
 }
 // In-progress requests and existing assets remain served by the previous process.
 const html=await(await request(origin+'/')).text();const assets=[...new Set(html.match(/\/_next\/static\/[^"\s<>]+\.(?:js|css)/g)||[])];
 for(const path of assets)await request(origin+path);return assets.length;
}
function restoreConfigs(s){
 for(const file of WEB_RELEASE_FILES){const h=hash(safeFile(`${proxy}/${file}`));if(h!==s.configs[file].oldHash&&h!==s.configs[file].newHash)fail('rollback_proxy_not_owned');}
 if(s.port===3111||s.oldPort===3111)for(const file of WEB_RELEASE_FILES)assertOnlineProxyRestoreOwnership(safeFile(`${proxy}/${file}`),s.configs[file]);
 const saved=s.lane===APPLICATION_RELEASE_LANE?readRuntimePerformanceSavedConfigs(s,false):s.lane===BOOKING_RELEASE_LANE?readRuntimePerformanceSavedConfigs(s,false):(s.lane===GOOGLE_TRANSITION_RELEASE_LANE||s.lane===RECORDS_UI_RELEASE_LANE)||s.lane===SCOPE_NAV_RELEASE_LANE||s.lane===GOOGLE_LOGIN_RELEASE_LANE||s.lane===LOGIN_RELEASE_LANE||s.lane===BACKUP_RELEASE_LANE||s.lane==='runtime-performance'||s.lane==='booking-merge-cpu'||s.lane==='customer-code-performance'||s.lane==='contact-wechat-code-only'?readRuntimePerformanceSavedConfigs(s,false):null;
 const retention=readOnlineRetentionHistory();
 if(retention.entries.at(-1)?.active.target===s.target)s.retentionRollbackHeadSha256=retention.headSha256;
 for(const file of WEB_RELEASE_FILES)atomic(`${proxy}/${file}`,saved?saved.get(file).before:safeFile(`${operation}/before-${file}`));
 run(nginx,['-t']);run(nginx,['-s','reload']);
 s.status='rolled-back';s.rolledBackAt=new Date().toISOString();save(s);
 // Preserve all schema/data, background processes, marker and candidate artifacts.
 if(existsSync(activeFile)&&JSON.parse(safeFile(activeFile)).target===s.target)atomic(activeFile,JSON.stringify(s.previousActive??{target:s.baseline,port:s.oldPort,directory:s.oldDirectory,name:s.oldName}));
}
function candidateEnvironment(s){void s;return JSON.parse(safeFile(`${operation}/runtime.json`));}
function bookingPublicationClosure(releaseTarget,releaseBaseline){
 const files=run('git',['diff','--name-only',releaseBaseline,releaseTarget],{cwd:app}).trim().split('\n');
 if(releaseTarget===BOOKING_HANDOFF_CANDIDATE)return assertBookingHandoffCandidateClosure({target:releaseTarget,baseline:releaseBaseline,files,readBlob:file=>run('git',['show',`${releaseTarget}:${file}`],{cwd:app})});
 return assertBookingReleaseClosure({baseline:releaseBaseline,files,readBlob:file=>run('git',['show',`${releaseTarget}:${file}`],{cwd:app})});
}
function verifyBookingReviewedStage(){
 if(process.argv.slice(2).length!==3||target!==BOOKING_HANDOFF_CANDIDATE)fail('booking_handoff_stage_invocation');
 const directory=fileURLToPath(new URL('..',controllerModuleUrl)).replace(/\/$/,'');bookingResumeOwnedPath(directory);
 const revision=run('git',['rev-parse','HEAD'],{cwd:directory}).trim();
 run('git',['merge-base','--is-ancestor',target,revision],{cwd:app});
 const files=run('git',['diff','--name-only',target,revision],{cwd:app}).trim().split('\n');
 const closure=assertBookingHandoffToolClosure({baseline:target,files,readBlob:file=>run('git',['show',`${revision}:${file}`],{cwd:app})});
 for(const file of BOOKING_HANDOFF_TOOL_FILES){bookingResumeOwnedPath(`${directory}/${file}`,true);if(hash(safeFile(`${directory}/${file}`))!==hash(run('git',['show',`${revision}:${file}`],{cwd:app})))fail('booking_handoff_stage_source_changed');}
 assertBookingReviewedStageIdentity({requestedAction,target,baseline,toolRevision:revision,currentMain:run('git',['rev-parse','origin/main'],{cwd:app}).trim(),toolHead:revision,toolDirectory:directory,toolClean:!run('git',['status','--porcelain=v1','--untracked-files=all'],{cwd:directory}).trim(),ancestorVerified:true,toolClosureSha256:closure});
 return {toolRevision:revision,toolClosureSha256:closure};
}
function verifyBookingPublication(s,buildRequired=false,p){
 for(const directory of [s.directory,s.oldDirectory]){bookingResumeOwnedPath(directory);bookingResumeOwnedPath(`${directory}/node_modules`);}
 if(s.baseline!==BOOKING_RELEASE_BASELINE||run('git',['rev-parse','HEAD'],{cwd:s.directory}).trim()!==s.target||run('git',['status','--porcelain=v1','--untracked-files=all'],{cwd:s.directory}).trim()||bookingPublicationClosure(s.target,s.baseline)!==s.bookingClosureSha256)fail('booking_publication_source_changed');
 for(const directory of [s.directory,s.oldDirectory])if(hash(safeFile(`${directory}/package-lock.json`))!==s.bookingDependencyLockSha256)fail('booking_publication_dependencies_changed');
 const env=candidateEnvironment(s),prior=pm().find(item=>item.name===s.oldName);
 if(!prior||prior.pid!==s.bookingBaselinePid||prior.pm2_env.status!=='online'||prior.pm2_env.pm_cwd!==s.oldDirectory)fail('booking_publication_baseline_changed');
 if(hash(safeFile(`${operation}/runtime.json`))!==s.bookingRuntimeSha256||hash(safeFile(`${s.oldDirectory}/.env.local`))!==s.bookingBaselineEnvironmentFileSha256||hash(safeFile(`${s.directory}/.env.local`))!==s.bookingEnvironmentFileSha256)fail('booking_publication_environment_file_changed');
 if(safeFile(`${s.directory}/.env.local`)!==loginCandidateEnvironmentText(safeFile(`${s.oldDirectory}/.env.local`),bookingCandidateOverrides(s,env.FAOLLA_WEB_RELEASED_AT)))fail('booking_publication_environment_delta_invalid');
 const protectedHash=values=>hash(JSON.stringify(bookingProtectedEnvironment(values)));
 const inherited=webReleaseRuntimeEnvironment(read(`/proc/${prior.pid}/environ`));
 for(const values of [env,inherited])if(protectedHash(values)!==s.bookingInheritedEnvironmentSha256)fail('booking_publication_protected_environment_changed');
 for(const[key,value]of Object.entries(bookingProtectedEnvironment(env)))if(prior.pm2_env[key]!==value)fail('booking_publication_baseline_saved_environment_changed');
 for(const values of [inherited,prior.pm2_env])assertBookingCompatibilityEnvironment(values,{allowAbsent:true});
 assertAttendanceCandidateEnvironment(inherited,'database-ready');
 const fixed={...bookingCandidateOverrides(s,env.FAOLLA_WEB_RELEASED_AT),PWD:s.directory,PM2_HOME:'/root/.pm2',NODE_OPTIONS:'--max-old-space-size=4096',NEXT_TELEMETRY_DISABLED:'1'};
 for(const values of [env,...(p?[p.pm2_env,webReleaseRuntimeEnvironment(read(`/proc/${p.pid}/environ`))]:[])]){
  assertBookingCompatibilityEnvironment(values);assertAttendanceCandidateEnvironment(values,'database-ready');
  for(const[key,value]of Object.entries(bookingProtectedEnvironment(env)))if(values[key]!==value)fail('booking_publication_environment_changed');
  for(const[key,value]of Object.entries(fixed))if(values[key]!==value)fail('booking_publication_candidate_environment_invalid');
 }
 if(p&&realpathSync(`/proc/${p.pid}/cwd`)!==s.directory)fail('booking_publication_candidate_directory_changed');
 if(buildRequired){const text=safeFile(`${operation}/attendance-build-proof.json`),proof=JSON.parse(text);
  if(hash(text)!==s.bookingBuildProofSha256||proof.target!==s.target||proof.buildId!==safeFile(`${s.directory}/.next/BUILD_ID`).trim()||proof.guardedCommand!=='npm run build'||proof.memoryBytes!==4*1024**3||proof.heapMiB!==3072||proof.cpuQuotaPercent!==100||proof.tasks!==128||proof.seconds!==1200||proof.privateNetworkVerified!==true||proof.swapBytes!==0)fail('booking_publication_build_proof_changed');}
}
async function verifyBookingDatabaseProof(s){
 const text=safeFile(`${operation}/booking-database-inactive.json`),proof=JSON.parse(text);
 if(hash(text)!==s.bookingDatabaseProofSha256||proof.target!==s.target||proof.baseline!==s.baseline||proof.atomicActive!==false||proof.status!=='installed-inactive')fail('booking_publication_database_proof_changed');
 await verifyInactiveBookingSchema({rootDir:s.directory});
}
function googleTransitionClosure(releaseTarget,releaseBaseline,releaseLane=GOOGLE_TRANSITION_RELEASE_LANE){
 const files=run('git',['diff','--name-only',releaseBaseline,releaseTarget],{cwd:app}).trim().split('\n');
 return (releaseLane===RECORDS_UI_RELEASE_LANE?assertRecordsUiReleaseClosure:assertGoogleTransitionReleaseClosure)({baseline:releaseBaseline,files,readBlob:(file,revision=releaseTarget)=>run('git',['show',`${revision}:${file}`],{cwd:app})});
}
function verifyGoogleTransitionRelease(s,buildRequired=false,p){
 for(const directory of [s.directory,s.oldDirectory]){bookingResumeOwnedPath(directory);bookingResumeOwnedPath(`${directory}/node_modules`);}
 if(s.baseline!==GOOGLE_TRANSITION_RELEASE_BASELINE||run('git',['rev-parse','HEAD'],{cwd:s.directory}).trim()!==s.target||run('git',['status','--porcelain=v1','--untracked-files=all'],{cwd:s.directory}).trim()||googleTransitionClosure(s.target,s.baseline,s.lane)!==s.googleTransitionClosureSha256)fail('google_transition_candidate_source_changed');
 for(const directory of [s.directory,s.oldDirectory])if(hash(safeFile(`${directory}/package-lock.json`))!==s.googleTransitionDependencyLockSha256)fail('google_transition_dependencies_changed');
 const env=candidateEnvironment(s),prior=pm().find(item=>item.name===s.oldName);
 if(!prior||prior.pid!==s.googleTransitionBaselinePid||prior.pm2_env.status!=='online'||prior.pm2_env.pm_cwd!==s.oldDirectory)fail('google_transition_baseline_process_changed');
 if(hash(safeFile(`${operation}/runtime.json`))!==s.googleTransitionRuntimeSha256||hash(safeFile(`${s.oldDirectory}/.env.local`))!==s.googleTransitionBaselineEnvironmentFileSha256||hash(safeFile(`${s.directory}/.env.local`))!==s.googleTransitionEnvironmentFileSha256)fail('google_transition_environment_file_changed');
 if(safeFile(`${s.directory}/.env.local`)!==loginCandidateEnvironmentText(safeFile(`${s.oldDirectory}/.env.local`),loginCandidateOverrides(s,env.FAOLLA_WEB_RELEASED_AT)))fail('google_transition_environment_delta_invalid');
 if(hash(JSON.stringify(loginProtectedEnvironment(env)))!==s.googleTransitionInheritedEnvironmentSha256)fail('google_transition_environment_changed');
 const actualBaseline=webReleaseRuntimeEnvironment(read(`/proc/${prior.pid}/environ`));
 assertLoginEnvironment(actualBaseline,env);assertLoginEnvironment(prior.pm2_env,env,false);
 for(const values of [actualBaseline,env])assertAttendanceCandidateEnvironment(values,'database-ready');
 if(env.PWD!==s.directory||env.FAOLLA_SUPER_ADMIN_ORIGIN!=='https://console.faolla.com'||env.FAOLLA_TRAFFIC_ENABLED!=='1'||!env.FAOLLA_TRAFFIC_SIGNING_SECRET||env.FAOLLA_ORDER_ATTENTION_PILOT_SITE_ID!=='10000000')fail('google_transition_features_changed');
 const fixed={...loginCandidateOverrides(s,env.FAOLLA_WEB_RELEASED_AT),PWD:s.directory,PM2_HOME:'/root/.pm2',NODE_OPTIONS:'--max-old-space-size=4096',NEXT_TELEMETRY_DISABLED:'1'};
 for(const values of [env,...(p?[p.pm2_env,webReleaseRuntimeEnvironment(read(`/proc/${p.pid}/environ`))]:[])]){
  assertLoginEnvironment(values,env,values!==p?.pm2_env);
  assertAttendanceCandidateEnvironment(values,'database-ready');
  for(const [key,value] of Object.entries(fixed))if(values[key]!==value)fail('google_transition_candidate_environment_invalid');
 }
 if(p&&realpathSync(`/proc/${p.pid}/cwd`)!==s.directory)fail('google_transition_candidate_directory_changed');
 if(buildRequired){
  const text=safeFile(`${operation}/attendance-build-proof.json`),proof=JSON.parse(text);
  if(hash(text)!==s.googleTransitionBuildProofSha256||proof.target!==s.target||proof.buildId!==safeFile(`${s.directory}/.next/BUILD_ID`).trim()||proof.guardedCommand!=='npm run build'||proof.memoryBytes!==4*1024**3||proof.heapMiB!==3072||proof.cpuQuotaPercent!==100||proof.tasks!==128||proof.seconds!==1200||proof.privateNetworkVerified!==true||proof.swapBytes!==0)fail('google_transition_build_proof_changed');
 }
}
function scopeNavigationClosure(releaseTarget,releaseBaseline){
 const files=run('git',['diff','--name-only',releaseBaseline,releaseTarget],{cwd:app}).trim().split('\n');
 return assertScopeNavigationReleaseClosure({baseline:releaseBaseline,files,readBlob:(file,revision=releaseTarget)=>run('git',['show',`${revision}:${file}`],{cwd:app})});
}
function verifyScopeNavigationRelease(s,buildRequired=false,p){
 for(const directory of [s.directory,s.oldDirectory]){bookingResumeOwnedPath(directory);bookingResumeOwnedPath(`${directory}/node_modules`);}
 if(s.baseline!==SCOPE_NAV_RELEASE_BASELINE||run('git',['rev-parse','HEAD'],{cwd:s.directory}).trim()!==s.target||run('git',['status','--porcelain=v1','--untracked-files=all'],{cwd:s.directory}).trim()||scopeNavigationClosure(s.target,s.baseline)!==s.scopeNavigationClosureSha256)fail('scope_navigation_candidate_source_changed');
 for(const directory of [s.directory,s.oldDirectory])if(hash(safeFile(`${directory}/package-lock.json`))!==s.scopeNavigationDependencyLockSha256)fail('scope_navigation_dependencies_changed');
 const env=candidateEnvironment(s),prior=pm().find(item=>item.name===s.oldName);
 if(!prior||prior.pid!==s.scopeNavigationBaselinePid||prior.pm2_env.status!=='online'||prior.pm2_env.pm_cwd!==s.oldDirectory)fail('scope_navigation_baseline_process_changed');
 if(hash(safeFile(`${operation}/runtime.json`))!==s.scopeNavigationRuntimeSha256||hash(safeFile(`${s.oldDirectory}/.env.local`))!==s.scopeNavigationBaselineEnvironmentFileSha256||hash(safeFile(`${s.directory}/.env.local`))!==s.scopeNavigationEnvironmentFileSha256)fail('scope_navigation_environment_file_changed');
 if(safeFile(`${s.directory}/.env.local`)!==loginCandidateEnvironmentText(safeFile(`${s.oldDirectory}/.env.local`),loginCandidateOverrides(s,env.FAOLLA_WEB_RELEASED_AT)))fail('scope_navigation_environment_delta_invalid');
 if(hash(JSON.stringify(loginProtectedEnvironment(env)))!==s.scopeNavigationInheritedEnvironmentSha256)fail('scope_navigation_environment_changed');
 const actualBaseline=webReleaseRuntimeEnvironment(read(`/proc/${prior.pid}/environ`));
 assertLoginEnvironment(actualBaseline,env);assertLoginEnvironment(prior.pm2_env,env,false);
 for(const values of [actualBaseline,env])assertAttendanceCandidateEnvironment(values,'database-ready');
 if(env.PWD!==s.directory||env.FAOLLA_SUPER_ADMIN_ORIGIN!=='https://console.faolla.com'||env.FAOLLA_TRAFFIC_ENABLED!=='1'||!env.FAOLLA_TRAFFIC_SIGNING_SECRET||env.FAOLLA_ORDER_ATTENTION_PILOT_SITE_ID!=='10000000')fail('scope_navigation_features_changed');
 const fixed={...loginCandidateOverrides(s,env.FAOLLA_WEB_RELEASED_AT),PWD:s.directory,PM2_HOME:'/root/.pm2',NODE_OPTIONS:'--max-old-space-size=4096',NEXT_TELEMETRY_DISABLED:'1'};
 for(const values of [env,...(p?[p.pm2_env,webReleaseRuntimeEnvironment(read(`/proc/${p.pid}/environ`))]:[])]){
  assertLoginEnvironment(values,env,values!==p?.pm2_env);
  assertAttendanceCandidateEnvironment(values,'database-ready');
  for(const [key,value] of Object.entries(fixed))if(values[key]!==value)fail('scope_navigation_candidate_environment_invalid');
 }
 if(p&&realpathSync(`/proc/${p.pid}/cwd`)!==s.directory)fail('scope_navigation_candidate_directory_changed');
 if(buildRequired){
  const text=safeFile(`${operation}/attendance-build-proof.json`),proof=JSON.parse(text);
  if(hash(text)!==s.scopeNavigationBuildProofSha256||proof.target!==s.target||proof.buildId!==safeFile(`${s.directory}/.next/BUILD_ID`).trim()||proof.guardedCommand!=='npm run build'||proof.memoryBytes!==4*1024**3||proof.heapMiB!==3072||proof.cpuQuotaPercent!==100||proof.tasks!==128||proof.seconds!==1200||proof.privateNetworkVerified!==true||proof.swapBytes!==0)fail('scope_navigation_build_proof_changed');
 }
}
function googleLoginClosure(releaseTarget,releaseBaseline){
 const files=run('git',['diff','--name-only',releaseBaseline,releaseTarget],{cwd:app}).trim().split('\n');
 return assertGoogleLoginReleaseClosure({baseline:releaseBaseline,files,readBlob:(file,revision=releaseTarget)=>run('git',['show',`${revision}:${file}`],{cwd:app})});
}
function verifyGoogleLoginRelease(s,buildRequired=false,p){
 for(const directory of [s.directory,s.oldDirectory]){bookingResumeOwnedPath(directory);bookingResumeOwnedPath(`${directory}/node_modules`);}
 if(s.baseline!==GOOGLE_LOGIN_RELEASE_BASELINE||run('git',['rev-parse','HEAD'],{cwd:s.directory}).trim()!==s.target||run('git',['status','--porcelain=v1','--untracked-files=all'],{cwd:s.directory}).trim()||googleLoginClosure(s.target,s.baseline)!==s.googleLoginClosureSha256)fail('google_login_candidate_source_changed');
 for(const directory of [s.directory,s.oldDirectory])if(hash(safeFile(`${directory}/package-lock.json`))!==s.googleLoginDependencyLockSha256)fail('google_login_dependencies_changed');
 const env=candidateEnvironment(s),prior=pm().find(item=>item.name===s.oldName);
 if(!prior||prior.pid!==s.googleLoginBaselinePid||prior.pm2_env.status!=='online'||prior.pm2_env.pm_cwd!==s.oldDirectory)fail('google_login_baseline_process_changed');
 if(hash(safeFile(`${operation}/runtime.json`))!==s.googleLoginRuntimeSha256||hash(safeFile(`${s.oldDirectory}/.env.local`))!==s.googleLoginBaselineEnvironmentFileSha256||hash(safeFile(`${s.directory}/.env.local`))!==s.googleLoginEnvironmentFileSha256)fail('google_login_environment_file_changed');
 if(safeFile(`${s.directory}/.env.local`)!==loginCandidateEnvironmentText(safeFile(`${s.oldDirectory}/.env.local`),loginCandidateOverrides(s,env.FAOLLA_WEB_RELEASED_AT)))fail('google_login_environment_delta_invalid');
 if(hash(JSON.stringify(loginProtectedEnvironment(env)))!==s.googleLoginInheritedEnvironmentSha256)fail('google_login_environment_changed');
 const actualBaseline=webReleaseRuntimeEnvironment(read(`/proc/${prior.pid}/environ`));
 assertLoginEnvironment(actualBaseline,env);assertLoginEnvironment(prior.pm2_env,env,false);
 for(const values of [actualBaseline,env])assertAttendanceCandidateEnvironment(values,'database-ready');
 if(env.PWD!==s.directory||env.FAOLLA_SUPER_ADMIN_ORIGIN!=='https://console.faolla.com'||env.FAOLLA_TRAFFIC_ENABLED!=='1'||!env.FAOLLA_TRAFFIC_SIGNING_SECRET||env.FAOLLA_ORDER_ATTENTION_PILOT_SITE_ID!=='10000000')fail('google_login_features_changed');
 const fixed={...loginCandidateOverrides(s,env.FAOLLA_WEB_RELEASED_AT),PWD:s.directory,PM2_HOME:'/root/.pm2',NODE_OPTIONS:'--max-old-space-size=4096',NEXT_TELEMETRY_DISABLED:'1'};
 for(const values of [env,...(p?[p.pm2_env,webReleaseRuntimeEnvironment(read(`/proc/${p.pid}/environ`))]:[])]){
  assertLoginEnvironment(values,env,values!==p?.pm2_env);
  assertAttendanceCandidateEnvironment(values,'database-ready');
  for(const [key,value] of Object.entries(fixed))if(values[key]!==value)fail('google_login_candidate_environment_invalid');
 }
 if(p&&realpathSync(`/proc/${p.pid}/cwd`)!==s.directory)fail('google_login_candidate_directory_changed');
 if(buildRequired){
  const text=safeFile(`${operation}/attendance-build-proof.json`),proof=JSON.parse(text);
  if(hash(text)!==s.googleLoginBuildProofSha256||proof.target!==s.target||proof.buildId!==safeFile(`${s.directory}/.next/BUILD_ID`).trim()||proof.guardedCommand!=='npm run build'||proof.memoryBytes!==4*1024**3||proof.heapMiB!==3072||proof.cpuQuotaPercent!==100||proof.tasks!==128||proof.seconds!==1200||proof.privateNetworkVerified!==true||proof.swapBytes!==0)fail('google_login_build_proof_changed');
 }
}
function loginClosure(releaseTarget,releaseBaseline){
 const files=run('git',['diff','--name-only',releaseBaseline,releaseTarget],{cwd:app}).trim().split('\n');
 return assertLoginReleaseClosure({baseline:releaseBaseline,files,readBlob:(file,revision=releaseTarget)=>run('git',['show',`${revision}:${file}`],{cwd:app})});
}
function verifyLoginRelease(s,buildRequired=false,p){
 for(const directory of [s.directory,s.oldDirectory]){bookingResumeOwnedPath(directory);bookingResumeOwnedPath(`${directory}/node_modules`);}
 if(s.baseline!==LOGIN_RELEASE_BASELINE||run('git',['rev-parse','HEAD'],{cwd:s.directory}).trim()!==s.target||run('git',['status','--porcelain=v1','--untracked-files=all'],{cwd:s.directory}).trim()||loginClosure(s.target,s.baseline)!==s.loginClosureSha256)fail('merchant_login_candidate_source_changed');
 for(const directory of [s.directory,s.oldDirectory])if(hash(safeFile(`${directory}/package-lock.json`))!==s.loginDependencyLockSha256)fail('merchant_login_dependencies_changed');
 const env=candidateEnvironment(s),prior=pm().find(item=>item.name===s.oldName);
 if(!prior||prior.pid!==s.loginBaselinePid||prior.pm2_env.status!=='online'||prior.pm2_env.pm_cwd!==s.oldDirectory)fail('merchant_login_baseline_process_changed');
 if(hash(safeFile(`${operation}/runtime.json`))!==s.loginRuntimeSha256||hash(safeFile(`${s.oldDirectory}/.env.local`))!==s.loginBaselineEnvironmentFileSha256||hash(safeFile(`${s.directory}/.env.local`))!==s.loginEnvironmentFileSha256)fail('merchant_login_environment_file_changed');
 if(safeFile(`${s.directory}/.env.local`)!==loginCandidateEnvironmentText(safeFile(`${s.oldDirectory}/.env.local`),loginCandidateOverrides(s,env.FAOLLA_WEB_RELEASED_AT)))fail('merchant_login_environment_delta_invalid');
 if(hash(JSON.stringify(loginProtectedEnvironment(env)))!==s.loginInheritedEnvironmentSha256)fail('merchant_login_environment_changed');
 const actualBaseline=webReleaseRuntimeEnvironment(read(`/proc/${prior.pid}/environ`));
 assertLoginEnvironment(actualBaseline,env);assertLoginEnvironment(prior.pm2_env,env,false);
 for(const values of [actualBaseline,env])assertAttendanceCandidateEnvironment(values,'database-ready');
 if(env.PWD!==s.directory||env.FAOLLA_SUPER_ADMIN_ORIGIN!=='https://console.faolla.com'||env.FAOLLA_TRAFFIC_ENABLED!=='1'||!env.FAOLLA_TRAFFIC_SIGNING_SECRET||env.FAOLLA_ORDER_ATTENTION_PILOT_SITE_ID!=='10000000')fail('merchant_login_features_changed');
 const fixed={...loginCandidateOverrides(s,env.FAOLLA_WEB_RELEASED_AT),PWD:s.directory,PM2_HOME:'/root/.pm2',NODE_OPTIONS:'--max-old-space-size=4096',NEXT_TELEMETRY_DISABLED:'1'};
 for(const values of [env,...(p?[p.pm2_env,webReleaseRuntimeEnvironment(read(`/proc/${p.pid}/environ`))]:[])]){
  assertLoginEnvironment(values,env,values!==p?.pm2_env);
  assertAttendanceCandidateEnvironment(values,'database-ready');
  for(const [key,value] of Object.entries(fixed))if(values[key]!==value)fail('merchant_login_candidate_environment_invalid');
 }
 if(p&&realpathSync(`/proc/${p.pid}/cwd`)!==s.directory)fail('merchant_login_candidate_directory_changed');
 if(buildRequired){
  const text=safeFile(`${operation}/attendance-build-proof.json`),proof=JSON.parse(text);
  if(hash(text)!==s.loginBuildProofSha256||proof.target!==s.target||proof.buildId!==safeFile(`${s.directory}/.next/BUILD_ID`).trim()||proof.guardedCommand!=='npm run build'||proof.memoryBytes!==4*1024**3||proof.heapMiB!==3072||proof.cpuQuotaPercent!==100||proof.tasks!==128||proof.seconds!==1200||proof.privateNetworkVerified!==true||proof.swapBytes!==0)fail('merchant_login_build_proof_changed');
 }
}
function applicationReleaseClosure(releaseTarget,releaseBaseline){
 const rows=revision=>parseSourceTree(sourceGit(app,['ls-tree','-r','-z',revision]));
 const manifest=JSON.parse(sourceGit(app,['show',`${releaseTarget}:${APPLICATION_RELEASE_MANIFEST}`]).toString());
 const proof=assertApplicationReleaseManifest(manifest,{baseline:releaseBaseline,baselineRows:rows(releaseBaseline),targetRows:rows(releaseTarget)});
 assertApplicationReleasePackage(JSON.parse(sourceGit(app,['show',`${releaseBaseline}:package.json`])),JSON.parse(sourceGit(app,['show',`${releaseTarget}:package.json`])));
 return {...proof,manifest};
}
function assertApplicationExecutionSource(){
 const directory=fileURLToPath(new URL('..',controllerModuleUrl)).replace(/\/$/,'');
 const retained=reviewedNavigationApplicationSource()??reviewedStartupApplicationSource()??reviewedChatApplicationSource()??reviewedCardBridgeSource();
 if(retained){if(retained.target!==target||directory!==retained.tool.directory)fail('application_release_execution_source');return inspectPinnedExecutionSource({revision:retained.toolRevision,directory});}
 if(directory!==`/var/lib/faolla-online-code/${target}`)fail('application_release_execution_source');
 return inspectPinnedExecutionSource({revision:target,directory});
}
function verifyApplicationRelease(s,buildRequired=false,p){
 assertApplicationExecutionSource();
 if(s.target!==target||s.directory!==`${app}.web-releases/${target.slice(0,12)}-online`||s.name!==`merchant-space-online-${target.slice(0,12)}`||s.oldDirectory!==`${app}.web-releases/${s.baseline.slice(0,12)}-online`||s.previousActive?.target!==s.baseline)fail('application_release_state_identity');
 for(const directory of [s.directory,s.oldDirectory]){bookingResumeOwnedPath(directory);bookingResumeOwnedPath(`${directory}/node_modules`);}
 const closure=applicationReleaseClosure(s.target,s.baseline);
 if([2,3,5].includes(closure.manifest.schemaVersion))assertRecordedSchemaDatabase(closure.manifest);
 if(closure.manifestSha256!==s.applicationManifestSha256||run('git',['rev-parse','HEAD'],{cwd:s.directory}).trim()!==s.target||run('git',['status','--porcelain=v1','--untracked-files=all'],{cwd:s.directory}).trim())fail('application_release_source_changed');
 for(const directory of [s.directory,s.oldDirectory])if(hash(safeFile(`${directory}/package-lock.json`))!==s.applicationDependencyLockSha256)fail('application_release_dependencies_changed');
 const env=candidateEnvironment(s),prior=pm().find(item=>item.name===s.oldName);
 if(!prior||prior.pid!==s.applicationBaselinePid||prior.pm2_env.status!=='online'||prior.pm2_env.pm_cwd!==s.oldDirectory||realpathSync(`/proc/${prior.pid}/cwd`)!==s.oldDirectory)fail('application_release_baseline_changed');
 if(hash(safeFile(`${operation}/runtime.json`))!==s.applicationRuntimeSha256||hash(safeFile(`${s.oldDirectory}/.env.local`))!==s.applicationBaselineEnvironmentFileSha256||hash(safeFile(`${s.directory}/.env.local`))!==s.applicationEnvironmentFileSha256)fail('application_release_environment_file_changed');
 if(safeFile(`${s.directory}/.env.local`)!==loginCandidateEnvironmentText(safeFile(`${s.oldDirectory}/.env.local`),loginCandidateOverrides(s,env.FAOLLA_WEB_RELEASED_AT)))fail('application_release_environment_delta');
 if(hash(JSON.stringify(loginProtectedEnvironment(env)))!==s.applicationInheritedEnvironmentSha256)fail('application_release_environment_changed');
 const actualBaseline=webReleaseRuntimeEnvironment(read(`/proc/${prior.pid}/environ`));
 assertLoginEnvironment(actualBaseline,env);assertLoginEnvironment(prior.pm2_env,env,false);
 const fixed={...loginCandidateOverrides(s,env.FAOLLA_WEB_RELEASED_AT),PWD:s.directory,PM2_HOME:'/root/.pm2',NODE_OPTIONS:'--max-old-space-size=4096',NEXT_TELEMETRY_DISABLED:'1'};
 for(const values of [actualBaseline,env,...(p?[p.pm2_env,webReleaseRuntimeEnvironment(read(`/proc/${p.pid}/environ`))]:[])]){
  assertAttendanceCandidateEnvironment(values,'database-ready');
  if(values.RESEND_API_KEY||values.BOOKING_CONFIRMATION_EMAIL_FROM)fail('application_release_mail_must_remain_off');
  if(values!==actualBaseline){assertLoginEnvironment(values,env,values!==p?.pm2_env);for(const [key,value]of Object.entries(fixed))if(values[key]!==value)fail('application_release_candidate_environment');}
 }
 if(p&&realpathSync(`/proc/${p.pid}/cwd`)!==s.directory)fail('application_release_candidate_directory');
 if(buildRequired){
  const text=safeFile(`${operation}/attendance-build-proof.json`),proof=JSON.parse(text);
  if(hash(text)!==s.applicationBuildProofSha256||proof.target!==s.target||proof.buildId!==safeFile(`${s.directory}/.next/BUILD_ID`).trim()||proof.guardedCommand!=='npm run build'||proof.memoryBytes!==4*1024**3||proof.heapMiB!==3072||proof.cpuQuotaPercent!==100||proof.tasks!==128||proof.seconds!==1200||proof.privateNetworkVerified!==true||proof.swapBytes!==0)fail('application_release_build_proof');
 }
}
function assertApplicationWorkerReady(all){
 const history=readOnlineRetentionHistory(),certificate=latestBookingVerifierCertificate(history);
 const worker=certificate&&all.find(item=>item.name===(certificate.workerRelease?.priorWorker.name??REBOOT_WORKER_NAME));
 if(!worker||worker.pm2_env.status!=='online'||worker.pm2_env.pm_exec_path!==`/var/lib/faolla-online-code/${certificate.toolRevision}/scripts/booking-atomic-worker.mjs`)fail('application_release_worker_upgrade_required');
 const directory=`/var/lib/faolla-online-code/${certificate.toolRevision}`;
 for(const file of ['scripts/booking-atomic-worker.mjs','scripts/application-release-policy.mjs']){
  bookingResumeOwnedPath(`${directory}/${file}`,true);
  if(hash(safeFile(`${directory}/${file}`))!==hash(sourceGit(app,['show',`${target}:${file}`])))fail('application_release_worker_upgrade_required');
 }
}
const usesReservedPort=s=>[s.port,s.oldPort].includes(ORDINARY_RELEASE_RESERVED_PORT);
function reservedStateProof(s){
 if(!usesReservedPort(s)&&s.applicationReservedSlot===undefined)return;
 if(s.lane!==APPLICATION_RELEASE_LANE)fail('ordinary_release_reserved_slot_lane');
 if(s.port!==ORDINARY_RELEASE_RESERVED_PORT){
  if(s.applicationReservedSlot!==undefined)fail('ordinary_release_reserved_slot_state');
  return;
 }
 const stored=s.applicationReservedSlot;
 if(!stored||Object.keys(stored).sort().join(',')!=='admission,sha256')fail('ordinary_release_reserved_slot_state');
 const proven=assertOrdinaryReleaseReservedSlotAdmission(JSON.stringify(stored.admission)+'\n',{
  target:s.target,baseline:s.baseline,controller:s.target,retentionHeadSha256:s.retentionHeadSha256});
 if(stored.sha256!==proven.sha256)fail('ordinary_release_reserved_slot_state');
 return proven;
}
const RESERVED_SLOT_ADMISSIONS_DIRECTORY='/var/lib/faolla-ordinary-release-slot-admissions';
// Read-only storage check, shared with the isolated rehearsal. The formal
// controller binds a fixed directory independent of the release journal.
function readReservedSlotAdmissionFromDirectory(directory,identity){
 const {target}=identity;
 if(typeof target!=='string'||!/^[a-f0-9]{40}(?![\s\S])/.test(target))fail('ordinary_release_reserved_slot_admission_identity');
 const receipt=`${directory}/${target}.json`;
 try{lstatSync(directory);}catch(error){if(error.code==='ENOENT')return null;throw error;}
 ownedReleasePath(directory,{directory:true,privateMode:true});
 try{lstatSync(receipt);}catch(error){if(error.code==='ENOENT')return null;throw error;}
 return assertOrdinaryReleaseReservedSlotAdmission(bookingHostRead(receipt),identity);
}
function readReservedAdmission(identity){
 // Never creates, alters, consumes or falls back to a legacy path.
 return readReservedSlotAdmissionFromDirectory(RESERVED_SLOT_ADMISSIONS_DIRECTORY,identity);
}
async function observeReservedRegistry(lock,work){
 assertOnlineRetentionHeldLocks(lock);
 const {withPinnedFormalPm2Process}=await import('./release-toolchain-proc-witness.mjs');
 const {collectFormalBookingPm2Registry}=await import('./release-toolchain-pm2-observation.mjs');
 return withPinnedFormalPm2Process(async verifyDaemon=>{
  const check=()=>{assertOnlineRetentionHeldLocks(lock);verifyDaemon();};
  check();const observation=collectFormalBookingPm2Registry();
  const result=await work(observation,check);check();return result;
 });
}
function assertReservedWorkerReadiness(rows,history,revision){
 assertApplicationWorkerReady(rows);
 const certificate=latestBookingVerifierCertificate(history);
 const worker=certificate&&rows.find(item=>item.name===(certificate.workerRelease?.priorWorker.name??REBOOT_WORKER_NAME));
 if(!worker||!Number.isSafeInteger(worker.pid)||worker.pid<=0)fail('application_release_worker_upgrade_required');
 const directory=`/var/lib/faolla-online-code/${certificate.toolRevision}`;
 return assertApplicationSlotWorkerReady({certificate,worker,revision,readInstalled:file=>bookingHostRead(`${directory}/${file}`,{privateMode:false,binary:true}),
  readReviewed:file=>sourceGit(app,['show',`${revision}:${file}`])});
}
const reservedSocketObservation=()=>parseRetirementSockets(run('ss',['-ltnpH']),run('ss',['-tnpH']));
async function verifyReservedForward(s,lock,{phase,requireAdmission}){
 const stateProof=reservedStateProof(s);
 if(s.lane!==APPLICATION_RELEASE_LANE||!usesReservedPort(s)&&!s.processes?.some(row=>row.port===ORDINARY_RELEASE_RESERVED_PORT&&row.status==='online'))return;
 const history=readOnlineRetentionHistory(),latest=history.entries.at(-1);
 if(!usesReservedPort(s)&&![latest?.active.port,latest?.rollback.port].includes(ORDINARY_RELEASE_RESERVED_PORT))return;
 const controller=assertApplicationExecutionSource().revision;
 if(stateProof&&requireAdmission){
  if(controller!==s.target||history.headSha256!==s.retentionHeadSha256)fail('ordinary_release_reserved_slot_admission_identity');
  if(readReservedAdmission({target:s.target,baseline:s.baseline,controller,retentionHeadSha256:s.retentionHeadSha256})?.sha256!==stateProof.sha256)fail('ordinary_release_reserved_slot_admission_changed');
 }
 return observeReservedRegistry(lock,async({rows,daemon,daemonPeer},check)=>{
  const factsTarget=s.port===ORDINARY_RELEASE_RESERVED_PORT;
  const inherited=[latest?.active,latest?.rollback].find(row=>row?.port===ORDINARY_RELEASE_RESERVED_PORT);
  if(factsTarget&&requireAdmission&&inherited)fail('ordinary_release_reserved_slot_port_occupied');
  const worker=assertReservedWorkerReadiness(rows,history,controller);
  if(factsTarget&&s.applicationReservedSlotWorker!==undefined&&JSON.stringify(worker)!==JSON.stringify(s.applicationReservedSlotWorker))fail('ordinary_release_reserved_slot_worker_changed');
  if(!factsTarget&&!inherited)return;
  const owner=factsTarget?{name:s.name,directory:s.directory}:inherited;
  const observedPhase=factsTarget?phase:'routed';
  const processes=rows.map(normalizeRetirementProcess);
  const {captureProcessFact}=await import('./check-production-runtime-supervision.mjs');
  const row=processes.find(process=>process.name===owner.name);
  const sample=observedPhase==='vacant'?null:captureProcessFact(row?.pid);
  const {listeners,established:connections}=reservedSocketObservation();
  if(observedPhase==='vacant'&&selectOnlineCandidatePort({occupiedPorts:listeners.map(row=>row.port),ordinary:true,allowReserved:true})!==ORDINARY_RELEASE_RESERVED_PORT)fail('ordinary_release_reserved_slot_not_needed_or_occupied');
  const nginxText=observedPhase==='routed'?undefined:run(nginx,['-T']);check();
  if(factsTarget&&requireAdmission&&readOnlineRetentionHistory().headSha256!==s.retentionHeadSha256)fail('ordinary_release_reserved_slot_admission_identity');
  assertOrdinaryReleaseReservedSlot({phase:observedPhase,listeners,connections,processes,nginxText,
   ...(sample?{expected:{name:owner.name,pmId:row.pmId,pid:row.pid,cwd:owner.directory}}:{})});
  if(!sample)return {worker};
  if(sample.uid!==0||sample.parentPid!==daemon.pid||sample.cwd!==owner.directory||sample.executable!==process.execPath||
      JSON.stringify(captureProcessFact(sample.pid))!==JSON.stringify(sample))fail('ordinary_release_reserved_slot_candidate_identity');
  const birth={pid:sample.pid,pmId:row.pmId,startTicks:sample.startTicks,bootId:daemonPeer.bootId};
  if(factsTarget&&s.applicationReservedSlotBirth!==undefined&&JSON.stringify(birth)!==JSON.stringify(s.applicationReservedSlotBirth))fail('ordinary_release_reserved_slot_candidate_birth_changed');
  if(factsTarget){
   const response=await request(`http://127.0.0.1:${ORDINARY_RELEASE_RESERVED_PORT}/api/app-web-version?release=${s.target}`);
   assertOnlineCandidateVersion(await response.json(),s.target);check();
   if(JSON.stringify(captureProcessFact(sample.pid))!==JSON.stringify(sample))fail('ordinary_release_reserved_slot_candidate_identity');
  }
  return {birth,worker};
 });
}
async function finishApplicationRelease(s,heldLock){
 return observeApplicationFinalization(s.target,'finish',async mark=>{
 mark('finish-verify');
 if(s.lane!==APPLICATION_RELEASE_LANE||s.status!=='active')fail('application_release_finish_phase');
 verifyApplicationRelease(s,true);verifyCandidate(s);configUnchanged(s,true);
 await verifyReservedForward(s,heldLock,{phase:'routed',requireAdmission:false});
 mark('finish-retention');await settleOnlineRetention(s,heldLock);
 mark('finish-baseline');await verifyBase(s);
 mark('finish-worker-cycles');
 const history=readOnlineRetentionHistory(),certificate=history.entries.at(-1),workerCertificate=latestBookingVerifierCertificate(history);
 const worker=workerCertificate&&pm().find(item=>item.name===(workerCertificate.workerRelease?.priorWorker.name??REBOOT_WORKER_NAME));
 if(!worker)fail('application_release_worker_missing');
 const started=Date.now();let cycle=null;
 while(Date.now()-started<160000){
  const current=pm().find(item=>item.name===worker.name);
  if(current?.pid!==worker.pid||current.pm2_env.restart_time!==worker.pm2_env.restart_time)fail('application_release_worker_changed');
  cycle=reviewedChatApplicationSource()?readNaturalWorkerCycle(current,chatCycleAfter(s,certificate),2):usesReservedPort(s)
   ?readNaturalWorkerCycle(current,Date.parse(certificate.completedAt),2,{strictConsecutive:true})
   :readNaturalWorkerCycle(current,Date.parse(certificate.completedAt),2);if(cycle)break;
  await new Promise(resolve=>setTimeout(resolve,5000));
 }
 if(!cycle)fail('application_release_worker_cycles_unconfirmed');
 mark('finish-precompletion-audit');const proof=await observeApplicationRelease(s.target,{requireCompletion:false});
 mark('finish-completion-record');
 s.applicationCompletion={status:'completed',certificateSha256:proof.certificateSha256,workerPid:proof.workerPid,
  naturalCycle:proof.naturalCycle,publicProof:proof.publicProof,retired:null,mailEnabled:false,at:new Date().toISOString()};save(s);
 mark('finish-final-audit');return observeApplicationRelease(s.target);
 },{emit:reviewedChatApplicationSource()?value=>console.error(JSON.stringify(value)):undefined});
}
function backupClosure(releaseTarget,releaseBaseline){
 const files=run('git',['diff','--name-only',releaseBaseline,releaseTarget],{cwd:app}).trim().split('\n');
 return assertBackupReleaseClosure({baseline:releaseBaseline,files,readBlob:(file,revision=releaseTarget)=>run('git',['show',`${revision}:${file}`],{cwd:app})});
}
function verifyBackupRelease(s,buildRequired=false,p){
 for(const directory of [s.directory,s.oldDirectory]){bookingResumeOwnedPath(directory);bookingResumeOwnedPath(`${directory}/node_modules`);}
 if(s.baseline!==BACKUP_RELEASE_BASELINE||run('git',['rev-parse','HEAD'],{cwd:s.directory}).trim()!==s.target||run('git',['status','--porcelain=v1','--untracked-files=all'],{cwd:s.directory}).trim()||backupClosure(s.target,s.baseline)!==s.backupClosureSha256)fail('super_admin_backup_candidate_source_changed');
 for(const directory of [s.directory,s.oldDirectory])if(hash(safeFile(`${directory}/package-lock.json`))!==s.backupDependencyLockSha256)fail('super_admin_backup_dependencies_changed');
 const env=candidateEnvironment(s),prior=pm().find(item=>item.name===s.oldName);
 if(!prior||prior.pid!==s.backupBaselinePid||prior.pm2_env.status!=='online'||prior.pm2_env.pm_cwd!==s.oldDirectory)fail('super_admin_backup_baseline_process_changed');
 if(hash(safeFile(`${operation}/runtime.json`))!==s.backupRuntimeSha256||hash(safeFile(`${s.oldDirectory}/.env.local`))!==s.backupBaselineEnvironmentFileSha256||hash(safeFile(`${s.directory}/.env.local`))!==s.backupEnvironmentFileSha256)fail('super_admin_backup_environment_file_changed');
 if(safeFile(`${s.directory}/.env.local`)!==backupCandidateEnvironmentText(safeFile(`${s.oldDirectory}/.env.local`),backupCandidateOverrides(s,env.FAOLLA_WEB_RELEASED_AT)))fail('super_admin_backup_environment_delta_invalid');
 if(hash(JSON.stringify(backupProtectedEnvironment(env)))!==s.backupInheritedEnvironmentSha256)fail('super_admin_backup_environment_changed');
 const actualBaseline=webReleaseRuntimeEnvironment(read(`/proc/${prior.pid}/environ`));
 assertBackupEnvironment(actualBaseline,env);assertBackupEnvironment(prior.pm2_env,env,false);
 for(const values of [actualBaseline,env])assertAttendanceCandidateEnvironment(values,'database-ready');
 if(env.PWD!==s.directory||env.FAOLLA_SUPER_ADMIN_ORIGIN!=='https://console.faolla.com'||env.FAOLLA_TRAFFIC_ENABLED!=='1'||!env.FAOLLA_TRAFFIC_SIGNING_SECRET||env.FAOLLA_ORDER_ATTENTION_PILOT_SITE_ID!=='10000000')fail('super_admin_backup_features_changed');
 const fixed={...backupCandidateOverrides(s,env.FAOLLA_WEB_RELEASED_AT),PWD:s.directory,PM2_HOME:'/root/.pm2',NODE_OPTIONS:'--max-old-space-size=4096',NEXT_TELEMETRY_DISABLED:'1'};
 for(const values of [env,...(p?[p.pm2_env,webReleaseRuntimeEnvironment(read(`/proc/${p.pid}/environ`))]:[])]){
  assertBackupEnvironment(values,env,values!==p?.pm2_env);
  assertAttendanceCandidateEnvironment(values,'database-ready');
  for(const [key,value] of Object.entries(fixed))if(values[key]!==value)fail('super_admin_backup_candidate_environment_invalid');
 }
 if(p&&realpathSync(`/proc/${p.pid}/cwd`)!==s.directory)fail('super_admin_backup_candidate_directory_changed');
 if(buildRequired){
  const text=safeFile(`${operation}/attendance-build-proof.json`),proof=JSON.parse(text);
  if(hash(text)!==s.backupBuildProofSha256||proof.target!==s.target||proof.buildId!==safeFile(`${s.directory}/.next/BUILD_ID`).trim()||proof.guardedCommand!=='npm run build'||proof.memoryBytes!==4*1024**3||proof.heapMiB!==3072||proof.cpuQuotaPercent!==100||proof.tasks!==128||proof.seconds!==1200||proof.privateNetworkVerified!==true||proof.swapBytes!==0)fail('super_admin_backup_build_proof_changed');
 }
}
function contactWechatProtectedEnvironment(env,keys){
 const ignored=new Set(['FAOLLA_WEB_BUILD_ID','NEXT_PUBLIC_FAOLLA_WEB_BUILD_ID','FAOLLA_WEB_RELEASED_AT','FAOLLA_BACKGROUND_JOBS_PAUSED','MERCHANT_ENTERPRISE_AUTOMATION_WORKER_ENABLED','MERCHANT_ENTERPRISE_INVITATION_WORKER_ENABLED','PORT','PM2_HOME','NODE_OPTIONS','NEXT_TELEMETRY_DISABLED','NODE_APP_INSTANCE','NODE_CHANNEL_FD','NODE_CHANNEL_SERIALIZATION_MODE','NODE_UNIQUE_ID','PM2_USAGE']);
 const names=keys??Object.keys(env).sort().filter(key=>/^[A-Z][A-Z0-9_]*$/.test(key)&&!ignored.has(key));
 if(names.some(key=>typeof env[key]!=='string'))fail('contact_wechat_inherited_environment_changed');
 return Object.fromEntries(names.map(key=>[key,env[key]]));
}
function contactWechatEnvironmentDigest(env,keys){return hash(JSON.stringify(contactWechatProtectedEnvironment(env,keys)));}
function contactWechatFixedCandidateEnvironment(s,actual,env){
 if(s.target!==CONTACT_WECHAT_STAGED_REPAIR.target||s.baseline!==CONTACT_WECHAT_STAGED_REPAIR.baseline||s.directory!==CONTACT_WECHAT_STAGED_REPAIR.directory||s.port!==CONTACT_WECHAT_STAGED_REPAIR.port||typeof env.PWD!=='string'||env.PWD.length===0||actual.PWD!==CONTACT_WECHAT_STAGED_REPAIR.directory)fail('contact_wechat_inherited_environment_changed');
 // Only this fixed candidate's digest copy uses the verified sealed PWD. The
 // real process/PM2 bytes, runtime file and protected PWD key remain unchanged.
 return {...actual,PWD:env.PWD};
}
function contactWechatClosure(releaseTarget,releaseBaseline){
 const files=run('git',['diff','--name-only',releaseBaseline,releaseTarget],{cwd:app}).trim().split('\n');
 const sourceSha256ByFile=Object.fromEntries(CONTACT_WECHAT_APPROVED_SUPPORT_FILES.map(file=>[file,hash(run('git',['show',`${releaseTarget}:${file}`],{cwd:app}))]));
 assertContactWechatApprovedClosure({baseline:releaseBaseline,files,sourceSha256ByFile});
 return hash(JSON.stringify(Object.fromEntries(files.map(file=>[file,hash(run('git',['show',`${releaseTarget}:${file}`],{cwd:app}))]))));
}
function verifyContactWechatSource(s,buildRequired=false){
 if(s.lane!=='contact-wechat-code-only')return;
 if(s.baseline!==CONTACT_WECHAT_RELEASE_BASELINE||run('git',['rev-parse','HEAD'],{cwd:s.directory}).trim()!==s.target||run('git',['status','--porcelain=v1','--untracked-files=all'],{cwd:s.directory}).trim()||contactWechatClosure(s.target,s.baseline)!==s.contactWechatClosureSha256)fail('contact_wechat_candidate_source_changed');
 if(hash(safeFile(`${s.directory}/package-lock.json`))!==s.contactWechatDependencyLockSha256||hash(safeFile(`${s.oldDirectory}/package-lock.json`))!==s.contactWechatDependencyLockSha256)fail('contact_wechat_dependencies_changed');
 if(buildRequired){
  if(!s.contactWechatBuildProofSha256||hash(safeFile(`${operation}/attendance-build-proof.json`))!==s.contactWechatBuildProofSha256)fail('contact_wechat_build_proof_changed');
  const proof=JSON.parse(safeFile(`${operation}/attendance-build-proof.json`));
  if(proof.target!==s.target||proof.buildId!==safeFile(`${s.directory}/.next/BUILD_ID`).trim()||proof.guardedCommand!=='npm run build'||proof.memoryBytes!==4*1024**3||proof.heapMiB!==3072||proof.cpuQuotaPercent!==100||proof.tasks!==128||proof.seconds!==1200||proof.privateNetworkVerified!==true||proof.swapBytes!==0)fail('contact_wechat_build_proof_invalid');
 }
}
function verifyContactWechatSettings(s,p){
 if(s.lane!=='contact-wechat-code-only')return;
 const env=verifyContactWechatSavedSettings(s);
 const prior=pm().find(process=>process.name===s.oldName);
 if(!prior||prior.pid!==s.contactWechatBaselinePid||prior.pm2_env.status!=='online'||prior.pm2_env.pm_cwd!==s.oldDirectory)fail('contact_wechat_baseline_process_changed');
 if(s.target===CONTACT_WECHAT_STAGED_REPAIR.target){
  const baselineActual=webReleaseRuntimeEnvironment(read(`/proc/${prior.pid}/environ`)),candidateActual=webReleaseRuntimeEnvironment(read(`/proc/${p.pid}/environ`));
  if(!s.contactWechatInheritedEnvironmentKeys.includes('PWD')||typeof env.PWD!=='string'||env.PWD.length===0)fail('contact_wechat_inherited_environment_changed');
  // Check the complete original key set/digest before candidate normalization.
  // Baseline PWD need not equal cwd: its sealed original value is authoritative.
  for(const actual of [env,baselineActual,prior.pm2_env]){
   assertAttendanceCandidateEnvironment(actual,'database-ready');
   if(JSON.stringify(Object.keys(contactWechatProtectedEnvironment(actual)))!==JSON.stringify(s.contactWechatInheritedEnvironmentKeys)||contactWechatEnvironmentDigest(actual,s.contactWechatInheritedEnvironmentKeys)!==s.contactWechatInheritedEnvironmentSha256)fail('contact_wechat_inherited_environment_changed');
  }
  if(s.directory!==CONTACT_WECHAT_STAGED_REPAIR.directory||p.pm2_env.pm_cwd!==CONTACT_WECHAT_STAGED_REPAIR.directory||realpathSync(`/proc/${p.pid}/cwd`)!==CONTACT_WECHAT_STAGED_REPAIR.directory)fail('contact_wechat_candidate_directory_changed');
  for(const actual of [p.pm2_env,candidateActual]){
   assertAttendanceCandidateEnvironment(actual,'database-ready');
   const digestInput=contactWechatFixedCandidateEnvironment(s,actual,env);
   if(JSON.stringify(Object.keys(contactWechatProtectedEnvironment(digestInput)))!==JSON.stringify(s.contactWechatInheritedEnvironmentKeys)||contactWechatEnvironmentDigest(digestInput,s.contactWechatInheritedEnvironmentKeys)!==s.contactWechatInheritedEnvironmentSha256)fail('contact_wechat_inherited_environment_changed');
  }
 }else{
 for(const actual of [prior.pm2_env,webReleaseRuntimeEnvironment(read(`/proc/${prior.pid}/environ`)),env,p.pm2_env,webReleaseRuntimeEnvironment(read(`/proc/${p.pid}/environ`))]){
  assertAttendanceCandidateEnvironment(actual,'database-ready');
  if(contactWechatEnvironmentDigest(actual,s.contactWechatInheritedEnvironmentKeys)!==s.contactWechatInheritedEnvironmentSha256)fail('contact_wechat_inherited_environment_changed');
 }
 for(const actual of [webReleaseRuntimeEnvironment(read(`/proc/${prior.pid}/environ`)),env,webReleaseRuntimeEnvironment(read(`/proc/${p.pid}/environ`))])if(JSON.stringify(Object.keys(contactWechatProtectedEnvironment(actual)))!==JSON.stringify(s.contactWechatInheritedEnvironmentKeys))fail('contact_wechat_inherited_environment_changed');
 }
 for(const actual of [env,p.pm2_env,webReleaseRuntimeEnvironment(read(`/proc/${p.pid}/environ`))])if(actual.FAOLLA_BACKGROUND_JOBS_PAUSED!=='1'||actual.MERCHANT_ENTERPRISE_AUTOMATION_WORKER_ENABLED!=='0'||actual.MERCHANT_ENTERPRISE_INVITATION_WORKER_ENABLED!=='0'||actual.FAOLLA_WEB_BUILD_ID!==s.target||actual.NEXT_PUBLIC_FAOLLA_WEB_BUILD_ID!==s.target||actual.FAOLLA_SUPER_ADMIN_ORIGIN!=='https://console.faolla.com'||actual.PORT!==String(s.port)||actual.NODE_OPTIONS!=='--max-old-space-size=4096'||actual.NEXT_TELEMETRY_DISABLED!=='1'||actual.PM2_HOME!=='/root/.pm2')fail('contact_wechat_candidate_environment_invalid');
}
function verifyContactWechatSavedSettings(s){
 const env=candidateEnvironment(s);
 if(hash(safeFile(`${operation}/runtime.json`))!==s.contactWechatRuntimeSha256||hash(safeFile(`${s.directory}/.env.local`))!==s.contactWechatEnvironmentFileSha256||hash(safeFile(`${s.oldDirectory}/.env.local`))!==s.contactWechatBaselineEnvironmentFileSha256)fail('contact_wechat_environment_file_changed');
 const overrides={FAOLLA_WEB_BUILD_ID:s.target,NEXT_PUBLIC_FAOLLA_WEB_BUILD_ID:s.target,FAOLLA_WEB_RELEASED_AT:env.FAOLLA_WEB_RELEASED_AT,FAOLLA_BACKGROUND_JOBS_PAUSED:'1',MERCHANT_ENTERPRISE_AUTOMATION_WORKER_ENABLED:'0',MERCHANT_ENTERPRISE_INVITATION_WORKER_ENABLED:'0',FAOLLA_SUPER_ADMIN_ORIGIN:'https://console.faolla.com',PORT:String(s.port)};
 const inheritedText=safeFile(`${s.oldDirectory}/.env.local`).split('\n').filter(line=>!Object.keys(overrides).some(key=>line.startsWith(`${key}=`))).join('\n');
 if(safeFile(`${s.directory}/.env.local`)!==inheritedText+'\n'+Object.entries(overrides).map(([key,value])=>`${key}=${value}`).join('\n')+'\n')fail('contact_wechat_environment_delta_invalid');
 if(contactWechatEnvironmentDigest(env)!==s.contactWechatInheritedEnvironmentSha256)fail('contact_wechat_inherited_environment_changed');
 return env;
}
function contactWechatContactProof(response,body){
 return {bodySha256:hash(body),contentType:response.headers.get('content-type'),contentDispositionSha256:hash(response.headers.get('content-disposition')??'')};
}
function assertContactWechatResponse(s,card,response,body){
 // Match the actual generated, case-insensitive UA predicate rather than the
 // capitalization of one browser UA. Keep the full guide and contact gates.
 if(!card.includes('function showWechatContactGuide(source)')||!card.includes('wechat-contact-guide')||!card.includes('contactSaveButtons')||!card.includes('/micromessenger/i.test(String(navigator.userAgent || ""))')||!card.includes('data-wechat-contact-download')||!card.includes('data-traffic-action="contact_download_click"'))fail('contact_wechat_guide_missing');
 if(JSON.stringify(contactWechatContactProof(response,body))!==JSON.stringify(s.contactWechatContactProof))fail('contact_wechat_contact_response_changed');
}
async function contactWechatAttendanceSmoke(origin,publicMode=false){
 const portal=publicMode?'https://launch.faolla.com':origin;
 const probe=async(path,status)=>{
  if(publicMode)return request(portal+path,[status],'launch.faolla.com');
  const response=await contactWechatReleaseProbeFetch(portal+path,{redirect:'manual',headers:{Host:'launch.faolla.com',Connection:'close'},signal:AbortSignal.timeout(20000)});
  if(response.status!==status)fail(`contact_wechat_http:${response.status}:${path.split('?')[0]}`);return response;
 };
 for(const entry of ['/api/merchant-enterprise/attendance/admin','/api/merchant-enterprise/attendance/self','/api/merchant-enterprise/attendance/records'])await probe(`${entry}?siteId=10000000`,401);
 for(const entry of ['/test-harness/enterprise','/test-harness/employee-workspace'])await probe(entry,404);
}
function verifyAttendanceSource(s){
 if(s.lane!=='attendance')return;
 if(s.baseline!==ATTENDANCE_RELEASE_SCOPE.baseline||run('git',['rev-parse','HEAD'],{cwd:s.directory}).trim()!==s.target||run('git',['status','--porcelain=v1','--untracked-files=all'],{cwd:s.directory}).trim()||hash(safeFile(`${s.directory}/${ATTENDANCE_RELEASE_SCOPE_FILE}`))!==s.attendanceReleaseScopeSha256||hash(safeFile(`${s.directory}/scripts/attendance-production-database-migrations.manifest.json`))!==s.attendanceMigrationScopeSha256||!s.attendanceBuildProofSha256||hash(safeFile(`${operation}/attendance-build-proof.json`))!==s.attendanceBuildProofSha256)fail('attendance_candidate_source_changed');
}
function verifyAttendanceCandidateSettings(s,p,enabled=s.attendanceEnabled===true){
 const phase=enabled?'database-ready':'staged',env=candidateEnvironment(s);
 assertAttendanceCandidateEnvironment(env,phase);
 for(const actual of [p.pm2_env,webReleaseRuntimeEnvironment(read(`/proc/${p.pid}/environ`))]){
  assertAttendanceCandidateEnvironment(actual,phase);
  if(actual.FAOLLA_TRAFFIC_ENABLED!=='1'||actual.FAOLLA_ORDER_ATTENTION_PILOT_SITE_ID!=='10000000'||actual.FAOLLA_TRAFFIC_SIGNING_SECRET!==env.FAOLLA_TRAFFIC_SIGNING_SECRET||actual.FAOLLA_TRAFFIC_RETENTION_ENABLED!==env.FAOLLA_TRAFFIC_RETENTION_ENABLED||actual.FAOLLA_BACKGROUND_JOBS_PAUSED!=='1'||actual.MERCHANT_ENTERPRISE_AUTOMATION_WORKER_ENABLED!=='0'||actual.MERCHANT_ENTERPRISE_INVITATION_WORKER_ENABLED!=='0'||ATTENDANCE_RELEASE_SCOPE.credentialKeys.some(k=>actual[k]!==env[k]))fail('attendance_candidate_settings_invalid');
 }
 const lines=safeFile(`${s.directory}/.env.local`).split('\n');
 for(const [key,value] of Object.entries({...attendanceCandidateEnvironment(phase),...Object.fromEntries(ATTENDANCE_RELEASE_SCOPE.credentialKeys.map(k=>[k,env[k]]))}))if(lines.filter(line=>new RegExp(`^\\s*(?:export\\s+)?${key}\\s*=`).test(line)).length!==1||!lines.includes(`${key}=${value}`))fail('attendance_candidate_environment_file_invalid');
 return env;
}
async function verifyAttendanceDatabaseProof(s){
 verifyAttendanceSource(s);
 const proof=await verifyAttendanceProductionDatabaseReady({target:s.target,baseline:s.baseline});
 return assertAttendanceDatabaseReadyProof(proof,{target:s.target,baseline:s.baseline,scopeSha256:s.attendanceMigrationScopeSha256,...(s.attendanceDatabaseProofSha256?{proofSha256:s.attendanceDatabaseProofSha256}:{})});
}
async function enableAttendanceCandidate(s){
 const proof=await verifyAttendanceDatabaseProof(s),p=pm().find(p=>p.name===s.name);
 if(!p||p.pm2_env.status!=='online'||p.pm2_env.pm_cwd!==s.directory||p.pm2_env.FAOLLA_BACKGROUND_JOBS_PAUSED!=='1'||p.pm2_env.FAOLLA_SUPER_ADMIN_ORIGIN!=='https://console.faolla.com')fail('candidate_identity_invalid');
 const runtimeText=safeFile(`${operation}/runtime.json`),envText=safeFile(`${s.directory}/.env.local`),changes=attendanceCandidateEnvironment('database-ready');
 const nextRuntime=JSON.stringify({...JSON.parse(runtimeText),...changes});
 const nextEnv=envText.split('\n').map(line=>{const key=line.slice(0,line.indexOf('='));return Object.hasOwn(changes,key)?`${key}=${changes[key]}`:line;}).join('\n');
 if(!s.attendanceEnvironmentTransition){
  verifyAttendanceCandidateSettings(s,p,false);
  s.attendanceDatabaseProofSha256=proof.proofSha256;
  s.attendanceEnvironmentTransition={beforeRuntime:hash(runtimeText),afterRuntime:hash(nextRuntime),beforeEnv:hash(envText),afterEnv:hash(nextEnv)};save(s);
 }
 const t=s.attendanceEnvironmentTransition;
 if(![t.beforeRuntime,t.afterRuntime].includes(hash(runtimeText))||![t.beforeEnv,t.afterEnv].includes(hash(envText))||hash(nextRuntime)!==t.afterRuntime||hash(nextEnv)!==t.afterEnv)fail('attendance_enablement_not_owned');
 // Resume only the same proof-bound candidate transition; never reapply SQL or
 // restart any existing web/background process. Preserve failed state.
 if(hash(runtimeText)!==t.afterRuntime)atomic(`${operation}/runtime.json`,nextRuntime);
 if(hash(envText)!==t.afterEnv)atomic(`${s.directory}/.env.local`,nextEnv);
 run('pm2',['restart',s.name,'--update-env'],{env:JSON.parse(nextRuntime)});
 const current=pm().find(p=>p.name===s.name);if(!current||current.pm2_env.status!=='online'||current.pm2_env.pm_cwd!==s.directory)fail('candidate_identity_invalid');verifyAttendanceCandidateSettings(s,current,true);
 s.attendanceEnabled=true;save(s);
 let ready=false;for(let i=0;i<20;i++){try{await smoke(s);ready=true;break;}catch{}await new Promise(r=>setTimeout(r,1000));}if(!ready)fail('attendance_enabled_candidate_not_ready');
 verifyCandidate(s);s.status='database-ready';save(s);
}
function assertCustomerCodeProjectionOff(env,allowAbsent=false){
 for(const [key,expected] of [['MERCHANT_CUSTOMER_MEMBERSHIP_PROJECTION_ENABLED','0'],['MERCHANT_CUSTOMER_MEMBERSHIP_PROJECTION_SITE_IDS','']]){
  if(env[key]!==expected&&!(allowAbsent&&env[key]===undefined))fail('customer_code_projection_must_remain_off');
 }
}
function assertCustomerCodeProjectionFile(text,allowAbsent=false){
 for(const [key,expected] of [['MERCHANT_CUSTOMER_MEMBERSHIP_PROJECTION_ENABLED','0'],['MERCHANT_CUSTOMER_MEMBERSHIP_PROJECTION_SITE_IDS','']]){
  const lines=text.split(/\r?\n/).filter(line=>!/^\s*#/.test(line)&&line.includes(key));
  if(lines.length!==1&&!(allowAbsent&&lines.length===0)||lines.some(line=>line!==`${key}=${expected}`))fail('customer_code_projection_env_file_invalid');
 }
}
function verifyCustomerCodeCandidateSettings(s){
 if(s.lane!=='customer-code-performance')return null;
 const env=candidateEnvironment(s);
 assertCustomerCodeProjectionOff(env);
 assertCustomerCodeProjectionFile(safeFile(`${s.directory}/.env.local`));
 if(env.FAOLLA_ORDER_ATTENTION_PILOT_SITE_ID!=='10000000'||env.FAOLLA_TRAFFIC_ENABLED!=='1'||!env.FAOLLA_TRAFFIC_SIGNING_SECRET||env.MERCHANT_ENTERPRISE_AUTOMATION_WORKER_ENABLED!=='0'||env.MERCHANT_ENTERPRISE_INVITATION_WORKER_ENABLED!=='0'||env.FAOLLA_BACKGROUND_JOBS_PAUSED!=='1')fail('customer_code_performance_candidate_settings_invalid');
 return env;
}
function verifyOrderAttentionSource(s){
 if(s.lane!=='order-attention')return;
 if(run('git',['rev-parse','HEAD'],{cwd:s.directory}).trim()!==s.target||run('git',['status','--porcelain=v1','--untracked-files=all'],{cwd:s.directory}).trim())fail('order_attention_candidate_source_changed');
}
function verifyOrderAttention(s,command){
 if(s.lane!=='order-attention')return;
 verifyOrderAttentionSource(s);
 const output=run('node',['--import','tsx','scripts/order-attention-pilot.ts',command],{cwd:s.directory,env:{...candidateEnvironment(s),FAOLLA_ORDER_ATTENTION_OPERATION_TARGET:s.target},timeout:180000});
 let proof;try{proof=assertOrderAttentionReleaseProof(JSON.parse(output),command);}catch{fail('order_attention_verification_invalid');}
 atomic(`${operation}/order-attention-${command}-proof.json`,JSON.stringify(proof));return proof;
}
function setOrderAttentionCandidateFlag(s,value){
 if(s.lane!=='order-attention'||!['0','10000000'].includes(value))fail('order_attention_candidate_flag_invalid');
 verifyCandidate(s);
 const env=candidateEnvironment(s),content=safeFile(`${s.directory}/.env.local`);
 if((content.match(/^FAOLLA_ORDER_ATTENTION_PILOT_SITE_ID=(?:0|10000000)$/gm)||[]).length!==1)fail('order_attention_candidate_env_invalid');
 env.FAOLLA_ORDER_ATTENTION_PILOT_SITE_ID=value;
 atomic(`${operation}/runtime.json`,JSON.stringify(env));
 atomic(`${s.directory}/.env.local`,content.replace(/^FAOLLA_ORDER_ATTENTION_PILOT_SITE_ID=(?:0|10000000)$/m,`FAOLLA_ORDER_ATTENTION_PILOT_SITE_ID=${value}`));
 s.orderAttentionEnabled=value==='10000000';save(s);
 run('pm2',['restart',s.name,'--update-env'],{env});
}
function restoreOrderAttentionConfigs(s){
 // Public traffic returns to the owned baseline before any optional candidate
 // restart. A database/CLI fault must never prevent this web rollback.
 restoreConfigs(s);
 if(s.lane==='order-attention')setOrderAttentionCandidateFlag(s,'0');
}
function recoveryToolIdentity(s){
 const revision=run('git',['rev-parse','origin/main'],{cwd:app}).trim();
 if(!/^[a-f0-9]{40}$/.test(revision)||revision===s.target)fail('static_recovery_tool_not_main');
 const directory=fileURLToPath(new URL('..',import.meta.url)).replace(/\/$/,'');
 if(directory!==`/var/lib/faolla-online-code/${revision}`||realpathSync(directory)!==directory)fail('static_recovery_tool_directory_invalid');
 if(run('git',['rev-parse','HEAD'],{cwd:directory}).trim()!==revision||run('git',['status','--porcelain=v1','--untracked-files=all'],{cwd:directory}).trim())fail('static_recovery_tool_worktree_changed');
 run('git',['merge-base','--is-ancestor',s.target,revision],{cwd:app});
 assertStaticRecoveryToolScope(run('git',['diff','--name-only',s.target,revision],{cwd:app}).trim().split('\n'));
 for(const file of STATIC_RECOVERY_TOOL_FILES)if(hash(safeFile(`${directory}/${file}`))!==hash(run('git',['show',`${revision}:${file}`],{cwd:app})))fail('static_recovery_tool_source_changed');
 return {revision,directory};
}
async function recoverStaticPermissions(s){
 assertCatalogStaticRecoveryState(s,JSON.parse(safeFile(activeFile)),target,baseline);
 await verifyBase(s);configUnchanged(s);verifyCandidate(s);
 for(const file of WEB_RELEASE_FILES)for(const phase of ['before','after'])if(hash(safeFile(`${operation}/${phase}-${file}`))!==s.configs[file][phase==='before'?'oldHash':'newHash'])fail('static_recovery_saved_proxy_changed');
 if(run('git',['rev-parse','HEAD'],{cwd:s.directory}).trim()!==s.target||run('git',['status','--porcelain=v1','--untracked-files=all'],{cwd:s.directory}).trim())fail('static_recovery_candidate_source_changed');
 if(run('git',['rev-parse','HEAD^{tree}'],{cwd:s.directory}).trim()!=='a0ba91eb5fd76ab6fe33805baf403eaaac4dddf4'||!existsSync(`${s.directory}/.next/BUILD_ID`))fail('static_recovery_build_changed');
 if(hash(run('git',['show',`${s.target}:package-lock.json`],{cwd:app}))!==hash(safeFile(`${s.directory}/package-lock.json`)))fail('static_recovery_dependencies_changed');
 const tool=recoveryToolIdentity(s);
 const env=candidateEnvironment(s);
 const privateFiles=[`${operation}/runtime.json`,`${s.directory}/.env.local`];
 const privateProof=privateFiles.map(path=>{const st=lstatSync(path);if(st.isSymbolicLink()||!st.isFile()||st.uid!==0||(st.mode&0o777)!==0o600)fail('static_recovery_private_mode_invalid');return {path,hash:hash(readFileSync(path)),mode:st.mode};});
 const recoveryTests=['src/app/api/orders/catalog/public/batch-route.test.ts','src/app/api/orders/catalog/public/route.test.ts','src/app/api/orders/route.test.ts','src/lib/merchantPublicCatalog.test.ts','src/lib/publicCatalogCoordinator.test.ts','src/lib/usePublicCatalogBlocks.test.ts','src/lib/merchantCatalogReadIndex.test.ts','src/lib/merchantCatalog.test.ts','src/lib/merchantCatalogStore.test.ts','src/lib/merchantOrderCatalog.test.ts','src/lib/productBlock.test.ts','scripts/production-maintenance-next-startup-acceptance.test.mjs','scripts/production-maintenance-build-recovery-evidence.test.mjs','scripts/production-maintenance-route-build-evidence.test.mjs','src/lib/merchantBusinessCardQrPreview.test.ts','src/lib/canonicalSuperAdminRequest.test.ts','scripts/online-traffic-release.test.mjs'];
 run('node',['--import','tsx','--test',...recoveryTests],{cwd:s.directory,env,timeout:180000,stdio:'inherit'});
 run('node',['--test','scripts/online-static-recovery.test.mjs','scripts/online-traffic-release.test.mjs'],{cwd:tool.directory,timeout:180000,stdio:'inherit'});
 run('node',['scripts/check-admin-bundle-budget.mjs'],{cwd:s.directory});
 await smoke(s);
 const destinationRoot=realpathSync(`${app}/.next/static`);
 if(destinationRoot!==`${s.baseDirectory}/.next/static`)fail('static_recovery_destination_changed');
 const previousRoots=[...new Set(s.processes.map(p=>{
  if(!p.cwd.startsWith(`${app}.`)||realpathSync(p.cwd)!==p.cwd)fail('static_recovery_previous_path_invalid');
  const path=`${p.cwd}/.next/static`;if(!existsSync(path))fail('static_recovery_previous_assets_missing');
  if(realpathSync(path)!==path)fail('static_recovery_previous_symlink');return path;
 }).filter(path=>path!==destinationRoot))];
 const plan=planStaticPermissionRecovery({sourceRoot:`${s.directory}/.next/static`,destinationRoot,previousRoots,startedAt:s.startedAt,rolledBackAt:s.rolledBackAt});
 if(plan.manifest.files.length!==191||plan.manifest.directories.length!==0)fail('static_recovery_file_inventory_changed');
 const audit=`${operation}/static-permission-retry-${Date.now()}`;
 writeFileSync(`${audit}-before.json`,JSON.stringify({toolRevision:tool.revision,applicationTarget:s.target,previousRollback:s.rolledBackAt,manifest:plan.manifest}),{flag:'wx',mode:0o600});
 let repaired;
 try{repaired=plan.apply();}catch(error){
  writeFileSync(`${audit}-failure.json`,JSON.stringify({error:error.message,changedPaths:error.changedPaths??[],failedAt:new Date().toISOString()}),{flag:'wx',mode:0o600});
  throw error;
 }
 writeFileSync(`${audit}-repair.json`,JSON.stringify(repaired),{flag:'wx',mode:0o600});
 for(const proof of privateProof)if(hash(readFileSync(proof.path))!==proof.hash||lstatSync(proof.path).mode!==proof.mode)fail('static_recovery_private_file_changed');
 // Verify every repaired asset through nginx while the previous app is still live.
 for(const file of plan.manifest.files){
  const path=file.relativePath.split('/').map(encodeURIComponent).join('/');
  const response=await request(`https://www.faolla.com/_next/static/${path}`);
  if(hash(Buffer.from(await response.arrayBuffer()))!==file.sha256)fail('static_recovery_public_asset_mismatch');
 }
 await verifyBase(s);configUnchanged(s);verifyCandidate(s);await smoke(s);
 assertCatalogStaticRecoveryState(s,JSON.parse(safeFile(activeFile)),target,baseline);
 s.staticPermissionRetry={toolRevision:tool.revision,audit,previousRollback:s.rolledBackAt,acceptedAt:new Date().toISOString()};save(s);
}
const reservedActivationLocks=new WeakMap();
function selectStandardOnlineCandidatePort(sockets){
 const port=[3103,3104,3105,3106,3107,3108,3109,3110].find(p=>!sockets.includes(`:${p} `));
 return port;
}
async function activateCandidate(s){
 if(s.lane===APPLICATION_RELEASE_LANE){
  const authority=reviewedApplicationExecution(target,target);if(!authority)fail('application_release_review_required');assertReviewFresh(authority.review,authority.reviewedRevision??s.target);
   verifyApplicationRelease(s,true);assertApplicationWorkerReady(pm());
   if(s.port===3111&&(!s.applicationReservedSlotBirth||!s.applicationReservedSlotWorker))fail('ordinary_release_reserved_slot_candidate_birth_missing');
   if(s.port===3111||s.oldPort===3111||s.processes?.some(row=>row.port===3111&&row.status==='online'))await verifyReservedForward(s,reservedActivationLocks.get(s),{phase:'private',requireAdmission:true});
  if(bookingResumeDependencies(`${s.directory}/node_modules`)!==s.applicationDependenciesSha256)fail('application_release_dependency_tree_changed');
 }
 if(s.lane===BOOKING_RELEASE_LANE){verifyBookingPublication(s,true);await verifyBookingDatabaseProof(s);readRuntimePerformanceSavedConfigs(s,true);if(bookingResumeDependencies(`${s.directory}/node_modules`)!==s.bookingDependenciesSha256)fail('booking_publication_dependency_tree_changed');}
 const saved=s.lane===APPLICATION_RELEASE_LANE?readRuntimePerformanceSavedConfigs(s,true):(s.lane===GOOGLE_TRANSITION_RELEASE_LANE||s.lane===RECORDS_UI_RELEASE_LANE)||s.lane===SCOPE_NAV_RELEASE_LANE||s.lane===GOOGLE_LOGIN_RELEASE_LANE||s.lane===LOGIN_RELEASE_LANE||s.lane===BACKUP_RELEASE_LANE||s.lane==='runtime-performance'||s.lane==='booking-merge-cpu'||s.lane==='customer-code-performance'||s.lane==='contact-wechat-code-only'?readRuntimePerformanceSavedConfigs(s,true):null;
 if((s.lane===GOOGLE_TRANSITION_RELEASE_LANE||s.lane===RECORDS_UI_RELEASE_LANE)&&bookingResumeDependencies(`${s.directory}/node_modules`)!==s.googleTransitionDependenciesSha256)fail('google_transition_dependency_tree_changed');
 if(s.lane===SCOPE_NAV_RELEASE_LANE&&bookingResumeDependencies(`${s.directory}/node_modules`)!==s.scopeNavigationDependenciesSha256)fail('scope_navigation_dependency_tree_changed');
 if(s.lane===GOOGLE_LOGIN_RELEASE_LANE&&bookingResumeDependencies(`${s.directory}/node_modules`)!==s.googleLoginDependenciesSha256)fail('google_login_dependency_tree_changed');
 if(s.lane===LOGIN_RELEASE_LANE&&bookingResumeDependencies(`${s.directory}/node_modules`)!==s.loginDependenciesSha256)fail('merchant_login_dependency_tree_changed');
 if(s.lane===BACKUP_RELEASE_LANE&&bookingResumeDependencies(`${s.directory}/node_modules`)!==s.backupDependenciesSha256)fail('super_admin_backup_dependency_tree_changed');
 if(s.lane==='contact-wechat-code-only'&&bookingResumeDependencies(`${s.directory}/node_modules`)!==s.contactWechatDependenciesSha256)fail('contact_wechat_dependency_tree_changed');
 verifyOrderAttention(s,'verify');
 const staticDir=realpathSync(`${app}/.next/static`);if(!staticDir.startsWith('/www/wwwroot/merchant-space'))fail('unexpected_static_directory');s.staticFiles=publishStatic(`${s.directory}/.next/static`,staticDir);
 s.status='activating';save(s);
 try{
  // The retained certificate already names this candidate. Record explicit
  // activating intent before switching; only full smoke marks it active. The
  // dedicated recovery handles either physical route while this phase exists.
  if(s.lane===APPLICATION_RELEASE_LANE&&(reviewedNavigationApplicationSource()??reviewedStartupApplicationSource()??reviewedChatApplicationSource()))atomic(activeFile,JSON.stringify({target:s.target,port:s.port,directory:s.directory,name:s.name}));
  for(const file of WEB_RELEASE_FILES)atomic(`${proxy}/${file}`,saved?saved.get(file).after:safeFile(`${operation}/after-${file}`));run(nginx,['-t']);run(nginx,['-s','reload']);
  let verified=false;for(let i=0;i<8;i++){try{s.checkedAssets=await smoke(s,true);verified=true;break;}catch(error){console.error(`online_public_probe_failed:${error.message}`);await new Promise(r=>setTimeout(r,1500));}}if(!verified)fail('public_verification_failed');
  if(s.lane===APPLICATION_RELEASE_LANE&&(s.port===3111||s.oldPort===3111||s.processes?.some(row=>row.port===3111&&row.status==='online')))await verifyReservedForward(s,reservedActivationLocks.get(s),{phase:'routed',requireAdmission:false});
  await request('https://launch.faolla.com/login');await verifyBase(s);verifyCandidate(s);configUnchanged(s,true);run('pm2',['save']);
  s.status='active';s.activatedAt=new Date().toISOString();save(s);atomic(activeFile,JSON.stringify({target:s.target,port:s.port,directory:s.directory,name:s.name}));
 }catch(error){if(s.lane==='order-attention')restoreOrderAttentionConfigs(s);else restoreConfigs(s);throw error;}
}
function bookingResumeOwnedPath(path,file=false){
 const parts=path.split('/').filter(Boolean);let current='';
 for(let i=0;i<parts.length;i++){
  current+=`/${parts[i]}`;const st=lstatSync(current),leaf=file&&i===parts.length-1;
  if(st.isSymbolicLink()||st.uid!==0||(st.mode&0o022)||!(leaf?st.isFile():st.isDirectory())||(leaf&&st.nlink!==1))fail('booking_stage_resume_path_not_owned');
 }
}
function bookingResumeToolIdentity(s,probeRecovery=false){
 const revision=run('git',['rev-parse','origin/main'],{cwd:app}).trim();
 if(!/^[a-f0-9]{40}$/.test(revision)||revision===s.target)fail('booking_stage_resume_tool_not_main');
 const directory=fileURLToPath(new URL('..',import.meta.url)).replace(/\/$/,'');
 if(directory!==`/var/lib/faolla-online-code/${revision}`||realpathSync(directory)!==directory)fail('booking_stage_resume_tool_directory_invalid');
 bookingResumeOwnedPath(directory);
 if(run('git',['rev-parse','HEAD'],{cwd:directory}).trim()!==revision||run('git',['status','--porcelain=v1','--untracked-files=all'],{cwd:directory}).trim())fail('booking_stage_resume_tool_worktree_changed');
 run('git',['merge-base','--is-ancestor',s.target,revision],{cwd:app});
 assertBookingStageResumeToolScope(run('git',['diff','--name-only',s.target,revision],{cwd:app}).trim().split('\n'));
 if(probeRecovery){
  if(revision===BOOKING_STAGE_PROBE_RESUME.priorToolRevision)fail('booking_stage_probe_resume_tool_not_new');
  run('git',['merge-base','--is-ancestor',BOOKING_STAGE_PROBE_RESUME.priorToolRevision,revision],{cwd:app});
  assertBookingStageResumeToolScope(run('git',['diff','--name-only',BOOKING_STAGE_PROBE_RESUME.priorToolRevision,revision],{cwd:app}).trim().split('\n'));
 }
 for(const file of BOOKING_STAGE_RESUME_TOOL_FILES){bookingResumeOwnedPath(`${directory}/${file}`,true);if(hash(safeFile(`${directory}/${file}`))!==hash(run('git',['show',`${revision}:${file}`],{cwd:app})))fail('booking_stage_resume_tool_source_changed');}
 return {revision,directory};
}
function bookingResumePrivateProof(s){
 const p=BOOKING_STAGE_RESUME,expected=[[stateFile,p.stateSha256],[`${operation}/runtime.json`,p.runtimeSha256],[`${s.directory}/.env.local`,p.environmentSha256]];
 let runtime;
 for(const [path,digest] of expected){bookingResumeOwnedPath(path,true);const contents=safeFile(path);if((lstatSync(path).mode&0o777)!==0o600||hash(contents)!==digest)fail('booking_stage_resume_private_proof_changed');if(path===`${operation}/runtime.json`)runtime=contents;}
 return JSON.parse(runtime);
}
function bookingProbeResumePriorProof(s){
 const p=BOOKING_STAGE_RESUME,q=BOOKING_STAGE_PROBE_RESUME;
 if(s.target!==p.target||s.baseline!==p.baseline)fail('booking_stage_probe_resume_incident_not_owned');
 const values=[];
 for(const [suffix,digest] of [['before',q.priorBeforeSha256],['failure',q.priorFailureSha256]]){
  const path=`${operation}/booking-stage-resume-${suffix}.json`;
  bookingResumeOwnedPath(path,true);const contents=readFileSync(path);
  if((lstatSync(path).mode&0o777)!==0o600||hash(contents)!==digest)fail('booking_stage_probe_resume_prior_proof_changed');
  values.push(JSON.parse(contents.toString('utf8')));
 }
 const [before,failure]=values;
 const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
 if(!exact(before,['toolRevision','applicationTarget','originalStateSha256','historyHead','dependencySha256','startedAt'])||
    before.toolRevision!==q.priorToolRevision||before.applicationTarget!==p.target||before.originalStateSha256!==p.stateSha256||
    before.historyHead!==p.historyHead||before.dependencySha256!==p.dependencySha256||
    typeof before.startedAt!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(before.startedAt)||
    !Number.isFinite(Date.parse(before.startedAt))||Date.parse(before.startedAt)>Date.parse(q.priorFailureAt)||
    !exact(failure,['toolRevision','error','failedAt'])||failure.toolRevision!==q.priorToolRevision||
    failure.error!=='fetch failed'||failure.failedAt!==q.priorFailureAt)fail('booking_stage_probe_resume_prior_receipt_invalid');
 return {priorToolRevision:q.priorToolRevision,priorBeforeSha256:q.priorBeforeSha256,priorFailureSha256:q.priorFailureSha256};
}
function bookingResumeDependencies(directory){
 bookingResumeOwnedPath(directory);const digest=createHash('sha256');
 function walk(path,relative=''){
  for(const name of readdirSync(path).sort()){
   const full=`${path}/${name}`,key=relative?`${relative}/${name}`:name,st=lstatSync(full);
   if(st.uid!==0)fail('booking_stage_resume_dependency_owner_changed');
   if(st.isSymbolicLink()){
    if(!realpathSync(full).startsWith(`${directory}/`))fail('booking_stage_resume_dependency_link_escaped');
    digest.update(JSON.stringify([key,'link',readlinkSync(full)]));
   }else{
    if(st.mode&0o022)fail('booking_stage_resume_dependency_writable');
    if(st.isDirectory()){digest.update(JSON.stringify([key,'directory',st.mode&0o777]));walk(full,key);}
    else if(st.isFile())digest.update(JSON.stringify([key,'file',st.mode&0o777,hash(readFileSync(full))]));
    else fail('booking_stage_resume_dependency_type_invalid');
   }
  }
 }
 walk(directory);return digest.digest('hex');
}
function bookingResumeEntryExists(path){
 try{lstatSync(path);return true;}catch(error){if(error.code==='ENOENT')return false;throw error;}
}
function bookingResumeVacant(s){
 if(pm().some(p=>p.name===s.name||p.pm2_env?.pm_cwd===s.directory))fail('booking_stage_resume_candidate_exists');
 if(run('ss',['-ltnH']).split('\n').some(line=>line.trim().split(/\s+/).some(field=>field.endsWith(`:${s.port}`))))fail('booking_stage_resume_port_occupied');
}
async function verifyBookingStageResume(s,dependencyDigest,allowBuild=false){
 assertBookingStageResumeState(s,JSON.parse(safeFile(activeFile)),target,baseline);
 bookingResumePrivateProof(s);bookingResumeOwnedPath(s.directory);bookingResumeOwnedPath(s.oldDirectory);
 await verifyBase(s);configUnchanged(s);readRuntimePerformanceSavedConfigs(s,true);verifyRuntimePerformanceSource(s);
 if(run('git',['rev-parse','HEAD^{tree}'],{cwd:s.directory}).trim()!==BOOKING_STAGE_RESUME.tree)fail('booking_stage_resume_tree_changed');
 const lock=hash(run('git',['show',`${s.target}:package-lock.json`],{cwd:app}));
 if(hash(safeFile(`${s.directory}/package-lock.json`))!==lock||hash(safeFile(`${s.oldDirectory}/package-lock.json`))!==lock)fail('booking_stage_resume_dependencies_changed');
 if(!allowBuild&&bookingResumeEntryExists(`${s.directory}/.next`))fail('booking_stage_resume_build_artifact_exists');
 if(allowBuild){bookingResumeOwnedPath(`${s.directory}/.next/BUILD_ID`,true);if(!safeFile(`${s.directory}/.next/BUILD_ID`).trim())fail('booking_stage_resume_build_identity_changed');}
 const original=bookingResumeDependencies(`${s.oldDirectory}/node_modules`),candidate=bookingResumeDependencies(`${s.directory}/node_modules`);
 if(original!==candidate||candidate!==BOOKING_STAGE_RESUME.dependencySha256||(dependencyDigest!==undefined&&candidate!==dependencyDigest))fail('booking_stage_resume_dependencies_changed');
 bookingResumeVacant(s);return candidate;
}
async function resumeBookingStage(s,probeRecovery=false){
 const tool=bookingResumeToolIdentity(s,probeRecovery),digest=await verifyBookingStageResume(s);
 const prior=probeRecovery?bookingProbeResumePriorProof(s):{};
 const audit=`${operation}/${probeRecovery?'booking-stage-probe-resume':'booking-stage-resume'}`;
 if(bookingResumeEntryExists(`${audit}-before.json`)||bookingResumeEntryExists(`${audit}-failure.json`))fail('booking_stage_resume_attempt_exists');
 const env=bookingResumePrivateProof(s);
 writeFileSync(`${audit}-before.json`,JSON.stringify({toolRevision:tool.revision,applicationTarget:s.target,originalStateSha256:BOOKING_STAGE_RESUME.stateSha256,historyHead:BOOKING_STAGE_RESUME.historyHead,dependencySha256:digest,...prior,startedAt:new Date().toISOString()}),{flag:'wx',mode:0o600});
 try{
  run('node',['--import','tsx','--test','--test-concurrency=1',...BOOKING_MERGE_CPU_FOCUSED_TESTS],{cwd:s.directory,env,timeout:180000,stdio:'inherit'});
  run('node',['--test','--test-concurrency=1','scripts/online-release-retirement-policy.test.mjs','scripts/online-release-retirement.test.mjs','scripts/online-release-rolling-policy.test.mjs','scripts/online-release-rolling.test.mjs'],{cwd:s.directory,timeout:180000,stdio:'inherit'});
  run('node',['--test','--test-concurrency=1','scripts/online-traffic-release.test.mjs'],{cwd:tool.directory,timeout:180000,stdio:'inherit'});
  await verifyBookingStageResume(s,digest);
  if(probeRecovery)bookingProbeResumePriorProof(s);
  if(bookingResumeToolIdentity(s,probeRecovery).revision!==tool.revision)fail('booking_stage_resume_tool_changed');
  const priorBuildUmask=process.umask(0o022);
  try{run('nice',['-n','10','npm','run','build'],{cwd:s.directory,env,timeout:1200000,stdio:'inherit'});}finally{process.umask(priorBuildUmask);}
  await verifyBookingStageResume(s,digest,true);
  if(probeRecovery)bookingProbeResumePriorProof(s);
  if(bookingResumeToolIdentity(s,probeRecovery).revision!==tool.revision)fail('booking_stage_resume_tool_changed');
  run('pm2',['start',`${s.directory}/node_modules/next/dist/bin/next`,'--name',s.name,'--cwd',s.directory,'--interpreter',process.execPath,'--','start','-H','127.0.0.1','-p',String(s.port)],{env});
  let ready=false;for(let i=0;i<25;i++){try{await smoke(s);ready=true;break;}catch{}await new Promise(r=>setTimeout(r,1000));}if(!ready)fail('candidate_not_ready');
  bookingResumePrivateProof(s);await verifyBase(s);configUnchanged(s);readRuntimePerformanceSavedConfigs(s,true);verifyCandidate(s);
  if(probeRecovery)bookingProbeResumePriorProof(s);
  s.stageResume={toolRevision:tool.revision,originalStateSha256:BOOKING_STAGE_RESUME.stateSha256,...prior,completedAt:new Date().toISOString()};
  s.status=onlineReleaseStageStatus(s.lane);save(s);
 }catch(error){writeFileSync(`${audit}-failure.json`,JSON.stringify({toolRevision:tool.revision,error:error.message,failedAt:new Date().toISOString()}),{flag:'wx',mode:0o600});throw error;}
}
export async function recoverApplicationPublicationUnderLock(lock){
 const bridge=cardBridgeRecoveryEntry?reviewedCardBridgeSource():null;
 const recoverEntry=bridge?`${bridge.tool.directory}/scripts/application-release-card-bridge-publish.mjs`:`/var/lib/faolla-online-code/${target}/scripts/application-release-publish.mjs`;
 if(process.platform!=='linux'||process.getuid?.()!==0||process.argv[1]!==recoverEntry||requestedAction!=='recover'||(cardBridgeRecoveryEntry&&!bridge))fail('application_release_recovery_invocation');
 assertApplicationExecutionSource();
 const manifest=JSON.parse(sourceGit(app,['show',target+':'+APPLICATION_RELEASE_MANIFEST]));
 const recoveryBaseline=manifest.baseline;
 const confirmBaseline=async(s,kind)=>{
  const active=JSON.parse(safeFile(activeFile));if(active.target!==recoveryBaseline)fail('application_release_recovery_baseline');
  const historyObservation=captureApplicationHistoryObservation();
  const verify=async()=>{historyObservation.verify();if(s)await verifyBase(s,historyObservation);if(JSON.parse(safeFile(activeFile)).target!==recoveryBaseline)fail('application_release_recovery_drift');};
  const publicProof=await proveRecoveryTargets({origins:['https://faolla.com','https://launch.faolla.com'],target:recoveryBaseline,operationId:randomUUID(),verify,deadlineAtMs:Date.now()+30000});
  historyObservation.finish();
  const window=inspectOnlineRetentionWindow({history:readOnlineRetentionHistory(),actualActive:active,current:pm().map(normalizeRetirementProcess)});
  if(window.active.target!==recoveryBaseline)fail('application_release_recovery_window');
  if(s?.port===ORDINARY_RELEASE_RESERVED_PORT&&active.port!==s.oldPort)fail('ordinary_release_reserved_slot_recovery_port');
  const reservedSlot=s?.port===ORDINARY_RELEASE_RESERVED_PORT?{port:s.port,rollbackPort:active.port,rollbackTarget:active.target}:undefined;
  return{kind,target,actualTarget:recoveryBaseline,publicProof,oldVersionsAndEvidenceRetained:true,mailEnabled:false,...(reservedSlot?{reservedSlot}:{})};
 };
 if(!existsSync(stateFile))return confirmBaseline(null,'ordinary-application-baseline-preserved-before-stage');
 const s=JSON.parse(safeFile(stateFile));if(s.lane!==APPLICATION_RELEASE_LANE||s.target!==target||s.baseline!==recoveryBaseline)fail('application_release_recovery_state');
 if(s.status==='active'&&JSON.parse(safeFile(activeFile)).target===target){
  if(s.applicationCompletion?.status==='completed')return{kind:'ordinary-application-completed-scope-recovered-without-replay',target,actualTarget:target,proof:await observeApplicationRelease(target),mailEnabled:false};
  try{
   const proof=bridge?await finishApplicationRelease(s,lock):await withReviewedApplicationExecution({target,baseline:s.baseline,lock},()=>finishApplicationRelease(s,lock));
   return{kind:'ordinary-application-recovery-kept-completed-release',target,actualTarget:target,proof,mailEnabled:false};
  }catch(error){
   // Only a complete retained history can support fallback. A complete tail
   // must first be reconciled by the reviewed finisher above; never discard it.
   readOnlineRetentionHistory();await verifyBase(s);
   if((await(await request(`http://127.0.0.1:${s.oldPort}/api/app-web-version`)).json()).buildId!==s.baseline)throw error;
   restoreConfigs(s);return confirmBaseline(s,'ordinary-application-verified-rollback');
  }
 }
 if(s.status==='activating'){
  await verifyBase(s);restoreConfigs(s);return confirmBaseline(s,'ordinary-application-partial-route-restored');
 }
 if(['preparing','ready-no-database','rolled-back'].includes(s.status)){
  await verifyBase(s);configUnchanged(s);return confirmBaseline(s,'ordinary-application-private-candidate-preserved');
 }
 fail('application_release_recovery_unknown_phase');
}
// Dedicated retained navigation entry, unavailable to generic ordinary callers.
export async function runRetainedNavigationUnderLock(lock,{recover=false}={}){
 const retained=reviewedNavigationApplicationSource();
 if(!retained||retained.target!==target||!navigationEntry||requestedAction!==(recover?'recover':'run'))fail('navigation_continuation_authority');
 assertApplicationExecutionSource();const s=JSON.parse(safeFile(stateFile));
 let phase=navigationContinuationPhase(s,JSON.parse(safeFile(activeFile)));
 if(phase==='partial'&&!recover)fail('navigation_continuation_recovery_required');
 if(phase==='completed')return{actualTarget:target,proof:await observeApplicationRelease(target),replayed:false};
 if(recover&&phase==='partial'){
  // A crash may happen between durable activating intent and active metadata.
  // In that exact window validate the genuinely preserved rollback snapshot,
  // not a fabricated status projection or a relaxed publication grammar.
  if(JSON.parse(safeFile(activeFile)).target===baseline){
   const original=JSON.parse(safeFile('/var/lib/faolla-navigation-continuation/'+target+'/'+retained.toolRevision+'/original-state.json'));
   verifyApplicationRelease(s,true);await verifyBase(original);
  }else await verifyBase(s);
  restoreConfigs(s);phase='restored';
 }
 if(phase==='restored'){
  await verifyBase(s);configUnchanged(s);verifyCandidate(s);await smoke(s);
 if(!recover)await activateCandidate(s);
 }
 if(!recover||phase==='active'){
  try{const current=JSON.parse(safeFile(stateFile));await finishApplicationRelease(current,lock);return{actualTarget:target,proof:await observeApplicationRelease(target),replayed:false};}
  catch(error){const current=JSON.parse(safeFile(stateFile));if(current.status==='active'){await verifyBase(current);restoreConfigs(current);}if(!recover)throw error;}
 }
 const witness=captureApplicationHistoryObservation();
 const verify=async()=>{witness.verify();await verifyBase(JSON.parse(safeFile(stateFile)),witness);configUnchanged(JSON.parse(safeFile(stateFile)));};
 const publicProof=await proveRecoveryTargets({origins:['https://faolla.com','https://launch.faolla.com'],target:baseline,operationId:randomUUID(),verify,deadlineAtMs:Date.now()+30000});
 witness.finish();return{actualTarget:baseline,publicProof,restored:true,replayed:false};
}
// Separate fixed startup entry; ordinary selector unchanged.
export async function runRetainedStartupUnderLock(lock,{recover=false}={}){
 const retained=reviewedStartupApplicationSource();
 if(!retained||retained.target!==target||!startupEntry||requestedAction!==(recover?'recover':'run'))fail('startup_continuation_authority');
 assertApplicationExecutionSource();let s=JSON.parse(safeFile(stateFile));
 const continuationRoot='/var/lib/faolla-startup-continuation/'+target+'/'+retained.toolRevision;
 const binding=startupRollbackHeadBinding(bookingHostRead(continuationRoot+'/original-state.json'),readOnlineRetentionHistory());
 const {after,...intent}=binding,intentText=JSON.stringify(intent)+'\n',intentFile=continuationRoot+'/retention-rebind.intent.json';
 if(s.retentionRollbackHeadSha256===binding.beforeHead){
  // Validate real source, built proof, processes and unchanged owned routes
  // before the one explicitly admitted metadata CAS. No process is restarted.
  verifyApplicationRelease(s,true);configUnchanged(s);verifyCandidate(s);await smoke(s);
  if(!existsSync(intentFile))bookingHostWriteOnce(intentFile,intentText);
  if(bookingHostRead(intentFile)!==intentText)fail('startup_rebind_intent_changed');
  bookingHostReplace(stateFile,bookingHostRead(continuationRoot+'/original-state.json'),after,'startup-head-binding');
  if(!existsSync(continuationRoot+'/rebound-state.json'))bookingHostWriteOnce(continuationRoot+'/rebound-state.json',bookingHostRead(stateFile));
  s=JSON.parse(bookingHostRead(stateFile));
 }
 if(s.retentionRollbackHeadSha256!==binding.afterHead||bookingHostRead(intentFile)!==intentText)fail('startup_rebind_unconfirmed');
 // A crash after CAS but before this readback snapshot can only preserve the
 // byte-exact admitted result; unknown metadata is never projected as valid.
 if(!existsSync(continuationRoot+'/rebound-state.json')){
  if(hash(bookingHostRead(stateFile))!==binding.afterSha256)fail('startup_rebind_readback_changed');
  bookingHostWriteOnce(continuationRoot+'/rebound-state.json',bookingHostRead(stateFile));
 }
 if(hash(bookingHostRead(continuationRoot+'/rebound-state.json'))!==binding.afterSha256)fail('startup_rebound_snapshot_changed');
 let phase=startupContinuationPhase(s,JSON.parse(safeFile(activeFile)));
 if(phase==='partial'&&!recover)fail('startup_continuation_recovery_required');
 if(phase==='completed')return{actualTarget:target,proof:await observeApplicationRelease(target),replayed:false};
 if(recover&&phase==='partial'){
  // A crash may happen between durable activating intent and active metadata.
  // In that exact window validate the genuinely preserved rollback snapshot,
  // not a fabricated status projection or a relaxed publication grammar.
  if(JSON.parse(safeFile(activeFile)).target===baseline){
   const original=JSON.parse(bookingHostRead(continuationRoot+'/rebound-state.json'));
   verifyApplicationRelease(s,true);await verifyBase(original);
  }else await verifyBase(s);
  restoreConfigs(s);phase='restored';
 }
 if(phase==='restored'){
  await verifyBase(s);configUnchanged(s);verifyCandidate(s);await smoke(s);
 if(!recover)await activateCandidate(s);
 }
 if(!recover||phase==='active'){
  try{const current=JSON.parse(safeFile(stateFile));await finishApplicationRelease(current,lock);return{actualTarget:target,proof:await observeApplicationRelease(target),replayed:false};}
  catch(error){const current=JSON.parse(safeFile(stateFile));if(current.status==='active'){await verifyBase(current);restoreConfigs(current);}if(!recover)throw error;}
 }
 const witness=captureApplicationHistoryObservation();
 const verify=async()=>{witness.verify();await verifyBase(JSON.parse(safeFile(stateFile)),witness);configUnchanged(JSON.parse(safeFile(stateFile)));};
 const publicProof=await proveRecoveryTargets({origins:['https://faolla.com','https://launch.faolla.com'],target:baseline,operationId:randomUUID(),verify,deadlineAtMs:Date.now()+30000});
 witness.finish();return{actualTarget:baseline,publicProof,restored:true,replayed:false};
}
export async function runRetainedChatUnderLock(lock,{recover=false}={}){
 const retained=reviewedChatApplicationSource();
 if(!retained||retained.target!==target||!chatEntry||requestedAction!==(recover?'recover':'run'))fail('chat_continuation_authority');
 const mark=phase=>console.error(JSON.stringify({kind:'chat-continuation-phase',target,phase,recover,at:new Date().toISOString(),publicationCompleted:false}));
 mark('source');
 assertApplicationExecutionSource();const s=JSON.parse(safeFile(stateFile));
 let phase=chatContinuationPhase(s,JSON.parse(safeFile(activeFile)));
 if(phase==='partial'&&!recover)fail('chat_continuation_recovery_required');
 if(phase==='completed')return{actualTarget:target,proof:await observeApplicationRelease(target),replayed:false};
 if(recover&&phase==='partial'){
  // A crash may happen between durable activating intent and active metadata.
  // In that exact window validate the genuinely preserved rollback snapshot,
  // not a fabricated status projection or a relaxed publication grammar.
  if(JSON.parse(safeFile(activeFile)).target===baseline){
   const original=JSON.parse(safeFile('/var/lib/faolla-chat-continuation/'+target+'/'+retained.toolRevision+'/original-state.json'));
   verifyApplicationRelease(s,true);await verifyBase(original);
  }else await verifyBase(s);
  restoreConfigs(s);phase='restored';
 }
 if(phase==='restored'){
  mark('preserved-baseline');
  await verifyBase(s);configUnchanged(s);verifyCandidate(s);await smoke(s);
 if(!recover){mark('activate');await activateCandidate(s);mark('activated');}
 }
 if(!recover||phase==='active'){
  try{const current=JSON.parse(safeFile(stateFile));await finishApplicationRelease(current,lock);return{actualTarget:target,proof:await observeApplicationRelease(target),replayed:false};}
  catch(error){const current=JSON.parse(safeFile(stateFile));if(current.status==='active'){await verifyBase(current);restoreConfigs(current);}if(!recover)throw error;}
 }
 mark('rollback-proof');const witness=captureApplicationHistoryObservation();
 const verify=async()=>{witness.verify();await verifyBase(JSON.parse(safeFile(stateFile)),witness);configUnchanged(JSON.parse(safeFile(stateFile)));};
 const publicProof=await proveRecoveryTargets({origins:['https://faolla.com','https://launch.faolla.com'],target:baseline,operationId:randomUUID(),verify,deadlineAtMs:Date.now()+30000});
 witness.finish();return{actualTarget:baseline,publicProof,restored:true,replayed:false};
}

export async function runOnlineTrafficRelease(){
if(process.platform!=='linux'||process.getuid?.()!==0||!['stage','finish-stage','finish-application','finish-booking-built-smoke','resume-login-stage','resume-booking-stage','resume-booking-probe-stage','database','database-booking-compatibility-adapter','database-booking-registry-repair','database-booking-formal-backup','activate','retry-static','rollback','status'].includes(action)||!/^[a-f0-9]{40}$/.test(target??''))fail('invalid_online_invocation');
if(target===BOOKING_HANDOFF_CANDIDATE&&['finish-stage','resume-booking-stage','resume-booking-probe-stage'].includes(action))fail('booking_built_smoke_use_reviewed_continuation');
if(action==='finish-booking-built-smoke'&&(process.argv.slice(2).length!==2||target!==BOOKING_HANDOFF_CANDIDATE))fail('booking_built_smoke_invocation');
if(action==='database-booking-compatibility-adapter'&&(process.argv.slice(2).length!==2||target!==BOOKING_HANDOFF_CANDIDATE))fail('booking_compatibility_adapter_invocation');
if(action==='database-booking-registry-repair'&&(process.argv.slice(2).length!==2||target!==BOOKING_HANDOFF_CANDIDATE))fail('booking_registry_repair_invocation');
if(action==='database-booking-formal-backup'&&(process.argv.slice(2).length!==2||target!==BOOKING_HANDOFF_CANDIDATE))fail('booking_formal_backup_invocation');
if(action==='resume-login-stage'&&process.argv.slice(2).length!==2)fail('invalid_online_invocation');
if(target===LOGIN_UNBUILT_REPAIR.target&&['finish-stage','resume-booking-stage','resume-booking-probe-stage','retry-static'].includes(action))fail('merchant_login_unbuilt_use_reviewed_resume');
const applicationProfileSelected=requestedAction==='stage-application'||existsSync(stateFile)&&JSON.parse(safeFile(stateFile)).lane===APPLICATION_RELEASE_LANE;
const executingDirectory=fileURLToPath(new URL('..',controllerModuleUrl)).replace(/\/$/,'');
const cardBridge=applicationProfileSelected&&target===CARD_RECOVERY_TARGET&&executingDirectory!==`/var/lib/faolla-online-code/${target}`
 ?await inspectReviewedCardRecoverySource():null;
const publicationLocks=(()=>{
 if(cardBridge)return work=>withApplicationPublicationLocks({target,action:requestedAction,cardBridge},work);
 const publicationLocks=applicationProfileSelected?work=>withApplicationPublicationLocks({target,action:requestedAction},work):withOnlineRetentionLocks;
 return publicationLocks;
})();
try{await publicationLocks(async heldLock=>{
const execute=async()=>{
privateDirectory(root);
try{
 if(action==='database'&&target===CONTACT_WECHAT_STAGED_REPAIR.target)fail('contact_wechat_code_only_database_forbidden');
 if(action==='stage'){
  if(!/^[a-f0-9]{40}$/.test(baseline??'')||existsSync(stateFile))fail('existing_or_invalid_stage');
  const bookingReviewedStage=requestedAction==='stage-booking-reviewed-candidate'?verifyBookingReviewedStage():null;
  if(cardBridge){
   if(run('git',['rev-parse','origin/main'],{cwd:app}).trim()!==cardBridge.toolRevision)fail('card_bridge_tool_not_main');
  }else if(!bookingReviewedStage&&run('git',['rev-parse','origin/main'],{cwd:app}).trim()!==target)fail('target_not_main');
  run('git',['merge-base','--is-ancestor',baseline,target],{cwd:app});
  const applicationClosure=requestedAction==='stage-application'?applicationReleaseClosure(target,baseline):null;
  if(applicationClosure){assertApplicationExecutionSource();const authority=reviewedApplicationExecution(target,target);if(!authority)fail('application_release_review_required');assertReviewFresh(authority.review,authority.reviewedRevision??target);}
  const lane=applicationClosure?APPLICATION_RELEASE_LANE:bookingReviewedStage?(bookingPublicationClosure(target,baseline),BOOKING_RELEASE_LANE):onlinePublicationLane(run('git',['diff','--name-only',baseline,target],{cwd:app}).trim().split('\n'));
  const bookingClosureSha256=lane===BOOKING_RELEASE_LANE?bookingPublicationClosure(target,baseline):null;
  if(lane==='attendance'&&baseline!==ATTENDANCE_RELEASE_SCOPE.baseline)fail('attendance_live_baseline_invalid');
  const contactWechatClosureSha256=lane==='contact-wechat-code-only'?contactWechatClosure(target,baseline):null;
  const googleTransitionClosureSha256=(lane===GOOGLE_TRANSITION_RELEASE_LANE||lane===RECORDS_UI_RELEASE_LANE)?googleTransitionClosure(target,baseline,lane):null;
  const scopeNavigationClosureSha256=lane===SCOPE_NAV_RELEASE_LANE?scopeNavigationClosure(target,baseline):null;
  const googleLoginClosureSha256=lane===GOOGLE_LOGIN_RELEASE_LANE?googleLoginClosure(target,baseline):null;
  const loginClosureSha256=lane===LOGIN_RELEASE_LANE?loginClosure(target,baseline):null;
  const backupClosureSha256=lane===BACKUP_RELEASE_LANE?backupClosure(target,baseline):null;
  const previousActive=existsSync(activeFile)?JSON.parse(safeFile(activeFile)):null;
  const legacy=JSON.parse(safeFile('/var/lib/faolla-web-presentation-release/state.json'));
  const old=previousActive??{...legacy,port:3102,name:'merchant-space-web-live'};
  if(old.target!==baseline||(!previousActive&&legacy.status!=='active'))fail('live_baseline_not_owned');
  if(old.port===3111&&lane!==APPLICATION_RELEASE_LANE)fail('ordinary_release_reserved_slot_lane');
  const all=pm(),prior=all.find(p=>p.name===old.name);if(!prior||prior.pm2_env.pm_cwd!==old.directory)fail('live_process_mismatch');
  let applicationBaseline;
  if(lane===APPLICATION_RELEASE_LANE){
   assertApplicationWorkerReady(all);
   if(!previousActive||prior.pm2_env.status!=='online'||!Number.isSafeInteger(prior.pid)||prior.pid<=0||old.directory!==`${app}.web-releases/${baseline.slice(0,12)}-online`||old.name!==`merchant-space-online-${baseline.slice(0,12)}`)fail('application_release_live_baseline');
   bookingResumeOwnedPath(old.directory);bookingResumeOwnedPath(`${old.directory}/node_modules`);
   if(realpathSync(`/proc/${prior.pid}/cwd`)!==old.directory)fail('application_release_baseline_directory');
   const inherited=webReleaseRuntimeEnvironment(read(`/proc/${prior.pid}/environ`));
   assertContactWechatBuildEnvironmentKeys(inherited);assertAttendanceCandidateEnvironment(inherited,'database-ready');
   if(inherited.RESEND_API_KEY||inherited.BOOKING_CONFIRMATION_EMAIL_FROM)fail('application_release_mail_must_remain_off');
   for(const[key,value]of Object.entries(loginProtectedEnvironment(inherited)))if(prior.pm2_env[key]!==value)fail('application_release_baseline_environment');
   const authority=reviewedApplicationExecution(target,target);if(!authority)fail('application_release_review_required');
   applicationBaseline={applicationManifestSha256:applicationClosure.manifestSha256,applicationBaselinePid:prior.pid,applicationPriorStatesSha256:authority.priorStatesSha256,
    applicationInheritedEnvironmentSha256:hash(JSON.stringify(loginProtectedEnvironment(inherited))),
    applicationBaselineEnvironmentFileSha256:hash(safeFile(`${old.directory}/.env.local`)),
    applicationDependencyLockSha256:hash(safeFile(`${old.directory}/package-lock.json`))};
  }
  let contactWechatBaseline;
  let googleTransitionBaseline;
  let scopeNavigationBaseline;
  let googleLoginBaseline;
  let loginBaseline;
  let backupBaseline;
  let bookingBaseline;
  if(lane===BOOKING_RELEASE_LANE){
   if(!previousActive||baseline!==BOOKING_RELEASE_BASELINE||old.port!==3103||old.name!==`merchant-space-online-${baseline.slice(0,12)}`||old.directory!==`${app}.web-releases/${baseline.slice(0,12)}-online`||prior.pm2_env.status!=='online'||!Number.isSafeInteger(prior.pid)||prior.pid<=0)fail('booking_publication_live_baseline_invalid');
   bookingResumeOwnedPath(old.directory);bookingResumeOwnedPath(`${old.directory}/node_modules`);
   if(realpathSync(`/proc/${prior.pid}/cwd`)!==old.directory)fail('booking_publication_baseline_directory_changed');
   const inherited=webReleaseRuntimeEnvironment(read(`/proc/${prior.pid}/environ`));
   assertContactWechatBuildEnvironmentKeys(inherited);assertAttendanceCandidateEnvironment(inherited,'database-ready');assertBookingCompatibilityEnvironment(inherited,{allowAbsent:true});
   for(const[key,value]of Object.entries(bookingProtectedEnvironment(inherited)))if(prior.pm2_env[key]!==value)fail('booking_publication_baseline_environment_mismatch');
   if(inherited.RESEND_API_KEY||inherited.BOOKING_CONFIRMATION_EMAIL_FROM)fail('booking_publication_mail_must_remain_disabled');
   const response=await request(`http://127.0.0.1:${old.port}/card/luis-gpyv6u/contact`),body=await response.text();
   if(!body.includes('URL:https://www.haoyouduosevilla.com/')||!/^text\/vcard(?:;|$)/i.test(response.headers.get('content-type')??''))fail('booking_publication_baseline_contact_invalid');
   bookingBaseline={bookingClosureSha256,bookingInheritedEnvironmentSha256:hash(JSON.stringify(bookingProtectedEnvironment(inherited))),bookingBaselineEnvironmentFileSha256:hash(safeFile(`${old.directory}/.env.local`)),bookingDependencyLockSha256:hash(safeFile(`${old.directory}/package-lock.json`)),bookingBaselinePid:prior.pid,contactWechatContactProof:contactWechatContactProof(response,body)};
  }
  if((lane===GOOGLE_TRANSITION_RELEASE_LANE||lane===RECORDS_UI_RELEASE_LANE)){
   if(!previousActive||baseline!==GOOGLE_TRANSITION_RELEASE_BASELINE||old.port!==3105||old.name!==`merchant-space-online-${baseline.slice(0,12)}`||old.directory!==`${app}.web-releases/${baseline.slice(0,12)}-online`||prior.pm2_env.status!=='online'||!Number.isSafeInteger(prior.pid)||prior.pid<=0)fail('google_transition_live_baseline_invalid');
   bookingResumeOwnedPath(old.directory);bookingResumeOwnedPath(`${old.directory}/node_modules`);
   if(realpathSync(`/proc/${prior.pid}/cwd`)!==old.directory)fail('google_transition_baseline_directory_changed');
   const inherited=webReleaseRuntimeEnvironment(read(`/proc/${prior.pid}/environ`));
   assertContactWechatBuildEnvironmentKeys(inherited);assertAttendanceCandidateEnvironment(inherited,'database-ready');assertLoginEnvironment(prior.pm2_env,inherited,false);
   if(inherited.FAOLLA_TRAFFIC_ENABLED!=='1'||!inherited.FAOLLA_TRAFFIC_SIGNING_SECRET||inherited.FAOLLA_ORDER_ATTENTION_PILOT_SITE_ID!=='10000000'||inherited.FAOLLA_SUPER_ADMIN_ORIGIN!=='https://console.faolla.com')fail('google_transition_baseline_features_invalid');
   const response=await request(`http://127.0.0.1:${old.port}/card/luis-gpyv6u/contact`),body=await response.text();
   if(!body.includes('URL:https://www.haoyouduosevilla.com/')||!/^text\/vcard(?:;|$)/i.test(response.headers.get('content-type')??''))fail('google_transition_baseline_contact_invalid');
   googleTransitionBaseline={googleTransitionClosureSha256,googleTransitionInheritedEnvironmentSha256:hash(JSON.stringify(loginProtectedEnvironment(inherited))),googleTransitionBaselineEnvironmentFileSha256:hash(safeFile(`${old.directory}/.env.local`)),googleTransitionDependencyLockSha256:hash(safeFile(`${old.directory}/package-lock.json`)),googleTransitionBaselinePid:prior.pid,contactWechatContactProof:contactWechatContactProof(response,body)};
  }
  if(lane===SCOPE_NAV_RELEASE_LANE){
   if(!previousActive||baseline!==SCOPE_NAV_RELEASE_BASELINE||old.port!==3104||old.name!==`merchant-space-online-${baseline.slice(0,12)}`||old.directory!==`${app}.web-releases/${baseline.slice(0,12)}-online`||prior.pm2_env.status!=='online'||!Number.isSafeInteger(prior.pid)||prior.pid<=0)fail('scope_navigation_live_baseline_invalid');
   bookingResumeOwnedPath(old.directory);bookingResumeOwnedPath(`${old.directory}/node_modules`);
   if(realpathSync(`/proc/${prior.pid}/cwd`)!==old.directory)fail('scope_navigation_baseline_directory_changed');
   const inherited=webReleaseRuntimeEnvironment(read(`/proc/${prior.pid}/environ`));
   assertContactWechatBuildEnvironmentKeys(inherited);assertAttendanceCandidateEnvironment(inherited,'database-ready');assertLoginEnvironment(prior.pm2_env,inherited,false);
   if(inherited.FAOLLA_TRAFFIC_ENABLED!=='1'||!inherited.FAOLLA_TRAFFIC_SIGNING_SECRET||inherited.FAOLLA_ORDER_ATTENTION_PILOT_SITE_ID!=='10000000'||inherited.FAOLLA_SUPER_ADMIN_ORIGIN!=='https://console.faolla.com')fail('scope_navigation_baseline_features_invalid');
   const response=await request(`http://127.0.0.1:${old.port}/card/luis-gpyv6u/contact`),body=await response.text();
   if(!body.includes('URL:https://www.haoyouduosevilla.com/')||!/^text\/vcard(?:;|$)/i.test(response.headers.get('content-type')??''))fail('scope_navigation_baseline_contact_invalid');
   scopeNavigationBaseline={scopeNavigationClosureSha256,scopeNavigationInheritedEnvironmentSha256:hash(JSON.stringify(loginProtectedEnvironment(inherited))),scopeNavigationBaselineEnvironmentFileSha256:hash(safeFile(`${old.directory}/.env.local`)),scopeNavigationDependencyLockSha256:hash(safeFile(`${old.directory}/package-lock.json`)),scopeNavigationBaselinePid:prior.pid,contactWechatContactProof:contactWechatContactProof(response,body)};
  }
  if(lane===GOOGLE_LOGIN_RELEASE_LANE){
   if(!previousActive||baseline!==GOOGLE_LOGIN_RELEASE_BASELINE||old.port!==3103||old.name!==`merchant-space-online-${baseline.slice(0,12)}`||old.directory!==`${app}.web-releases/${baseline.slice(0,12)}-online`||prior.pm2_env.status!=='online'||!Number.isSafeInteger(prior.pid)||prior.pid<=0)fail('google_login_live_baseline_invalid');
   bookingResumeOwnedPath(old.directory);bookingResumeOwnedPath(`${old.directory}/node_modules`);
   if(realpathSync(`/proc/${prior.pid}/cwd`)!==old.directory)fail('google_login_baseline_directory_changed');
   const inherited=webReleaseRuntimeEnvironment(read(`/proc/${prior.pid}/environ`));
   assertContactWechatBuildEnvironmentKeys(inherited);assertAttendanceCandidateEnvironment(inherited,'database-ready');assertLoginEnvironment(prior.pm2_env,inherited,false);
   if(inherited.FAOLLA_TRAFFIC_ENABLED!=='1'||!inherited.FAOLLA_TRAFFIC_SIGNING_SECRET||inherited.FAOLLA_ORDER_ATTENTION_PILOT_SITE_ID!=='10000000'||inherited.FAOLLA_SUPER_ADMIN_ORIGIN!=='https://console.faolla.com')fail('google_login_baseline_features_invalid');
   const response=await request(`http://127.0.0.1:${old.port}/card/luis-gpyv6u/contact`),body=await response.text();
   if(!body.includes('URL:https://www.haoyouduosevilla.com/')||!/^text\/vcard(?:;|$)/i.test(response.headers.get('content-type')??''))fail('google_login_baseline_contact_invalid');
   googleLoginBaseline={googleLoginClosureSha256,googleLoginInheritedEnvironmentSha256:hash(JSON.stringify(loginProtectedEnvironment(inherited))),googleLoginBaselineEnvironmentFileSha256:hash(safeFile(`${old.directory}/.env.local`)),googleLoginDependencyLockSha256:hash(safeFile(`${old.directory}/package-lock.json`)),googleLoginBaselinePid:prior.pid,contactWechatContactProof:contactWechatContactProof(response,body)};
  }
  if(lane===LOGIN_RELEASE_LANE){
   if(!previousActive||baseline!==LOGIN_RELEASE_BASELINE||old.port!==3105||old.name!==`merchant-space-online-${baseline.slice(0,12)}`||old.directory!==`${app}.web-releases/${baseline.slice(0,12)}-online`||prior.pm2_env.status!=='online'||!Number.isSafeInteger(prior.pid)||prior.pid<=0)fail('merchant_login_live_baseline_invalid');
   bookingResumeOwnedPath(old.directory);bookingResumeOwnedPath(`${old.directory}/node_modules`);
   if(realpathSync(`/proc/${prior.pid}/cwd`)!==old.directory)fail('merchant_login_baseline_directory_changed');
   const inherited=webReleaseRuntimeEnvironment(read(`/proc/${prior.pid}/environ`));
   assertContactWechatBuildEnvironmentKeys(inherited);assertAttendanceCandidateEnvironment(inherited,'database-ready');assertLoginEnvironment(prior.pm2_env,inherited,false);
   if(inherited.FAOLLA_TRAFFIC_ENABLED!=='1'||!inherited.FAOLLA_TRAFFIC_SIGNING_SECRET||inherited.FAOLLA_ORDER_ATTENTION_PILOT_SITE_ID!=='10000000'||inherited.FAOLLA_SUPER_ADMIN_ORIGIN!=='https://console.faolla.com')fail('merchant_login_baseline_features_invalid');
   const response=await request(`http://127.0.0.1:${old.port}/card/luis-gpyv6u/contact`),body=await response.text();
   if(!body.includes('URL:https://www.haoyouduosevilla.com/')||!/^text\/vcard(?:;|$)/i.test(response.headers.get('content-type')??''))fail('merchant_login_baseline_contact_invalid');
   loginBaseline={loginClosureSha256,loginInheritedEnvironmentSha256:hash(JSON.stringify(loginProtectedEnvironment(inherited))),loginBaselineEnvironmentFileSha256:hash(safeFile(`${old.directory}/.env.local`)),loginDependencyLockSha256:hash(safeFile(`${old.directory}/package-lock.json`)),loginBaselinePid:prior.pid,contactWechatContactProof:contactWechatContactProof(response,body)};
  }
  if(lane===BACKUP_RELEASE_LANE){
   if(!previousActive||baseline!==BACKUP_RELEASE_BASELINE||old.port!==3104||old.name!==`merchant-space-online-${baseline.slice(0,12)}`||old.directory!==`${app}.web-releases/${baseline.slice(0,12)}-online`||prior.pm2_env.status!=='online'||!Number.isSafeInteger(prior.pid)||prior.pid<=0)fail('super_admin_backup_live_baseline_invalid');
   bookingResumeOwnedPath(old.directory);bookingResumeOwnedPath(`${old.directory}/node_modules`);
   if(realpathSync(`/proc/${prior.pid}/cwd`)!==old.directory)fail('super_admin_backup_baseline_directory_changed');
   const inherited=webReleaseRuntimeEnvironment(read(`/proc/${prior.pid}/environ`));
   assertContactWechatBuildEnvironmentKeys(inherited);assertAttendanceCandidateEnvironment(inherited,'database-ready');assertBackupEnvironment(prior.pm2_env,inherited,false);
   if(inherited.FAOLLA_TRAFFIC_ENABLED!=='1'||!inherited.FAOLLA_TRAFFIC_SIGNING_SECRET||inherited.FAOLLA_ORDER_ATTENTION_PILOT_SITE_ID!=='10000000'||inherited.FAOLLA_SUPER_ADMIN_ORIGIN!=='https://console.faolla.com')fail('super_admin_backup_baseline_features_invalid');
   const response=await request(`http://127.0.0.1:${old.port}/card/luis-gpyv6u/contact`),body=await response.text();
   if(!body.includes('URL:https://www.haoyouduosevilla.com/')||!/^text\/vcard(?:;|$)/i.test(response.headers.get('content-type')??''))fail('super_admin_backup_baseline_contact_invalid');
   backupBaseline={backupClosureSha256,backupInheritedEnvironmentSha256:hash(JSON.stringify(backupProtectedEnvironment(inherited))),backupBaselineEnvironmentFileSha256:hash(safeFile(`${old.directory}/.env.local`)),backupDependencyLockSha256:hash(safeFile(`${old.directory}/package-lock.json`)),backupBaselinePid:prior.pid,contactWechatContactProof:contactWechatContactProof(response,body)};
  }
  if(lane==='contact-wechat-code-only'){
   if(!previousActive||baseline!==CONTACT_WECHAT_RELEASE_BASELINE||old.port!==3103||old.name!==`merchant-space-online-${baseline.slice(0,12)}`||old.directory!==`${app}.web-releases/${baseline.slice(0,12)}-online`||prior.pm2_env.status!=='online'||!Number.isSafeInteger(prior.pid)||prior.pid<=0)fail('contact_wechat_live_baseline_invalid');
   const inherited=webReleaseRuntimeEnvironment(read(`/proc/${prior.pid}/environ`));
   assertContactWechatBuildEnvironmentKeys(inherited);
   const inheritedKeys=Object.keys(contactWechatProtectedEnvironment(inherited));
   for(const actual of [prior.pm2_env,inherited]){
    assertAttendanceCandidateEnvironment(actual,'database-ready');
    if(actual.FAOLLA_TRAFFIC_ENABLED!=='1'||!actual.FAOLLA_TRAFFIC_SIGNING_SECRET||actual.FAOLLA_ORDER_ATTENTION_PILOT_SITE_ID!=='10000000'||actual.FAOLLA_SUPER_ADMIN_ORIGIN!=='https://console.faolla.com'||actual.NODE_OPTIONS!=='--max-old-space-size=4096'||actual.NEXT_TELEMETRY_DISABLED!=='1'||actual.PM2_HOME!=='/root/.pm2'||contactWechatEnvironmentDigest(actual,inheritedKeys)!==contactWechatEnvironmentDigest(inherited))fail('contact_wechat_baseline_features_invalid');
   }
   if((await(await request(`http://127.0.0.1:${old.port}/api/app-web-version`)).json()).buildId!==baseline||JSON.parse(safeFile('/var/lib/faolla-maintenance/merchant-space/state.json')).phase!=='ended')fail('contact_wechat_baseline_not_ready');
   const response=await request(`http://127.0.0.1:${old.port}/card/luis-gpyv6u/contact`),body=await response.text();
   if(!body.includes('URL:https://www.haoyouduosevilla.com/')||!/^text\/vcard(?:;|$)/i.test(response.headers.get('content-type')??'')||!response.headers.get('content-disposition'))fail('contact_wechat_baseline_contact_invalid');
   for(const origin of ['https://www.faolla.com','https://faolla.com']){
    const publicContact=await request(`${origin}/card/luis-gpyv6u/contact`),publicBody=await publicContact.text();
    if(JSON.stringify(contactWechatContactProof(publicContact,publicBody))!==JSON.stringify(contactWechatContactProof(response,body)))fail('contact_wechat_baseline_public_contact_changed');
   }
   await contactWechatAttendanceSmoke(`http://127.0.0.1:${old.port}`);
   contactWechatBaseline={contactWechatClosureSha256,contactWechatInheritedEnvironmentKeys:inheritedKeys,contactWechatInheritedEnvironmentSha256:contactWechatEnvironmentDigest(inherited),contactWechatBaselineEnvironmentFileSha256:hash(safeFile(`${old.directory}/.env.local`)),contactWechatDependencyLockSha256:hash(safeFile(`${old.directory}/package-lock.json`)),contactWechatBaselinePid:prior.pid,contactWechatContactProof:contactWechatContactProof(response,body)};
  }
  if(lane==='customer-code-performance'){
   if(prior.pm2_env.status!=='online'||!Number.isSafeInteger(prior.pid)||prior.pid<=0)fail('customer_code_baseline_process_invalid');
   assertCustomerCodeProjectionOff(prior.pm2_env,true);
   const liveEnv=webReleaseRuntimeEnvironment(read(`/proc/${prior.pid}/environ`));
   assertCustomerCodeProjectionOff(liveEnv,true);
   assertCustomerCodeProjectionFile(safeFile(`${old.directory}/.env.local`),true);
   if(liveEnv.FAOLLA_TRAFFIC_ENABLED!=='1'||!liveEnv.FAOLLA_TRAFFIC_SIGNING_SECRET||liveEnv.FAOLLA_ORDER_ATTENTION_PILOT_SITE_ID!=='10000000')fail('customer_code_performance_baseline_features_invalid');
  }
  if(hash(run('git',['show',`${target}:package-lock.json`],{cwd:app}))!==hash(safeFile(`${old.directory}/package-lock.json`)))fail('dependencies_changed');
  const disk=statfsSync('/www');if(disk.bavail*disk.bsize<12*1024**3)fail('insufficient_disk_reserve');
  if(lane===APPLICATION_RELEASE_LANE)assertAttendanceBuildAdmission({meminfo:read('/proc/meminfo'),diskBytes:BigInt(disk.bavail)*BigInt(disk.bsize),swaps:read('/proc/swaps')});
  if(lane===BOOKING_RELEASE_LANE)assertAttendanceBuildAdmission({meminfo:read('/proc/meminfo'),diskBytes:BigInt(disk.bavail)*BigInt(disk.bsize),swaps:read('/proc/swaps')});
  if(lane==='attendance'||lane==='contact-wechat-code-only')assertAttendanceBuildAdmission({meminfo:read('/proc/meminfo'),diskBytes:BigInt(disk.bavail)*BigInt(disk.bsize),swaps:read('/proc/swaps')});
  if((lane===GOOGLE_TRANSITION_RELEASE_LANE||lane===RECORDS_UI_RELEASE_LANE))assertAttendanceBuildAdmission({meminfo:read('/proc/meminfo'),diskBytes:BigInt(disk.bavail)*BigInt(disk.bsize),swaps:read('/proc/swaps')});
  if(lane===SCOPE_NAV_RELEASE_LANE)assertAttendanceBuildAdmission({meminfo:read('/proc/meminfo'),diskBytes:BigInt(disk.bavail)*BigInt(disk.bsize),swaps:read('/proc/swaps')});
  if(lane===GOOGLE_LOGIN_RELEASE_LANE)assertAttendanceBuildAdmission({meminfo:read('/proc/meminfo'),diskBytes:BigInt(disk.bavail)*BigInt(disk.bsize),swaps:read('/proc/swaps')});
  if(lane===LOGIN_RELEASE_LANE)assertAttendanceBuildAdmission({meminfo:read('/proc/meminfo'),diskBytes:BigInt(disk.bavail)*BigInt(disk.bsize),swaps:read('/proc/swaps')});
  if(lane===BACKUP_RELEASE_LANE)assertAttendanceBuildAdmission({meminfo:read('/proc/meminfo'),diskBytes:BigInt(disk.bavail)*BigInt(disk.bsize),swaps:read('/proc/swaps')});
  const sockets=run('ss',['-ltnH']);
  const ordinary=lane===APPLICATION_RELEASE_LANE;
  let port=selectStandardOnlineCandidatePort(sockets),applicationReservedSlot;
  if(!port){
   // The original candidate pool is always tried first. No reserved slot for
   // historical scoped/bridge releases or unreviewed sources, even with a file.
   if(!ordinary||cardBridge||requestedAction!=='stage-application')fail('no_candidate_port');
   const controller=assertApplicationExecutionSource().revision;
   if(controller!==target)fail('ordinary_release_reserved_slot_admission_identity');
   const {retentionHeadSha256}=snapshotOnlineRetention(all,target,old.name);
   applicationReservedSlot=readReservedAdmission({target,baseline,controller,retentionHeadSha256});
   if(!applicationReservedSlot)fail('no_candidate_port');
   port=selectOnlineCandidatePort({occupiedPorts:STANDARD_ONLINE_CANDIDATE_PORTS.filter(port=>sockets.includes(`:${port} `)),ordinary,allowReserved:true});
  }
  if(!port)fail('no_candidate_port');
  const bookingRollbackBuild=bookingReviewedStage?await prepareBookingHandoffRollback({lock:heldLock,toolRevision:bookingReviewedStage.toolRevision,primaryPort:port}):null;
  if(bookingRollbackBuild){const freshDisk=statfsSync('/www');assertAttendanceBuildAdmission({meminfo:read('/proc/meminfo'),diskBytes:BigInt(freshDisk.bavail)*BigInt(freshDisk.bsize),swaps:read('/proc/swaps')});}
  const s={target,baseline,oldPort:old.port,oldDirectory:old.directory,oldName:old.name,previousActive,port,lane,name:`merchant-space-online-${target.slice(0,12)}`,directory:`${app}.web-releases/${target.slice(0,12)}-online`,baseDirectory:realpathSync(`${app}.current`),...snapshotOnlineRetention(all,target,old.name),...(applicationReservedSlot?{applicationReservedSlot}:{}),configs:{},maintenanceHash:hash(safeFile('/var/lib/faolla-maintenance/merchant-space/state.json')),markerHash:hash(safeFile(marker)),status:'preparing',startedAt:new Date().toISOString()};
  if(ordinary&&(port===3111||old.port===3111||s.processes?.some(row=>row.port===3111&&row.status==='online'))){
   const evidence=await verifyReservedForward(s,heldLock,{phase:'vacant',requireAdmission:true});
   if(port===3111)s.applicationReservedSlotWorker=evidence.worker;
  }
  privateDirectory(operation);
  await verifyBase(s);
  for(const file of WEB_RELEASE_FILES){const before=safeFile(`${proxy}/${file}`),after=ordinary&&(port===3111||s.oldPort===3111)?ordinaryReservedOnlineProxy(before,s.oldPort,port,target):onlineProxy(before,s.oldPort,port,target);s.configs[file]={oldHash:hash(before),newHash:hash(after)};writeFileSync(`${operation}/before-${file}`,before,{mode:0o600,flag:'wx'});writeFileSync(`${operation}/after-${file}`,after,{mode:0o600,flag:'wx'});}
  if(lane===APPLICATION_RELEASE_LANE)Object.assign(s,applicationBaseline);
  if(bookingReviewedStage){if(lane!==BOOKING_RELEASE_LANE)fail('booking_handoff_wrong_lane');s.bookingReviewedStage=bookingReviewedStage;}
  if(bookingRollbackBuild)s.bookingRollbackBuild=bookingRollbackBuild;
  if(lane===BOOKING_RELEASE_LANE)Object.assign(s,bookingBaseline);
  if((lane===GOOGLE_TRANSITION_RELEASE_LANE||lane===RECORDS_UI_RELEASE_LANE))Object.assign(s,googleTransitionBaseline);
  if(lane===SCOPE_NAV_RELEASE_LANE)Object.assign(s,scopeNavigationBaseline);
  if(lane===GOOGLE_LOGIN_RELEASE_LANE)Object.assign(s,googleLoginBaseline);
  if(lane===LOGIN_RELEASE_LANE)Object.assign(s,loginBaseline);
  if(lane===BACKUP_RELEASE_LANE)Object.assign(s,backupBaseline);
  if(lane==='contact-wechat-code-only')Object.assign(s,contactWechatBaseline);
  if(lane==='attendance'){s.attendanceEnabled=false;s.attendanceReleaseScopeSha256=hash(run('git',['show',`${target}:${ATTENDANCE_RELEASE_SCOPE_FILE}`],{cwd:app}));s.attendanceMigrationScopeSha256=hash(run('git',['show',`${target}:scripts/attendance-production-database-migrations.manifest.json`],{cwd:app}));}
  save(s);run('git',['worktree','add','--detach',s.directory,target],{cwd:app});
  run('cp',['-a','--reflink=auto',`${old.directory}/node_modules`,`${s.directory}/node_modules`],{timeout:180000});
  if(lane===APPLICATION_RELEASE_LANE){s.applicationDependenciesSha256=bookingResumeDependencies(`${old.directory}/node_modules`);if(bookingResumeDependencies(`${s.directory}/node_modules`)!==s.applicationDependenciesSha256)fail('application_release_dependency_tree_changed');}
  if(lane===BOOKING_RELEASE_LANE){s.bookingDependenciesSha256=bookingResumeDependencies(`${old.directory}/node_modules`);if(bookingResumeDependencies(`${s.directory}/node_modules`)!==s.bookingDependenciesSha256)fail('booking_publication_dependency_tree_changed');}
  if((lane===GOOGLE_TRANSITION_RELEASE_LANE||lane===RECORDS_UI_RELEASE_LANE)){
   s.googleTransitionDependenciesSha256=bookingResumeDependencies(`${old.directory}/node_modules`);
   if(bookingResumeDependencies(`${s.directory}/node_modules`)!==s.googleTransitionDependenciesSha256)fail('google_transition_dependency_tree_changed');
  }
  if(lane===SCOPE_NAV_RELEASE_LANE){
   s.scopeNavigationDependenciesSha256=bookingResumeDependencies(`${old.directory}/node_modules`);
   if(bookingResumeDependencies(`${s.directory}/node_modules`)!==s.scopeNavigationDependenciesSha256)fail('scope_navigation_dependency_tree_changed');
  }
  if(lane===GOOGLE_LOGIN_RELEASE_LANE){
   s.googleLoginDependenciesSha256=bookingResumeDependencies(`${old.directory}/node_modules`);
   if(bookingResumeDependencies(`${s.directory}/node_modules`)!==s.googleLoginDependenciesSha256)fail('google_login_dependency_tree_changed');
  }
  if(lane===LOGIN_RELEASE_LANE){
   s.loginDependenciesSha256=bookingResumeDependencies(`${old.directory}/node_modules`);
   if(bookingResumeDependencies(`${s.directory}/node_modules`)!==s.loginDependenciesSha256)fail('merchant_login_dependency_tree_changed');
  }
  if(lane===BACKUP_RELEASE_LANE){
   s.backupDependenciesSha256=bookingResumeDependencies(`${old.directory}/node_modules`);
   if(bookingResumeDependencies(`${s.directory}/node_modules`)!==s.backupDependenciesSha256)fail('super_admin_backup_dependency_tree_changed');
  }
  if(lane==='contact-wechat-code-only'){
   s.contactWechatDependenciesSha256=bookingResumeDependencies(`${old.directory}/node_modules`);
   if(bookingResumeDependencies(`${s.directory}/node_modules`)!==s.contactWechatDependenciesSha256)fail('contact_wechat_dependency_tree_changed');
  }
  const env=webReleaseRuntimeEnvironment(read(`/proc/${prior.pid}/environ`));
  if(lane==='attendance'&&(env.FAOLLA_TRAFFIC_ENABLED!=='1'||!env.FAOLLA_TRAFFIC_SIGNING_SECRET||env.FAOLLA_ORDER_ATTENTION_PILOT_SITE_ID!=='10000000'))fail('attendance_baseline_features_invalid');
  if(lane==='qr-export'&&(env.FAOLLA_TRAFFIC_ENABLED!=='1'||!env.FAOLLA_TRAFFIC_SIGNING_SECRET))fail('qr_export_analytics_baseline_invalid');
  if(lane==='performance'&&(env.FAOLLA_TRAFFIC_ENABLED!=='1'||!env.FAOLLA_TRAFFIC_SIGNING_SECRET))fail('performance_analytics_baseline_invalid');
  if(lane==='order-attention'&&(env.FAOLLA_TRAFFIC_ENABLED!=='1'||!env.FAOLLA_TRAFFIC_SIGNING_SECRET))fail('order_attention_analytics_baseline_invalid');
  if(lane==='bounded-lists'&&(env.FAOLLA_TRAFFIC_ENABLED!=='1'||!env.FAOLLA_TRAFFIC_SIGNING_SECRET||env.FAOLLA_ORDER_ATTENTION_PILOT_SITE_ID!=='10000000'))fail('bounded_lists_baseline_features_invalid');
  if(lane==='read-index'&&(env.FAOLLA_TRAFFIC_ENABLED!=='1'||!env.FAOLLA_TRAFFIC_SIGNING_SECRET||env.FAOLLA_ORDER_ATTENTION_PILOT_SITE_ID!=='10000000'))fail('read_index_baseline_features_invalid');
  if(lane==='runtime-performance'&&(env.FAOLLA_TRAFFIC_ENABLED!=='1'||!env.FAOLLA_TRAFFIC_SIGNING_SECRET||env.FAOLLA_ORDER_ATTENTION_PILOT_SITE_ID!=='10000000'))fail('runtime_performance_baseline_features_invalid');
  if(lane==='booking-merge-cpu'&&(env.FAOLLA_TRAFFIC_ENABLED!=='1'||!env.FAOLLA_TRAFFIC_SIGNING_SECRET||env.FAOLLA_ORDER_ATTENTION_PILOT_SITE_ID!=='10000000'))fail('booking_merge_cpu_baseline_features_invalid');
  if(lane==='customer-code-performance'){
   assertCustomerCodeProjectionOff(env,true);assertCustomerCodeProjectionFile(safeFile(`${old.directory}/.env.local`),true);
   if(env.FAOLLA_TRAFFIC_ENABLED!=='1'||!env.FAOLLA_TRAFFIC_SIGNING_SECRET||env.FAOLLA_ORDER_ATTENTION_PILOT_SITE_ID!=='10000000')fail('customer_code_performance_baseline_features_invalid');
  }
  if(lane==='public-catalog-batch'&&(env.FAOLLA_TRAFFIC_ENABLED!=='1'||!env.FAOLLA_TRAFFIC_SIGNING_SECRET||env.FAOLLA_ORDER_ATTENTION_PILOT_SITE_ID!=='10000000'))fail('public_catalog_batch_baseline_features_invalid');
  const changes={FAOLLA_WEB_BUILD_ID:target,NEXT_PUBLIC_FAOLLA_WEB_BUILD_ID:target,FAOLLA_WEB_RELEASED_AT:new Date().toISOString(),FAOLLA_BACKGROUND_JOBS_PAUSED:'1',MERCHANT_ENTERPRISE_AUTOMATION_WORKER_ENABLED:'0',MERCHANT_ENTERPRISE_INVITATION_WORKER_ENABLED:'0',FAOLLA_SUPER_ADMIN_ORIGIN:'https://console.faolla.com',...(lane==='order-attention'?{FAOLLA_ORDER_ATTENTION_PILOT_SITE_ID:'0'}:{}),...(lane==='traffic'?{FAOLLA_TRAFFIC_ENABLED:'0',FAOLLA_TRAFFIC_RETENTION_ENABLED:'0',FAOLLA_TRAFFIC_SIGNING_SECRET:env.FAOLLA_TRAFFIC_SIGNING_SECRET||randomBytes(48).toString('base64url')}:{}),PORT:String(port)};
  if(lane==='customer-code-performance')Object.assign(changes,{MERCHANT_CUSTOMER_MEMBERSHIP_PROJECTION_ENABLED:'0',MERCHANT_CUSTOMER_MEMBERSHIP_PROJECTION_SITE_IDS:''});
  if(lane===BOOKING_RELEASE_LANE)Object.assign(changes,{MERCHANT_BOOKING_STORAGE_MODE:'legacy',MERCHANT_BOOKING_NOTIFICATION_WORKER_ENABLED:'0'});
  if(lane==='attendance')Object.assign(changes,attendanceCandidateEnvironment('staged'),Object.fromEntries(ATTENDANCE_RELEASE_SCOPE.credentialKeys.map(k=>[k,env[k]||randomBytes(32).toString('base64url')])));
  const envText=safeFile(`${old.directory}/.env.local`).split('\n').filter(line=>!Object.keys(changes).some(k=>line.startsWith(`${k}=`))).join('\n');
  writeFileSync(`${s.directory}/.env.local`,envText+'\n'+Object.entries(changes).map(([k,v])=>`${k}=${v}`).join('\n')+'\n',{mode:0o600,flag:'wx'});
  Object.assign(env,changes,{PM2_HOME:'/root/.pm2',NODE_OPTIONS:'--max-old-space-size=4096',NEXT_TELEMETRY_DISABLED:'1'});atomic(`${operation}/runtime.json`,JSON.stringify(env));
  if(lane===APPLICATION_RELEASE_LANE){
   env.PWD=s.directory;atomic(`${operation}/runtime.json`,JSON.stringify(env));
   s.applicationRuntimeSha256=hash(safeFile(`${operation}/runtime.json`));s.applicationEnvironmentFileSha256=hash(safeFile(`${s.directory}/.env.local`));save(s);verifyApplicationRelease(s);
  }
  if(lane===BOOKING_RELEASE_LANE){env.PWD=s.directory;atomic(`${operation}/runtime.json`,JSON.stringify(env));s.bookingRuntimeSha256=hash(safeFile(`${operation}/runtime.json`));s.bookingEnvironmentFileSha256=hash(safeFile(`${s.directory}/.env.local`));save(s);verifyBookingPublication(s);}
  if((lane===GOOGLE_TRANSITION_RELEASE_LANE||lane===RECORDS_UI_RELEASE_LANE)){
   env.PWD=s.directory;atomic(`${operation}/runtime.json`,JSON.stringify(env));
   s.googleTransitionRuntimeSha256=hash(safeFile(`${operation}/runtime.json`));s.googleTransitionEnvironmentFileSha256=hash(safeFile(`${s.directory}/.env.local`));save(s);verifyGoogleTransitionRelease(s);
  }
  if(lane===SCOPE_NAV_RELEASE_LANE){
   env.PWD=s.directory;atomic(`${operation}/runtime.json`,JSON.stringify(env));
   s.scopeNavigationRuntimeSha256=hash(safeFile(`${operation}/runtime.json`));s.scopeNavigationEnvironmentFileSha256=hash(safeFile(`${s.directory}/.env.local`));save(s);verifyScopeNavigationRelease(s);
  }
  if(lane===GOOGLE_LOGIN_RELEASE_LANE){
   env.PWD=s.directory;atomic(`${operation}/runtime.json`,JSON.stringify(env));
   s.googleLoginRuntimeSha256=hash(safeFile(`${operation}/runtime.json`));s.googleLoginEnvironmentFileSha256=hash(safeFile(`${s.directory}/.env.local`));save(s);verifyGoogleLoginRelease(s);
  }
  if(lane===LOGIN_RELEASE_LANE){
   env.PWD=s.directory;atomic(`${operation}/runtime.json`,JSON.stringify(env));
   s.loginRuntimeSha256=hash(safeFile(`${operation}/runtime.json`));s.loginEnvironmentFileSha256=hash(safeFile(`${s.directory}/.env.local`));save(s);verifyLoginRelease(s);
  }
  if(lane===BACKUP_RELEASE_LANE){
   env.PWD=s.directory;atomic(`${operation}/runtime.json`,JSON.stringify(env));
   s.backupRuntimeSha256=hash(safeFile(`${operation}/runtime.json`));s.backupEnvironmentFileSha256=hash(safeFile(`${s.directory}/.env.local`));save(s);verifyBackupRelease(s);
  }
  if(lane==='contact-wechat-code-only'){
   if(contactWechatEnvironmentDigest(env)!==s.contactWechatInheritedEnvironmentSha256)fail('contact_wechat_inherited_environment_changed');
   s.contactWechatRuntimeSha256=hash(safeFile(`${operation}/runtime.json`));s.contactWechatEnvironmentFileSha256=hash(safeFile(`${s.directory}/.env.local`));save(s);verifyContactWechatSource(s);
  }
  console.log('online_focused_tests');
  verifyRuntimePerformanceSource(s);
  verifyCustomerCodeCandidateSettings(s);
  if(lane===APPLICATION_RELEASE_LANE)run('node',['--import','tsx','--test','--test-concurrency=1',...applicationClosure.manifest.focusedTests,'scripts/application-release-policy.test.mjs'],{cwd:s.directory,env:loginUnitTestEnvironment(),timeout:180000,stdio:'inherit'});
  else if(lane===BOOKING_RELEASE_LANE)run('node',['--import','tsx','--test','--test-concurrency=1',...BOOKING_FOCUSED_TESTS,...(bookingReviewedStage?BOOKING_HANDOFF_ATTENDANCE_FIX_TESTS:[]),'scripts/online-traffic-release.test.mjs'],{cwd:s.directory,env:loginUnitTestEnvironment(),timeout:180000,stdio:'inherit'});
  else {
  const tests=lane==='attendance'
   ? ATTENDANCE_RELEASE_FOCUSED_TESTS
   : (lane===GOOGLE_TRANSITION_RELEASE_LANE||lane===RECORDS_UI_RELEASE_LANE)
   ? (lane===RECORDS_UI_RELEASE_LANE?RECORDS_UI_FOCUSED_TESTS:GOOGLE_TRANSITION_FOCUSED_TESTS)
   : lane===SCOPE_NAV_RELEASE_LANE
   ? SCOPE_NAV_FOCUSED_TESTS
   : lane===GOOGLE_LOGIN_RELEASE_LANE
   ? GOOGLE_LOGIN_FOCUSED_TESTS
   : lane===LOGIN_RELEASE_LANE
   ? LOGIN_FOCUSED_TESTS
   : lane===BACKUP_RELEASE_LANE
   ? BACKUP_FOCUSED_TESTS
   : lane==='contact-wechat-code-only'
   ? ['src/lib/merchantBusinessCardWebsiteRoute.test.ts','src/lib/merchantBusinessCardShare.test.ts','src/lib/merchantBusinessCardDestination.test.ts','scripts/contact-wechat-release-policy.test.mjs','scripts/contact-wechat-online-build.test.mjs','scripts/contact-wechat-release-probe-transport.test.mjs','scripts/attendance-online-build.test.mjs','scripts/online-traffic-publication-policy.test.mjs']
   : lane==='customer-code-performance'
   ? CUSTOMER_CODE_PERFORMANCE_FOCUSED_TESTS
   : lane==='booking-merge-cpu'
   ? BOOKING_MERGE_CPU_FOCUSED_TESTS.slice(0,-3)
   : lane==='runtime-performance'
   ? ['src/components/admin/MerchantCustomerManager.behavior.test.ts','src/lib/merchantCustomerSearch.test.ts','src/components/SitePageClient.behavior.test.ts','src/components/blocks/ProductBlock.behavior.test.ts','src/components/admin/MerchantCustomerManager.contract.test.ts','src/lib/merchantCustomers.test.ts','src/lib/merchantCustomerPagination.test.ts','src/lib/merchantCustomerListViewport.test.ts','src/lib/merchantCustomerImport.test.ts','src/lib/merchantCustomerDirectoryStore.test.ts','src/app/api/merchant-customers/route.test.ts','src/app/api/orders/catalog/public/batch-route.test.ts','src/app/api/orders/catalog/public/route.test.ts','src/app/api/orders/route.test.ts','src/lib/merchantPublicCatalog.test.ts','src/lib/publicCatalogCoordinator.test.ts','src/lib/usePublicCatalogBlocks.test.ts','src/lib/merchantCatalog.test.ts','src/lib/merchantCatalogStore.test.ts','src/lib/merchantOrderCatalog.test.ts','src/lib/productBlock.test.ts','scripts/check-release-baseline.test.mjs','scripts/online-static-recovery.test.mjs']
   : lane==='qr-export'
   ? ['src/lib/merchantBusinessCardQrExport.test.ts','src/lib/merchantBusinessCardDestination.test.ts','src/lib/merchantBusinessCardQrColorSelection.test.ts','src/lib/merchantBusinessCardQrText.test.ts']
   : lane==='public-catalog-batch'
   ? ['src/app/api/orders/catalog/public/batch-route.test.ts','src/app/api/orders/catalog/public/route.test.ts','src/app/api/orders/route.test.ts','src/lib/merchantPublicCatalog.test.ts','src/lib/publicCatalogCoordinator.test.ts','src/lib/usePublicCatalogBlocks.test.ts','src/lib/merchantCatalogReadIndex.test.ts','src/lib/merchantCatalog.test.ts','src/lib/merchantCatalogStore.test.ts','src/lib/merchantOrderCatalog.test.ts','src/lib/productBlock.test.ts','scripts/production-maintenance-next-startup-acceptance.test.mjs','scripts/production-maintenance-build-recovery-evidence.test.mjs','scripts/production-maintenance-route-build-evidence.test.mjs']
   : lane==='read-index'
   ? [...new Set(['src/lib/merchantCatalogReadIndex.test.ts','src/lib/accountTrafficResources.server.test.ts',...run('git',['ls-files','src/lib/accountTraffic*.test.ts'],{cwd:s.directory}).trim().split('\n'),'src/lib/merchantCatalog.test.ts','src/lib/merchantCatalogStore.test.ts','src/lib/merchantOrderCatalog.test.ts','src/app/api/orders/catalog/public/route.test.ts'])]
   : lane==='bounded-lists'
   ? ['src/components/admin/MerchantCatalogProductList.test.ts','src/components/admin/MerchantCatalogManagerPanel.test.ts','src/components/admin/MerchantCustomerManager.behavior.test.ts','src/components/admin/MerchantCustomerManager.contract.test.ts','src/lib/merchantCustomerPagination.test.ts','src/lib/merchantCustomerListViewport.test.ts','src/lib/merchantOrdersStore.test.ts','src/lib/merchantOrdersStore.metadata.test.ts','src/lib/merchantOrdersV1Read.server.test.ts','src/lib/merchantOrdersAtomic.server.test.ts','src/lib/merchantOrderAttention.server.test.ts','src/app/api/orders/route.test.ts','src/app/api/orders/workbench/route.test.ts','src/app/api/orders/export/route.test.ts','scripts/run-ci-tests.test.mjs','scripts/ci-workflow-contract.test.mjs']
   : lane==='order-attention'
   ? ['src/lib/merchantOrderAttention.test.ts','src/lib/merchantOrderAttentionProjection.test.ts','src/lib/merchantOrderAttention.server.test.ts','src/app/api/orders/route.attention.test.ts','src/app/api/orders/route.test.ts','src/app/admin/AdminClient.attention.test.ts','scripts/order-attention-pilot.test.ts','scripts/order-attention-pilot-migration-contract.test.mjs','scripts/order-attention-integration/run.test.mjs','scripts/ci-workflow-contract.test.mjs']
   : lane==='performance'
   ? ['src/lib/performanceTelemetry.test.ts','src/lib/visiblePolling.test.ts','src/lib/merchantCustomers.test.ts','src/lib/merchantCustomerListViewport.test.ts','src/lib/merchantCustomerImport.test.ts','src/lib/merchantCustomerDirectoryStore.test.ts','src/app/api/merchant-customers/route.test.ts','src/app/admin/AdminClient.attention.test.ts','src/app/admin/AdminClient.contract.test.ts','src/components/admin/MerchantCustomerManager.behavior.test.ts','src/components/admin/MerchantCustomerManager.contract.test.ts','scripts/repair-unlaunched-transport.test.mjs','src/lib/merchantBusinessCardWebsiteRoute.test.ts']
   : [...run('git',['ls-files','src/lib/accountTraffic*.test.ts','src/app/api/traffic/**/route.test.ts','src/app/api/super-admin/traffic/**/route.test.ts','src/app/api/super-admin/traffic/route.test.ts'],{cwd:s.directory}).trim().split('\n'),'src/app/api/orders/route.test.ts','src/app/api/memberships/route.test.ts','scripts/account-traffic-analytics-contract.test.mjs','scripts/account-traffic-card-script.test.mjs'];
  run('node',['--import','tsx','--test',...((lane===GOOGLE_TRANSITION_RELEASE_LANE||lane===RECORDS_UI_RELEASE_LANE)||lane===SCOPE_NAV_RELEASE_LANE||lane===GOOGLE_LOGIN_RELEASE_LANE||lane===LOGIN_RELEASE_LANE||lane===BACKUP_RELEASE_LANE||lane==='booking-merge-cpu'||lane==='customer-code-performance'?['--test-concurrency=1']:[]),...tests,'src/lib/merchantBusinessCardQrPreview.test.ts','src/lib/canonicalSuperAdminRequest.test.ts','scripts/online-traffic-release.test.mjs'],{cwd:s.directory,env:(lane===GOOGLE_TRANSITION_RELEASE_LANE||lane===RECORDS_UI_RELEASE_LANE)||lane===SCOPE_NAV_RELEASE_LANE||lane===GOOGLE_LOGIN_RELEASE_LANE||lane===LOGIN_RELEASE_LANE?loginUnitTestEnvironment():env,timeout:180000,stdio:'inherit'});
  }
  if(lane==='runtime-performance')run('node',['--test','scripts/online-release-retirement-policy.test.mjs','scripts/online-release-retirement.test.mjs'],{cwd:s.directory,timeout:180000,stdio:'inherit'});
  if(lane==='booking-merge-cpu')run('node',['--test','scripts/online-release-retirement-policy.test.mjs','scripts/online-release-retirement.test.mjs','scripts/online-release-rolling-policy.test.mjs','scripts/online-release-rolling.test.mjs'],{cwd:s.directory,timeout:180000,stdio:'inherit'});
  if(lane==='customer-code-performance')run('node',['--test','--test-concurrency=1','scripts/online-release-retirement-policy.test.mjs','scripts/online-release-retirement.test.mjs','scripts/online-release-rolling-policy.test.mjs','scripts/online-release-rolling.test.mjs'],{cwd:s.directory,timeout:180000,stdio:'inherit'});
  verifyCustomerCodeCandidateSettings(s);
  console.log('online_build_started');const priorBuildUmask=process.umask(0o022);
  if(lane===APPLICATION_RELEASE_LANE){try{verifyApplicationRelease(s);buildAttendanceOnlineCandidate({directory:s.directory,target:s.target,operation});}finally{process.umask(priorBuildUmask);}}
  else if(lane===BOOKING_RELEASE_LANE){try{verifyBookingPublication(s);buildBookingReleaseCandidate({lane,baseline:s.baseline,directory:s.directory,target:s.target,operation,environment:env});}finally{process.umask(priorBuildUmask);}}
  else
  try{if((lane===GOOGLE_TRANSITION_RELEASE_LANE||lane===RECORDS_UI_RELEASE_LANE)){verifyGoogleTransitionRelease(s);(lane===RECORDS_UI_RELEASE_LANE?buildRecordsUiReleaseCandidate:buildGoogleTransitionReleaseCandidate)({lane,baseline:s.baseline,directory:s.directory,target:s.target,operation,environment:env});}else if(lane===SCOPE_NAV_RELEASE_LANE){verifyScopeNavigationRelease(s);buildScopeNavigationReleaseCandidate({lane,baseline:s.baseline,directory:s.directory,target:s.target,operation,environment:env});}else if(lane===GOOGLE_LOGIN_RELEASE_LANE){verifyGoogleLoginRelease(s);buildGoogleLoginReleaseCandidate({lane,baseline:s.baseline,directory:s.directory,target:s.target,operation,environment:env});}else if(lane===LOGIN_RELEASE_LANE){verifyLoginRelease(s);buildLoginReleaseCandidate({lane,baseline:s.baseline,directory:s.directory,target:s.target,operation,environment:env});}else if(lane===BACKUP_RELEASE_LANE){verifyBackupRelease(s);buildBackupReleaseCandidate({lane,baseline:s.baseline,directory:s.directory,target:s.target,operation,environment:env});}else if(lane==='attendance')buildAttendanceOnlineCandidate({directory:s.directory,target:s.target,operation});else if(lane==='contact-wechat-code-only'){verifyContactWechatSource(s);verifyContactWechatSavedSettings(s);buildContactWechatOnlineCandidate({lane,baseline:s.baseline,directory:s.directory,target:s.target,operation});}else run('nice',['-n','10','npm','run','build'],{cwd:s.directory,env,timeout:1200000,stdio:'inherit'});}finally{process.umask(priorBuildUmask);}
  if(lane===BOOKING_RELEASE_LANE){s.bookingBuildProofSha256=hash(safeFile(`${operation}/attendance-build-proof.json`));save(s);verifyBookingPublication(s,true);if(bookingResumeDependencies(`${s.directory}/node_modules`)!==s.bookingDependenciesSha256)fail('booking_publication_dependency_tree_changed');}
  if((lane===GOOGLE_TRANSITION_RELEASE_LANE||lane===RECORDS_UI_RELEASE_LANE)){
   s.googleTransitionBuildProofSha256=hash(safeFile(`${operation}/attendance-build-proof.json`));save(s);verifyGoogleTransitionRelease(s,true);
   if(bookingResumeDependencies(`${s.directory}/node_modules`)!==s.googleTransitionDependenciesSha256)fail('google_transition_dependency_tree_changed');
  }
  if(lane===SCOPE_NAV_RELEASE_LANE){
   s.scopeNavigationBuildProofSha256=hash(safeFile(`${operation}/attendance-build-proof.json`));save(s);verifyScopeNavigationRelease(s,true);
   if(bookingResumeDependencies(`${s.directory}/node_modules`)!==s.scopeNavigationDependenciesSha256)fail('scope_navigation_dependency_tree_changed');
  }
  if(lane===GOOGLE_LOGIN_RELEASE_LANE){
   s.googleLoginBuildProofSha256=hash(safeFile(`${operation}/attendance-build-proof.json`));save(s);verifyGoogleLoginRelease(s,true);
   if(bookingResumeDependencies(`${s.directory}/node_modules`)!==s.googleLoginDependenciesSha256)fail('google_login_dependency_tree_changed');
  }
  if(lane===LOGIN_RELEASE_LANE){
   s.loginBuildProofSha256=hash(safeFile(`${operation}/attendance-build-proof.json`));save(s);verifyLoginRelease(s,true);
   if(bookingResumeDependencies(`${s.directory}/node_modules`)!==s.loginDependenciesSha256)fail('merchant_login_dependency_tree_changed');
  }
  if(lane===BACKUP_RELEASE_LANE){
   s.backupBuildProofSha256=hash(safeFile(`${operation}/attendance-build-proof.json`));save(s);verifyBackupRelease(s,true);
   if(bookingResumeDependencies(`${s.directory}/node_modules`)!==s.backupDependenciesSha256)fail('super_admin_backup_dependency_tree_changed');
  }
  if(lane==='attendance'){s.attendanceBuildProofSha256=hash(safeFile(`${operation}/attendance-build-proof.json`));save(s);}
  if(lane==='contact-wechat-code-only'){
   s.contactWechatBuildProofSha256=hash(safeFile(`${operation}/attendance-build-proof.json`));save(s);verifyContactWechatSource(s,true);
   if(bookingResumeDependencies(`${s.directory}/node_modules`)!==s.contactWechatDependenciesSha256)fail('contact_wechat_dependency_tree_changed');
  }
  if(!existsSync(`${s.directory}/.next/BUILD_ID`))fail('build_missing');await verifyBase(s);configUnchanged(s);
  if(lane===APPLICATION_RELEASE_LANE){s.applicationBuildProofSha256=hash(safeFile(`${operation}/attendance-build-proof.json`));save(s);verifyApplicationRelease(s,true);if(bookingResumeDependencies(`${s.directory}/node_modules`)!==s.applicationDependenciesSha256)fail('application_release_dependency_tree_changed');}
  verifyRuntimePerformanceSource(s);
  verifyCustomerCodeCandidateSettings(s);
  if(port===3111)await verifyReservedForward(s,heldLock,{phase:'vacant',requireAdmission:true});
  run('pm2',['start',`${s.directory}/node_modules/next/dist/bin/next`,'--name',s.name,'--cwd',s.directory,'--interpreter',process.execPath,'--','start','-H','127.0.0.1','-p',String(port)],{env});
  let ready=false;for(let i=0;i<25;i++){try{await smoke(s);ready=true;break;}catch{}await new Promise(r=>setTimeout(r,1000));}if(!ready)fail('candidate_not_ready');
  if(port===3111)s.applicationReservedSlotBirth=(await verifyReservedForward(s,heldLock,{phase:'private',requireAdmission:true})).birth;
  verifyCandidate(s);s.status=onlineReleaseStageStatus(lane);save(s);
 }else{
  const s=JSON.parse(safeFile(stateFile));
  if(action==='activate'&&s.lane===APPLICATION_RELEASE_LANE&&(s.port===3111||s.oldPort===3111||s.processes?.some(row=>row.port===3111&&row.status==='online')))reservedActivationLocks.set(s,heldLock);
  if(action==='finish-application'){
   await finishApplicationRelease(s,heldLock);
   console.log(JSON.stringify({status:'completed',target:s.target,port:s.port,directory:s.directory}));return;
  }
  await verifyBase(s);
  if(action==='finish-booking-built-smoke'){
   const toolDirectory=fileURLToPath(new URL('..',controllerModuleUrl)).replace(/\/$/,'');
   const toolRevision=run('git',['rev-parse','HEAD'],{cwd:toolDirectory}).trim();
   if(s.status!=='preparing')fail('booking_built_smoke_phase');
   await executeBookingBuiltSmokeContinuation({observe:phase=>assertBookingBuiltSmokeCandidate({toolRevision,phase}),
    bundle:()=>run('node',['scripts/check-admin-bundle-budget.mjs'],{cwd:s.directory}),
    verify:()=>{configUnchanged(s);verifyCandidate(s);},smoke:()=>smoke(s),
    ready:()=>{s.status=onlineReleaseStageStatus(s.lane);save(s);}});
  }else if(action==='finish-stage'){
   // Re-run acceptance on the exact already-built candidate after a probe-only
   // controller correction. Never rewrite build identity or mark it ready blind.
   if(s.status!=='preparing'||run('git',['rev-parse','HEAD'],{cwd:s.directory}).trim()!==s.target||run('git',['status','--porcelain=v1','--untracked-files=all'],{cwd:s.directory}).trim())fail('resume_candidate_source_changed');
   if(!existsSync(`${s.directory}/.next/BUILD_ID`))fail('resume_build_missing');
   if(target===CONTACT_WECHAT_STAGED_REPAIR.target)assertContactWechatStagedRepairCandidate({target,phase:'preparing'});
   run('node',['scripts/check-admin-bundle-budget.mjs'],{cwd:s.directory});
   if(s.port===3111){
    // Unknown PM2 launch identity is not repaired by adopting whatever is now
    // on port 3111. The ordinary no-write recovery still keeps the baseline.
    if(!s.applicationReservedSlotBirth)fail('ordinary_release_reserved_slot_candidate_birth_missing');
    await verifyReservedForward(s,heldLock,{phase:'private',requireAdmission:true});
   }
   configUnchanged(s);verifyCandidate(s);await smoke(s);
   if(target===CONTACT_WECHAT_STAGED_REPAIR.target)assertContactWechatStagedRepairCandidate({target,phase:'preparing'});
   s.status=onlineReleaseStageStatus(s.lane);save(s);
  }else if(action==='resume-booking-stage'){
   await resumeBookingStage(s);
  }else if(action==='resume-booking-probe-stage'){
   await resumeBookingStage(s,true);
  }else if(action==='resume-login-stage'){
   await resumeLoginUnbuiltCandidate(s,{rootDir:fileURLToPath(new URL('..',controllerModuleUrl)),
    verifyBefore:async()=>{await verifyBase(s);configUnchanged(s);verifyLoginRelease(s);if(bookingResumeDependencies(`${s.directory}/node_modules`)!==s.loginDependenciesSha256)fail('merchant_login_dependency_tree_changed');},
    runTests:(tests,testEnv)=>{console.log('online_login_repair_focused_tests');run('node',['--import','tsx','--test','--test-concurrency=1',...tests],{cwd:s.directory,env:testEnv,timeout:180000,stdio:'inherit'});},
    verifyBuilt:()=>{s.loginBuildProofSha256=hash(safeFile(`${operation}/attendance-build-proof.json`));save(s);verifyLoginRelease(s,true);if(bookingResumeDependencies(`${s.directory}/node_modules`)!==s.loginDependenciesSha256)fail('merchant_login_dependency_tree_changed');run('node',['scripts/check-admin-bundle-budget.mjs'],{cwd:s.directory});},
    start:()=>run('pm2',['start',`${s.directory}/node_modules/next/dist/bin/next`,'--name',s.name,'--cwd',s.directory,'--interpreter',process.execPath,'--','start','-H','127.0.0.1','-p',String(s.port)],{env:candidateEnvironment(s)}),
    smoke:()=>smoke(s),ready:()=>{verifyCandidate(s);s.status=onlineReleaseStageStatus(s.lane);save(s);}});
  }else if(action==='database-booking-formal-backup'){
   if(s.lane!==BOOKING_RELEASE_LANE||s.target!==BOOKING_HANDOFF_CANDIDATE||s.status!=='staged')fail('booking_formal_backup_stage');
   configUnchanged(s);verifyCandidate(s);
   const {runBookingFormalBackup}=await import('./booking-formal-backup.mjs');
   console.log('online_booking_formal_backup_continuation_started');await runBookingFormalBackup({lock:heldLock});
   await verifyBase(s);configUnchanged(s);verifyCandidate(s);
   await installInactiveBookingSchema({target:s.target,baseline:s.baseline,rootDir:s.directory,operation});
   s.bookingDatabaseProofSha256=hash(safeFile(`${operation}/booking-database-inactive.json`));save(s);await verifyBookingDatabaseProof(s);
   s.status='database-ready';save(s);await smoke(s);
  }else if(action==='database'||action==='database-booking-compatibility-adapter'||action==='database-booking-registry-repair'){
   if(action==='database-booking-compatibility-adapter'&&s.lane!==BOOKING_RELEASE_LANE)fail('booking_compatibility_adapter_lane');
   if(action==='database-booking-registry-repair'&&s.lane!==BOOKING_RELEASE_LANE)fail('booking_registry_repair_lane');
   if(s.lane===BOOKING_RELEASE_LANE){
    if(!['staged','database-ready'].includes(s.status))fail('database_not_staged');configUnchanged(s);verifyCandidate(s);
    if(s.status==='database-ready')await verifyBookingDatabaseProof(s);
    else {
     // The fixed compatibility proof must exist BEFORE even creating a backup.
     const {runBookingCompatibility,runBookingCompatibilityAdapter,runBookingRegistryCompatibility}=await import('./booking-publication-compatibility.mjs');
     const compatibility=action==='database-booking-registry-repair'?runBookingRegistryCompatibility:action==='database-booking-compatibility-adapter'?runBookingCompatibilityAdapter:runBookingCompatibility;
     await compatibility({target:s.target,baseline:s.baseline,rootDir:s.directory,operation});
     console.log('online_booking_encrypted_backup_started');const passphrase=randomBytes(48).toString('base64url');writeFileSync(`${operation}/backup.key`,passphrase,{mode:0o600,flag:'wx'});
     const backupSource=fileURLToPath(new URL('..',controllerModuleUrl)),backupSha=run('git',['rev-parse','HEAD'],{cwd:backupSource}).trim();
     const backup=await createProductionDatabaseBackup({outputPath:`${operation}/database.tar.enc`,passphrase,appDirectory:s.oldDirectory,sourceDirectory:backupSource,sourceRepository:'fafona/space',sourceSha:backupSha});
     writeFileSync(`${operation}/backup-create.json`,JSON.stringify(backup),{mode:0o600,flag:'wx'});
     const checked=await verifyProductionDatabaseBackup({inputPath:`${operation}/database.tar.enc`,passphrase});writeFileSync(`${operation}/backup-verify.json`,JSON.stringify(checked),{mode:0o600,flag:'wx'});
     if(action==='database-booking-registry-repair'){
      const {sealBookingRegistryBackupBinding}=await import('./booking-registry-backup.mjs');await sealBookingRegistryBackupBinding({lock:heldLock});
     }
     await verifyBase(s);configUnchanged(s);verifyCandidate(s);
     await installInactiveBookingSchema({target:s.target,baseline:s.baseline,rootDir:s.directory,operation});
     s.bookingDatabaseProofSha256=hash(safeFile(`${operation}/booking-database-inactive.json`));save(s);await verifyBookingDatabaseProof(s);
     s.status='database-ready';save(s);
    }
    await smoke(s);
   }else if(s.lane==='attendance'){
    if(!['staged','database-ready'].includes(s.status))fail('database_not_staged');configUnchanged(s);
    if(s.status==='database-ready'){verifyCandidate(s);await verifyAttendanceDatabaseProof(s);await smoke(s);}
    else {if(!s.attendanceEnvironmentTransition)verifyCandidate(s);await enableAttendanceCandidate(s);}
   }else{
   assertOnlineReleaseDatabaseAllowed(s.lane);
   if(s.status!=='staged')fail('database_not_staged');configUnchanged(s);verifyCandidate(s);
   verifyOrderAttentionSource(s);
   const through=onlineReleaseMigrationTarget(s.lane);
   const preview=await applyProductionDatabaseMigrations({rootDir:s.directory,through,dryRun:true});assertPendingOnlineReleaseMigrations(s.lane,preview.pending);
   atomic(`${operation}/migration-preview.json`,JSON.stringify(preview));
   if(preview.pending.length){
    console.log('online_encrypted_backup_started');const passphrase=randomBytes(48).toString('base64url');writeFileSync(`${operation}/backup.key`,passphrase,{mode:0o600,flag:'wx'});
    const backupSource=fileURLToPath(new URL('..',import.meta.url));
    const backupSha=run('git',['rev-parse','HEAD'],{cwd:backupSource}).trim();
    const backup=await createProductionDatabaseBackup({outputPath:`${operation}/database.tar.enc`,passphrase,appDirectory:s.oldDirectory,sourceDirectory:backupSource,sourceRepository:'fafona/space',sourceSha:backupSha});
    const checked=await verifyProductionDatabaseBackup({inputPath:`${operation}/database.tar.enc`,passphrase});atomic(`${operation}/backup-report.json`,JSON.stringify({backup,checked}));
    await verifyBase(s);configUnchanged(s);console.log('online_additive_migrations_started');
    const report=await applyProductionDatabaseMigrations({rootDir:s.directory,through,apply:true});atomic(`${operation}/migration-report.json`,JSON.stringify(report));
   }
   const after=await applyProductionDatabaseMigrations({rootDir:s.directory,through,dryRun:true});if(after.pending.length)fail('migration_incomplete');
   // Enable only the non-public candidate after all compatible migrations succeed.
   if(s.lane==='order-attention'){
    verifyOrderAttention(s,'enable');setOrderAttentionCandidateFlag(s,'10000000');
   }else{
    const env=candidateEnvironment(s);env.FAOLLA_TRAFFIC_ENABLED='1';atomic(`${operation}/runtime.json`,JSON.stringify(env));
    atomic(`${s.directory}/.env.local`,safeFile(`${s.directory}/.env.local`).replace(/^FAOLLA_TRAFFIC_ENABLED=0$/m,'FAOLLA_TRAFFIC_ENABLED=1'));
    run('pm2',['restart',s.name,'--update-env'],{env});
   }
   let ready=false;for(let i=0;i<20;i++){try{await smoke(s);ready=true;break;}catch{}await new Promise(r=>setTimeout(r,1000));}if(!ready)fail('enabled_candidate_not_ready');
   verifyCandidate(s);s.status='database-ready';save(s);
   }
  }else if(action==='activate'){
   if(target===LOGIN_UNBUILT_REPAIR.target)assertLoginUnbuiltRepairCandidate({target,rootDir:fileURLToPath(new URL('..',controllerModuleUrl)),phase:'ready'});
   if(target===CONTACT_WECHAT_STAGED_REPAIR.target)assertContactWechatStagedRepairCandidate({target,phase:'ready-no-database'});
   if(s.status!==onlineReleaseActivationStatus(s.lane))fail('not_ready');verifyCandidate(s);configUnchanged(s);await smoke(s);
   if(s.lane==='attendance')await verifyAttendanceDatabaseProof(s);
   if(target===LOGIN_UNBUILT_REPAIR.target)assertLoginUnbuiltRepairCandidate({target,rootDir:fileURLToPath(new URL('..',controllerModuleUrl)),phase:'ready'});
   if(target===CONTACT_WECHAT_STAGED_REPAIR.target)assertContactWechatStagedRepairCandidate({target,phase:'ready-no-database'});
   await activateCandidate(s);
   if(s.lane===APPLICATION_RELEASE_LANE)await finishApplicationRelease(s,heldLock);
   else await settleOnlineRetention(s,heldLock);
  }else if(action==='retry-static'){
   await recoverStaticPermissions(s);await activateCandidate(s);await settleOnlineRetention(s,heldLock);
  }else if(action==='rollback'){
   if(!['active','activating'].includes(s.status)||!existsSync(activeFile)||JSON.parse(safeFile(activeFile)).target!==s.target)fail('rollback_not_current');configUnchanged(s,true);if(s.lane==='order-attention')restoreOrderAttentionConfigs(s);else restoreConfigs(s);
  }
 }
 const result=JSON.parse(safeFile(stateFile));console.log(JSON.stringify({status:result.status,target:result.target,port:result.port,directory:result.directory}));
}catch(error){console.error(error.message);process.exitCode=1;}
};
const applicationProfile=requestedAction==='stage-application'||existsSync(stateFile)&&JSON.parse(safeFile(stateFile)).lane===APPLICATION_RELEASE_LANE;
if(applicationProfile&&cardBridge)return withReviewedCardBridgeExecution({lock:heldLock,source:cardBridge},execute);
if(applicationProfile)return withReviewedApplicationExecution({target,baseline:action==='stage'?baseline:JSON.parse(safeFile(stateFile)).baseline,lock:heldLock},execute);
return execute();
});}catch(error){console.error(error.message);process.exitCode=1;}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await runOnlineTrafficRelease();
