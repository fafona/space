// Disk-format acceptance, never an operational release entry point. The
// predecessor observations below are synthetic; every persisted receipt is
// emitted or validated by the same strict v1/v2 readers and v2 commit code.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import * as fs from 'node:fs';
import {APPLICATION_RELEASE_LANE} from './application-release-policy.mjs';
import {applicationPublicationProof} from './application-release-publication-proof.mjs';
import {executeApplicationRetentionCommit} from './application-release-retention.mjs';
import {bookingHostRead, bookingHostSync, bookingHostWriteOnce} from './booking-handoff-host-io.mjs';
import {BOOKING_HANDOFF_BASELINE} from './booking-handoff-policy.mjs';
import {ORDINARY_RELEASE_RESERVED_PORT, isStandardOnlineCandidatePort} from './online-release-ordinary-slot-policy.mjs';
import {ONLINE_RETENTION_FILES, buildOnlineRetentionReceipt, readOnlineRetentionHistory} from './online-release-retention.mjs';
import {ONLINE_RETENTION_POLICY, assertOnlineRetentionPublication, createOnlineRetentionHistory,
  onlineRetentionHeadRecord, retentionCanonicalText, retentionHash} from './online-release-retention-policy.mjs';
import {inspectOnlineRetentionReconciliation} from './online-release-retention-writer.mjs';
import {normalizeRetirementProcess} from './online-release-retirement.mjs';
import {ROLLING_BASE_NAMES} from './online-release-rolling-policy.mjs';
import {readOnlineRollingRetentions} from './online-release-rolling.mjs';
import {bookingHandoffFixture} from './test-support/booking-handoff-retention-fixture.mjs';
import {WEB_RELEASE_FILES} from './web-presentation-release-policy.mjs';

const legacyAt = '2026-10-25T10:00:00.000Z';
const initializedAt = '2026-10-26T10:00:00.000Z';
const bookingAt = '2026-10-26T10:01:00.000Z';
const retiredAt = '2026-10-26T10:02:00.000Z';
const baselineAt = '2026-10-26T10:03:00.000Z';
const publishedAt = '2026-10-26T10:04:00.000Z';
const sha = value => value.repeat(40);
const digest = value => createHash('sha256').update(value).digest('hex');
const directory = target => '/www/wwwroot/merchant-space.web-releases/' + target.slice(0, 12) + '-online';
const name = target => 'merchant-space-online-' + target.slice(0, 12);
const location = ({target, name, directory, port}) => ({target, name, directory, port});
const nextArgs = port => ['start', '-H', '127.0.0.1', '-p', String(port)];
const emptyRecovery = {version:2,process:null};
const need = (condition, reason) => {if (!condition) throw Error(`ordinary_slot_retention_lab_${reason}`);};

function rawProcess(target, port, id, label = name(target), cwd = directory(target)) {
  return {name:label,pm_id:id,pid:1000+id,pm2_env:{status:'online',pm_cwd:cwd,
    pm_exec_path:cwd+'/node_modules/next/dist/bin/next',exec_interpreter:'/usr/bin/node',exec_mode:'fork_mode',
    args:nextArgs(port),PORT:String(port),env:{PORT:String(port),LAB:'synthetic-retention-only'},
    FAOLLA_BACKGROUND_JOBS_PAUSED:'1',MERCHANT_ENTERPRISE_AUTOMATION_WORKER_ENABLED:'0',
    MERCHANT_ENTERPRISE_INVITATION_WORKER_ENABLED:'0',watch:false,cron_restart:null,
    shutdown_with_message:false,kill_timeout:1600,created_at:123,restart_time:0}};
}
const anchor = (target, process) => ({target,name:process.name,directory:process.cwd,port:process.port,process});
const listenersFor = processes => processes.filter(p=>p.status==='online'&&p.port!==null)
  .map(p=>({address:'127.0.0.1',port:p.port,pid:p.pid}));

