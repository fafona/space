// Exactly one source-only storage scheduler upgrade. Recovery never reads fresh
// CI/main and never repairs a publication, kills a service or changes old logs.
import * as fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {randomUUID} from 'node:crypto';
import {collectRemoteReleaseReview,assertReviewFresh,inspectPinnedExecutionSource,assertUnchangedApplicationSource,parseSourceTree,sourceGit,ownedReleasePath} from './release-toolchain-source.mjs';
import {withStorageDeploymentLock} from './release-toolchain-storage-lock.mjs';
import {STORAGE_UNITS,storageUnitFiles,storageDigest} from './release-toolchain-storage-policy.mjs';
import {STORAGE_GENERATION_TIMEOUT_SECONDS as TIMEOUT} from './release-toolchain-storage-timeouts.mjs';
import {STORAGE_RECONCILIATION,createStorageReconciliationRecord} from './release-toolchain-storage-reconciliation-policy.mjs';
import {observeStorageReconciliationEvidence} from './release-toolchain-storage-reconciliation-reader.mjs';
import {STORAGE_GENERATION_ROOT as ROOT,STORAGE_GENERATION_DIRECTORY as DIRECTORY,STORAGE_GENERATION_PREPARING as PREPARING,STORAGE_GENERATION_BASE as BASE,
 STORAGE_GENERATION_SERVICES as SERVICES,STORAGE_GENERATION_TIMERS as TIMERS,generationNeed as need,generationEqual as equal,
 storageGenerationPlan,storageGenerationUnits,storageGenerationTerminal,storageGenerationPointer,assertStorageGenerationTerminal,assertStorageGenerationIntent,
 executeStorageGenerationUpgrade,executeStorageGenerationRecovery} from './release-toolchain-storage-generation-policy.mjs';
import {GENERATION_ENV,generationExists as exists,generationIdentity as identity,readGenerationBytes as bytes,readGenerationJson as read,
 generationCommand as command,generationProperties as properties,generationUnit as unit,generationJobs as jobs,
 observeGenerationUnits,readLegacyStorageBinding,readStorageGenerationIntent,resolveStorageGeneration,releaseStorageGenerationWitness,durableGenerationFile} from './release-toolchain-storage-generation-reader.mjs';
import {withStorageUpgradeWindowAdmission} from './application-release-maintenance-window.mjs';

