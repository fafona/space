import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {spawn,spawnSync} from 'node:child_process';
import {TEMPLATE270_NATIVE as P,TEMPLATE270_NATIVE_FILES as FILES,nativeDigest,assertTemplate270NativeObservation,assertTemplate270NativeReceipt,template270NativeStable} from './application-release-template270-native-policy.mjs';
import {assertNoTemplate270Reference,sampleTemplate270Processes,assertTemplate270ProcessEnvironment} from './application-release-template270-native-proc.mjs';
import {hashTemplate270File,hashTemplate270Dependencies,template270ReceiptStorage} from './application-release-template270-native-files.mjs';
import {readTemplate270NativeClosure,assertTemplate270NativeStable,template270NativeFailureDiagnostic,template270NativeCommandProjection,
 template270NativeDeclarationProjection,template270NativeDeclarationDifference,template270NativeStableDifference} from './application-release-template270-native.mjs';
import {TEMPLATE270_PRODUCTION_BINDING} from './ordinary-unpublished-template-closure-policy.mjs';
import {toolOnlySourcePath} from './release-toolchain-source.mjs';
import {captureProcessFact} from './application-release-template270-native-process.mjs';
import {assertSameNodeProcess} from './release-toolchain-process-identity.mjs';
import {TEMPLATE270_PUBLISHER_PROPERTIES,template270PublisherJob,template270SystemdCgroup,assertTemplate270PublisherJob,
 TEMPLATE270_UNIT_INVENTORY_ARGS,TEMPLATE270_UNIT_DECLARATION_PROPERTIES,template270UnitInventory} from './application-release-template270-native-job.mjs';
const h='a'.repeat(64),revision='a'.repeat(40);
function observation(){return {kind:P.kind,target:P.target,baseline:P.baseline,bootId:'12345678-1234-1234-1234-123456789abc',
 artifacts:Object.fromEntries(Object.entries(FILES).map(([file,sha256])=>[file,{sha256,identity:'1:2:33152:0:1:4:5:6'}])),
 sourceRevision:revision,sourceInventorySha256:h,lockWindowSha256:h,sourceHead:P.target,prebuildFailure:true,buildAbsent:true,managedReferencesAbsent:true,scope:'exact-managed-preparation-only',
 window:{active:'b'.repeat(40),rollback:'c'.repeat(40),head:h,activeState:h,rollbackState:h,processes:h,saved:h,worker:h,phase:'stable',maintenanceEnded:true},
 owner:{target:P.owner,directory:P.ownerDirectory,name:P.ownerName,buildId:P.ownerBuild,stateSha256:P.ownerStateSha256,pid:100,birth:'42',identity:h,environment:h},
 sockets:[{family:'tcp',netns:'123',inode:'777',pid:100,birth:'42',port:3108}],declarations:h,processesScanned:3};}
function receipt(current){return {kind:P.kind,schemaVersion:1,target:P.target,claim:'abandoned-before-build-after-focused-test-failure',originalStatePreserved:true,publicationAuthorized:false,processControlPerformed:false,
 observedAt:'2026-01-01T00:00:00.000Z',observation:structuredClone(current),observationSha256:nativeDigest(current)};}