function buildSyntheticLegacyFiles() {
  const activeRaw=rawProcess(BOOKING_HANDOFF_BASELINE,3110,1), rollbackRaw=rawProcess(sha('b'),3109,2), retiredRaw=rawProcess(sha('c'),3105,3);
  const raws=[activeRaw,rollbackRaw,retiredRaw,...ROLLING_BASE_NAMES.map((label,i)=>rawProcess(sha('9'),3000+i,20+i,label,'/archived-base/'+label))];
  // Booking's v2 handoff contract includes this precise archived base identity.
  const base=raws.find(p=>p.name==='merchant-space'), cwd=bookingHandoffFixture().handoff.legacyBefore.cwd;
  Object.assign(base,{pid:1590381,pm_id:0});
  Object.assign(base.pm2_env,{pm_cwd:cwd,pm_exec_path:cwd+'/node_modules/next/dist/bin/next',FAOLLA_BACKGROUND_JOBS_PAUSED:'0',args:['start','-p','3000']});
  const cohort=raws.map(normalizeRetirementProcess), [activeProcess,rollbackProcess,retired]=cohort;
  const active=anchor(BOOKING_HANDOFF_BASELINE,activeProcess), rollback=anchor(sha('b'),rollbackProcess);
  const victim={target:sha('c'),name:retired.name,cwd:retired.cwd,pmId:retired.pmId,pid:retired.pid,port:retired.port};
  const before={victim,active:location(active),rollback:location(rollback),toolRevision:sha('6'),
    sourceState:{...location(anchor(victim.target,retired)),status:'active',buildId:victim.target,sourceHead:victim.target},
    sourceClean:true,maintenanceEnded:true,priorCertificates:[],protectedNames:cohort.filter(p=>p!==retired).map(p=>p.name),
    processes:cohort,listeners:listenersFor(cohort),established:[],nginxConfig:'server { proxy_pass http://127.0.0.1:3110; }'};
  const stopped={...retired,pid:0,status:'stopped'}, current=cohort.map(p=>p===retired?stopped:p),
    after={...before,processes:current,listeners:listenersFor(current)};
  const encoded = value => JSON.stringify(value,null,2)+'\n';
  const files=new Map([['before.json',encoded(before)],['after.json',encoded(after)],
    ['recovery-pm2.json',encoded({process:retiredRaw,runtime:{},dumpBefore:'synthetic-retention-only'})]]);
  const beforeSha256=digest(files.get('before.json'));
  files.set('prepared.json',encoded({version:1,status:'prepared',toolRevision:before.toolRevision,victim,beforeSha256,
    recoverySha256:digest(files.get('recovery-pm2.json')),preparedAt:legacyAt}));
  files.set('certificate.json',encoded({version:1,status:'completed',victim,stoppedProcess:stopped,
    activeTarget:active.target,rollbackTarget:rollback.target,nextTarget:before.toolRevision,
    allowedActiveTargets:[active.target,rollback.target,before.toolRevision],beforeSha256,afterSha256:digest(files.get('after.json')),completedAt:legacyAt}));
  return {files,current,active,rollback,activeRaw};
}

function proofFor(a, state) {
  const stateText=JSON.stringify(state);
  return {target:a.target,sourceHead:a.target,sourceClean:true,resolvedInterpreter:'/usr/bin/node',
    http:{status:200,ok:true,buildId:a.target},state,stateText,stateSha256:digest(stateText),
    buildSha256:digest('synthetic-build:'+a.target),runtimeSha256:digest('synthetic-runtime:'+a.target),
    environmentSha256:digest('synthetic-environment:'+a.target)};
}
const bareState=(a,at)=>({...location(a),status:'active',activatedAt:at});

function observe({history,kind,active,rollback,processes,at,activeState:loaded,rollbackProofRow,victim}) {
  const activeState={...(loaded??bareState(active,at)),baseline:rollback.target,oldName:rollback.name,oldDirectory:rollback.directory,oldPort:rollback.port};
  const applicationRelease=kind==='converge'?{kind:APPLICATION_RELEASE_LANE,baseline:rollback.target,target:active.target,
    manifestSha256:digest('isolated-candidate-manifest:'+active.target)}:undefined;
  if(applicationRelease)Object.assign(activeState,{retentionHeadSha256:history.headSha256,lane:APPLICATION_RELEASE_LANE,
    applicationManifestSha256:applicationRelease.manifestSha256});
  const releaseProofs=[proofFor(active,activeState),rollbackProofRow??proofFor(rollback,bareState(rollback,initializedAt))];
  if(victim)releaseProofs.push(proofFor(victim,bareState(victim,initializedAt)));
  return {version:2,policy:ONLINE_RETENTION_POLICY,kind,toolRevision:sha('f'),sequence:history.entries.length+1,
    previousSha256:history.headSha256,legacySha256:history.rollingHistory.legacySha256,rollingHeadSha256:history.rollingHistory.headSha256,
    rollingHistorySha256:retentionHash(history.rollingHistory),active,rollback,victim:victim?{target:victim.target,process:victim.process}:null,processes,
    activeFile:location(active),activeState,sourceClean:true,maintenanceEnded:true,maintenanceSha256:digest('isolated-maintenance'),
    markerSha256:digest('isolated-marker'),baseDirectory:'/synthetic-base',proxyHashes:Object.fromEntries(WEB_RELEASE_FILES.map(file=>[file,digest('isolated:'+file)])),
    nginxConfig:`server { proxy_pass http://127.0.0.1:${active.port}; }`,releaseProofs,listeners:listenersFor(processes),established:[],
    identityProofs:processes.filter(p=>p.status==='online').map(p=>({name:p.name,pid:p.pid,uid:0,parentPid:99,cwd:p.cwd,executable:'/usr/bin/node',
      startTicks:'100',commandSha256:digest('isolated-cmd:'+p.name),environmentSha256:p.environmentSha256})),
    daemon:{fact:{pid:99,startTicks:'10'},killSignal:'SIGINT',killTimeout:1600},
    ancestry:[...(victim?[{older:victim.target,newer:active.target,verified:true}]:[]),{older:rollback.target,newer:active.target,verified:true}],
    resolvedInterpreter:'/usr/bin/node',victimChildren:'',
    victimRuntimeFlags:{backgroundPaused:'1',automationEnabled:'0',invitationEnabled:'0',manualSignalHandle:''},
    ...(applicationRelease?{applicationRelease}:{})};
}

