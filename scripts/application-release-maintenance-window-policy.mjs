// Scheduling coordination only. The original native and publication entries
// retain every lock, source, history, process and completion decision.
import {isDeepStrictEqual} from 'node:util';
import {APPLICATION_RELEASE_TIMEOUT_SECONDS as TIMEOUT} from './application-release-timeouts.mjs';

export const WINDOW_TIMERS=Object.freeze(['faolla-storage-daily.timer','faolla-storage-post-release.timer']);
export const WINDOW_SERVICES=Object.freeze(WINDOW_TIMERS.map(name=>name.replace(/\.timer$/u,'.service')));
export const WINDOW_RUNTIME_SECONDS=TIMEOUT.windowRuntime;
// Leave bounded time for the original publisher's independent stop/recovery.
// Expiry still refuses restoration; it never proves termination or changes
// the publisher's own limits.
export const WINDOW_RESTORE_SECONDS=TIMEOUT.windowRestore;
export const WINDOW_PUBLISHER_WAIT_SECONDS=TIMEOUT.windowPublisherWait;
export const windowNeed=(value,code)=>{if(!value)throw Error('application_window_'+code);};
const need=windowNeed;
export function assertStorageUpgradeWindowQuiescence(attempts,observe,readJobs){
 need(Array.isArray(attempts)&&attempts.every(record=>record.restored),'unrestored_window_use_restore');
 const names=[...new Set(attempts.flatMap(record=>[record.intent.unit,'faolla-application-publish-'+record.intent.target+'.service']))];
 const before=names.map(observe),pending=readJobs();
 need(!pending.some(row=>/^faolla-application-(?:maintenance-window|publish)-/u.test(row.unit)),'previous_window_still_running');
 const after=names.map(observe);
 need(before.every(value=>value.settled)&&isDeepStrictEqual(before,after),'previous_window_still_running');return true;
}
export function maintenanceWindowPlan(target,baseline){
 need(/^[a-f0-9]{40}$/u.test(target??'')&&/^[a-f0-9]{40}$/u.test(baseline??'')&&target!==baseline,'identity');
 const source='/var/lib/faolla-online-code/'+target,entry=source+'/scripts/application-release-maintenance-window.mjs';
 return {target,baseline,source,entry,unit:'faolla-application-maintenance-window-'+target+'.service',
  properties:['Type=simple','Restart=no','RuntimeMaxSec='+WINDOW_RUNTIME_SECONDS,'TimeoutStopSec='+WINDOW_RESTORE_SECONDS,
   'KillMode=control-group','WorkingDirectory='+source,'StandardOutput=journal','StandardError=journal',
   'ExecStopPost=/usr/bin/node '+entry+' restore '+target+' '+baseline],
  command:['/usr/bin/node',entry,'run',target,baseline]};
}
export const WINDOW_UNIT_PROPERTIES=Object.freeze(['Id','LoadState','ActiveState','SubState','MainPID','ControlPID']);
export const WINDOW_TIMER_PROPERTIES=Object.freeze(['Id','LoadState','ActiveState','SubState']);
const EMPTY_STORAGE_ARRAYS=Object.freeze(['EnvironmentFiles','ExecStartPre','ExecStartPost','ExecStop','ExecStopPost','ExecReload']);
export const WINDOW_STORAGE_SERVICE_PROPERTIES=Object.freeze(['Id','Type','WorkingDirectory','RootDirectory','User','Group','Environment',
 'EnvironmentFiles','ExecStart','ExecStartPre','ExecStartPost','ExecStop','ExecStopPost','ExecReload']);