test('narrow terminal classification preserves each original artifact and refuses broader claims',()=>{
 const good=observation();assert.equal(assertTemplate270NativeObservation(good),true);assert.equal(assertTemplate270NativeReceipt(receipt(good),good),true);
 for(const mutate of [v=>v.target=revision,v=>v.scope='universal-non-use',v=>v.buildAbsent=false,v=>v.prebuildFailure=false,v=>v.managedReferencesAbsent=false,
  v=>v.window.active=P.target,v=>v.window.phase='rolled-back',v=>v.owner.target=revision,v=>v.owner.buildId='different',v=>v.bootId='',v=>v.sockets=[],
  v=>v.sockets[0].pid=200,v=>v.sockets[0].birth='43',v=>{v.owner.birth='0';v.sockets[0].birth='0';},v=>v.sockets.push({...v.sockets[0]}),v=>delete v.artifacts[Object.keys(FILES)[0]],v=>v.artifacts.extra={sha256:h,identity:'1:2:3:4:5:6:7:8'}]){
  const bad=structuredClone(good);mutate(bad);assert.throws(()=>assertTemplate270NativeObservation(bad));
 }
 for(const file of Object.keys(FILES)){
  const current=structuredClone(good);current.artifacts[file].identity='1:3:33152:0:1:4:5:6';assert.throws(()=>assertTemplate270NativeReceipt(receipt(good),current),/originals_changed/);
  current.artifacts[file].sha256=h;assert.throws(()=>assertTemplate270NativeReceipt(receipt(good),current),/artifact_changed/);
 }
 for(const patch of [{publicationAuthorized:true},{processControlPerformed:true},{originalStatePreserved:false},{observedAt:'bad'},{observationSha256:'0'.repeat(64)}])assert.throws(()=>assertTemplate270NativeReceipt({...receipt(good),...patch},good));
});
test('receipt permits a freshly independently validated retained window, never changing originals',()=>{
 const old=observation(),current=structuredClone(old);current.window.active='d'.repeat(40);current.window.head='e'.repeat(64);current.sourceRevision='f'.repeat(40);
 assert.equal(assertTemplate270NativeReceipt(receipt(old),current),true);
 const next=structuredClone(old);next.processesScanned++;next.lockWindowSha256='f'.repeat(64);assert.deepEqual(template270NativeStable(next),template270NativeStable(old));
 next.owner.birth='43';next.sockets[0].birth='43';assert.notDeepEqual(template270NativeStable(next),template270NativeStable(old));
});
test('stable comparison keeps complete equality and reports only fixed fields and digests',()=>{
 const first=observation(),second=structuredClone(first);second.window.head='e'.repeat(64);second.owner.environment='f'.repeat(64);
 second.artifacts[Object.keys(FILES)[0]].identity='1:3:33152:0:1:4:5:6';second.sockets[0].inode='778';
 let caught;try{assertTemplate270NativeStable(first,second,'observation_changed');}catch(error){caught=error;}
 assert.equal(caught.message,'template270_native_observation_changed');
 const text=template270NativeFailureDiagnostic(caught),report=JSON.parse(text);
 assert.deepEqual(report.changedFields,['artifacts','window','owner','sockets','window.head','owner.environment','artifacts.0.identity']);
 assert.equal(report.beforeSha256,nativeDigest(template270NativeStable(first)));assert.equal(report.afterSha256,nativeDigest(template270NativeStable(second)));
 assert.equal(text.includes(second.artifacts[Object.keys(FILES)[0]].identity),false);assert.equal(text.includes(P.directory),false);
 assert.equal(report.declarations.changed,false);assert.equal(Buffer.byteLength(text)<=16384,true);
 assert.equal(Object.keys(caught).length,0);assert.equal(template270NativeFailureDiagnostic(new Error(caught.message)),null);
 assert.equal(template270NativeFailureDiagnostic({...caught,diagnostic:text}),null);
});
test('stable equality emits no diagnostic and ephemeral fields remain excluded',()=>{
 const first=observation(),second=structuredClone(first);second.processesScanned++;second.lockWindowSha256='f'.repeat(64);
 assert.equal(assertTemplate270NativeStable(first,second,'observation_changed'),undefined);
 assert.equal(template270NativeFailureDiagnostic(first),null);assert.equal(template270NativeFailureDiagnostic(null),null);
 for(const code of ['observation_changed','recovery_observation_changed','post_prepare_observation_changed']){
  const changed=structuredClone(first);changed.window.saved='e'.repeat(64);
  assert.throws(()=>assertTemplate270NativeStable(first,changed,code),error=>error.message==='template270_native_'+code&&JSON.parse(template270NativeFailureDiagnostic(error)).reason===code);
 }
});
test('unknown keys and diagnostic construction failures preserve the original refusal without reflection',()=>{
 const secret='SECRET_SENTINEL_ENV_ARGV_PATH',first=observation(),second=structuredClone(first);
 second[secret]={Environment:secret};second.window[secret]=secret;second.owner[secret]=secret;second.sockets[0][secret]=secret;
 assert.throws(()=>assertTemplate270NativeStable(first,second,'observation_changed'),error=>{
  const text=template270NativeFailureDiagnostic(error);assert.equal(text.includes(secret),false);assert.equal(text.includes('Environment'),false);
  assert.equal(JSON.parse(text).changedFields.includes('other'),true);return error.message==='template270_native_observation_changed';
 });
 // Unknown non-JSON data cannot replace the original comparison error.
 second[secret]=1n;
 assert.throws(()=>assertTemplate270NativeStable(first,second,'observation_changed'),error=>{
  assert.deepEqual(JSON.parse(template270NativeFailureDiagnostic(error)),{kind:'template270-native-observation-difference-v1',reason:'observation_changed',diagnosticUnavailable:true});
  return error.message==='template270_native_observation_changed';
 });
 const invalid=observation();invalid.buildAbsent=false;
 assert.throws(()=>assertTemplate270NativeStable(first,invalid,'observation_changed'),error=>error.message==='template270_native_prebuild_or_reference'&&template270NativeFailureDiagnostic(error)===null);
});
test('declaration hashes locate commands, files and repeated systemd properties without exposing values',()=>{
 const secret='SECRET_SENTINEL_ENV_ARGV_PATH',unit=secret+'.service',file='/run/systemd/transient/'+secret;
 const args=['show',unit,'--property='+TEMPLATE270_UNIT_DECLARATION_PROPERTIES.join(',')];
 const raw='Id='+unit+'\nEnvironment='+secret+'\nExecStart='+secret+'\nExecStart=second\n'+secret+'='+secret+'\nActiveState=inactive\n';
 const next=raw.replace('ActiveState=inactive','ActiveState=active').replace('ExecStart=second','ExecStart=third');
 const digest=value=>createHash('sha256').update(value).digest('hex');
 const project=text=>template270NativeDeclarationProjection([['/usr/bin/systemctl',args,digest(text)],[file,digest(text)]],template270NativeCommandProjection(args,text));
 const before=project(raw),after=project(next),report=template270NativeDeclarationDifference(before,after),serialized=JSON.stringify(report);
 assert.equal(report.parseComplete,true);assert.equal(report.orderChanged,false);assert.equal(report.recordSequenceChanged,true);
 assert.deepEqual(report.changes.map(row=>row.category),['command','filesystem','systemd-property','systemd-property']);
 assert.deepEqual(report.changes.filter(row=>row.category==='systemd-property').map(row=>row.property),['ActiveState','ExecStart']);
 assert.equal(report.changes[1].pathSha256,digest(file));assert.equal(report.changes[2].unitSha256,digest(unit));
 assert.equal(serialized.includes(secret),false);assert.equal(serialized.includes('/run/'),false);assert.equal(serialized.includes('second'),false);
 const unknown=project(next.replace(secret+'='+secret,secret+'=changed'));
 assert.equal(template270NativeDeclarationDifference(after,unknown).changes.some(row=>row.property==='other'),true);
});
test('diagnostic parsing records incomplete blocks and preserves duplicate and order-only evidence',()=>{
 const args=['show','a.service','b.service','--property='+TEMPLATE270_UNIT_DECLARATION_PROPERTIES.join(',')];
 const raw='Id=a.service\nDescription=[unprintable]\nExecStart=first\nExecStart=second\n\nId=b.service\nActiveState=inactive\n';
 const complete=template270NativeCommandProjection(args,raw);assert.equal(complete.parseComplete,true);
 for(const malformed of ['ActiveState=active\n','Id=a.service\nId=b.service\n','Id=unknown.service\n',raw+'\nId=a.service\n']){
  const partial=template270NativeCommandProjection(args,malformed);assert.equal(partial.parseComplete,false);assert.equal(partial.omittedBlocks>0,true);
 }
 const single=template270NativeCommandProjection(args,'Id=a.service\n');assert.equal(single.parseComplete,false);
 const file='/run/synthetic',records=[[file,h],[file,'b'.repeat(64)],['/run/other',h]];
 const before=template270NativeDeclarationProjection(records),after=template270NativeDeclarationProjection([...records].reverse());
 const difference=template270NativeDeclarationDifference(before,after);assert.equal(difference.orderChanged,true);assert.equal(difference.recordSequenceChanged,true);
 assert.equal(difference.changes[0].beforeCount,2);assert.equal(difference.changes[0].afterCount,2);
 const unique=template270NativeDeclarationProjection([records[0],records[2]]),reorder=template270NativeDeclarationProjection([records[2],records[0]]);
 assert.deepEqual(template270NativeDeclarationDifference(unique,reorder).changes,[]);assert.equal(template270NativeDeclarationDifference(unique,reorder).orderChanged,true);
});
test('diagnostic report caps bytes and component changes while private observations cannot be supplied',()=>{
 const first=observation(),second=structuredClone(first);second.declarations='b'.repeat(64);
 const a=Array.from({length:300},(_,i)=>['/run/private-'+i,h]),b=a.map(([file])=>[file,'b'.repeat(64)]);
 const before=template270NativeDeclarationProjection(a),after=template270NativeDeclarationProjection(b);
 const report=JSON.parse(template270NativeStableDifference(template270NativeStable(first),template270NativeStable(second),'observation_changed',
  {beforeDeclarations:before,afterDeclarations:after}));
 assert.equal(Buffer.byteLength(JSON.stringify(report))<=16384,true);assert.equal(report.declarations.omittedChanges>172,true);
 assert.equal(report.declarations.changes.length+report.declarations.omittedChanges,300);
 assert.equal(JSON.stringify(report).includes('/run/private-'),false);
 // These arbitrary properties never become the collector's private association.
 first.diagnostic=before;second.diagnostic=after;
 assert.throws(()=>assertTemplate270NativeStable(first,second,'observation_changed'),error=>{
  assert.deepEqual(JSON.parse(template270NativeFailureDiagnostic(error)).declarations,{changed:true,available:false});return true;
 });
 const poisoned=structuredClone(before);poisoned.records[0].key='Environment=SECRET_SENTINEL';
 assert.throws(()=>template270NativeDeclarationDifference(poisoned,after),/diagnostic_shape/u);
 assert.throws(()=>template270NativeStableDifference(first,second,'SECRET_SENTINEL'),/diagnostic_reason/u);
});
test('native read cannot accept caller-supplied lock or facts, and leaves V1 unqualified',()=>{
 assert.equal(TEMPLATE270_PRODUCTION_BINDING,null);
 assert.throws(()=>readTemplate270NativeClosure({},new Proxy({}, {get(){assert.fail('untrusted state read');}})),/history_lock_required/);
 for(const suffix of ['', '-policy','-proc','-files','-pm2','-process','-job'])assert.equal(toolOnlySourcePath('scripts/application-release-template270-native'+suffix+'.mjs'),true);
});
test('machine unit inventory uses the complete fixed query and keeps every declaration reference field',()=>{
 assert.deepEqual(TEMPLATE270_UNIT_INVENTORY_ARGS,['show','--all','--no-pager','--property=Id','*.service','*.timer','*.path','*.socket']);
 assert.equal(Object.isFrozen(TEMPLATE270_UNIT_INVENTORY_ARGS),true);
 assert.deepEqual(TEMPLATE270_UNIT_DECLARATION_PROPERTIES,['Id','Description','ExecStart','ExecStartPre','ExecStartPost','ExecStop','ExecStopPost','ExecReload',
  'WorkingDirectory','RootDirectory','Environment','EnvironmentFiles','FragmentPath','DropInPaths','ActiveState','SubState']);
});

