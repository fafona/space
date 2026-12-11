import test from 'node:test';
import assert from 'node:assert/strict';
import {template270PublisherJobDiagnostic,template270PublisherJobFailure,template270UnitInventoryDiagnostic,
 waitForTemplate270CiIdle,TEMPLATE270_CI_IDLE_TIMEOUT_MS} from './application-release-template270-native-job-kernel.mjs';

const target='a'.repeat(40),baseline='b'.repeat(40),source='/var/lib/faolla-online-code/'+target;
const unit='faolla-application-publish-'+target+'.service',entry=source+'/scripts/application-release-publish.mjs';
const run=['/usr/bin/node',entry,'run',target,baseline],stage=['/usr/bin/node',source+'/scripts/online-traffic-release.mjs','stage-application',target,baseline];
const process=(pid,parentPid,commandLine)=>({pid,parentPid,commandLine,uid:0,startTicks:'123',cwd:source,executable:'/usr/bin/node'});
const observation=()=>({context:{lane:'stage-application',target},baseline,source,jobs:'1 '+unit+' start running\n',
 caller:process(20,10,stage),parent:process(10,1,run),callerCgroup:'0::/system.slice/'+unit+'\n',parentCgroup:'0::/system.slice/'+unit+'\n',
 unitText:'Id='+unit+'\nType=oneshot\nMainPID=10\nExecStart={ path=/usr/bin/node ; argv[]='+run.join(' ')+' ; ignore_errors=no ; start_time=[today] ; stop_time=[n/a] ; pid=10 ; code=(null) ; status=0/0 }\n'});
