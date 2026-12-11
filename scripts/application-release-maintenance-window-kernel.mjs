// Disposable GitHub-hosted systemd acceptance. Only synthetic, uniquely named
// units are controlled; this file never calls a production release entry.
import * as fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash,randomBytes} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {WINDOW_TIMERS,WINDOW_UNIT_PROPERTIES,WINDOW_TIMER_PROPERTIES,maintenanceWindowPlan,maintenanceUnitState,maintenanceSystemdJobs,
 executeMaintenanceWindow,pauseMaintenanceTimers,restoreMaintenanceWindow} from './application-release-maintenance-window-policy.mjs';

const PREFIX='application_window_ci_',hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const ENV={PATH:'/usr/bin:/bin',LANG:'C',LC_ALL:'C',GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',FAOLLA_MAINTENANCE_WINDOW_CI:'1'};
const MODULES=['application-release-maintenance-window-kernel.mjs','application-release-maintenance-window-policy.mjs','application-release-timeouts.mjs'];
const SCENARIOS=['normal','killed','partial','timeout'],ROLES=['daily','post','barrier','publisher','publisher-recovery','run','restore'];
const MARKERS=['storage-start','storage-release','storage-done','paused','native','preflight','publisher-start','publisher-release',
 'barrier-start','barrier-release','barrier-done','publisher-queued','publisher-main-done','publisher-recovery-start','publisher-recovery-release',
 'publisher-recovery-done','publisher-term','timeout-refused','restore-wait','restored','completion','partial-paused','partial-refused','pause-daily','pause-post','failed'];
const REASONS=['guard','command','unit_shape','timeout','child_failed','fixture_identity','marker','idle','timer_state','storage_state',
 'publisher_state','publisher_timeout','outer_state','job_table','drift_missing','restore_early','source_changed','cleanup_identity','scenario','partial_pause'];
const need=(value,code)=>{if(!value)throw Error(PREFIX+code);};
function safeFailure(error){return REASONS.some(code=>error?.message===PREFIX+code)?error.message:PREFIX+'unconfirmed';}
function guard(){
 need(process.platform==='linux'&&process.getuid?.()===0&&process.execPath==='/usr/bin/node'&&process.version==='v20.20.1'&&
  !process.execArgv.length&&!process.env.NODE_OPTIONS&&!process.env.NODE_PATH&&process.env.GITHUB_ACTIONS==='true'&&
  process.env.RUNNER_ENVIRONMENT==='github-hosted'&&process.env.FAOLLA_MAINTENANCE_WINDOW_CI==='1','guard');
 for(const name of ['/root/.pm2/pm2.pid','/var/lib/faolla-online-release/active.json','/www/wwwroot/merchant-space.current'])need(!fs.existsSync(name),'guard');
 need(fs.readFileSync('/proc/1/comm','utf8').trim()==='systemd','guard');
}
function commandResult(program,args,timeout=10000){
 const result=spawnSync(program,args,{env:ENV,encoding:'utf8',timeout,killSignal:'SIGKILL',maxBuffer:1024*1024});
 need(!result.error&&!result.signal,'command');return result;
}
function command(program,args,timeout=10000){const result=commandResult(program,args,timeout);need(result.status===0,'command');return result.stdout;}
const systemctl=args=>command('/usr/bin/systemctl',args);
const jobs=()=>systemctl(['list-jobs','--no-legend','--no-pager','--full']);
function properties(name,keys){
 const text=systemctl(['show','--all','--no-pager','--property='+keys.join(','),name]),result=Object.create(null);
 for(const line of text.split('\n').filter(Boolean)){
  const at=line.indexOf('=');need(at>0&&!Object.hasOwn(result,line.slice(0,at)),'unit_shape');result[line.slice(0,at)]=line.slice(at+1);
 }
 need(Object.keys(result).length===keys.length&&keys.every(key=>Object.hasOwn(result,key))&&result.Id===name,'unit_shape');return result;
}
function state(name){const keys=name.endsWith('.timer')?WINDOW_TIMER_PROPERTIES:WINDOW_UNIT_PROPERTIES;
 const result=commandResult('/usr/bin/systemctl',['show','--all','--no-pager','--property='+keys.join(','),name]);
 need(result.status===0||result.status===1,'command');const value=maintenanceUnitState(result.stdout,name);
 need(result.status===0||value.LoadState==='not-found'&&value.settled,'command');return value;}
async function waitFor(check,milliseconds=30000){
 const deadline=performance.now()+milliseconds;
 while(performance.now()<deadline){const value=await check();need(performance.now()<deadline,'timeout');if(value)return value;await delay(100);}
 throw Error(PREFIX+'timeout');
}
function ownedDirectory(directory){const value=fs.lstatSync(directory);need(value.isDirectory()&&!value.isSymbolicLink()&&value.uid===0&&(value.mode&0o022)===0,'fixture_identity');return value;}
function fixture(root,scenario){
 need(/^\/tmp\/faolla-maintenance-window-private-[A-Za-z0-9]+$/u.test(root)&&SCENARIOS.includes(scenario),'fixture_identity');
 const parent=ownedDirectory(root),directory=root+'/'+scenario;ownedDirectory(directory);
 const record=JSON.parse(fs.readFileSync(root+'/fixture.state','utf8'));
 need(record.root===root&&record.dev===parent.dev&&record.ino===parent.ino&&/^[a-f0-9]{24}$/u.test(record.nonce),'fixture_identity');
 const prefix='faolla-window-ci-'+record.nonce+'-'+scenario,script=root+'/'+MODULES[0];
 const units={daily:prefix+'-daily.service',post:prefix+'-post.service',barrier:prefix+'-barrier.service',publisher:prefix+'-publisher.service',outer:prefix+'-outer.service'};
 const timers=[prefix+'-daily.timer',prefix+'-post.timer'];
 return {root,directory,scenario,record,script,units,timers};
}
function marker(f,name,value={}){
 need(MARKERS.includes(name),'marker');const file=f.directory+'/'+name+'.state';
 const fd=fs.openSync(file,fs.constants.O_WRONLY|fs.constants.O_CREAT|fs.constants.O_EXCL|fs.constants.O_NOFOLLOW,0o600);
 try{fs.writeFileSync(fd,JSON.stringify(value)+'\n');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
 const directory=fs.openSync(f.directory,fs.constants.O_RDONLY|fs.constants.O_DIRECTORY|fs.constants.O_NOFOLLOW);
 try{fs.fsyncSync(directory);}finally{fs.closeSync(directory);}
}
const has=(f,name)=>fs.existsSync(f.directory+'/'+name+'.state');
function signalMarker(f,name){if(!has(f,name))marker(f,name);}
function readMarker(f,name){need(MARKERS.includes(name),'marker');return JSON.parse(fs.readFileSync(f.directory+'/'+name+'.state','utf8'));}
async function awaitMarker(f,name){return waitFor(()=>{need(!has(f,'failed'),'child_failed');return has(f,name);});}
function processWitness(pid){
 need(Number.isSafeInteger(pid)&&pid>1,'fixture_identity');const text=fs.readFileSync('/proc/'+pid+'/stat','utf8'),end=text.lastIndexOf(')');
 need(end>0,'fixture_identity');const fields=text.slice(end+2).trim().split(/\s+/u);need(/^[0-9]+$/u.test(fields[19]??'')&&/^[0-9]+$/u.test(fields[1]??''),'fixture_identity');
 return {birth:fields[19],parentPid:Number(fields[1])};
}
const birth=pid=>processWitness(pid).birth;
function timerStates(f,active){for(const name of f.timers){const value=state(name);
 need(value.LoadState==='loaded'&&(active?value.ActiveState==='active'&&['waiting','running'].includes(value.SubState):value.settled&&value.ActiveState==='inactive'),'timer_state');}}
async function publisherSettled(f){return waitFor(()=>!maintenanceSystemdJobs(jobs()).some(job=>job.unit===f.units.publisher)&&state(f.units.publisher).settled,45000);}
const pauseName=name=>WINDOW_TIMERS.indexOf(name)===0?'pause-daily':'pause-post';
async function restore(f){
 if(has(f,'restored')){fixtureBinding(f);timerStates(f,true);return;}
 signalMarker(f,'restore-wait');
 await restoreMaintenanceWindow({validate:()=>{fixture(f.root,f.scenario);fixtureBinding(f);},waitPublisher:()=>publisherSettled(f),
  wasActive:name=>WINDOW_TIMERS.includes(name)&&has(f,pauseName(name)),beforeTimerStart:()=>{
   fixtureBinding(f);
   if(f.scenario==='timeout'){
    const publisher=state(f.units.publisher);
    need(publisher.mainPid===0&&publisher.controlPid===0&&publisher.settled&&jobs().trim()==='','restore_early');
   }
  },
  startTimer:name=>systemctl(['start',f.timers[WINDOW_TIMERS.indexOf(name)]]),
  verify:()=>timerStates(f,true),complete:()=>marker(f,'restored',{publisherSettled:state(f.units.publisher).settled})});
}
async function run(f){
 return executeMaintenanceWindow({
  validate:async()=>{await waitFor(()=>{const value=state(f.units.outer);return value.ActiveState==='active'&&value.SubState==='running'&&value.mainPid===process.pid&&value.controlPid===0;});},
  pause:()=>pauseMaintenanceTimers({validateOriginal:()=>timerStates(f,true),wasActive:()=>true,
   beforeTimerStop:name=>{fixtureBinding(f);need(state(f.timers[WINDOW_TIMERS.indexOf(name)]).ActiveState==='active','timer_state');},
   recordPause:name=>marker(f,pauseName(name)),stopTimer:name=>{
    need(has(f,pauseName(name)),'scenario');const index=WINDOW_TIMERS.indexOf(name);systemctl(['stop',f.timers[index]]);
    if(f.scenario==='partial'&&index===0){need(state(f.timers[index]).settled&&state(f.timers[1]).ActiveState==='active','timer_state');
     marker(f,'partial-paused',{firstStopped:true,secondStillActive:true});throw Error(PREFIX+'partial_pause');}
   },verify:()=>{timerStates(f,false);marker(f,'paused');}}),
  drain:()=>waitFor(()=>[f.units.daily,f.units.post].every(name=>state(name).settled)&&jobs().trim()===''),
  nativeAction:()=> 'close',
  native:action=>{need(action==='close'&&jobs().trim()==='','job_table');timerStates(f,false);marker(f,'native',{completeJobTableEmpty:true});},
  preflight:()=>{need(has(f,'native'),'scenario');marker(f,'preflight');},
  publishOnce:async()=>{
   if(f.scenario==='killed'){systemctl(['start','--no-block',f.units.barrier]);await awaitMarker(f,'barrier-start');}
   systemctl(['start','--no-block',f.units.publisher]);if(f.scenario==='killed')marker(f,'publisher-queued');
  },waitPublisher:()=>publisherSettled(f),
  completion:()=>{
   need(has(f,'publisher-recovery-done'),'publisher_state');
   // A real service timeout is still a refusal. The window must restore its
   // scheduler only after the independent stop-post process and job finish.
   if(f.scenario==='timeout')throw Error(PREFIX+'publisher_timeout');
   marker(f,'completion');return {completed:true};
  },
  restore:()=>restore(f),
 });
}
async function child(role,root,scenario){
 guard();need(ROLES.includes(role),'guard');const f=fixture(root,scenario);
 need(fileURLToPath(import.meta.url)===f.script&&process.cwd()===f.directory,'fixture_identity');
 try{
  if(role==='daily')return;
  if(role==='post'){
   // A restored timer may trigger again; only the first invocation is held.
   if(has(f,'storage-done'))return;
   marker(f,'storage-start',{pid:process.pid,birth:birth(process.pid)});await awaitMarker(f,'storage-release');marker(f,'storage-done');return;
  }
  if(role==='barrier'){
   marker(f,'barrier-start');await awaitMarker(f,'barrier-release');marker(f,'barrier-done');return;
  }
  if(role==='publisher'){
   if(f.scenario==='timeout')process.on('SIGTERM',()=>signalMarker(f,'publisher-term'));
   marker(f,'publisher-start',{pid:process.pid,birth:birth(process.pid)});await awaitMarker(f,'publisher-release');marker(f,'publisher-main-done');return;
  }
  if(role==='publisher-recovery'){
   marker(f,'publisher-recovery-start',{pid:process.pid,birth:birth(process.pid)});
   if(f.scenario==='timeout')await delay(2000);else await awaitMarker(f,'publisher-recovery-release');
   marker(f,'publisher-recovery-done');return;
  }
  return role==='run'?await run(f):await restore(f);
 }catch(error){
  if(role==='run'&&f.scenario==='partial'&&error?.message===PREFIX+'partial_pause'&&has(f,'restored'))marker(f,'partial-refused');
  else if(role==='run'&&f.scenario==='timeout'&&error?.message===PREFIX+'publisher_timeout'&&has(f,'restored'))marker(f,'timeout-refused');
  else if(!has(f,'failed'))marker(f,'failed',{reason:safeFailure(error)});throw error;
 }
}
function unitText(f,role,type,extra=[],unitExtra=[]){
 const command='/usr/bin/node '+f.script+' child '+role+' '+f.root+' '+f.scenario;
 const timeout=f.scenario==='timeout'&&role==='publisher';
 return '[Unit]\nDescription=Faolla isolated maintenance window fixture\n'+unitExtra.join('\n')+'\n[Service]\nType='+type+'\nRestart=no\nKillMode=control-group\n'+
  'TimeoutStartSec='+(timeout?5:90)+'\nTimeoutStopSec='+(timeout?5:60)+'\nWorkingDirectory='+f.directory+'\n'+
  Object.entries(ENV).map(([key,value])=>'Environment='+key+'='+value).join('\n')+'\nExecStart='+command+'\n'+extra.join('\n')+'\n';
}
function definitions(f){
 const restore='/usr/bin/node '+f.script+' child restore '+f.root+' '+f.scenario;
 const recover='/usr/bin/node '+f.script+' child publisher-recovery '+f.root+' '+f.scenario;
 const result={
  [f.units.daily]:unitText(f,'daily','oneshot'),[f.units.post]:unitText(f,'post','oneshot'),[f.units.barrier]:unitText(f,'barrier','oneshot'),
  [f.units.publisher]:unitText(f,'publisher','oneshot',['ExecStopPost='+recover],['After='+f.units.barrier]),
  [f.units.outer]:unitText(f,'run','simple',['RuntimeMaxSec=120','ExecStopPost='+restore]),
 };
 for(const [index,name]of f.timers.entries())result[name]='[Unit]\nDescription=Faolla isolated maintenance timer\n[Timer]\nUnit='+
  [f.units.daily,f.units.post][index]+'\nOnActiveSec='+(index===0?'1h':'1s')+'\nOnUnitInactiveSec=1h\nAccuracySec=1ms\n';
 return result;
}
function readIdentity(file){const st=fs.lstatSync(file);need(st.isFile()&&!st.isSymbolicLink()&&st.uid===0&&st.nlink===1&&(st.mode&0o022)===0,'cleanup_identity');
 return {dev:st.dev,ino:st.ino,sha256:hash(fs.readFileSync(file))};}
function sameFile(file,expected){const actual=readIdentity(file);need(actual.dev===expected.dev&&actual.ino===expected.ino&&actual.sha256===expected.sha256,'cleanup_identity');}
function ownedUnit(f,name,files){
 const file='/run/systemd/system/'+name;need(files.has(file),'cleanup_identity');sameFile(file,files.get(file));
 const value=properties(name,['Id','LoadState','FragmentPath']);need(value.LoadState==='loaded'&&value.FragmentPath===file,'cleanup_identity');
 if(name.endsWith('.service'))need(properties(name,['Id','WorkingDirectory']).WorkingDirectory===f.directory,'cleanup_identity');
}
function fixtureBinding(f){
 const records=JSON.parse(fs.readFileSync(f.directory+'/unit-identities.state','utf8')),expected=definitions(f),files=new Map();
 need(Object.keys(records).length===Object.keys(expected).length&&Object.keys(expected).every(name=>Object.hasOwn(records,name)),'fixture_identity');
 for(const [name,bytes]of Object.entries(expected)){
  need(records[name].sha256===hash(bytes),'fixture_identity');files.set('/run/systemd/system/'+name,records[name]);
 }
 for(const name of Object.keys(expected)){
  ownedUnit(f,name,files);
  if(name.endsWith('.timer'))need(properties(name,['Id','Unit']).Unit===name.replace(/\.timer$/u,'.service'),'fixture_identity');
  else{
   const role=Object.entries(f.units).find(([,unit])=>unit===name)?.[0],value=properties(name,['Id','Type','ExecStart']);
   const command='/usr/bin/node '+f.script+' child '+(role==='outer'?'run':role)+' '+f.root+' '+f.scenario;
   need(value.Type===(role==='outer'?'simple':'oneshot')&&value.ExecStart.startsWith('{ path=/usr/bin/node ; argv[]='+command+' ; ignore_errors=no ; ')&&
    value.ExecStart.endsWith(' }')&&!/[{}\r\n]/u.test(value.ExecStart.slice(2,-2)),'fixture_identity');
  }
 }
}
function stopOwned(f,name,files){ownedUnit(f,name,files);systemctl(['stop',name]);}
function declaration(name){return systemctl(['show',name,'--property=Id,ExecStart,ActiveState,SubState']);}
async function scenario(root,name,files,report){
 const f=fixture(root,name),definitionsByName=definitions(f);
 // An unknown abandoned fence is not scheduler state. Neither path may erase
 // it or turn its presence into a successful publication claim.
 const fence=f.directory+'/unrelated-fence.state';fs.writeFileSync(fence,'retained synthetic fence\n',{flag:'wx',mode:0o600});const fenceIdentity=readIdentity(fence);
 for(const [unit,bytes]of Object.entries(definitionsByName)){
  const missing=state(unit);need(missing.LoadState==='not-found'&&missing.settled,'fixture_identity');
  const file='/run/systemd/system/'+unit;fs.writeFileSync(file,bytes,{flag:'wx',mode:0o644});files.set(file,readIdentity(file));
 }
 fs.writeFileSync(f.directory+'/unit-identities.state',JSON.stringify(Object.fromEntries(Object.keys(definitionsByName).map(unit=>[unit,files.get('/run/systemd/system/'+unit)]))),{flag:'wx',mode:0o600});
 report.actualMissingUnitShapeAccepted=true;
 systemctl(['daemon-reload']);
 const before=declaration(f.units.post);systemctl(['start',...f.timers]);await awaitMarker(f,'storage-start');
 const during=declaration(f.units.post),storage=readMarker(f,'storage-start'),storageState=state(f.units.post);
 need(before!==during&&storageState.ActiveState==='activating'&&storageState.mainPid===storage.pid,'drift_missing');
 report.timerDeclarationDriftObserved=true;report.declarationBeforeSha256=hash(before);report.declarationDuringSha256=hash(during);
 systemctl(['start',f.units.outer]);
 if(name==='partial'){
  await awaitMarker(f,'partial-refused');await waitFor(()=>state(f.units.outer).settled);timerStates(f,true);
  const stopped=readMarker(f,'partial-paused');need(stopped.firstStopped&&stopped.secondStillActive,'timer_state');
  need(state(f.units.post).mainPid===storage.pid&&birth(storage.pid)===storage.birth&&!has(f,'storage-done'),'storage_state');
  need(!has(f,'native')&&!has(f,'preflight')&&!has(f,'publisher-start')&&!has(f,'completion'),'scenario');
  signalMarker(f,'storage-release');await awaitMarker(f,'storage-done');await waitFor(()=>state(f.units.post).settled);sameFile(fence,fenceIdentity);
  report.partialPauseRestored=true;report.runningStoragePreserved=true;report.originalTimersRestored=true;
  report.unrelatedFencePreserved=true;report.completed=false;report.expectedRefusal=true;
  for(const unit of [f.units.outer,f.units.publisher,...f.timers,f.units.daily,f.units.post,f.units.barrier])stopOwned(f,unit,files);return;
 }
 await awaitMarker(f,'paused');timerStates(f,false);
 const detached=state(f.units.outer);need(detached.ActiveState==='active'&&detached.mainPid>1&&processWitness(detached.mainPid).parentPid===1,'outer_state');
 report.startClientExitedWhilePid1ServiceLives=true;
 need(state(f.units.post).mainPid===storage.pid&&birth(storage.pid)===storage.birth&&!has(f,'storage-done'),'storage_state');
 report.runningStoragePreserved=true;signalMarker(f,'storage-release');await awaitMarker(f,name==='killed'?'publisher-queued':'publisher-start');
 need(has(f,'storage-done')&&has(f,'native')&&has(f,'preflight'),'scenario');
 report.storageDrainedNaturally=true;report.nativeSawCompleteEmptyJobTable=readMarker(f,'native').completeJobTableEmpty===true;
 const queue=maintenanceSystemdJobs(jobs());
 if(name==='normal'||name==='timeout'){
  need(queue.length===1&&queue[0].unit===f.units.publisher&&queue[0].type==='start'&&queue[0].state==='running','job_table');
  report.onlyIndependentPublisherStartJob=true;
 }
 if(name==='killed'){
  need(queue.length===2&&queue.some(job=>job.unit===f.units.barrier&&job.type==='start'&&job.state==='running')&&
   queue.some(job=>job.unit===f.units.publisher&&job.type==='start'&&job.state==='waiting'),'job_table');
  need(state(f.units.publisher).settled&&!has(f,'publisher-start'),'publisher_state');
  ownedUnit(f,f.units.outer,files);const outer=state(f.units.outer);need(outer.ActiveState==='active'&&outer.SubState==='running'&&outer.mainPid>1,'outer_state');
  const witness=birth(outer.mainPid);need(state(f.units.outer).mainPid===outer.mainPid&&birth(outer.mainPid)===witness,'outer_state');
  systemctl(['kill','--kill-who=main','--signal=SIGKILL',f.units.outer]);await awaitMarker(f,'restore-wait');
  await delay(250);timerStates(f,false);need(!has(f,'restored')&&!has(f,'publisher-start'),'restore_early');
  report.queuedPublisherBlockedRestore=true;signalMarker(f,'barrier-release');await awaitMarker(f,'publisher-start');
  const publisher=readMarker(f,'publisher-start');need(state(f.units.publisher).mainPid===publisher.pid&&birth(publisher.pid)===publisher.birth,'publisher_state');
  await delay(250);timerStates(f,false);need(!has(f,'restored'),'restore_early');report.independentPublisherSurvivedOuterKill=true;
 }
 if(name==='timeout'){
  // No signal or release marker drives this branch: systemd's actual start
  // deadline, TERM wait and SIGKILL own the publisher's termination sequence.
  await awaitMarker(f,'publisher-term');const publisher=readMarker(f,'publisher-start'),terminating=state(f.units.publisher);
  need(terminating.mainPid===publisher.pid&&birth(publisher.pid)===publisher.birth&&!has(f,'publisher-main-done'),'publisher_state');
  timerStates(f,false);need(!has(f,'restored'),'restore_early');
  report.actualStartTimeoutSentTerm=true;report.mainTerminationWaitObserved=true;
 }else signalMarker(f,'publisher-release');
 await awaitMarker(f,'publisher-recovery-start');
 timerStates(f,false);need(!has(f,'restored')&&!state(f.units.publisher).settled,'restore_early');
 report.restoreWaitedForPublisherRecovery=true;
 if(name==='timeout'){
  const recovery=readMarker(f,'publisher-recovery-start'),stopping=state(f.units.publisher);
  const result=properties(f.units.publisher,['Id','Result','ExecMainCode','ExecMainStatus']);
  need(stopping.mainPid===0&&stopping.controlPid===recovery.pid&&stopping.SubState==='stop-post'&&birth(recovery.pid)===recovery.birth&&
   result.Result==='timeout'&&result.ExecMainCode==='2'&&result.ExecMainStatus==='9','publisher_state');
  await delay(250);need(state(f.units.publisher).controlPid===recovery.pid&&!has(f,'restored'),'restore_early');timerStates(f,false);
  report.systemdTimeoutAndKillConfirmed=true;report.delayedStopPostObserved=true;
 }else signalMarker(f,'publisher-recovery-release');
 await awaitMarker(f,'restored');if(name==='timeout')await awaitMarker(f,'timeout-refused');
 await waitFor(()=>state(f.units.outer).settled);timerStates(f,true);
 need(readMarker(f,'restored').publisherSettled===true&&has(f,'completion')===(name==='normal'),'scenario');
 report.originalTimersRestored=true;report.completed=name==='normal';report.interrupted=name==='killed';
 if(name==='timeout'){
  await waitFor(()=>{const final=state(f.units.publisher);return final.mainPid===0&&final.controlPid===0&&final.settled&&jobs().trim()==='';});
  need(!has(f,'publisher-main-done')&&!has(f,'publisher-release')&&!has(f,'publisher-recovery-release'),'scenario');
  report.restoredAfterBothProcessesAndCompleteJobTableQuiet=true;report.expectedRefusal=true;
 }
 sameFile(fence,fenceIdentity);report.unrelatedFencePreserved=true;
 for(const unit of [f.units.outer,f.units.publisher,...f.timers,f.units.daily,f.units.post,f.units.barrier])stopOwned(f,unit,files);
}
function safeReport(directory,report){const file=directory+'/reports/maintenance-window.json';
 fs.writeFileSync(file,JSON.stringify(report)+'\n',{flag:'wx',mode:0o644});fs.chmodSync(file,0o644);console.log(JSON.stringify(report));}
export async function acceptMaintenanceWindowKernel(){
 guard();
 const directory=fs.mkdtempSync('/tmp/faolla-release-toolchain-lab-maintenance-window-');fs.chmodSync(directory,0o755);
 fs.mkdirSync(directory+'/reports',{mode:0o755});fs.chmodSync(directory+'/reports',0o755);
 // The uploader recursively scans the public lab prefix before filtering JSON.
 // Keep raw 0700 state outside that tree; only sanitized reports belong inside.
 const root=fs.mkdtempSync('/tmp/faolla-maintenance-window-private-');fs.chmodSync(root,0o700);
 const identity=ownedDirectory(root),nonce=randomBytes(12).toString('hex');
 fs.writeFileSync(root+'/fixture.state',JSON.stringify({root,nonce,dev:identity.dev,ino:identity.ino}),{flag:'wx',mode:0o600});
 const source=path.dirname(fileURLToPath(import.meta.url));
 for(const name of MODULES){const bytes=fs.readFileSync(source+'/'+name);fs.writeFileSync(root+'/'+name,bytes,{flag:'wx',mode:0o600});need(hash(fs.readFileSync(root+'/'+name))===hash(bytes),'source_changed');}
 for(const name of SCENARIOS)fs.mkdirSync(root+'/'+name,{mode:0o700});
 const files=new Map(),report={kind:'application-maintenance-window-kernel-acceptance-v1',synthetic:true,publicationAuthority:false,
  formalHostTouched:false,status:'running',phase:'readiness',normal:{},killed:{},partial:{},timeout:{}};let error=null;
 try{
  await waitFor(()=>jobs().trim()==='',300000);report.completeJobTableIdle=true;
  const plan=maintenanceWindowPlan('a'.repeat(40),'b'.repeat(40));
  need(plan.properties.includes('Type=simple')&&plan.properties.includes('KillMode=control-group')&&plan.properties.some(value=>value.startsWith('ExecStopPost=')),'scenario');
  report.productionPlanHasSameLifecycle=true;
  for(const name of SCENARIOS){report.phase=name;await scenario(root,name,files,report[name]);}
  report.status='accepted';report.phase='complete';
 }catch(cause){error=cause;report.status='refused';report.reason=safeFailure(cause);}
 finally{
  try{
   // Release only this fixture's held scripts before stopping its exact units.
   for(const name of SCENARIOS){const f=fixture(root,name);
    for(const markerName of ['storage-release','barrier-release','publisher-release','publisher-recovery-release'])signalMarker(f,markerName);
    for(const unit of [f.units.outer,f.units.publisher,...f.timers,f.units.daily,f.units.post,f.units.barrier])if(files.has('/run/systemd/system/'+unit))stopOwned(f,unit,files);
   }
   if(files.size){const failed=[...files.keys()].map(file=>path.posix.basename(file)).filter(name=>state(name).ActiveState==='failed');if(failed.length)systemctl(['reset-failed',...failed]);
    for(const [file,before]of files){sameFile(file,before);fs.unlinkSync(file);}systemctl(['daemon-reload']);}
   report.ownedResourcesRemoved=true;
  }catch(cause){report.ownedResourcesRemoved=false;report.cleanupReason=safeFailure(cause);if(!error)error=cause;report.status='refused';}
  safeReport(directory,report);
 }
 if(error)throw Error(safeFailure(error));return report;
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
 const [operation,role,root,scenario,...extra]=process.argv.slice(2);
 try{need(extra.length===0,'guard');if(operation===undefined)await acceptMaintenanceWindowKernel();
  else{need(operation==='child'&&role&&root&&scenario,'guard');await child(role,root,scenario);}
 }catch(error){console.error(JSON.stringify({kind:'application-maintenance-window-kernel-refused',publicationAuthority:false,reason:safeFailure(error)}));process.exitCode=1;}
}