test('machine unit inventory preserves escaped names and canonicalizes the complete set before hashing',()=>{
 const units=['z.timer','user@1000.service','a.path','dbus.socket','systemd-fsck@dev-disk-by\\x2duuid.service','caps:A_B.service'];
 const text=units.map(unit=>'Id='+unit).join('\n\n')+'\n',expected=[...units].sort();
 const first=template270UnitInventory(text),second=template270UnitInventory([...units].reverse().map(unit=>'Id='+unit).join('\n')+'\n');
 assert.deepEqual(first,{units:expected,sha256:nativeDigest(expected)});assert.deepEqual(second,first);
 assert.equal(Object.isFrozen(first),true);assert.equal(Object.isFrozen(first.units),true);
 assert.notEqual(template270UnitInventory('Id=other.service\n'+text).sha256,first.sha256);
});

test('multiline descriptions cannot invent unit IDs and the raw listing retains references hidden by show',()=>{
 const description='diagnostic line\ncontinuation(with-parentheses)\nthird line';
 const human='diagnostic.service loaded active running '+description+'\nother.timer loaded inactive dead timer\n';
 const legacy=human.split('\n').filter(line=>line.trim()).map(line=>line.trim().split(/\s+/u)[0]);
 assert.equal(legacy.length,4);assert.ok(legacy.some(unit=>!/^[A-Za-z0-9@_.:\\-]+$/u.test(unit)));
 assert.throws(()=>template270UnitInventory(human),{message:'template270_native_unit_inventory'});
 assert.deepEqual(template270UnitInventory('Id=other.timer\n\nId=diagnostic.service\n').units,['diagnostic.service','other.timer']);
 const shown='Id=diagnostic.service\nDescription=[unprintable]\nExecStart=/usr/bin/true\n';
 assert.doesNotThrow(()=>assertNoTemplate270Reference(shown));
 assert.doesNotThrow(()=>assertNoTemplate270Reference(human));
 for(const reference of [P.directory,P.target]){
  const hidden=human.replace(description,description+'\n'+reference);
  assert.throws(()=>assertNoTemplate270Reference(hidden),{message:'template270_native_candidate_reference_present'});
  assert.deepEqual(template270UnitInventory('Id=diagnostic.service\nId=other.timer\n').units,['diagnostic.service','other.timer']);
 }
 // The reference check runs on the raw input before an unknown record can be rejected or removed.
 assert.throws(()=>template270UnitInventory('Description='+P.target+'\nId=clean.service\n'),{message:'template270_native_candidate_reference_present'});
});

test('unit inventory rejects malformed, unknown, dirty, duplicate and unbounded records without trimming',()=>{
 for(const value of [undefined,null,Buffer.from('Id=a.service\n'),42,'','\n\n',' ','Id=','Id=.service','Id=a.target','Id=a.mount',
  'Id=a.SERVICE','Names=a.service','a.service','Id=a.service extra','Id=a.service\r\n',' Id=a.service','Id=a.service ',
  'Id=a.service\n \n','Id=a.service\nDescription=one\ncontinued description\n','Id=a.service\0','Id=a.service\u2028',
  'Id=/a.service','Id=*.service','Id=é.service','Id=a.service\nId=a.service\n','Id=a.service\n\nId=a.service\n']){
  assert.throws(()=>template270UnitInventory(value),{message:'template270_native_unit_inventory'});
 }
 const bounded=Array.from({length:4095},(_,i)=>'Id=unit-'+i+'.service').join('\n')+'\n';
 assert.equal(template270UnitInventory(bounded).units.length,4095);
 assert.throws(()=>template270UnitInventory(bounded+'Id=unit-4095.service\n'),{message:'template270_native_unit_inventory'});
});