function createDiskAdapter(root) {
  need(process.platform==='linux'&&process.getuid?.()===0&&typeof root==='string'&&
    /^\/var\/lib\/faolla-(?:eq-|ordinary-slot-lab-)[A-Za-z0-9]+(?:\/[a-z][a-z0-9-]+){0,3}(?![\s\S])/.test(root),'isolated_scope');
  const rootStat=fs.lstatSync(root);
  need(rootStat.isDirectory()&&!rootStat.isSymbolicLink()&&rootStat.uid===0&&(rootStat.mode&0o777)===0o700&&
    root===fs.realpathSync(root)&&fs.readdirSync(root).length===0,'isolated_directory');
  const legacyRoot=root+'/legacy-retention', rollingRoot=root+'/rolling-retention', retentionRoot=root+'/retention';
  const readHistory=(which=retentionRoot,io=fs)=>readOnlineRetentionHistory(which,io,rollingRoot,legacyRoot);
  for(const path of [legacyRoot,rollingRoot])fs.mkdirSync(path,{mode:0o700});
  bookingHostSync(root);
  const head=retentionRoot+'.head.json';
  const checkOwnedRoot=()=>{const current=fs.lstatSync(root);need(current.dev===rootStat.dev&&current.ino===rootStat.ino&&root===fs.realpathSync(root),'isolated_directory_changed');};
  const stage=(receipt)=>{
    checkOwnedRoot();
    const directory=fs.mkdtempSync(root+'/staged-');
    for (const [file, text] of receipt.files) bookingHostWriteOnce(directory+'/'+file,text);
    assert.deepEqual(fs.readdirSync(directory).sort(),[...ONLINE_RETENTION_FILES].sort());
    return directory;
  };
  const publish=(receipt,previous,staged)=>{
    checkOwnedRoot();
    assert.deepEqual(readHistory(),previous);
    if(!previous.entries.length)fs.mkdirSync(retentionRoot,{mode:0o700});
    for(const [file,text]of receipt.files)assert.equal(bookingHostRead(staged+'/'+file),text);
    const destination=retentionRoot+'/'+String(receipt.certificate.sequence).padStart(6,'0');
    need(!fs.existsSync(destination),'receipt_already_exists');
    fs.renameSync(staged,destination);bookingHostSync(retentionRoot);bookingHostSync(root);
  };
  const reconcile=(receipt,previous)=>{
    checkOwnedRoot();
    const pending=inspectOnlineRetentionReconciliation({root:retentionRoot,readHistory});
    assert.equal(pending.status,'complete-uncommitted-tail');
    assert.deepEqual(pending.previous,previous);
    assert.deepEqual(pending.history.entries.at(-1),receipt.certificate);
    const next=retentionCanonicalText(onlineRetentionHeadRecord(pending.history));
    if(previous.entries.length)assert.equal(bookingHostRead(head),retentionCanonicalText(onlineRetentionHeadRecord(previous)));
    else need(!fs.existsSync(head),'unexpected_head');
    bookingHostWriteOnce(head+'.pending',next);
    fs.renameSync(head+'.pending',head);bookingHostSync(root);
    assert.equal(bookingHostRead(head),next);
    const readback=readHistory();assert.deepEqual(readback,pending.history);return readback;
  };
  return {legacyRoot,rollingRoot,readHistory,stage,publish,reconcile,
    certificateFile:sequence=>retentionRoot+'/'+String(sequence).padStart(6,'0')+'/certificate.json',append:(before,after,recovery,previous,at)=>{
    const receipt=buildOnlineRetentionReceipt(before,after,recovery,previous,{preparedAt:at,completedAt:at});
    const staged=stage(receipt);publish(receipt,previous,staged);return reconcile(receipt,previous);
  }};
}

