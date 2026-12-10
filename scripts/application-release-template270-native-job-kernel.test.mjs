import test from 'node:test';
import assert from 'node:assert/strict';
import {template270PublisherJobDiagnostic,template270PublisherJobFailure} from './application-release-template270-native-job-kernel.mjs';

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
});