test('kernel diagnostic preserves structure and binding results without raw observations',()=>{
 const report=template270PublisherJobDiagnostic(observation());
 assert.equal(report.publicationAuthority,false);assert.equal(report.jobs.rows[0].unitMatches,true);
 assert.equal(report.unit.bindings.MainPID,true);assert.equal(report.unit.execStart.argvMatches,true);
 assert.equal(report.unit.emptyArrays.EnvironmentFiles,'omitted');assert.equal(report.unit.emptyArrays.ExecStartPre,'omitted');
 assert.ok(report.unit.missing.includes('ExecStopPost'));assert.equal(report.callerCgroup.authorityMatches,true);
 assert.deepEqual(report.caller.argvMatches,[true,true,true,true,true]);assert.equal(report.ancestry.systemdParent,true);
 const text=JSON.stringify(report);for(const raw of [source,target,baseline,unit,run.join(' '),'today'])assert.equal(text.includes(raw),false);
});
test('kernel diagnostic never reflects secret sentinel values, keys, paths, argv or errors',()=>{
 const secret='SENTINEL_private_release_value_2468013579',input=observation();
 input.unitText='EnvironmentFiles='+secret+'\n'+secret+'='+secret+'\nExecStart={ path='+secret+' ; argv[]='+secret+' ; '+secret+'='+secret+' }\n';
 input.caller={...input.caller,cwd:secret,executable:secret,commandLine:[secret,secret,secret]};
 input.jobs='1 '+secret+' '+secret+' '+secret+'\n';input.callerCgroup='1:name=systemd:/'+secret+'\n';
 const report=template270PublisherJobDiagnostic(input),failure=template270PublisherJobFailure({name:secret,code:secret,message:secret});
 assert.equal(JSON.stringify({report,failure}).includes(secret),false);assert.equal(report.unit.unknown,1);
 assert.equal(report.unit.emptyArrays.EnvironmentFiles,'nonempty');assert.equal(report.unit.execStart.unknown,1);
 assert.equal(report.unit.execStart.argvMatches,false);assert.equal(report.callerCgroup.authorityMatches,false);
 assert.equal(failure.reason,'fixture_rejected');assert.equal(failure.publicationAuthority,false);
 assert.equal(template270PublisherJobFailure(new Error('template270_native_secret_value')).reason,'fixture_rejected');
});
test('kernel failure diagnostic preserves fixed native reason and discards assertion payload',()=>{
 assert.equal(template270PublisherJobFailure(new Error('template270_native_publisher_unit_fields')).reason,'template270_native_publisher_unit_fields');
 const error=new assert.AssertionError({actual:{environment:'private'},expected:{environment:'other'}});
 const failure=template270PublisherJobFailure(error);
 assert.equal(failure.errorCode,'ERR_ASSERTION');assert.equal(failure.reason,'fixture_rejected');assert.equal(JSON.stringify(failure).includes('private'),false);
 assert.equal(template270PublisherJobFailure(new assert.AssertionError({message:'template270_native_ci_unit_inventory_shape'})).reason,'template270_native_ci_unit_inventory_shape');
});
test('unit inventory diagnostic distinguishes show suppression from the complete multiline listing',()=>{
 const listing=unit+' loaded activating start Faolla isolated publisher\n continuation(with-parentheses)\n third description line\n';
 const input={inventory:{units:[unit]},unit,declaration:'Id='+unit+'\nDescription=[unprintable]\n',listing};
 const report=template270UnitInventoryDiagnostic(input);
 assert.equal(report.unitCount,1);assert.equal(report.publicationAuthority,false);assert.equal(report.descriptionScanned,false);assert.equal(report.descriptionReferenceRejected,false);
 assert.deepEqual(report.checks,{ownedIdObserved:true,showDescriptionUnprintable:true,multilineDescriptionObserved:true,
  legacyOwnedIdObserved:true,legacyContinuationRejected:true});
 const missing=template270UnitInventoryDiagnostic({...input,listing:unit+' loaded activating start description\n'});
 assert.equal(missing.checks.multilineDescriptionObserved,false);assert.equal(missing.checks.legacyContinuationRejected,false);
 const raw=template270UnitInventoryDiagnostic({...input,declaration:'Description=Faolla isolated publisher\ncontinuation(with-parentheses)\nthird description line\n'});
 assert.equal(raw.checks.showDescriptionUnprintable,false);
 const secret='SENTINEL_private_inventory_value_24680',unknown=template270UnitInventoryDiagnostic({inventory:{units:[secret]},unit,
  declaration:'Description='+secret+'\nEnvironment='+secret+'\n',listing:secret+' loaded active running '+secret+'\n'});
 assert.equal(unknown.checks.ownedIdObserved,false);assert.equal(unknown.checks.legacyOwnedIdObserved,false);
 assert.equal(JSON.stringify({report,missing,raw,unknown}).includes(secret),false);
 for(const value of [source,target,baseline,unit])assert.equal(JSON.stringify(report).includes(value),false);
});
const bootJobs='166 dev-disk-cloud-azure_resource\\x2dpart1.device start running\n165 systemd-fsck@dev-disk-cloud-azure_resource\\x2dpart1.service start waiting\n';
test('CI readiness waits beyond the former 15s window for the complete real table to clear',async()=>{
 let time=0,reads=0;const progress=[];
 const report=await waitForTemplate270CiIdle({now:()=>time,sleep:async ms=>{time+=ms;},onProgress:value=>progress.push(value),
  readJobs:async budget=>{assert.ok(budget>0&&budget<=10000&&budget<=300000-time);reads++;return time<90000?bootJobs:'';}});
 assert.equal(report.status,'idle');assert.equal(report.observedIdle,true);assert.equal(report.elapsedMs,90000);
 assert.equal(report.samples,91);assert.equal(reads,91);assert.equal(report.lastQueue.rowCount,0);
 assert.equal(progress[0].lastQueue.rowCount,2);assert.equal(progress[0].lastQueue.rows[0].unitKind,'device');
 assert.equal(progress[0].lastQueue.rows[1].state,'waiting');assert.equal(report.publicationAuthority,false);
});
test('persistent or changing host jobs exhaust the same five minute budget without filtering',async()=>{
 let time=0,reads=0;const budgets=[],progress=[];
 await assert.rejects(waitForTemplate270CiIdle({now:()=>time,sleep:async ms=>{time+=ms;},onProgress:value=>progress.push(value),
  readJobs:async budget=>{budgets.push(budget);reads++;return bootJobs+'\n'+reads+' unrelated-'+reads+'.service start waiting';}}),error=>{
  assert.equal(error.message,'template270_native_ci_idle_timeout');assert.equal(error.readiness.observedIdle,false);
  assert.equal(error.readiness.elapsedMs,TEMPLATE270_CI_IDLE_TIMEOUT_MS);assert.equal(error.readiness.lastQueue.rowCount,3);return true;
 });
 assert.equal(time,300000);assert.equal(reads,300);assert.equal(budgets.at(-1),1000);
 assert.ok(progress.every(value=>value.observedIdle===false));assert.equal(progress.length,10);
});
test('an empty read after the deadline never grants readiness',async()=>{
 let time=0;
 await assert.rejects(waitForTemplate270CiIdle({timeoutMs:2500,now:()=>time,sleep:async()=>assert.fail('no sleep expected'),
  readJobs:async budget=>{assert.equal(budget,2500);time=2501;return '';}}),error=>{
  assert.equal(error.message,'template270_native_ci_idle_timeout');assert.equal(error.readiness.observedIdle,false);assert.equal(error.readiness.lastQueue.rowCount,0);return true;
 });
});
test('readiness read failures and queued job diagnostics never disclose raw unit text or errors',async()=>{
 const secret='SENTINEL_private_idle_readiness_13579';let time=0,reads=0;
 await assert.rejects(waitForTemplate270CiIdle({now:()=>time,sleep:async ms=>{time+=ms;},readJobs:async()=>{
  if(reads++)throw new Error(secret);return '1 '+secret+'.service '+secret+' '+secret;
 }}),error=>{
  assert.equal(error.message,'template270_native_ci_idle_read_failed');assert.equal(error.readiness.observedIdle,false);
  assert.equal(error.readiness.lastQueue.rows[0].unitKind,'service');assert.equal(error.readiness.lastQueue.rows[0].type,'unexpected');
  assert.equal(JSON.stringify(error.readiness).includes(secret),false);return true;
 });
});
test('readiness rejects invalid observations instead of treating them as empty',async()=>{
 for(const value of [undefined,null,Buffer.alloc(0),'x'.repeat(65536)])await assert.rejects(waitForTemplate270CiIdle({readJobs:async()=>value}),/template270_native_ci_idle_observation/u);
});
