// A durable scheduler pause surrounding unchanged native/publication commands.
// It controls only two exact storage timers. It cannot stop storage services,
// business processes, recover a publication, remove locks, or issue authority.
import * as fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {spawn,spawnSync} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {setTimeout as delay} from 'node:timers/promises';
import {collectRemoteReleaseReview,assertReviewFresh,inspectPinnedExecutionSource,ownedReleasePath} from './release-toolchain-source.mjs';
import {applicationReleaseHash,APPLICATION_RELEASE_MANIFEST} from './application-release-policy.mjs';
import {STORAGE_ROOT,STORAGE_UNITS,storageUnitFiles} from './release-toolchain-storage-policy.mjs';
import {STORAGE_GENERATION_TIMEOUT_SECONDS as STORAGE_TIMEOUT} from './release-toolchain-storage-timeouts.mjs';
import {TEMPLATE270_NATIVE} from './application-release-template270-native-policy.mjs';
import {WINDOW_TIMERS,WINDOW_SERVICES,WINDOW_UNIT_PROPERTIES,WINDOW_TIMER_PROPERTIES,WINDOW_STORAGE_SERVICE_PROPERTIES,WINDOW_PUBLISHER_WAIT_SECONDS,windowNeed as need,
 maintenanceWindowPlan,maintenanceUnitState,maintenanceSystemdJobs,maintenanceNativeAction,assertMaintenanceStorageDefinition,assertMaintenanceCompletion,
 executeMaintenanceWindow,pauseMaintenanceTimers,restoreMaintenanceWindow,assertStorageUpgradeWindowQuiescence} from './application-release-maintenance-window-policy.mjs';
import {withApplicationCliLifetime} from './application-release-cli-lifetime.mjs';
import {readOnlineRetentionHistory} from './online-release-retention.mjs';
import {applicationPublicationProof} from './application-release-publication-proof.mjs';
import {STORAGE_GENERATION_ROOT} from './release-toolchain-storage-generation-policy.mjs';
import {generationExists,resolveStorageGeneration,releaseStorageGenerationWitness} from './release-toolchain-storage-generation-reader.mjs';

const ROOT='/var/lib/faolla-application-maintenance-windows',RELEASE='/var/lib/faolla-online-release';
const SOURCE=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const ENV={PATH:'/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin',HOME:'/root',PM2_HOME:'/root/.pm2',LANG:'C.UTF-8',LC_ALL:'C.UTF-8',GIT_OPTIONAL_LOCKS:'0'};
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const exists=file=>{try{fs.lstatSync(file);return true;}catch(error){if(error.code==='ENOENT')return false;throw error;}};
const equal=(a,b,code)=>need(isDeepStrictEqual(a,b),code);
const identity=s=>['dev','ino','mode','uid','nlink','size','mtimeNs','ctimeNs'].map(key=>String(s[key]));
function readBytes(file,{privateMode=true,empty=false}={}){
 ownedReleasePath(file,{privateMode});const before=fs.lstatSync(file,{bigint:true});need(before.nlink===1n&&before.size<=32n*1024n**2n&&(empty||before.size>0n),'file_shape');
 const fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
 try{equal(identity(fs.fstatSync(fd,{bigint:true})),identity(before),'file_changed');const bytes=fs.readFileSync(fd);
  equal(identity(fs.fstatSync(fd,{bigint:true})),identity(before),'file_changed');equal(identity(fs.lstatSync(file,{bigint:true})),identity(before),'file_changed');return bytes;
 }finally{fs.closeSync(fd);}
}
const read=file=>JSON.parse(readBytes(file));
function syncDirectory(directory){ownedReleasePath(directory,{directory:true,privateMode:true});const fd=fs.openSync(directory,fs.constants.O_RDONLY|fs.constants.O_DIRECTORY|fs.constants.O_NOFOLLOW);try{fs.fsyncSync(fd);}finally{fs.closeSync(fd);}}
function directory(file){if(!exists(file)){ownedReleasePath(path.dirname(file),{directory:true});fs.mkdirSync(file,{mode:0o700});
 const fd=fs.openSync(path.dirname(file),fs.constants.O_RDONLY|fs.constants.O_DIRECTORY|fs.constants.O_NOFOLLOW);try{fs.fsyncSync(fd);}finally{fs.closeSync(fd);}}
 ownedReleasePath(file,{directory:true,privateMode:true});}