const SOURCE=path.dirname(path.dirname(fileURLToPath(import.meta.url))),APP='/www/wwwroot/merchant-space';
const PINS=['/var/lib/faolla-online-release/active.json','/var/lib/faolla-online-retention.head.json','/root/.pm2/dump.pm2','/root/.pm2/dump.pm2.bak'];
const pins=()=>PINS.map(file=>({file,sha256:storageDigest(bytes(file,{privateMode:false}))}));
const encode=value=>Buffer.isBuffer(value)?value:Buffer.from(JSON.stringify(value)+'\n');
function sync(directory){const fd=fs.openSync(directory,fs.constants.O_RDONLY|fs.constants.O_DIRECTORY|fs.constants.O_NOFOLLOW);try{fs.fsyncSync(fd);}finally{fs.closeSync(fd);}}
function directory(file){ownedReleasePath(path.dirname(file),{directory:true});need(!exists(file),'already_attempted');fs.mkdirSync(file,{mode:0o700});sync(path.dirname(file));ownedReleasePath(file,{directory:true,privateMode:true});}
function seal(file,value){
 ownedReleasePath(path.dirname(file),{directory:true,privateMode:true});need(!exists(file),'record_exists');
 const data=encode(value),temporary=path.dirname(file)+'/.'+path.basename(file)+'.tmp-'+randomUUID();
 const fd=fs.openSync(temporary,fs.constants.O_WRONLY|fs.constants.O_CREAT|fs.constants.O_EXCL|fs.constants.O_NOFOLLOW,0o600);
 try{fs.writeFileSync(fd,data);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
 need(!exists(file),'record_exists');fs.renameSync(temporary,file);sync(path.dirname(file));need(bytes(file).equals(data),'record_readback');
}
function invocation(action){
 const revision=path.basename(SOURCE),plan=storageGenerationPlan(revision);
 need(process.platform==='linux'&&process.getuid?.()===0&&process.execPath==='/usr/bin/node'&&process.cwd()===SOURCE&&SOURCE===plan.source&&
  process.argv.length===3&&process.argv[1]===plan.entry&&process.argv[2]===action&&!process.execArgv.length&&!process.env.NODE_OPTIONS&&!process.env.NODE_PATH,'invocation');
 return plan;
}
function source(plan){return inspectPinnedExecutionSource({revision:plan.revision,directory:plan.source});}
function ownUnit(plan,action){
 const value=unit(plan.unit);
 if(value.LoadState==='not-found'){need(action==='recover','unit_missing');return;}
 const fields=properties(plan.unit,['Id','Type','ExecStart','ExecStopPost','WorkingDirectory','Restart','KillMode']);
 const exactCommand=(text,args)=>typeof text==='string'&&text.startsWith('{ path=/usr/bin/node ; argv[]='+args.join(' ')+' ; ignore_errors=no ; ')&&text.endsWith(' }')&&!/[{}\r\n]/u.test(text.slice(2,-2));
 need(fields.Type==='oneshot'&&fields.Restart==='no'&&fields.KillMode==='control-group'&&fields.WorkingDirectory===plan.source&&
  exactCommand(fields.ExecStart,plan.command)&&exactCommand(fields.ExecStopPost,['/usr/bin/node',plan.entry,'recover']),'unit_identity');
 if(action==='run')need(value.mainPid===process.pid&&value.controlPid===0&&value.ActiveState==='activating','unit_owner');
 else need(value.settled||value.mainPid===0&&value.controlPid===process.pid,'unit_still_running');
}
function validate(plan,record,held,{protectedState=true}={}){
 held();need(record.intent.revision===plan.revision,'source_binding');
 const current=readStorageGenerationIntent();equal(current.intent,record.intent,'intent_changed');equal(current.intentSha256,record.intentSha256,'intent_changed');
 if(protectedState)equal(pins(),record.intent.protectedPins,'protected_changed');held();
 return current;
}
function step(record,name,value){
 const expected={kind:'storage-lifecycle-generation-step',intentSha256:record.intentSha256,...value};
 const file=DIRECTORY+'/'+name+'.json';if(exists(file)){
  equal(read(file),expected,'step_changed');durableGenerationFile(file,bytes(file));sync(DIRECTORY);
 }else seal(file,expected);
}
function attempted(record,index){
 const file=DIRECTORY+'/pause-'+index+'.json';if(!exists(file))return false;
 equal(read(file),{kind:'storage-lifecycle-generation-step',intentSha256:record.intentSha256,timer:TIMERS[index],action:'pause'},'step_changed');return true;
}
function timerState(timer,active){
 const value=unit(timer.name);need(value.LoadState==='loaded'&&(active?value.ActiveState==='active'&&['waiting','running'].includes(value.SubState):value.settled&&value.ActiveState==='inactive'),'timer_state');return value;
}
function verifyTimerStates(record){for(const timer of record.intent.timers)timerState(timer,timer.wasActive);}
function pause(record,held,{recovery=false}={}){
 observeGenerationUnits(record.intent.revision,{old:record.intent.old,allowMixed:true});
 for(let i=0;i<2;i++){
  held();const timer=record.intent.timers[i],wasAttempted=attempted(record,i),state=unit(timer.name);
  if(!wasAttempted)timerState(timer,timer.wasActive);
  if(!timer.wasActive){timerState(timer,false);continue;}
  if(!recovery)need(!wasAttempted,'already_paused');
  need(state.LoadState==='loaded'&&(state.ActiveState==='active'&&['waiting','running'].includes(state.SubState)||state.settled&&state.ActiveState==='inactive'),'timer_state');
  step(record,'pause-'+i,{timer:timer.name,action:'pause'});
  observeGenerationUnits(record.intent.revision,{old:record.intent.old,allowMixed:true});held();
  if(state.ActiveState==='active')command('/usr/bin/systemctl',['stop',timer.name]);
  timerState(timer,false);
 }
}
function drain(record,held){
 const end=performance.now()+TIMEOUT.drain*1000;let last=null;
 while(performance.now()<end){
  held();for(const timer of record.intent.timers)timerState(timer,false);
  const states=SERVICES.map(unit),pending=jobs().filter(row=>STORAGE_UNITS.includes(row.unit));
  if(states.every(value=>value.LoadState==='loaded'&&value.settled)&&pending.length===0){
   const current=JSON.stringify(states);if(current===last)return;last=current;
  }else last=null;
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,1000);
 }
 need(false,'services_not_drained');
}
function replaceUnit(record,index,held,{restore=false}={}){
 held();const name=SERVICES[index],file='/etc/systemd/system/'+name,newBytes=Buffer.from(storageGenerationUnits(record.intent.revision)[name]),
  oldBytes=bytes(DIRECTORY+'/old-service-'+index+'.service'),desired=restore?oldBytes:newBytes;
 observeGenerationUnits(record.intent.revision,{old:record.intent.old,allowMixed:true});
 const before=bytes(file,{privateMode:false}),beforeIdentity=identity(fs.lstatSync(file,{bigint:true}));
 need(before.equals(oldBytes)||before.equals(newBytes),'unit_changed');
 if(restore&&before.equals(newBytes)){
  need(exists(DIRECTORY+'/replace-'+index+'.json'),'unowned_replacement');
  equal(read(DIRECTORY+'/replace-'+index+'.json'),{kind:'storage-lifecycle-generation-step',intentSha256:record.intentSha256,
   unit:name,action:'replace',oldSha256:storageDigest(oldBytes),newSha256:storageDigest(newBytes)},'step_changed');
 }
 const action=restore?'restore':'replace';
 step(record,action+'-'+index,{unit:name,action,oldSha256:storageDigest(oldBytes),newSha256:storageDigest(newBytes)});
 if(!before.equals(desired)){
  const temporary='/etc/systemd/system/.faolla-storage-generation-000001-'+index+'-'+randomUUID();
  const mode=restore?Number(record.intent.old.identities[name][2])&0o777:0o644;
  const fd=fs.openSync(temporary,fs.constants.O_WRONLY|fs.constants.O_CREAT|fs.constants.O_EXCL|fs.constants.O_NOFOLLOW,mode);
  try{fs.writeFileSync(fd,desired);fs.fchmodSync(fd,mode);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
  held();equal(identity(fs.lstatSync(file,{bigint:true})),beforeIdentity,'unit_changed');need(bytes(file,{privateMode:false}).equals(before),'unit_changed');
  fs.renameSync(temporary,file);sync('/etc/systemd/system');need(bytes(file,{privateMode:false}).equals(desired),'unit_readback');
 }
 // Also flush an already-visible desired file: a previous rename may have
 // succeeded while its parent-directory fsync failed before the receipt.
 durableGenerationFile(file,desired,{privateMode:false});sync('/etc/systemd/system');
 step(record,(restore?'restored-service-':'replaced-')+index,{unit:name,action:restore?'restored':'replaced',sha256:storageDigest(desired)});held();
}
function restoreTimers(record,held,{old=false}={}){
 for(let i=0;i<2;i++){
  held();observeGenerationUnits(record.intent.revision,{old:record.intent.old,requireOld:old});
  const timer=record.intent.timers[i];
  if(timer.wasActive&&attempted(record,i)){
   const current=unit(timer.name);need(current.LoadState==='loaded'&&(current.settled&&current.ActiveState==='inactive'||current.ActiveState==='active'&&['waiting','running'].includes(current.SubState)),'timer_state');
   if(current.ActiveState!=='active')command('/usr/bin/systemctl',['start',timer.name]);
  }
  timerState(timer,timer.wasActive);
 }
}
function terminal(record,{restored=false}={}){
 const file=DIRECTORY+'/'+(restored?'restored':'completed')+'.json';
 if(exists(file)){assertStorageGenerationTerminal(read(file),record.intent,record.intentSha256,{restored});
  const fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);try{fs.fsyncSync(fd);}finally{fs.closeSync(fd);}sync(DIRECTORY);return;}
 seal(file,storageGenerationTerminal(record.intent,record.intentSha256,{restored,at:new Date().toISOString()}));
}
async function start(plan){
 const installed=source(plan),review=await collectRemoteReleaseReview(plan.revision);assertReviewFresh(review,plan.revision);
 assertUnchangedApplicationSource(BASE,parseSourceTree(sourceGit(APP,['ls-tree','-r','-z',BASE])),installed.rows);
 need(sourceGit(APP,['rev-parse','origin/main']).toString().trim()===plan.revision,'main_changed');
 withStorageUpgradeWindowAdmission(()=>withStorageDeploymentLock(held=>{
  held();need(!exists(ROOT)&&!exists(PREPARING),'already_attempted');need(unit(plan.unit).LoadState==='not-found'&&!jobs().some(row=>row.unit===plan.unit),'existing_unit');
  const old=readLegacyStorageBinding();need(old.revision===STORAGE_RECONCILIATION.sourceRevision&&old.inventorySha256===STORAGE_RECONCILIATION.sourceInventorySha256&&old.installationSha256===STORAGE_RECONCILIATION.installed.sha256,'fixed_old_binding');
  observeStorageReconciliationEvidence();need(source(plan).inventorySha256===installed.inventorySha256,'source_changed');
  const timers=TIMERS.map(name=>{const state=unit(name);need(state.LoadState==='loaded'&&(state.ActiveState==='active'&&['waiting','running'].includes(state.SubState)||state.settled&&state.ActiveState==='inactive'),'timer_state');return{name,wasActive:state.ActiveState==='active',enabled:'enabled'};});
  assertReviewFresh(review,plan.revision);const at=new Date().toISOString(),reconciliation=createStorageReconciliationRecord({issuerRevision:plan.revision,issuerInventorySha256:installed.inventorySha256,reviewedAt:at});
  const intent={kind:'storage-lifecycle-generation-intent',schemaVersion:1,generation:'000001',revision:plan.revision,inventorySha256:installed.inventorySha256,base:BASE,review,at,old,timers,
   reconciliationSha256:storageDigest(encode(reconciliation)),protectedPins:pins()};
  assertStorageGenerationIntent(intent);
  directory(PREPARING);directory(PREPARING+'/000001');
  // No timer can change until all original backups and the sealed intent exist.
  for(let i=0;i<2;i++)seal(PREPARING+'/000001/old-service-'+i+'.service',Buffer.from(storageUnitFiles(old.revision)[SERVICES[i]]));
  seal(PREPARING+'/000001/reconciliation.json',reconciliation);seal(PREPARING+'/000001/intent.json',intent);held();
  sync(PREPARING+'/000001');sync(PREPARING);need(!exists(ROOT),'already_attempted');fs.renameSync(PREPARING,ROOT);sync(path.dirname(ROOT));
 }));
 // Release the deployment flock before the queued service tries to acquire it.
 // A disconnect before launch has changed no timer and leaves a sealed intent.
 const args=['--no-block','--collect','--unit='+plan.unit,...plan.properties.flatMap(value=>['--property='+value]),
  ...Object.entries(GENERATION_ENV).map(([key,value])=>'--setenv='+key+'='+value),'--',...plan.command];
 command('/usr/bin/systemd-run',args);
 return {kind:'storage-lifecycle-generation-started',generation:'000001',revision:plan.revision,unit:plan.unit,sshDisconnectSafe:true,upgradeCompleted:false,publicationAuthority:false};
}
function run(plan){
 ownUnit(plan,'run');const record=readStorageGenerationIntent();
 return withStorageDeploymentLock(held=>executeStorageGenerationUpgrade({
  validate:()=>{validate(plan,record,held);assertReviewFresh(record.intent.review,plan.revision);need(!exists(ROOT+'/current.json')&&!exists(DIRECTORY+'/restored.json')&&!exists(DIRECTORY+'/completed.json'),'already_terminal');observeGenerationUnits(record.intent.revision,{old:record.intent.old,requireOld:true});},
  pauseTimers:()=>pause(record,held),drainServices:()=>drain(record,held),replaceService:index=>replaceUnit(record,index,held),
  reload:()=>{held();command('/usr/bin/systemctl',['daemon-reload']);},
  verifyNew:()=>{validate(plan,record,held);observeGenerationUnits(plan.revision,{old:record.intent.old});},
  restoreTimers:()=>restoreTimers(record,held),complete:()=>{verifyTimerStates(record);terminal(record);},
  commit:()=>{held();validate(plan,record,held);verifyTimerStates(record);seal(ROOT+'/current.json',storageGenerationPointer(record.intent,record.intentSha256,storageDigest(bytes(DIRECTORY+'/completed.json'))));},
  failed:()=>seal(DIRECTORY+'/failed-'+randomUUID()+'.json',{kind:'storage-lifecycle-generation-failed',intentSha256:record.intentSha256,at:new Date().toISOString(),automaticUpgradeRetryAllowed:false}),
 }));
}
function recover(plan){
 ownUnit(plan,'recover');
 if(!exists(ROOT)){
  // The formal root is published atomically before ANY timer actuation. An
  // unpublished private preparation is evidence only and is never retried or
  // treated as an installed generation. Preserve it for explicit review.
  need(exists(PREPARING),'missing');ownedReleasePath(PREPARING,{directory:true,privateMode:true});
  source(plan);const old=readLegacyStorageBinding();
  need(old.revision===STORAGE_RECONCILIATION.sourceRevision&&old.inventorySha256===STORAGE_RECONCILIATION.sourceInventorySha256&&old.installationSha256===STORAGE_RECONCILIATION.installed.sha256,'fixed_old_binding');
  return {status:'preparation-only-review-required',generation:'000001',revision:plan.revision,formalGenerationPublished:false,
   schedulerActuationPerformed:false,oldServiceDefinitionsVerified:true,partialEvidencePreserved:true,automaticUpgradeRetryAllowed:false,publicationAuthority:false};
 }
 if(exists(ROOT+'/current.json')||exists(DIRECTORY+'/restored.json')){
  // This is a read/flush-only terminal path. Do not contend with a new poll's
  // deployment lease after the committed timers have already resumed.
  const resolved=resolveStorageGeneration();
  try{need(resolved.intent.revision===plan.revision,'source_binding');verifyTimerStates(resolved);
   return {status:resolved.status==='committed'?'committed-no-op':'restored-no-op',generation:'000001',publicationAuthority:false};
  }finally{releaseStorageGenerationWitness(resolved);}
 }
 const record=readStorageGenerationIntent();
 return withStorageDeploymentLock(held=>executeStorageGenerationRecovery({
  validate:()=>validate(plan,record,held,{protectedState:!exists(ROOT+'/current.json')&&!exists(DIRECTORY+'/restored.json')}),committed:()=>exists(ROOT+'/current.json'),restored:()=>exists(DIRECTORY+'/restored.json'),
  verifyCommitted:()=>{need(resolveStorageGeneration().status==='committed','commit_changed');verifyTimerStates(record);},
  verifyRestored:()=>{need(resolveStorageGeneration().status==='restored','restore_changed');verifyTimerStates(record);terminal(record,{restored:true});},
  pauseTimers:()=>pause(record,held,{recovery:true}),drainServices:()=>drain(record,held),restoreService:index=>replaceUnit(record,index,held,{restore:true}),
  reload:()=>{held();command('/usr/bin/systemctl',['daemon-reload']);},
  verifyOld:()=>{validate(plan,record,held,{protectedState:!exists(DIRECTORY+'/restored.json')});observeGenerationUnits(record.intent.revision,{old:record.intent.old,requireOld:true});},
  restoreTimers:()=>restoreTimers(record,held,{old:true}),completeRecovery:()=>{verifyTimerStates(record);terminal(record,{restored:true});},
 }));
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
 const action=process.argv[2];Promise.resolve().then(()=>{need(['start','run','recover'].includes(action),'action');const plan=invocation(action);return action==='start'?start(plan):action==='run'?run(plan):recover(plan);})
  .then(value=>console.log(JSON.stringify(value)),error=>{console.error(JSON.stringify({kind:'storage-lifecycle-generation-refused',code:/^[a-z_]{1,160}$/u.test(error?.message??'')?error.message:'storage_generation_unconfirmed',publicationAuthority:false}));process.exitCode=1;});
}