/** Use only a fresh private Linux lab directory. Real storage/proof format;
 * predecessor and PM2 identities below are fixtures, not production authority. */
export async function sealIsolatedOrdinaryReleaseSlotRetention({root,baselineTarget=sha('a'),baselinePort=3110}) {
  need(typeof baselineTarget==='string'&&/^[a-f0-9]{40}(?![\s\S])/.test(baselineTarget)&&isStandardOnlineCandidatePort(baselinePort),'baseline_identity');
  const disk=createDiskAdapter(root),seed=buildSyntheticLegacyFiles();
  for(const [file,text] of seed.files)bookingHostWriteOnce(disk.legacyRoot+'/'+file,text);
  const empty=createOnlineRetentionHistory(readOnlineRollingRetentions(disk.rollingRoot,fs,disk.legacyRoot));
  const first=observe({history:empty,kind:'initialize',...seed,at:initializedAt,processes:seed.current});
  const initialized=disk.append(first,first,emptyRecovery,empty,initializedAt);
  const booking=bookingHandoffFixture({history:initialized,current:seed.current});
  const booked=disk.append(booking.before,booking.before,emptyRecovery,initialized,bookingAt), original=booked.entries.at(-1);
  const retiredBefore=observe({history:booked,kind:'retire',active:booking.active,rollback:booking.rollback,
    processes:booking.after,at:retiredAt,activeState:booking.before.activeState,rollbackProofRow:booking.before.releaseProofs[1],victim:seed.active});
  const retiredAfter={...retiredBefore,processes:retiredBefore.processes.map(p=>p.name===seed.active.name?{...p,status:'stopped',pid:0}:p),
    listeners:retiredBefore.listeners.filter(l=>l.pid!==seed.active.process.pid),identityProofs:retiredBefore.identityProofs.filter(p=>p.name!==seed.active.name)};
  const retired=disk.append(retiredBefore,retiredAfter,{version:2,process:seed.activeRaw},booked,retiredAt);
  need(!retired.entries.at(-1).processes.some(p=>p.status==='online'&&(p.port===baselinePort||p.name===name(baselineTarget))),'baseline_slot_conflict');
  const baseline=anchor(baselineTarget,normalizeRetirementProcess(rawProcess(baselineTarget,baselinePort,81)));
  const baselineBefore=observe({history:retired,kind:'converge',active:baseline,rollback:booking.active,
    processes:[...retiredAfter.processes,baseline.process],at:baselineAt,rollbackProofRow:booking.before.releaseProofs[0]});
  const previous=disk.append(baselineBefore,baselineBefore,emptyRecovery,retired,baselineAt);
  const target=sha('e'), active=anchor(target,normalizeRetirementProcess(rawProcess(target,ORDINARY_RELEASE_RESERVED_PORT,90)));
  const before=observe({history:previous,kind:'converge',active,rollback:baseline,processes:[...baselineBefore.processes,active.process],
    at:publishedAt,rollbackProofRow:baselineBefore.releaseProofs[0]});
  let staged;
  const certificate=await executeApplicationRetentionCommit({history:()=>disk.readHistory(),observe:()=>structuredClone(before),
    wait:()=>{},now:()=>publishedAt,finalCheck:()=>structuredClone(before),
    stage:receipt=>{staged=disk.stage(receipt);},publish:(receipt,history)=>disk.publish(receipt,history,staged),
    reconcile:(receipt,history)=>disk.reconcile(receipt,history)});
  const history=disk.readHistory(),certSha256=retentionHash(certificate);
  assert.equal(history.headSha256,certSha256);
  const publication=applicationPublicationProof(history,target);
  assert.deepEqual(publication.completionCertificates,[certSha256]);
  const state={...before.activeState,processes:previous.entries.at(-1).processes};
  assert.equal(assertOnlineRetentionPublication({history,state,actualActive:before.activeFile,current:certificate.processes}).phase,'published');
  const gate={schemaVersion:1,kind:'booking-atomic-worker-gate',candidate:original.active.target,toolRevision:original.toolRevision,
    certificateSha256:retentionHash(original),generation:original.bookingHandoff.databaseAfter.generation,enabled:true};
  const certificateFile=disk.certificateFile(certificate.sequence);
  return {history,before,certificate,certificateFile,certSha256,publication,actualActive:before.activeFile,current:certificate.processes,
    gate,toolRevision:gate.toolRevision,target,readHistory:()=>disk.readHistory(),syntheticPredecessorHistory:true};
}