function seal(directory,name,value){
 need(/^[a-z][a-z0-9-]*\.json$/u.test(name),'record_name');const file=directory+'/'+name,bytes=Buffer.from(JSON.stringify(value)+'\n');
 need(!exists(file),'record_exists');const temporary=directory+'/.'+name+'.tmp-'+randomUUID();
 const fd=fs.openSync(temporary,fs.constants.O_WRONLY|fs.constants.O_CREAT|fs.constants.O_EXCL|fs.constants.O_NOFOLLOW,0o600);
 try{fs.writeFileSync(fd,bytes);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
 need(!exists(file),'record_exists');fs.renameSync(temporary,file);syncDirectory(directory);need(readBytes(file).equals(bytes),'record_readback');
}
function durableRestored(directory,intent){
 const file=directory+'/restored.json',bytes=readBytes(file);
 const value=JSON.parse(bytes);need(value.kind==='application-maintenance-window-restored'&&value.target===intent.target&&value.baseline===intent.baseline&&
  value.timersRestored===true&&value.publicationAuthority===false&&value.publicationCompleted===false&&value.nativeRecoveryPerformed===false&&
  value.intentSha256===hash(readBytes(directory+'/intent.json')),'restore_record');
 const fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);
 try{need(fs.readFileSync(fd).equals(bytes),'restore_record_changed');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
 syncDirectory(directory);syncDirectory(path.dirname(directory));syncDirectory(ROOT);
 need(readBytes(file).equals(bytes),'restore_record_changed');return value;
}
function command(executable,args,{allowMissing=false}={}){
 const result=spawnSync(executable,args,{env:ENV,encoding:'utf8',timeout:20000,maxBuffer:1024*1024});
 need(!result.error&&!result.signal&&(result.status===0||allowMissing&&result.status===1),'command_failed');return result.stdout;
}
function properties(name,keys){
 const text=command('/usr/bin/systemctl',['show','--all','--no-pager','--property='+keys.join(','),name],{allowMissing:true}),value=Object.create(null);
 for(const line of text.split('\n').filter(Boolean)){const i=line.indexOf('=');need(i>0&&!Object.hasOwn(value,line.slice(0,i)),'unit_properties');value[line.slice(0,i)]=line.slice(i+1);}
 equal(Object.keys(value).sort(),[...keys].sort(),'unit_properties');need(value.Id===name,'unit_properties');return value;
}
function unit(name){const keys=name.endsWith('.timer')?WINDOW_TIMER_PROPERTIES:WINDOW_UNIT_PROPERTIES;
 return maintenanceUnitState(command('/usr/bin/systemctl',['show','--all','--no-pager','--property='+keys.join(','),name],{allowMissing:true}),name);}
const jobs=()=>maintenanceSystemdJobs(command('/usr/bin/systemctl',['list-jobs','--no-legend','--no-pager','--full']));
function invocation(action,target,baseline){
 const plan=maintenanceWindowPlan(target,baseline);
 need(process.platform==='linux'&&process.getuid?.()===0&&process.execPath==='/usr/bin/node'&&process.argv.length===5&&
  !process.execArgv.length&&!process.env.NODE_OPTIONS&&!process.env.NODE_PATH&&process.argv[2]===action&&
  process.argv[1]===plan.entry&&SOURCE===plan.source&&process.cwd()===SOURCE,'invocation');
 return plan;
}
function localSource(plan){return inspectPinnedExecutionSource({revision:plan.target,directory:plan.source});}
function storageBinding(){
 if(generationExists(STORAGE_GENERATION_ROOT)){const generation=resolveStorageGeneration();try{return generation.binding;}finally{releaseStorageGenerationWitness(generation);}}
 const bytes=readBytes(STORAGE_ROOT+'/installed.json'),receipt=JSON.parse(bytes);
 need(receipt.kind==='storage-lifecycle-installed'&&/^[a-f0-9]{40}$/u.test(receipt.revision??'')&&receipt.applicationUnchanged===true&&
  receipt.review?.revision===receipt.revision&&receipt.review.productionEligible===true,'storage_installation');
 const source=inspectPinnedExecutionSource({revision:receipt.revision,directory:'/var/lib/faolla-online-code/'+receipt.revision});
 need(source.inventorySha256===receipt.inventorySha256,'storage_source');assertReviewFresh(receipt.review,receipt.revision,Date.parse(receipt.at));
 const expected=storageUnitFiles(receipt.revision),units={};
 for(const name of STORAGE_UNITS){
  const file='/etc/systemd/system/'+name,actual=readBytes(file,{privateMode:false}),saved=readBytes(STORAGE_ROOT+'/units/'+name);
  need(actual.equals(Buffer.from(expected[name]))&&saved.equals(actual)&&receipt.units?.[name]===hash(actual),'storage_unit_bytes');
  const value=properties(name,['Id','LoadState','FragmentPath','DropInPaths','UnitFileState']);
  need(value.LoadState==='loaded'&&value.FragmentPath===file&&value.DropInPaths===''&&
   value.UnitFileState===(name.endsWith('.timer')?'enabled':'static'),'storage_unit_binding');
  if(name.endsWith('.timer'))need(properties(name,['Id','Unit']).Unit===name.replace(/\.timer$/u,'.service'),'storage_timer_binding');
  else assertMaintenanceStorageDefinition(command('/usr/bin/systemctl',['show','--all','--no-pager','--property='+WINDOW_STORAGE_SERVICE_PROPERTIES.join(','),name]),{name,revision:receipt.revision});
  units[name]=hash(actual);
 }
 return {revision:receipt.revision,inventorySha256:source.inventorySha256,installationSha256:hash(bytes),reviewSha256:hash(JSON.stringify(receipt.review)),units};
}
function attempts(){
 if(!exists(ROOT))return [];ownedReleasePath(ROOT,{directory:true,privateMode:true});const result=[];
 for(const target of fs.readdirSync(ROOT)){
  if(target==='controller.lock')continue;need(/^[a-f0-9]{40}$/u.test(target),'journal_layout');const parent=ROOT+'/'+target;ownedReleasePath(parent,{directory:true,privateMode:true});
  for(const name of fs.readdirSync(parent)){
   need(/^attempt-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u.test(name),'journal_layout');const directory=parent+'/'+name;
   ownedReleasePath(directory,{directory:true,privateMode:true});need(exists(directory+'/intent.json'),'partial_journal_requires_review');
   const intent=read(directory+'/intent.json');need(intent.kind==='application-maintenance-window-intent'&&intent.schemaVersion===1&&
    intent.target===target&&intent.attemptId===name.slice(8)&&intent.unit===maintenanceWindowPlan(target,intent.baseline).unit,'journal_identity');
   const restored=exists(directory+'/restored.json')?durableRestored(directory,intent):null;
   if(restored)need(restored.kind==='application-maintenance-window-restored'&&restored.intentSha256===hash(readBytes(directory+'/intent.json')),'restore_record');
   result.push({directory,intent,restored});
  }
 }need(result.length<4096,'journal_limit');result.sort((a,b)=>a.intent.sequence-b.intent.sequence);
 need(result.every((row,index)=>row.intent.sequence===index+1),'journal_sequence');return result;
}
function select(plan){const all=attempts(),open=all.filter(row=>!row.restored);need(open.length<=1,'multiple_unrestored_windows');
 const selected=open[0]??all.filter(row=>row.intent.target===plan.target).at(-1);
 need(selected&&selected.intent.target===plan.target&&selected.intent.baseline===plan.baseline,'window_missing');return selected;}
function validateIntent(plan,record){
 const intent=record.intent;need(intent.kind==='application-maintenance-window-intent'&&intent.schemaVersion===1&&intent.target===plan.target&&
  intent.baseline===plan.baseline&&intent.unit===plan.unit&&intent.source===plan.source&&/^[a-f0-9]{64}$/u.test(intent.sourceInventorySha256??''),'intent');
 need(localSource(plan).inventorySha256===intent.sourceInventorySha256,'window_source_changed');equal(storageBinding(),intent.storage,'storage_changed');
 need(intent.review?.productionEligible===true&&intent.review.revision===plan.target,'window_review');assertReviewFresh(intent.review,plan.target,Date.parse(intent.at));
 equal(intent.timers.map(row=>row.name),[...WINDOW_TIMERS],'intent_timers');
 for(const timer of intent.timers)need(typeof timer.wasActive==='boolean'&&timer.enabled==='enabled','intent_timer');
 need(/^[a-f0-9]{64}$/u.test(intent.manifestSha256??'')&&applicationReleaseHash(JSON.parse(readBytes(plan.source+'/'+APPLICATION_RELEASE_MANIFEST,{privateMode:false})))===intent.manifestSha256,'manifest_changed');
}
function locked(file,work){
 ownedReleasePath(path.dirname(file),{directory:true,privateMode:true});const fd=fs.openSync(file,fs.constants.O_RDWR|fs.constants.O_CREAT|fs.constants.O_NOFOLLOW,0o600);
 try{ownedReleasePath(file,{privateMode:true});const before=fs.fstatSync(fd);need(before.nlink===1&&before.ino===fs.lstatSync(file).ino,'lock_identity');
  const result=spawnSync('/usr/bin/flock',['--nonblock','3'],{env:ENV,stdio:['ignore','pipe','pipe',fd],timeout:10000});need(result.status===0&&!result.error&&!result.signal,'window_busy');
  const value=work();if(value?.then)return value.finally(()=>fs.closeSync(fd));fs.closeSync(fd);return value;
 }catch(error){fs.closeSync(fd);throw error;}
}
async function waitFor(check,milliseconds,code){const end=performance.now()+milliseconds;let first=null;
 while(performance.now()<end){const value=check();if(value!==null){const current=JSON.stringify(value);if(current===first)return value;first=current;}else first=null;await delay(1000);}throw Error('application_window_'+code);}
const publisherName=target=>'faolla-application-publish-'+target+'.service';
async function waitPublisher(plan){const name=publisherName(plan.target);return waitFor(()=>{
 const state=unit(name),pending=jobs().some(row=>row.unit===name),after=unit(name);
 return state.settled&&!pending&&isDeepStrictEqual(state,after)?state:null;
},WINDOW_PUBLISHER_WAIT_SECONDS*1000,'publisher_not_settled');}
function verifyTimerStates(record,restored){for(const timer of record.intent.timers){const state=unit(timer.name);need(state.LoadState==='loaded'&&
  (restored&&timer.wasActive?state.ActiveState==='active'&&['waiting','running'].includes(state.SubState):state.settled&&state.ActiveState==='inactive'),'timer_state');}}
const pauseRecord=name=>'pause-timer-'+WINDOW_TIMERS.indexOf(name)+'.json';
function pauseAttempted(record,name){
 need(WINDOW_TIMERS.includes(name),'intent_timer');const file=record.directory+'/'+pauseRecord(name);if(!exists(file))return false;
 const value=read(file);need(value.kind==='application-maintenance-timer-pause-intent'&&value.timer===name&&
  value.intentSha256===hash(readBytes(record.directory+'/intent.json')),'timer_pause_record');return true;
}
function verifyOriginalTimer(timer){const state=unit(timer.name);need(state.LoadState==='loaded'&&
 (timer.wasActive?state.ActiveState==='active'&&['waiting','running'].includes(state.SubState):state.settled&&state.ActiveState==='inactive'),'original_timer_changed');}
function sameCommand(text,args){const prefix='{ path=/usr/bin/node ; argv[]='+args.join(' ')+' ; ignore_errors=no ; ';
 return typeof text==='string'&&text.startsWith(prefix)&&text.endsWith(' }')&&!/[{}\r\n]/u.test(text.slice(2,-2));}
function ownUnit(plan,action){
 const state=unit(plan.unit);if(state.LoadState==='not-found'){need(action==='restore','window_unit');return;}
 const value=properties(plan.unit,['Id','Type','ExecStart','ExecStopPost','WorkingDirectory','Restart','KillMode']);
 need(value.Type==='simple'&&value.WorkingDirectory===plan.source&&value.Restart==='no'&&value.KillMode==='control-group'&&
  sameCommand(value.ExecStart,plan.command)&&sameCommand(value.ExecStopPost,['/usr/bin/node',plan.entry,'restore',plan.target,plan.baseline]),'window_unit');
 if(action==='run')need(state.ActiveState==='active'&&state.SubState==='running'&&state.mainPid===process.pid&&state.controlPid===0,'window_owner');
 else need(state.settled||state.mainPid===process.pid||state.mainPid===0&&state.controlPid===process.pid,'window_still_running');
}
async function restore(plan,record){
 return locked(record.directory+'/restore.lock',async()=>{
  ownUnit(plan,'restore');
  if(record.restored){validateIntent(plan,record);verifyTimerStates(record,true);return record.restored;}
  await restoreMaintenanceWindow({validate:()=>validateIntent(plan,record),waitPublisher:()=>waitPublisher(plan),
   wasActive:name=>record.intent.timers.find(row=>row.name===name).wasActive&&pauseAttempted(record,name),
   beforeTimerStart:()=>equal(storageBinding(),record.intent.storage,'storage_changed'),
   startTimer:name=>command('/usr/bin/systemctl',['start',name]),
   verify:()=>{equal(storageBinding(),record.intent.storage,'storage_changed');verifyTimerStates(record,true);},
   complete:()=>seal(record.directory,'restored.json',{kind:'application-maintenance-window-restored',target:plan.target,baseline:plan.baseline,
    intentSha256:hash(readBytes(record.directory+'/intent.json')),timersRestored:true,publicationAuthority:false,publicationCompleted:false,
    nativeRecoveryPerformed:false,at:new Date().toISOString()})});
  return read(record.directory+'/restored.json');
 });
}
async function originalCommand(plan,record,name,file,args){
 const log=record.directory+'/'+name+'.log',fd=fs.openSync(log,fs.constants.O_WRONLY|fs.constants.O_CREAT|fs.constants.O_EXCL|fs.constants.O_NOFOLLOW,0o600);
 try{const result=await new Promise((resolve,reject)=>{
   const actor=spawn('/usr/bin/node',[plan.source+'/scripts/'+file,...args],{cwd:plan.source,env:ENV,stdio:['ignore',fd,fd]});
   actor.once('error',reject);actor.once('close',(code,signal)=>resolve({code,signal}));
  });seal(record.directory,name+'-exit.json',{...result});
  need(result.code===0&&result.signal===null,'original_command_refused');
 }finally{fs.fsyncSync(fd);fs.closeSync(fd);syncDirectory(record.directory);}
}
async function start(plan){
 const review=await collectRemoteReleaseReview(plan.target);assertReviewFresh(review,plan.target);const source=localSource(plan);
 const manifest=JSON.parse(readBytes(plan.source+'/'+APPLICATION_RELEASE_MANIFEST,{privateMode:false}));need(manifest.baseline===plan.baseline,'baseline');
 const storage=storageBinding();directory(ROOT);
 return locked(ROOT+'/controller.lock',()=>{
  equal(storageBinding(),storage,'storage_changed');
  const previous=attempts();need(previous.every(row=>row.restored),'unrestored_window_use_restore');
  for(const name of new Set(previous.map(row=>row.intent.unit)))need(unit(name).settled,'previous_window_still_running');
  need(unit(plan.unit).LoadState==='not-found'&&unit(publisherName(plan.target)).settled&&
   !jobs().some(row=>row.unit===plan.unit||row.unit===publisherName(plan.target)),'existing_service');
  const timers=WINDOW_TIMERS.map(name=>{const state=unit(name);need(state.LoadState==='loaded'&&
   (state.ActiveState==='active'&&['waiting','running'].includes(state.SubState)||state.settled&&state.ActiveState==='inactive'),'timer_not_settled');return {name,wasActive:state.ActiveState==='active',enabled:'enabled'};});
  assertReviewFresh(review,plan.target);
  const parent=ROOT+'/'+plan.target;directory(parent);const attemptId=randomUUID(),location=parent+'/attempt-'+attemptId;directory(location);
  seal(location,'intent.json',{kind:'application-maintenance-window-intent',schemaVersion:1,target:plan.target,baseline:plan.baseline,
   attemptId,sequence:previous.length+1,unit:plan.unit,source:plan.source,sourceInventorySha256:source.inventorySha256,manifestSha256:applicationReleaseHash(manifest),
   storage,timers,review,at:new Date().toISOString()});
  const args=['--no-block','--collect','--unit='+plan.unit,...plan.properties.flatMap(value=>['--property='+value]),
   ...Object.entries(ENV).map(([key,value])=>'--setenv='+key+'='+value),'--',...plan.command];
  command('/usr/bin/systemd-run',args);
  return {kind:'application-maintenance-window-started',target:plan.target,baseline:plan.baseline,unit:plan.unit,attemptId,
   sshDisconnectSafe:true,publicationCompleted:false,monitorWithoutNewSshDuringNative:true};
 });
}
// Storage migration shares this exact admission fence; it never pauses or
// recovers any window. A pending generation then blocks subsequent new starts.
export function withStorageUpgradeWindowAdmission(work){
 need(process.platform==='linux'&&process.getuid?.()===0&&typeof work==='function'&&exists(ROOT+'/controller.lock'),'storage_upgrade_admission');
 ownedReleasePath(ROOT,{directory:true,privateMode:true});
 return locked(ROOT+'/controller.lock',()=>{assertStorageUpgradeWindowQuiescence(attempts(),unit,jobs);return work();});
}
async function run(plan){
 const record=select(plan);need(!record.restored,'already_restored');
 return executeMaintenanceWindow({
  validate:async()=>{validateIntent(plan,record);await waitFor(()=>{const state=unit(plan.unit);return state.ActiveState==='active'&&state.SubState==='running'?state:null;},30000,'window_start_pending');ownUnit(plan,'run');},
  pause:async()=>{await pauseMaintenanceTimers({
   validateOriginal:()=>{validateIntent(plan,record);for(const timer of record.intent.timers)verifyOriginalTimer(timer);},
   wasActive:name=>record.intent.timers.find(row=>row.name===name).wasActive,
   beforeTimerStop:name=>{equal(storageBinding(),record.intent.storage,'storage_changed');verifyOriginalTimer(record.intent.timers.find(row=>row.name===name));},
   recordPause:name=>seal(record.directory,pauseRecord(name),{kind:'application-maintenance-timer-pause-intent',timer:name,
    intentSha256:hash(readBytes(record.directory+'/intent.json')),at:new Date().toISOString()}),
   stopTimer:name=>command('/usr/bin/systemctl',['stop',name]),verify:()=>verifyTimerStates(record,false)});
   seal(record.directory,'paused.json',{kind:'application-maintenance-window-paused',timers:WINDOW_TIMERS,at:new Date().toISOString()});},
  drain:()=>waitFor(()=>{verifyTimerStates(record,false);const states=WINDOW_SERVICES.map(unit);
   return states.every(state=>state.LoadState==='loaded'&&state.settled)&&jobs().length===0?states:null;
  },STORAGE_TIMEOUT.drain*1000,'storage_not_drained'),
  nativeAction:()=>maintenanceNativeAction({terminal:exists(TEMPLATE270_NATIVE.terminal),prepared:exists(TEMPLATE270_NATIVE.terminal+'.preparing')}),
  native:action=>originalCommand(plan,record,'native-'+action,'application-release-template270-native.mjs',[action]),
  preflight:()=>originalCommand(plan,record,'history-preflight','application-release-history-preflight.mjs',[plan.target,plan.baseline]),
  publishOnce:()=>originalCommand(plan,record,'publisher-start','application-release-publish.mjs',['start',plan.target,plan.baseline]),
  waitPublisher:()=>waitPublisher(plan),
  completion:()=>{const publication=applicationPublicationProof(readOnlineRetentionHistory(),plan.target);
   need(publication.introduced.rollback.target===plan.baseline&&publication.manifestSha256===record.intent.manifestSha256,'completion_history');
   const proof=assertMaintenanceCompletion({completed:read('/var/lib/faolla-application-publications/'+plan.target+'/completed.json'),
   state:read(RELEASE+'/'+plan.target+'/state.json'),active:read(RELEASE+'/active.json'),target:plan.target,baseline:plan.baseline,
   manifestSha256:record.intent.manifestSha256,completionCertificates:publication.completionCertificates});
   seal(record.directory,'completion-observed.json',{...proof,at:new Date().toISOString()});return proof;},
  restore:()=>restore(plan,record),
 });
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
 const [action,target,baseline,...extra]=process.argv.slice(2);
 await withApplicationCliLifetime(async()=>{need(!extra.length&&['start','run','restore'].includes(action),'invocation');const plan=invocation(action,target,baseline);
  return action==='start'?start(plan):action==='run'?run(plan):restore(plan,select(plan));
 }).then(value=>console.log(JSON.stringify(value)),error=>{console.error(JSON.stringify({kind:'application-maintenance-window-refused',
  code:/^application_window_[a-z_]{1,100}$/u.test(error?.message??'')?error.message:'application_window_unconfirmed',publicationCompleted:false,timerRestorationMustBeVerified:true}));process.exitCode=1;});
}