export function assertMaintenanceStorageDefinition(text,{name,revision}){
 need(WINDOW_SERVICES.includes(name)&&/^[a-f0-9]{40}$/u.test(revision??'')&&typeof text==='string'&&text.length<65536,'storage_loaded_definition');
 const values=Object.create(null);
 for(const line of text.split('\n').filter(Boolean)){
  const index=line.indexOf('=');need(index>0&&!Object.hasOwn(values,line.slice(0,index)),'storage_loaded_definition');values[line.slice(0,index)]=line.slice(index+1);
 }
 // systemd 239/255 omit empty command/environment-file arrays even with --all.
 // Only these known, required-empty arrays are normalized; all scalars and
 // the single required ExecStart remain mandatory.
 for(const field of EMPTY_STORAGE_ARRAYS)if(!Object.hasOwn(values,field))values[field]='';
 need(isDeepStrictEqual(Object.keys(values).sort(),[...WINDOW_STORAGE_SERVICE_PROPERTIES].sort()),'storage_loaded_definition');
 const source='/var/lib/faolla-online-code/'+revision;
 for(const [field,expected]of Object.entries({Id:name,Type:'oneshot',WorkingDirectory:source,RootDirectory:'',User:'root',Group:''}))
  need(values[field]===expected,'storage_loaded_definition');
 for(const field of EMPTY_STORAGE_ARRAYS)need(values[field]==='','storage_loaded_definition');
 need(isDeepStrictEqual(values.Environment.split(' ').sort(),['PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin','PM2_HOME=/root/.pm2'].sort()),'storage_loaded_definition');
 const command=values.ExecStart;need(command.startsWith('{ ')&&command.endsWith(' }')&&!/[{}\r\n]/u.test(command.slice(2,-2)),'storage_loaded_command');
 const fields=Object.create(null);for(const field of command.slice(2,-2).split(' ; ')){
  const at=field.indexOf('=');need(at>0&&!Object.hasOwn(fields,field.slice(0,at)),'storage_loaded_command');fields[field.slice(0,at)]=field.slice(at+1);
 }
 need(isDeepStrictEqual(Object.keys(fields).sort(),['path','argv[]','ignore_errors','start_time','stop_time','pid','code','status'].sort()),'storage_loaded_command');
 const action=name===WINDOW_SERVICES[0]?'daily':'poll';
 need(fields.path==='/usr/bin/node'&&fields['argv[]']==='/usr/bin/node '+source+'/scripts/release-toolchain-storage-host.mjs '+action&&fields.ignore_errors==='no','storage_loaded_command');
 // These are runtime metadata, not loaded command identity. A prior failed
 // storage invocation is valid: no reset-failed or zero-exit fiction is used.
 need(/^\[[^\r\n[\]]*\]$/u.test(fields.start_time)&&/^\[[^\r\n[\]]*\]$/u.test(fields.stop_time)&&
  /^(0|[1-9][0-9]*)$/u.test(fields.pid)&&/^[A-Za-z0-9_()/+-]+$/u.test(fields.code)&&/^[A-Za-z0-9_()/+-]+$/u.test(fields.status),'storage_loaded_command');
 return true;
}
export function maintenanceSystemdJobs(text){
 need(typeof text==='string'&&text.length<65536,'job_observation');
 if(!text.trim())return [];
 const rows=text.trim().split('\n').map(line=>{
  const cells=line.trim().split(/\s+/u);need(cells.length===4&&/^[1-9][0-9]*$/u.test(cells[0])&&
   /^[A-Za-z0-9@_.:\\-]+\.[a-z]+$/u.test(cells[1])&&/^[a-z-]+$/u.test(cells[2])&&['running','waiting'].includes(cells[3]),'job_observation');
  return {id:cells[0],unit:cells[1],type:cells[2],state:cells[3]};
 });need(new Set(rows.map(row=>row.id)).size===rows.length,'job_observation');return rows;
}
export function maintenanceUnitState(text,name){
 need(typeof text==='string'&&text.length<65536,'unit_observation');const value=Object.create(null);
 for(const line of text.split('\n').filter(Boolean)){
  const index=line.indexOf('=');need(index>0&&!Object.hasOwn(value,line.slice(0,index)),'unit_observation');value[line.slice(0,index)]=line.slice(index+1);
 }
 const timer=name.endsWith('.timer'),expected=timer?WINDOW_TIMER_PROPERTIES:WINDOW_UNIT_PROPERTIES;
 const missingService=!timer&&value.LoadState==='not-found'&&isDeepStrictEqual(Object.keys(value).sort(),[...WINDOW_TIMER_PROPERTIES].sort());
 need((missingService||isDeepStrictEqual(Object.keys(value).sort(),[...expected].sort()))&&value.Id===name,'unit_observation');
 if(timer||missingService){value.MainPID='0';value.ControlPID='0';}
 need(['loaded','not-found'].includes(value.LoadState)&&['active','inactive','failed','activating','deactivating','reloading'].includes(value.ActiveState)&&
  /^[a-z-]+$/u.test(value.SubState)&&/^(0|[1-9][0-9]*)$/u.test(value.MainPID)&&/^(0|[1-9][0-9]*)$/u.test(value.ControlPID),'unit_observation');
 const mainPid=Number(value.MainPID),controlPid=Number(value.ControlPID);need(Number.isSafeInteger(mainPid)&&Number.isSafeInteger(controlPid),'unit_observation');
 const settled=mainPid===0&&controlPid===0&&['inactive','failed'].includes(value.ActiveState)&&['dead','failed'].includes(value.SubState);
 need(value.LoadState!=='not-found'||settled,'unit_observation');
 return {...value,mainPid,controlPid,settled};
}
export function maintenanceNativeAction({terminal,prepared}){
 need(typeof terminal==='boolean'&&typeof prepared==='boolean'&&!(terminal&&prepared),'native_receipt_shape');
 return prepared?'recover':terminal?null:'close';
}
export function assertMaintenanceCompletion({completed,state,active,target,baseline,manifestSha256,completionCertificates}){
 const proof=completed?.proof;
 need(completed?.kind==='ordinary-application-publication-completed'&&completed.target===target&&completed.baseline===baseline&&completed.mailEnabled===false&&
  proof?.kind==='ordinary-application-release-readonly-verified'&&proof.target===target&&proof.baseline===baseline&&proof.manifestSha256===manifestSha256&&
  /^[a-f0-9]{64}$/u.test(proof.certificateSha256??'')&&proof.savedProcessConfigurationVerified===true&&proof.rollbackRetained===true&&
  proof.otherProcessesUnchanged===true&&proof.businessDataWrittenByAudit===false&&proof.mailEnabled===false&&
  completed.at===proof.at&&Number.isFinite(Date.parse(completed.at)),'completion');
 need(state?.target===target&&state.baseline===baseline&&state.status==='active'&&state.lane==='reviewed-application-code-only-v1'&&
  state.applicationManifestSha256===manifestSha256&&state.applicationCompletion?.status==='completed'&&
  Array.isArray(completionCertificates)&&completionCertificates.includes(state.applicationCompletion.certificateSha256)&&
  completionCertificates.includes(proof.certificateSha256)&&state.applicationCompletion.workerPid===proof.workerPid&&proof.workerPid>0,'completion');
 for(const key of ['target','name','directory','port'])need(state[key]===active?.[key],'completion');
 return {kind:'ordinary-application-window-completion-observed',target,baseline,certificateSha256:proof.certificateSha256,
  manifestSha256,independentAuditRequired:true,publicationAuthority:false};
}
// Test seams cannot alter protected CLI paths: the host entry constructs its
// operations internally only after authenticating its fixed source/invocation.
export async function executeMaintenanceWindow(operations){
 await operations.validate();
 try{
  await operations.pause();await operations.drain();
  const action=await operations.nativeAction();if(action)await operations.native(action);
  await operations.preflight();await operations.publishOnce();await operations.waitPublisher();
  return await operations.completion();
 }finally{await operations.restore();}
}
export async function pauseMaintenanceTimers(operations){
 await operations.validateOriginal();
 for(const timer of WINDOW_TIMERS)if(await operations.wasActive(timer)){
  await operations.beforeTimerStop(timer);await operations.recordPause(timer);await operations.stopTimer(timer);
 }
 await operations.verify();
}
export async function restoreMaintenanceWindow(operations){
 await operations.validate();
 // A stale publication directory is evidence, not a reason to strand timers.
 // Only the independently observed original publisher service controls waiting.
 await operations.waitPublisher();
 for(const timer of WINDOW_TIMERS)if(await operations.wasActive(timer)){
  await operations.beforeTimerStart(timer);await operations.startTimer(timer);
 }
 await operations.verify();await operations.complete();
}