function publisherFixture(){
 const target='a'.repeat(40),baseline='b'.repeat(40),source='/var/lib/faolla-online-code/'+target,unit='faolla-application-publish-'+target+'.service',entry=source+'/scripts/application-release-publish.mjs';
 const show=(action,pid)=>'{ path=/usr/bin/node ; argv[]=/usr/bin/node '+entry+' '+action+' '+target+' '+baseline+' ; ignore_errors=no ; start_time=[n/a] ; stop_time=[n/a] ; pid='+pid+' ; code=(null) ; status=0/0 }';
 const fields=Object.fromEntries(TEMPLATE270_PUBLISHER_PROPERTIES.map(k=>[k,'']));Object.assign(fields,{Id:unit,LoadState:'loaded',Type:'oneshot',ActiveState:'activating',SubState:'start',Transient:'yes',
  MainPID:'100',ControlPID:'0',ControlGroup:'/system.slice/'+unit,WorkingDirectory:source,Restart:'no',KillMode:'control-group',ExecStart:show('run',100),ExecStopPost:show('recover',0)});
 const fact={uid:0,executable:'/usr/bin/node',cwd:source,startTicks:'42'};
 return {context:{lane:'stage-application',target},baseline,source,jobs:'12 '+unit+' start running\n',fields,
  caller:{...fact,pid:101,parentPid:100,commandLine:['/usr/bin/node',source+'/scripts/online-traffic-release.mjs','stage-application',target,baseline]},
  parent:{...fact,pid:100,parentPid:1,commandLine:['/usr/bin/node',entry,'run',target,baseline]},
  callerCgroup:'1:name=systemd:/system.slice/'+unit+'\n2:cpu,cpuacct:/other-controller-path\n',parentCgroup:'1:name=systemd:/system.slice/'+unit+'\n2:cpu,cpuacct:/different-controller-path\n'};
}
const jobInput=f=>({...f,unitText:Object.entries(f.fields).map(([k,v])=>k+'='+v).join('\n')+'\n'});
test('only the exact running stage publisher job is admitted through its real ancestry, unit and systemd cgroup',()=>{
 const f=publisherFixture();assert.equal(assertTemplate270PublisherJob(jobInput(f)).id,'12');
 const v2=structuredClone(f);v2.callerCgroup=v2.parentCgroup='0::'+f.fields.ControlGroup+'\n';assert.equal(assertTemplate270PublisherJob(jobInput(v2)).unit,f.fields.Id);
 assert.equal(template270PublisherJob('',{lane:'tool-preparation',target:f.context.target}),null);
 for(const mutate of [v=>v.context.lane='tool-preparation',v=>v.jobs=v.jobs.replace('running','waiting'),v=>v.jobs=v.jobs.replace('start','stop'),v=>v.jobs+=v.jobs,
  v=>v.jobs=v.jobs.replace(v.context.target,'c'.repeat(40)),v=>v.parent.pid=999,v=>v.parent.parentPid=2,v=>v.caller.parentPid=999,v=>v.caller.uid=1001,
  v=>v.caller.commandLine[2]='finish-stage',v=>v.parent.commandLine[2]='recover',v=>v.parent.cwd='/tmp',v=>v.parent.executable='/other/node',v=>v.parent.startTicks='0',
  v=>v.callerCgroup='1:name=systemd:/other\n',v=>v.parentCgroup+='0::'+v.fields.ControlGroup+'\n',
  v=>v.fields.Type='simple',v=>v.fields.Transient='no',v=>v.fields.ActiveState='active',v=>v.fields.SubState='running',v=>v.fields.MainPID='999',v=>v.fields.ControlPID='100',
  v=>v.fields.ExecStartPre='/bin/true',v=>v.fields.EnvironmentFiles='/tmp/env',v=>v.fields.User='root',v=>v.fields.ExecStart+=' '+v.fields.ExecStart,
  v=>v.fields.ExecStart=v.fields.ExecStart.replace('ignore_errors=no','ignore_errors=yes'),v=>v.fields.ExecStart=v.fields.ExecStart.replace(' run ',' recover '),
  v=>v.fields.ExecStopPost=v.fields.ExecStopPost.replace(' recover ',' run '),v=>delete v.fields.ExecStopPost]){
  const bad=structuredClone(f);mutate(bad);assert.throws(()=>assertTemplate270PublisherJob(jobInput(bad)));
 }
 for(const text of ['','1:cpu:/system.slice/anything\n','1:name=systemd:/one\n2:name=systemd:/one\n','0::/one\n0::/one\n'])assert.throws(()=>template270SystemdCgroup(text));
});
test('systemd show may omit only the five empty structured arrays, preserving every required field and command',()=>{
 const empty=['EnvironmentFiles','ExecStartPre','ExecStartPost','ExecStop','ExecReload'];
 const omitted=publisherFixture();for(const key of empty)delete omitted.fields[key];
 assert.equal(assertTemplate270PublisherJob(jobInput(omitted)).id,'12');
 for(const key of TEMPLATE270_PUBLISHER_PROPERTIES){
  const f=publisherFixture();delete f.fields[key];
  if(empty.includes(key))assert.equal(assertTemplate270PublisherJob(jobInput(f)).id,'12',key);
  else assert.throws(()=>assertTemplate270PublisherJob(jobInput(f)),{message:'template270_native_publisher_unit_fields'},key);
 }
 for(const key of empty){
  const f=structuredClone(omitted);f.fields[key]='/private/unexpected';
  assert.throws(()=>assertTemplate270PublisherJob(jobInput(f)),{message:'template270_native_publisher_unit'},key);
 }
 const unknown=structuredClone(omitted);unknown.fields.Unexpected='';
 assert.throws(()=>assertTemplate270PublisherJob(jobInput(unknown)),{message:'template270_native_publisher_unit_fields'});
 const duplicate=jobInput(omitted);duplicate.unitText+='Id='+omitted.fields.Id+'\n';
 assert.throws(()=>assertTemplate270PublisherJob(duplicate),{message:'template270_native_publisher_unit'});
 const reserved=jobInput(omitted);reserved.unitText+='__proto__=unexpected\n';
 assert.throws(()=>assertTemplate270PublisherJob(reserved),{message:'template270_native_publisher_unit_fields'});
});
test('publisher identity failures use distinct fixed codes without reflecting observed values',()=>{
 for(const [code,mutate]of [
  ['publisher_job_context',v=>v.source='/private/context'],
  ['publisher_caller_command',v=>v.caller.commandLine.push('SECRET=private')],
  ['publisher_parent_command',v=>v.parent.commandLine.push('SECRET=private')],
  ['publisher_unit_fields',v=>v.fields.Secret='private'],
  ['publisher_command_fields',v=>v.fields.ExecStart=v.fields.ExecStart.replace('ignore_errors=no','secret=private')],
  ['publisher_command_fields',v=>v.fields.ExecStart=v.fields.ExecStart.replace(' ; pid=',' ; __proto__=private ; pid=')],
 ]){
  const f=publisherFixture();mutate(f);assert.throws(()=>assertTemplate270PublisherJob(jobInput(f)),{message:'template270_native_'+code});
 }
});
test('native read-only adapters preserve the exact existing collector and process witness implementations',()=>{
 const read=name=>fs.readFileSync(new URL('./'+name,import.meta.url),'utf8');
 const pm2=read('release-toolchain-pm2-observation.mjs'),native=read('application-release-template270-native-pm2.mjs');
 assert.equal(native.slice(native.indexOf('const same='),native.indexOf('export const collectFormalBookingPm2Registry')),
  pm2.slice(pm2.indexOf('const same='),pm2.indexOf('const rawEnvironment=')));
 const formal=/export const collectFormalBookingPm2Registry=[^\n]+/u;assert.equal(native.match(formal)?.[0],pm2.match(formal)?.[0]);
 assert.doesNotMatch(native,/booking-handoff-legacy|bookingLegacyRpcExpected|collectActiveBookingLegacyHost|collectOwnedCiPm2Registry/u);
 const old=read('check-production-runtime-supervision.mjs'),process=read('application-release-template270-native-process.mjs');
 assert.equal(process.slice(process.indexOf('function statIdentity('),process.indexOf('function parseProcStat(')).trim(),
  old.slice(old.indexOf('function statIdentity('),old.indexOf('function linkIdentity(')).trim());
 assert.equal(process.slice(process.indexOf('function parseProcStat(')).trim(),old.slice(old.indexOf('function parseProcStat('),old.indexOf('function captureProcessChain(')).trim());
 assert.doesNotMatch(process,/process\.argv|await main|spawn|from ['"]\./u);
});
test('shared booking and native entries initialize in fresh node-e processes without CLI side effects or cycles',()=>{
 for(const name of ['booking-publication-database','booking-formal-backup','booking-handoff-pending','application-release-template270-native',
  'application-release-template270-native-pm2','application-release-template270-native-process']){
  const uri=new URL('./'+name+'.mjs',import.meta.url).href;
  const result=spawnSync(process.execPath,['--input-type=module','--eval','await import('+JSON.stringify(uri)+')'],{encoding:'utf8',timeout:15000,maxBuffer:262144,windowsHide:true});
  assert.equal(result.error,undefined,name);assert.equal(result.status,0,name+': '+result.stderr);assert.equal(result.stdout,'',name);assert.equal(result.stderr,'',name);
 }
});
test('builtin-only witness equals the original on a real Linux process',{skip:process.platform!=='linux'},async()=>{
 const original=await import('./check-production-runtime-supervision.mjs');
 const actual=captureProcessFact(process.pid),expected=original.captureProcessFact(process.pid);
 // Unit runners can be non-root and use setup-node outside /usr/bin. Compare
 // the observer's real facts without pretending this is a production owner.
 const stable=fact=>{const fields=fact.processIdentity.split(':');assert.equal(fields.length,8);
  return {...fact,processIdentity:[fields[0],fields[2],fields[5],fields[6],fields[7]]};};
 assert.deepEqual(stable(actual),stable(expected));assert.equal(actual.uid,process.getuid());assert.equal(actual.executable,fs.realpathSync(process.execPath));
 if(actual.uid!==0||actual.executable!=='/usr/bin/node')assert.throws(()=>assertSameNodeProcess(actual,expected),/owned_resource_changed/);
 else assertSameNodeProcess(actual,expected);
});
const missing=()=>Object.assign(Error('missing'),{code:'ENOENT'});
function procFixture(){
 const rows=new Map([[100,{birth:'42',state:'S',cwd:P.ownerDirectory,exe:'/usr/bin/node',cmdline:'node\0server\0',maps:'map /usr/bin/node\n',environ:'SAFE=1\0',fds:{3:'socket:[777]'},netns:'123'}],
 [200,{birth:'43',state:'S',cwd:'/other',exe:'/usr/bin/node',cmdline:'node\0worker\0',maps:'map /usr/bin/node\n',environ:'SAFE=1\0',fds:{},netns:'123'}]]);
 let hook=()=>{};const locate=file=>{const m=/^\/proc\/(\d+)(?:\/(.*))?$/u.exec(file);if(!m||!rows.has(Number(m[1])))throw missing();return [rows.get(Number(m[1])),m[2],Number(m[1])];};
 const io={readdirSync(file){hook('list',file);if(file==='/proc')return [...rows.keys()].map(String);const [row,leaf]=locate(file);if(leaf==='fd')return Object.keys(row.fds);throw missing();},
  lstatSync(file){hook('stat',file);const [row,leaf]=locate(file);if(leaf?.startsWith('fd/')&&!Object.hasOwn(row.fds,leaf.slice(3)))throw missing();return {};},
  readlinkSync(file){hook('link',file);const [row,leaf]=locate(file);const result=leaf==='ns/net'?'net:['+row.netns+']':leaf?.startsWith('fd/')?row.fds[leaf.slice(3)]:row[leaf];if(result===undefined)throw missing();return result;},
  readFileSync(file,encoding){hook('read',file);const [row,leaf,pid]=locate(file);let result;
   if(leaf==='stat')result=pid+' (node) '+[row.state,...Array(18).fill('0'),row.birth].join(' ')+'\n';
   else if(leaf==='net/tcp')result='header\n 0: 0100007F:0C24 00000000:0000 0A 0:0 00:0 0 0 0 777\n';
   else if(leaf==='net/tcp6')result='header\n';else result=row[leaf];if(result===undefined)throw missing();return encoding?result:Buffer.from(result);
  }};
 return {io,rows,setHook(f){hook=f;}};
}
test('fresh kernel socket tables bind exact birth, namespace and still-open socket FD',()=>{
 const f=procFixture();assert.deepEqual(sampleTemplate270Processes(f.io).sockets,[{family:'tcp',netns:'123',inode:'777',pid:100,birth:'42',port:3108}]);
 for(const mutation of [f=>{f.rows.get(100).fds[3]='socket:[888]';f.rows.get(200).fds[4]='socket:[777]';},f=>f.rows.get(100).birth='44',f=>f.rows.get(100).netns='456']){
  const f=procFixture();f.setHook((action,file)=>{if(action==='read'&&file==='/proc/100/net/tcp'){mutation(f);f.setHook(()=>{});}});
  assert.throws(()=>sampleTemplate270Processes(f.io),/socket_fd_changed|socket_owner_replaced/);
 }
});
test('zero start ticks retain early userspace and kernel threads and sample their namespace',()=>{
 const f=procFixture();f.rows.set(1,{...f.rows.get(200),birth:'0'});
 f.rows.set(2,{...f.rows.get(200),birth:'0',cwd:'/',exe:undefined,cmdline:'',maps:'',environ:''});
 const observed=new Set();f.setHook((action,file)=>observed.add(action+':'+file));
 const result=sampleTemplate270Processes(f.io);
 assert.deepEqual(result.processes.map(p=>[p.pid,p.birth]),[[1,'0'],[2,'0'],[100,'42'],[200,'43']]);
 assert.equal(result.processes[1].cwd,'/');assert.equal(result.processes[1].exe,null);
 assert.deepEqual(result.sockets,[{family:'tcp',netns:'123',inode:'777',pid:100,birth:'42',port:3108}]);
 for(const pid of [1,2])for(const entry of ['read:cmdline','read:maps','read:environ','link:cwd','link:exe','list:fd','link:ns/net']){
  const [action,leaf]=entry.split(':');assert.ok(observed.has(action+':/proc/'+pid+'/'+leaf),pid+' '+leaf);
 }
 for(const family of ['tcp','tcp6'])assert.ok(observed.has('read:/proc/1/net/'+family));
});

test('zero start ticks never exempt kernel-shaped references or unreadable namespaces',()=>{
 for(const leaf of ['cwd','environ','fd','namespace','denied']){
  const f=procFixture(),row=f.rows.get(200);Object.assign(row,{birth:'0',cwd:'/',exe:undefined,cmdline:'',maps:'',environ:''});
  if(leaf==='fd')row.fds[4]=P.directory+'/file';
  else if(leaf==='namespace')row.netns='0';
  else if(leaf==='denied')f.setHook((action,file)=>{if(action==='link'&&file==='/proc/200/ns/net')throw Object.assign(Error('denied'),{code:'EACCES'});});
  else row[leaf]=P.directory+'/file';
  assert.throws(()=>sampleTemplate270Processes(f.io),/candidate_reference_present|network_namespace|denied/,leaf);
 }
});

test('start ticks reject malformed unsigned values and detect changes from zero',()=>{
 for(const value of ['-1','+0','00','01','','0x0','1.0']){
  const f=procFixture();f.rows.get(200).birth=value;assert.throws(()=>sampleTemplate270Processes(f.io),/process_stat/,value);
 }
 for(const kind of ['process','owner','namespace']){
  const f=procFixture(),pid=kind==='owner'?100:kind==='process'?200:1;
  if(pid===1)f.rows.set(1,{...f.rows.get(200)});f.rows.get(pid).birth='0';
  const trigger='/proc/'+pid+(kind==='process'?'/environ':'/net/tcp');
  f.setHook((action,file)=>{if(action==='read'&&file===trigger)f.rows.get(pid).birth='1';});
  assert.throws(()=>sampleTemplate270Processes(f.io),new RegExp(kind==='process'?'process_replaced':kind==='owner'?'socket_owner_replaced':'namespace_changed','u'),kind);
 }
});

test('all executable/process reference surfaces are checked, including environment and mapped/open files',()=>{
 for(const birth of ['43','0'])for(const leaf of ['cwd','exe','cmdline','maps','environ','fd']){
  const f=procFixture();f.rows.get(200).birth=birth;if(leaf==='fd')f.rows.get(200).fds[4]=P.directory+'/file';else f.rows.get(200)[leaf]=P.directory+'/file';
  assert.throws(()=>sampleTemplate270Processes(f.io),/candidate_reference_present/,birth+' '+leaf);
 }
 for(const target of [P.target,P.name,P.target.slice(0,12),P.directory])assert.throws(()=>assertNoTemplate270Reference(Buffer.from('prefix'+target)),/candidate_reference_present/);
});
test('kernel startup metadata binds the real process to its certified source and refuses duplicate or changed fields',()=>{
 const process={name:P.ownerName,pmId:58,cwd:P.ownerDirectory,executable:P.ownerDirectory+'/node_modules/next/dist/bin/next',execMode:'fork_mode',interpreter:'/usr/bin/node',args:['start','-p','3108'],nodeArgs:[]};
 const values={name:process.name,pm_id:'58',pm_cwd:process.cwd,pm_exec_path:process.executable,exec_mode:'fork_mode',exec_interpreter:'/usr/bin/node',args:'start,-p,3108',node_args:'',SECRET:'unlogged'};
 const encode=v=>Buffer.from(Object.entries(v).map(([k,v])=>k+'='+v+'\0').join(''));const bytes=encode(values);
 assert.equal(assertTemplate270ProcessEnvironment(bytes,process),createHash('sha256').update(bytes).digest('hex'));
 for(const key of ['name','pm_id','pm_cwd','pm_exec_path','exec_mode','exec_interpreter','args','node_args']){
  assert.throws(()=>assertTemplate270ProcessEnvironment(encode({...values,[key]:'changed'}),process),/process_startup_binding/);
  assert.throws(()=>assertTemplate270ProcessEnvironment(Buffer.concat([bytes,Buffer.from(key+'=duplicate\0')]),process),/duplicate_process_environment/);
 }
 assert.throws(()=>assertTemplate270ProcessEnvironment(Buffer.from('pm_id=58'),process),/process_environment/);
});
test('permission failures and PID reuse do not become absence; a fully dead stable zombie may be omitted',()=>{
 const denied=procFixture();denied.setHook((action,file)=>{if(file==='/proc/200/environ')throw Object.assign(Error('denied'),{code:'EACCES'});});assert.throws(()=>sampleTemplate270Processes(denied.io),/denied/);
 const reuse=procFixture();reuse.setHook((action,file)=>{if(file==='/proc/200/environ')reuse.rows.get(200).birth='99';});assert.throws(()=>sampleTemplate270Processes(reuse.io),/process_replaced/);
 const zombie=procFixture();Object.assign(zombie.rows.get(200),{state:'Z',cmdline:'',maps:'',environ:'',cwd:undefined,exe:undefined});assert.equal(sampleTemplate270Processes(zombie.io).processes.length,1);
 const live=procFixture();live.rows.get(200).cwd=undefined;assert.throws(()=>sampleTemplate270Processes(live.io));
});
test('streamed source hashing accepts real >32 MiB artifacts and detects concurrent replacement',t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'template270-hash-')),file=path.join(root,'library.node');
 t.after(()=>{assert.ok(path.basename(root).startsWith('template270-hash-'));fs.rmSync(root,{recursive:true});});
 const bytes=Buffer.alloc(33*1024**2,27);fs.writeFileSync(file,bytes);const checkPath=()=>{};
 assert.equal(hashTemplate270File(file,{checkPath}).digest,createHash('sha256').update(bytes).digest('hex'));
 assert.equal(hashTemplate270File(file,{checkPath,gitBlob:true}).digest,createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'));
 let mutated=false;const io={...fs,readSync(...args){const result=fs.readSync(...args);if(!mutated){mutated=true;fs.appendFileSync(file,'extra');}return result;}};
 assert.throws(()=>hashTemplate270File(file,{checkPath,io}),/source_file_grew|source_file_changed/);
});
function dependencyFixture(t){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'template270-dependencies-')),directory=root+'/node_modules';
 t.after(()=>{assert.ok(path.basename(root).startsWith('template270-dependencies-'));fs.rmSync(root,{recursive:true});});
 for(const name of ['@esbuild/linux-x64/bin','esbuild/bin','.bin'])fs.mkdirSync(directory+'/'+name,{recursive:true,mode:0o700});
 const first=directory+'/@esbuild/linux-x64/bin/esbuild',second=directory+'/esbuild/bin/esbuild';
 fs.writeFileSync(first,'exact synthetic executable\n',{mode:0o700});fs.linkSync(first,second);fs.symlinkSync('../esbuild/bin/esbuild',directory+'/.bin/esbuild');
 const checkPath=(file,kind='directory')=>{assert.ok(file===directory||file.startsWith(directory+'/'));const st=fs.lstatSync(file);
  assert.equal(st.isSymbolicLink(),false);assert.equal(kind==='file'?st.isFile():st.isDirectory(),true);assert.equal(st.uid,process.getuid());assert.equal(st.mode&0o022,0);};
 return {root,directory,first,second,checkPath};
}
function originalDependencyDigest(directory){
 const hash=createHash('sha256');const walk=(folder,prefix='')=>{for(const name of fs.readdirSync(folder).sort()){
  const file=folder+'/'+name,key=prefix?prefix+'/'+name:name,st=fs.lstatSync(file);
  if(st.isSymbolicLink())hash.update(JSON.stringify([key,'link',fs.readlinkSync(file)]));
  else if(st.isDirectory()){hash.update(JSON.stringify([key,'directory',st.mode&0o777]));walk(file,key);}
  else hash.update(JSON.stringify([key,'file',st.mode&0o777,createHash('sha256').update(fs.readFileSync(file)).digest('hex')]));
 }};walk(directory);return hash.digest('hex');
}
test('real internal dependency hardlinks retain the original per-path digest; source files still require one link',{skip:process.platform!=='linux'},t=>{
 const f=dependencyFixture(t);assert.equal(fs.lstatSync(f.first).nlink,2);assert.equal(fs.lstatSync(f.first).ino,fs.lstatSync(f.second).ino);
 assert.equal(hashTemplate270Dependencies(f.directory,{checkPath:f.checkPath}),originalDependencyDigest(f.directory));
 assert.throws(()=>hashTemplate270File(f.first,{checkPath:f.checkPath}),/source_file_size/);
 assert.throws(()=>hashTemplate270File(f.first,{checkPath:f.checkPath,gitBlob:true}),/source_file_size/);
 fs.linkSync(f.first,f.root+'/outside');assert.equal(fs.lstatSync(f.first).nlink,3);
 assert.throws(()=>hashTemplate270Dependencies(f.directory,{checkPath:f.checkPath}),/dependency_external_hardlink/);
});
test('dependency content, inode cohort and late external-link drift refuse a real filesystem sample',{skip:process.platform!=='linux'},t=>{
 for(const kind of ['content','replacement','late-external']){
  const f=dependencyFixture(t);let changed=false,rootReads=0;const io={...fs};
  if(kind==='late-external')io.lstatSync=(file,...args)=>{
   if(file===f.directory&&++rootReads===3){changed=true;fs.linkSync(f.first,f.root+'/outside');}
   return fs.lstatSync(file,...args);
  };
  else io.readSync=(...args)=>{const count=fs.readSync(...args);if(!changed){changed=true;
   if(kind==='content')fs.appendFileSync(f.first,'changed');
   else{fs.unlinkSync(f.second);fs.writeFileSync(f.second,'exact synthetic executable\n',{mode:0o700});}
  }return count;};
  assert.throws(()=>hashTemplate270Dependencies(f.directory,{checkPath:f.checkPath,io}),/source_file_grew|source_file_changed|dependency_changed|dependency_hardlink_changed/,kind);
  assert.equal(changed,true,kind);
 }
});
test('real private sidecar fsync and atomic directory commit preserve interrupted evidence and never overwrite',{skip:process.platform!=='linux'},t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'template270-store-'));fs.chmodSync(root,0o700);
 t.after(()=>{assert.ok(path.basename(root).startsWith('template270-store-'));fs.rmSync(root,{recursive:true});});
 const parent=path.posix.dirname(P.terminal),map=file=>{
  if(file===path.posix.dirname(parent))return root;
  assert.ok(file===parent||file.startsWith(parent+'/'));return path.join(root,'receipts',file.slice(parent.length));
 };
 const io={...fs};for(const method of ['lstatSync','mkdirSync','readdirSync'])io[method]=(file,...args)=>fs[method](map(file),...args);
 io.openSync=(file,...args)=>fs.openSync(map(file),...args);io.readFileSync=(file,...args)=>fs.readFileSync(typeof file==='number'?file:map(file),...args);
 io.renameSync=(a,b)=>fs.renameSync(map(a),map(b));
 const checkPath=(file,kind='directory')=>{const s=fs.lstatSync(map(file));assert.equal(s.isSymbolicLink(),false);assert.equal(kind==='file'?s.isFile():s.isDirectory(),true);};
 const events=[];io.fsyncSync=fd=>{events.push('fsync');fs.fsyncSync(fd);};
 const storage=template270ReceiptStorage({io,checkPath}),text='{"fixture":"non-authorizing"}\n';storage.prepare(text);
 assert.ok(events.length>=4);assert.equal(fs.existsSync(map(P.terminal)),false);
 const prepared=map(P.terminal+'.preparing'),file=prepared+'/closed.json',original=fs.lstatSync(file);
 assert.equal(fs.readFileSync(file,'utf8'),text);assert.equal(fs.lstatSync(file).mode&0o777,0o600);
 assert.throws(()=>storage.prepare(text),/closure_exists/,'crashed preparation cannot be overwritten');
 // Fail the parent directory flush after rename. The new directory is visible
 // but must still pass an independent successful durability check to be used.
 let renamed=false;const lateIo={...io,renameSync(a,b){io.renameSync(a,b);renamed=true;},fsyncSync(fd){if(renamed)throw Error('commit_parent_flush_failed');io.fsyncSync(fd);}};
 assert.throws(()=>template270ReceiptStorage({io:lateIo,checkPath}).commit(),/commit_parent_flush_failed/);
 assert.equal(fs.existsSync(prepared),false);assert.equal(fs.readFileSync(map(P.terminal)+'/closed.json','utf8'),text);
 assert.equal(fs.lstatSync(map(P.terminal)+'/closed.json').ino,original.ino);
 assert.equal(storage.verifyDurable(text),true);
 const flushFails={...io,fsyncSync(){throw Object.assign(Error('late_flush_failed'),{code:'EIO'});}};
 assert.throws(()=>template270ReceiptStorage({io:flushFails,checkPath}).verifyDurable(text),/late_flush_failed/);
 assert.equal(fs.readFileSync(map(P.terminal)+'/closed.json','utf8'),text,'failed flush retains visible evidence');
 assert.equal(storage.verifyDurable(text),true,'independent successful flush can re-establish durability');
 assert.throws(()=>storage.verifyDurable('replacement'),/durability_bytes_changed/);
 assert.throws(()=>storage.prepare('replacement'),/closure_exists/);
 // A separate fresh store retains partial bytes if writing was interrupted;
 // the production parser cannot turn this into a receipt or a fallback.
 const crashRoot=root+'/crash';fs.mkdirSync(crashRoot,{mode:0o700});
 const crashIo={...io,writeFileSync(fd){fs.writeSync(fd,'{"partial":');throw Error('simulated_power_loss');}};
 const crashMap=file=>map(file).replace(root+'/receipts',crashRoot+'/receipts');
 for(const method of ['lstatSync','mkdirSync','readdirSync'])crashIo[method]=(file,...args)=>fs[method](file===path.posix.dirname(parent)?crashRoot:crashMap(file),...args);
 crashIo.openSync=(file,...args)=>fs.openSync(file===path.posix.dirname(parent)?crashRoot:crashMap(file),...args);
 const crashCheck=(file,kind='directory')=>{const s=fs.lstatSync(file===path.posix.dirname(parent)?crashRoot:crashMap(file));assert.equal(kind==='file'?s.isFile():s.isDirectory(),true);};
 assert.throws(()=>template270ReceiptStorage({io:crashIo,checkPath:crashCheck}).prepare(text),/simulated_power_loss/);
 const partial=fs.readFileSync(crashMap(P.terminal+'.preparing')+'/closed.json','utf8');assert.equal(partial,'{"partial":');assert.throws(()=>JSON.parse(partial));
 assert.equal(fs.existsSync(crashMap(P.terminal)),false);
});
// spawn does not confirm that fixture code ran successfully. Establish that
// this disposable child reached it, and report early failure without exposing
// inherited environment, argv or raw stderr. The sampler is still called once.
function nativeReferenceChild(script,{executable=process.execPath,timeoutMs=10000}={}){
 const child=spawn(executable,['-e',script],{env:{...process.env,TEMPLATE270_TEST_REFERENCE:P.directory},stdio:['ignore','pipe','pipe'],windowsHide:true});
 let closed=false,spawnCode=null,exitCode=null,exitSignal=null,stderrBytes=0;
 const stderrHash=createHash('sha256');child.stderr?.on('data',bytes=>{stderrBytes+=bytes.length;stderrHash.update(bytes);});
 child.on('error',error=>{spawnCode=/^[A-Z][A-Z0-9_]{0,40}$/u.test(error.code??'')?error.code:'unknown';});
 child.on('exit',(code,signal)=>{exitCode=code;exitSignal=signal;});
 const close=new Promise(resolve=>child.once('close',()=>{closed=true;resolve();}));
 const failure=reason=>new Error('native_test_child_'+reason+' '+JSON.stringify({spawnCode,exitCode,exitSignal,stderrBytes,stderrSha256:stderrHash.copy().digest('hex')}));
 const ready=new Promise((resolve,reject)=>{
  let received='',settled=false;
  const finish=error=>{
   if(settled)return;settled=true;clearTimeout(timer);child.stdout?.off('data',data);child.off('error',errorEvent);child.off('exit',exitEvent);
   if(error)reject(error);else resolve();
  };
  const data=bytes=>{
   received+=bytes.toString('utf8');if(!'ready\n'.startsWith(received))finish(failure('invalid_ready'));
   else if(received==='ready\n')finish();
  };
  const errorEvent=()=>finish(failure('spawn_failed')),exitEvent=()=>finish(failure('exited_before_ready'));
  const timer=setTimeout(()=>finish(failure('ready_timeout')),timeoutMs);
  child.stdout?.on('data',data);child.once('error',errorEvent);child.once('exit',exitEvent);
 });
 return {child,ready,async dispose(){
  if(!closed&&child.pid&&child.exitCode===null&&child.signalCode===null)child.kill('SIGKILL');
  let timer;
  try{await Promise.race([close,new Promise((_,reject)=>{timer=setTimeout(()=>reject(failure('close_timeout')),10000);})]);}
  finally{clearTimeout(timer);}
  assert.equal(closed,true,'owned child must be reaped');
 }};
}
test('real child fixture fails explicitly if the process exits before readiness',async t=>{
 const fixture=nativeReferenceChild('process.exit(23)');t.after(()=>fixture.dispose());
 await assert.rejects(fixture.ready,error=>{assert.match(error.message,/native_test_child_exited_before_ready/u);assert.match(error.message,/"exitCode":23/u);return true;});
});
test('real child fixture reports spawn failure and observes close',async t=>{
 const missingExecutable=path.join(os.tmpdir(),'template270-missing-executable-'+createHash('sha256').update(String(process.pid)+String(Date.now())).digest('hex'));
 assert.equal(fs.existsSync(missingExecutable),false);
 const fixture=nativeReferenceChild('',{executable:missingExecutable});t.after(()=>fixture.dispose());
 await assert.rejects(fixture.ready,error=>{assert.match(error.message,/native_test_child_spawn_failed/u);assert.match(error.message,/"spawnCode":"ENOENT"/u);return true;});
});
test('real child fixture times out absent readiness and cleanup waits for close',async t=>{
 const fixture=nativeReferenceChild('setInterval(()=>{},1000)',{timeoutMs:100});t.after(()=>fixture.dispose());
 await assert.rejects(fixture.ready,/native_test_child_ready_timeout/u);
 await fixture.dispose();assert.notEqual(fixture.child.signalCode??fixture.child.exitCode,null);
});
test('real Linux child references are observed without signals from the sampler',{skip:process.platform!=='linux'},async t=>{
 const script="setInterval(()=>{},1000);process.stdout.write('ready\\n')",fixture=nativeReferenceChild(script),child=fixture.child;
 t.after(()=>fixture.dispose());await fixture.ready;
 assert.equal(child.exitCode,null);assert.equal(child.signalCode,null);
 const before=captureProcessFact(child.pid);assert.equal(before.parentPid,process.pid);
 assert.deepEqual(before.commandLine,[process.execPath,'-e',script]);
 assert.equal(fs.readFileSync('/proc/'+child.pid+'/environ').includes(Buffer.from('TEMPLATE270_TEST_REFERENCE='+P.directory+'\0')),true,'live child must retain the exact startup environment reference');
 const io={...fs,readdirSync(file,...rest){return file==='/proc'?[String(child.pid)]:fs.readdirSync(file,...rest);}};
 assert.throws(()=>sampleTemplate270Processes(io),/candidate_reference_present/);
 const after=captureProcessFact(child.pid);assert.equal(after.startTicks,before.startTicks);assert.equal(after.parentPid,process.pid);
 assert.equal(child.exitCode,null);assert.equal(child.signalCode,null);
});
