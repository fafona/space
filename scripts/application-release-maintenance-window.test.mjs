import test from 'node:test';
import assert from 'node:assert/strict';
import {maintenanceWindowPlan,maintenanceUnitState,maintenanceSystemdJobs,maintenanceNativeAction,
 assertMaintenanceStorageDefinition,assertMaintenanceCompletion,executeMaintenanceWindow,pauseMaintenanceTimers,restoreMaintenanceWindow,WINDOW_TIMERS,WINDOW_SERVICES} from './application-release-maintenance-window-policy.mjs';
const target='a'.repeat(40),baseline='b'.repeat(40),sha='c'.repeat(64),certificate='d'.repeat(64),priorCertificate='e'.repeat(64);
const name='faolla-application-publish-'+target+'.service';
const stateText=(overrides={})=>Object.entries({Id:name,LoadState:'loaded',ActiveState:'inactive',SubState:'dead',MainPID:'0',ControlPID:'0',...overrides}).map(([k,v])=>k+'='+v).join('\n')+'\n';
test('window is a separate simple service with bounded stop recovery and unchanged protected CLI arguments',()=>{
 const plan=maintenanceWindowPlan(target,baseline);
 assert.deepEqual(plan.command,['/usr/bin/node',plan.entry,'run',target,baseline]);
 assert.ok(plan.properties.includes('Type=simple'));assert.ok(plan.properties.includes('Restart=no'));
 assert.ok(plan.properties.includes('ExecStopPost=/usr/bin/node '+plan.entry+' restore '+target+' '+baseline));
 assert.ok(plan.properties.includes('KillMode=control-group'));
 assert.throws(()=>maintenanceWindowPlan(target,target),/identity/u);
 assert.throws(()=>maintenanceWindowPlan(target+'\n',baseline),/identity/u);
});
test('terminal observation requires exact fields and both publisher main/control processes gone',()=>{
 assert.equal(maintenanceUnitState(stateText(),name).settled,true);
 for(const change of [{MainPID:'4'},{ControlPID:'5'},{ActiveState:'activating',SubState:'start'},{ActiveState:'deactivating',SubState:'stop-post'},
  {ActiveState:'active',SubState:'running'}])assert.equal(maintenanceUnitState(stateText(change),name).settled,false);
 assert.equal(maintenanceUnitState(stateText({LoadState:'not-found'}),name).settled,true);
 const missing='Id='+name+'\nLoadState=not-found\nActiveState=inactive\nSubState=dead\n';
 assert.equal(maintenanceUnitState(missing,name).settled,true);
 for(const text of ['',missing.replace('not-found','loaded'),stateText({Id:'other.service'}),stateText()+'MainPID=0\n',stateText()+'Unknown=secret\n',stateText({MainPID:'00'}),stateText({ControlPID:'9007199254740992'})])
  assert.throws(()=>maintenanceUnitState(text,name),/unit_observation/u);
});
test('timer interfaces do not invent missing service-only PID properties',()=>{
 const timer=WINDOW_TIMERS[0];
 const text='Id='+timer+'\nLoadState=loaded\nActiveState=inactive\nSubState=dead\n';
 assert.equal(maintenanceUnitState(text,timer).settled,true);
 assert.equal(maintenanceUnitState(text.replace('inactive','active').replace('dead','running'),timer).settled,false);
 assert.throws(()=>maintenanceUnitState(text+'MainPID=0\n',timer),/unit_observation/u);
});
test('complete job inventory preserves pending publisher and foreign jobs and rejects malformed rows',()=>{
 assert.deepEqual(maintenanceSystemdJobs(' \n'),[]);
 const rows=maintenanceSystemdJobs(' 12 '+name+' start waiting\n13 foreign.service stop running\n');
 assert.equal(rows.length,2);assert.deepEqual(rows[0],{id:'12',unit:name,type:'start',state:'waiting'});
 for(const value of [null,'ID UNIT TYPE STATE','1 good.service start waiting extra','1 good.service start unknown','1 a.service start running\n1 b.service start waiting'])
  assert.throws(()=>maintenanceSystemdJobs(value),/job_observation/u);
});
test('native continuation chooses only original close/recover paths and rejects ambiguous receipts',()=>{
 assert.equal(maintenanceNativeAction({terminal:false,prepared:false}),'close');
 assert.equal(maintenanceNativeAction({terminal:false,prepared:true}),'recover');
 assert.equal(maintenanceNativeAction({terminal:true,prepared:false}),null);
 assert.throws(()=>maintenanceNativeAction({terminal:true,prepared:true}),/native_receipt_shape/u);
});
function storageDefinition(overrides={}){
 return {Id:WINDOW_SERVICES[1],Type:'oneshot',WorkingDirectory:'/var/lib/faolla-online-code/'+target,RootDirectory:'',User:'root',Group:'',
  Environment:'PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin PM2_HOME=/root/.pm2',
  ExecStart:'{ path=/usr/bin/node ; argv[]=/usr/bin/node /var/lib/faolla-online-code/'+target+'/scripts/release-toolchain-storage-host.mjs poll ; ignore_errors=no ; start_time=[Fri 2026-12-11 00:47:25 UTC] ; stop_time=[Fri 2026-12-11 00:47:32 UTC] ; pid=123 ; code=exited ; status=1 }',...overrides};
}
const definitionText=values=>Object.entries(values).map(([key,value])=>key+'='+value).join('\n')+'\n';
test('loaded storage definition keeps failed and never-run command metadata while binding the exact installed command',()=>{
 const values=storageDefinition(),context={name:WINDOW_SERVICES[1],revision:target};
 assert.equal(assertMaintenanceStorageDefinition(definitionText(values),context),true);
 const never=storageDefinition({ExecStart:values.ExecStart.replace(/start_time=\[[^\]]+\]/u,'start_time=[n/a]').replace(/stop_time=\[[^\]]+\]/u,'stop_time=[n/a]').replace('pid=123','pid=0').replace('code=exited','code=(null)').replace('status=1','status=0/0')});
 assert.equal(assertMaintenanceStorageDefinition(definitionText(never),context),true);
 for(const field of ['EnvironmentFiles','ExecStartPre','ExecStartPost','ExecStop','ExecStopPost','ExecReload'])never[field]='';
 assert.equal(assertMaintenanceStorageDefinition(definitionText(never),context),true);
 const daily=storageDefinition({Id:WINDOW_SERVICES[0],ExecStart:values.ExecStart.replace('mjs poll','mjs daily')});
 assert.equal(assertMaintenanceStorageDefinition(definitionText(daily),{name:WINDOW_SERVICES[0],revision:target}),true);
});
test('cached manager overrides cannot hide behind unchanged unit files and fragment paths',()=>{
 const values=storageDefinition(),context={name:WINDOW_SERVICES[1],revision:target};
 for(const change of [{Type:'simple'},{User:'other'},{RootDirectory:'/elsewhere'},{WorkingDirectory:'/elsewhere'},
  {Environment:values.Environment+' NODE_OPTIONS=secret_sentinel'},{Environment:values.Environment+' PM2_HOME=/root/.pm2'},
  {EnvironmentFiles:'/private/env'},{ExecStopPost:'{ path=/bin/true }'},{ExecStartPre:'unexpected'},
  {ExecStart:values.ExecStart.replace('mjs poll','mjs daily')},{ExecStart:values.ExecStart.replace('/usr/bin/node','/bin/sh')},
  {ExecStart:values.ExecStart.replace('ignore_errors=no','ignore_errors=yes')},{ExecStart:values.ExecStart+' '+values.ExecStart},
  {ExecStart:values.ExecStart.replace('pid=123','pid=123 ; pid=456')},{Unknown:'secret_sentinel'}])
  assert.throws(()=>assertMaintenanceStorageDefinition(definitionText({...values,...change}),context),/^Error: application_window_storage_loaded_(?:definition|command)$/u);
 for(const field of ['Id','Type','RootDirectory','Environment','ExecStart']){const missing={...values};delete missing[field];assert.throws(()=>assertMaintenanceStorageDefinition(definitionText(missing),context));}
 assert.throws(()=>assertMaintenanceStorageDefinition(definitionText(values)+'ExecStart='+values.ExecStart+'\n',context),/storage_loaded_definition/u);
});
function operations({fail,action='close'}={}){
 const calls=[],step=async name=>{calls.push(name);if(name===fail)throw Error('fixture_'+name);};
 return {calls,ops:{validate:()=>step('validate'),pause:()=>step('pause'),drain:()=>step('drain'),nativeAction:async()=>action,
  native:value=>step(value),preflight:()=>step('preflight'),publishOnce:()=>step('publish'),waitPublisher:()=>step('wait'),
  completion:async()=>{await step('completion');return 'observed';},restore:()=>step('restore')}};
}
test('original stages run once, in order, and restoration follows completion',async()=>{
 const fixture=operations();assert.equal(await executeMaintenanceWindow(fixture.ops),'observed');
 assert.deepEqual(fixture.calls,['validate','pause','drain','close','preflight','publish','wait','completion','restore']);
 const closed=operations({action:null});await executeMaintenanceWindow(closed.ops);assert.equal(closed.calls.includes('close'),false);
});
for(const fail of ['pause','drain','close','preflight','publish','wait','completion'])test('failure at '+fail+' restores timers without repeating the publication',async()=>{
 const fixture=operations({fail});await assert.rejects(executeMaintenanceWindow(fixture.ops),new RegExp('fixture_'+fail));
 assert.equal(fixture.calls.at(-1),'restore');assert.ok(fixture.calls.filter(name=>name==='publish').length<=1);
 assert.equal(fixture.calls.includes('recover'),false);
});
test('failed source/intent validation never begins pause or publication',async()=>{
 const fixture=operations({fail:'validate'});await assert.rejects(executeMaintenanceWindow(fixture.ops),/fixture_validate/u);assert.deepEqual(fixture.calls,['validate']);
});
test('restoration waits for original publisher and restores only originally active timers',async()=>{
 const calls=[];await restoreMaintenanceWindow({validate:()=>calls.push('validate'),waitPublisher:()=>calls.push('wait'),
  wasActive:name=>name===WINDOW_TIMERS[1],beforeTimerStart:()=>calls.push('revalidate'),startTimer:name=>calls.push(name),verify:()=>calls.push('verify'),complete:()=>calls.push('complete')});
 assert.deepEqual(calls,['validate','wait','revalidate',WINDOW_TIMERS[1],'verify','complete']);
});
test('failed timer readback does not issue restored evidence',async()=>{
 const calls=[];await assert.rejects(restoreMaintenanceWindow({validate:()=>{},waitPublisher:()=>{},wasActive:()=>true,
  beforeTimerStart:()=>{},startTimer:name=>calls.push(name),verify:()=>{throw Error('unconfirmed');},complete:()=>calls.push('complete')}),/unconfirmed/u);
 assert.deepEqual(calls,[...WINDOW_TIMERS]);
});
test('manager definition changing during publisher wait prevents every timer start',async()=>{
 let unchanged=true;const starts=[];
 await assert.rejects(restoreMaintenanceWindow({validate:()=>assert.ok(unchanged),waitPublisher:()=>{unchanged=false;},wasActive:()=>true,
  beforeTimerStart:()=>{if(!unchanged)throw Error('binding_changed');},startTimer:name=>starts.push(name),verify:()=>{},complete:()=>{throw Error('must_not_complete');}}),/binding_changed/u);
 assert.deepEqual(starts,[]);
});
test('external timer state changing before pause cannot create pause authority or trigger restoration',async()=>{
 const attempted=new Set(),stops=[],starts=[];
 await assert.rejects(pauseMaintenanceTimers({validateOriginal:()=>{},wasActive:()=>true,beforeTimerStop:()=>{throw Error('original_timer_changed');},
  recordPause:name=>attempted.add(name),stopTimer:name=>stops.push(name),verify:()=>{}}),/original_timer_changed/u);
 await restoreMaintenanceWindow({validate:()=>{},waitPublisher:()=>{},wasActive:name=>attempted.has(name),beforeTimerStart:()=>{},startTimer:name=>starts.push(name),verify:()=>{},complete:()=>{}});
 assert.deepEqual(stops,[]);assert.deepEqual(starts,[]);assert.equal(attempted.size,0);
});
test('partial timer stop restores only the durably attempted timer, preserving an untouched timer',async()=>{
 const attempted=new Set(),events=[];
 await assert.rejects(pauseMaintenanceTimers({validateOriginal:()=>{},wasActive:()=>true,beforeTimerStop:()=>{},
  recordPause:name=>{attempted.add(name);events.push('intent:'+name);},stopTimer:name=>{events.push('stop:'+name);throw Error('uncertain_stop');},verify:()=>{}}),/uncertain_stop/u);
 await restoreMaintenanceWindow({validate:()=>{},waitPublisher:()=>{},wasActive:name=>attempted.has(name),beforeTimerStart:()=>{},
  startTimer:name=>events.push('start:'+name),verify:()=>{},complete:()=>{}});
 assert.deepEqual(events,['intent:'+WINDOW_TIMERS[0],'stop:'+WINDOW_TIMERS[0],'start:'+WINDOW_TIMERS[0]]);
});
function completion(){
 const at='2026-12-11T00:00:00.000Z',proof={kind:'ordinary-application-release-readonly-verified',target,baseline,manifestSha256:sha,
  certificateSha256:certificate,workerPid:3,savedProcessConfigurationVerified:true,rollbackRetained:true,otherProcessesUnchanged:true,businessDataWrittenByAudit:false,mailEnabled:false,at};
 const active={target,name:'web',directory:'/candidate',port:3107};
 return {completed:{kind:'ordinary-application-publication-completed',target,baseline,proof,mailEnabled:false,at},
  state:{...active,baseline,status:'active',lane:'reviewed-application-code-only-v1',applicationManifestSha256:sha,
   applicationCompletion:{status:'completed',workerPid:3,certificateSha256:priorCertificate}},active,target,baseline,manifestSha256:sha,
  completionCertificates:[priorCertificate,certificate]};
}
test('completion observation preserves original validated maintenance suffix semantics and does not issue authority',()=>{
 const value=completion(),proof=assertMaintenanceCompletion(value);assert.equal(proof.publicationAuthority,false);assert.equal(proof.independentAuditRequired,true);
 for(const mutate of [v=>v.active.target=baseline,v=>v.state.status='rolled-back',v=>v.state.applicationCompletion.status='pending',
  v=>v.completionCertificates=[certificate],v=>v.completed.proof.manifestSha256='f'.repeat(64),v=>v.completed.target=baseline,
  v=>v.completed.mailEnabled=true,v=>v.state.applicationCompletion.workerPid=4]){
  const bad=structuredClone(value);mutate(bad);assert.throws(()=>assertMaintenanceCompletion(bad),/completion/u);
 }
});
