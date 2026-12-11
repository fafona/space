// Disposable GitHub-hosted systemd acceptance. Exercises the pure reader with
// real oneshot ancestry, cgroups and unit declarations; never mints authority.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash,randomBytes} from 'node:crypto';
import {spawn,spawnSync} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {performance} from 'node:perf_hooks';
import {captureProcessFact} from './application-release-template270-native-process.mjs';
import {assertTemplate270PublisherJob,TEMPLATE270_PUBLISHER_PROPERTIES,TEMPLATE270_UNIT_INVENTORY_ARGS,
 TEMPLATE270_UNIT_DECLARATION_PROPERTIES,template270UnitInventory} from './application-release-template270-native-job.mjs';
import {assertNoTemplate270Reference} from './application-release-template270-native-proc.mjs';
import {TEMPLATE270_NATIVE as P} from './application-release-template270-native-policy.mjs';
import {completeSystemdJobArguments} from './release-toolchain-systemd-job-arguments.mjs';

const ROOT='/var/lib/faolla-online-code';
const MODULES=['application-release-template270-native-job-kernel.mjs','application-release-template270-native-job.mjs',
 'application-release-template270-native-policy.mjs','ordinary-unpublished-template-closure-policy.mjs','application-release-template270-native-process.mjs',
 'application-release-template270-native-proc.mjs','release-toolchain-systemd-job-arguments.mjs'];
const MARKERS=['ready','go-positive','positive-observation.json','positive.json','go-negative','accepted.json','recovered','failed.json'];
const COMMAND_FIELDS=['path','argv[]','ignore_errors','start_time','stop_time','pid','code','status'];
const EMPTY_ARRAY_FIELDS=['EnvironmentFiles','ExecStartPre','ExecStartPost','ExecStop','ExecReload'];
const FAILURE_REASONS=['systemd_cgroup','queued_systemd_job','publisher_job_context','publisher_process','publisher_ancestry',
 'publisher_caller_command','publisher_parent_command','publisher_unit','publisher_unit_fields','publisher_unit_command','publisher_command_fields','publisher_cgroup',
 'ci_idle_timeout','ci_idle_read_failed','ci_idle_observation','ci_unit_inventory_shape','unit_inventory','candidate_reference_present']
 .map(reason=>'template270_native_'+reason);
const enumeration=(value,allowed)=>allowed.includes(value)?value:'unexpected';
function fields(text,separator,allowed){
 const values=new Map();let malformed=0,unknown=0,duplicates=0;
 for(const row of typeof text==='string'&&text.length<256*1024?text.trimEnd().split(separator):[]){
  if(!row)continue;const at=row.indexOf('=');if(at<1){malformed++;continue;}
  const key=row.slice(0,at);if(!allowed.includes(key)){unknown++;continue;}
  if(values.has(key))duplicates++;else values.set(key,row.slice(at+1));
 }
 return {values,shape:{present:allowed.filter(key=>values.has(key)),missing:allowed.filter(key=>!values.has(key)),unknown,duplicates,malformed}};
}
function commandShape(text,argv,pid){
 const framed=typeof text==='string'&&text.startsWith('{ ')&&text.endsWith(' }');
 const result=fields(framed?text.slice(2,-2):'', ' ; ',COMMAND_FIELDS),value=result.values;
 return {framed,...result.shape,pathMatches:value.get('path')==='/usr/bin/node',argvMatches:value.get('argv[]')===argv.join(' '),
  ignoreErrorsNo:value.get('ignore_errors')==='no',pidMatches:value.get('pid')===String(pid),codeNull:value.get('code')==='(null)',
  statusZero:value.get('status')==='0/0',startTimeBracketed:/^\[[^\r\n]*\]$/u.test(value.get('start_time')??''),stopTimeNotStarted:value.get('stop_time')==='[n/a]'};
}
function processShape(value,argv,source){
 const command=Array.isArray(value?.commandLine)?value.commandLine:[];
 return {pidValid:Number.isSafeInteger(value?.pid)&&value.pid>1,parentPidValid:Number.isSafeInteger(value?.parentPid)&&value.parentPid>0,
  uidRoot:value?.uid===0,birthValid:/^[1-9][0-9]*$/u.test(value?.startTicks??''),cwdMatches:value?.cwd===source,
  executableMatches:value?.executable==='/usr/bin/node',argvLength:Math.min(command.length,64),argvMatches:argv.map((part,index)=>command[index]===part)};
}
function cgroupShape(text,expected){
 const rows=typeof text==='string'&&text.length<65536?text.trimEnd().split('\n'):[];
 const parsed=rows.map(row=>/^(0|[1-9][0-9]*):([^:]*):(\/[^\0\r\n]*)$/u.exec(row));
 const selected=parsed.filter(row=>row&&(row[1]==='0'&&row[2]===''||row[1]!=='0'&&row[2]==='name=systemd'));
 return {rowCount:rows.length,malformed:parsed.filter(row=>!row).length,unified:parsed.filter(row=>row&&row[1]==='0'&&row[2]==='').length,
  systemdV1:parsed.filter(row=>row&&row[1]!=='0'&&row[2]==='name=systemd').length,authorityCount:selected.length,
  authorityMatches: selected.length===1&&selected[0][3]===expected};
}
// Diagnostic-only projection. All text is reduced to fixed field names,
// bounded counts, known enums or comparison booleans. Never export raw argv,
// environment, cgroup paths, unit text, unknown keys or exception messages.
export function template270PublisherJobDiagnostic(observation){
 const {context={},baseline,source,jobs:jobText,unitText,caller,parent,callerCgroup,parentCgroup}=observation;
 const unit='faolla-application-publish-'+context.target+'.service',entry=source+'/scripts/application-release-publish.mjs';
 const run=['/usr/bin/node',entry,'run',context.target,baseline],recover=['/usr/bin/node',entry,'recover',context.target,baseline];
 const stage=['/usr/bin/node',source+'/scripts/online-traffic-release.mjs','stage-application',context.target,baseline];
 const properties=fields(unitText,'\n',TEMPLATE270_PUBLISHER_PROPERTIES),value=properties.values;
 const expected={Id:unit,LoadState:'loaded',Type:'oneshot',ActiveState:'activating',SubState:'start',Transient:'yes',MainPID:String(parent?.pid),ControlPID:'0',
  ControlGroup:'/system.slice/'+unit,WorkingDirectory:source,RootDirectory:'',User:'',Group:'',Restart:'no',KillMode:'control-group'};
 const rows=typeof jobText==='string'&&jobText.length<65536?jobText.trim().split('\n').filter(Boolean):[];
 return {kind:'template270-native-publisher-job-structure-v1',publicationAuthority:false,
  context:{stage:context.lane==='stage-application',targetShape:/^[a-f0-9]{40}$/u.test(context.target??''),baselineShape:/^[a-f0-9]{40}$/u.test(baseline??''),
   distinctTargets:context.target!==baseline,sourceMatches:source===ROOT+'/'+context.target},
  jobs:{rowCount:rows.length,rows:rows.slice(0,32).map(row=>{const parts=row.trim().split(/\s+/u);return {columns:parts.length,idPositive:/^[1-9][0-9]*$/u.test(parts[0]),unitMatches:parts[1]===unit,
   type:enumeration(parts[2],['start','stop','restart','reload','reload-or-start','verify-active','nop']),state:enumeration(parts[3],['running','waiting'])};})},
  unit:{...properties.shape,bindings:Object.fromEntries(Object.entries(expected).map(([key,wanted])=>[key,value.get(key)===wanted])),
   emptyArrays:Object.fromEntries(EMPTY_ARRAY_FIELDS.map(key=>[key,!value.has(key)?'omitted':value.get(key)===''?'empty':'nonempty'])),
   execStart:commandShape(value.get('ExecStart'),run,parent?.pid),execStopPost:commandShape(value.get('ExecStopPost'),recover,0)},
  caller:processShape(caller,stage,source),parent:processShape(parent,run,source),
  ancestry:{directParent:caller?.parentPid===parent?.pid,systemdParent:parent?.parentPid===1,distinct:caller?.pid!==parent?.pid},
  callerCgroup:cgroupShape(callerCgroup,'/system.slice/'+unit),parentCgroup:cgroupShape(parentCgroup,'/system.slice/'+unit)};
}
export function template270PublisherJobFailure(error){
 const reason=FAILURE_REASONS.includes(error?.message)?error.message:'fixture_rejected';
 return {kind:'template270-native-publisher-job-failure-v1',publicationAuthority:false,reason,
  errorCode:enumeration(error?.code,['ERR_ASSERTION','ENOENT','EACCES','EPERM','ETIMEDOUT']),
  errorType:enumeration(error?.name,['Error','AssertionError','TypeError','SyntaxError','RangeError'])};
}
function guard(){
 assert.equal(process.platform,'linux');assert.equal(process.getuid(),0);assert.equal(process.execPath,'/usr/bin/node');
 assert.equal(process.version,'v20.20.1');assert.equal(process.env.GITHUB_ACTIONS,'true');
 assert.equal(process.env.RUNNER_ENVIRONMENT,'github-hosted');assert.equal(process.env.FAOLLA_TEMPLATE270_NATIVE_CI,'1');
 for(const name of ['/root/.pm2/pm2.pid','/var/lib/faolla-online-release/active.json','/www/wwwroot/merchant-space.current'])assert.equal(fs.existsSync(name),false,name);
 assert.equal(fs.readFileSync('/proc/1/comm','utf8').trim(),'systemd');
}
function command(program,args,timeout=10000,killSignal='SIGTERM'){
 const result=spawnSync(program,completeSystemdJobArguments(program,args),{encoding:'utf8',timeout,killSignal,maxBuffer:256*1024,env:{PATH:'/usr/bin:/bin',LANG:'C',LC_ALL:'C'}});
 assert.equal(result.error,undefined,'fixture command did not complete');
 assert.equal(result.status,0,'fixture command failed: '+program+' '+args[0]);
 return result.stdout;
}
const systemctl=args=>command('/usr/bin/systemctl',args);
const jobs=()=>systemctl(['list-jobs','--no-legend','--no-pager']);
const show=unit=>systemctl(['show',unit,'--no-pager','--all','--property='+TEMPLATE270_PUBLISHER_PROPERTIES.join(',')]);
const MULTILINE_DESCRIPTION='Faolla isolated publisher\ncontinuation(with-parentheses)\nthird description line';
export function template270UnitInventoryDiagnostic({inventory,unit,declaration,listing}){
 const legacy=listing.split('\n').filter(line=>line.trim()).map(line=>line.trim().split(/\s+/u)[0]);
 return {kind:'template270-native-unit-inventory-diagnostic-v1',publicationAuthority:false,unitCount:inventory.units.length,
  checks:{ownedIdObserved:inventory.units.includes(unit),showDescriptionUnprintable:declaration.split('\n').includes('Description=[unprintable]'),
   multilineDescriptionObserved:MULTILINE_DESCRIPTION.split('\n').every(part=>listing.includes(part)),legacyOwnedIdObserved:legacy.includes(unit),
   legacyContinuationRejected:legacy.length>1&&legacy.some(name=>!/^[A-Za-z0-9@_.:\\-]+$/u.test(name))},descriptionScanned:false,descriptionReferenceRejected:false};
}
function acceptUnitInventory(unit,evidence){
 const inventory=template270UnitInventory(systemctl(TEMPLATE270_UNIT_INVENTORY_ARGS));
 const declaration=systemctl(['show',unit,'--property='+TEMPLATE270_UNIT_DECLARATION_PROPERTIES.join(',')]);
 const listing=systemctl(['list-units',unit,'--all','--plain','--no-legend','--no-pager','--type=service,timer,path,socket']);
 const report=template270UnitInventoryDiagnostic({inventory,unit,declaration,listing});
 try{
  assertNoTemplate270Reference(declaration);assertNoTemplate270Reference(listing);report.descriptionScanned=true;
  assert.ok(Object.values(report.checks).every(Boolean),'template270_native_ci_unit_inventory_shape');
  for(const reference of [P.directory,P.target])assert.throws(()=>assertNoTemplate270Reference(listing.replace('third description line','third description line\n'+reference)),
   {message:'template270_native_candidate_reference_present'});
  report.descriptionReferenceRejected=true;
  report.kind='template270-native-unit-inventory-accepted';return report;
 }catch(error){report.failure=template270PublisherJobFailure(error);throw error;}
 finally{
  const file=evidence+'/reports/unit-inventory.json';fs.writeFileSync(file,JSON.stringify(report)+'\n',{flag:'wx',mode:0o644});fs.chmodSync(file,0o644);
 }
}
export const TEMPLATE270_CI_IDLE_TIMEOUT_MS=300000;
function idleQueueShape(text){
 const rows=text.trim().split('\n').filter(Boolean);
 return {rowCount:rows.length,sha256:createHash('sha256').update(text).digest('hex'),rows:rows.slice(0,32).map(row=>{
  const parts=row.trim().split(/\s+/u),kind=parts[1]?.split('.').at(-1);
  return {columns:parts.length,idPositive:/^[1-9][0-9]*$/u.test(parts[0]),unitKind:enumeration(kind,['service','device','mount','automount','swap','target','timer','socket','path','slice','scope']),
   type:enumeration(parts[2],['start','stop','restart','reload','reload-or-start','verify-active','nop']),state:enumeration(parts[3],['running','waiting'])};
 })};
}
// CI readiness only: wait for the real COMPLETE job table to become empty.
// Device jobs may outlive runner startup; 5 minutes is our bounded test budget,
// not a platform promise. Never filter, cancel or stop host jobs. The fresh
// positive fixture and production validator still inspect their complete tables.
// References: systemd 255 systemctl "is-system-running" / systemd.unit job
// timeouts; actions/runner-images ubuntu24/20261129.29 configure-environment.sh.
export async function waitForTemplate270CiIdle({
 readJobs=remaining=>command('/usr/bin/systemctl',['list-jobs','--no-legend','--no-pager'],remaining,'SIGKILL'),
 now=()=>performance.now(),sleep=delay,timeoutMs=TEMPLATE270_CI_IDLE_TIMEOUT_MS,pollMs=1000,onProgress=()=>{},
}={}){
 assert.ok(Number.isInteger(timeoutMs)&&timeoutMs>0&&timeoutMs<=TEMPLATE270_CI_IDLE_TIMEOUT_MS);
 assert.ok(Number.isInteger(pollMs)&&pollMs>0&&pollMs<=1000);
 const started=now(),deadline=started+timeoutMs;let samples=0,last=null,nextProgress=started;
 const report=status=>({kind:'template270-native-ci-idle-readiness-v1',publicationAuthority:false,status,observedIdle:status==='idle',
  timeoutMs,elapsedMs:Math.max(0,Math.ceil(now()-started)),samples,lastQueue:last});
 const refuse=reason=>{const error=new Error('template270_native_'+reason);error.readiness=report(reason);return error;};
 while(true){
  const remaining=deadline-now();if(remaining<=0)throw refuse('ci_idle_timeout');
  let text;
  try{text=await readJobs(Math.max(1,Math.floor(Math.min(10000,remaining))));}catch{throw refuse('ci_idle_read_failed');}
  samples++;
  if(typeof text!=='string'||text.length>=65536)throw refuse('ci_idle_observation');
  last=idleQueueShape(text);
  // A read that finishes outside the same monotonic budget cannot grant idle.
  if(now()>=deadline)throw refuse('ci_idle_timeout');
  if(text.trim()==='')return report('idle');
  if(now()>=nextProgress){onProgress(report('waiting'));nextProgress=now()+30000;}
  await sleep(Math.min(pollMs,Math.max(0,deadline-now())));
 }
}
function fixtureArguments(){
 guard();const [operation,target,baseline]=process.argv.slice(2);
 assert.match(target??'',/^[a-f0-9]{40}$/u);assert.match(baseline??'',/^[a-f0-9]{40}$/u);assert.notEqual(target,baseline);
 const source=ROOT+'/'+target;assert.equal(process.cwd(),source);
 return {operation,target,baseline,source};
}
function writeMarker(source,name,value=''){
 assert.ok(MARKERS.includes(name));fs.writeFileSync(source+'/'+name,value,{flag:'wx',mode:0o600});
}
async function waitFor(source,name,timeout=25000){
 const until=Date.now()+timeout;
 while(Date.now()<until){
  if(fs.existsSync(source+'/failed.json'))throw new Error('systemd fixture child rejected: '+fs.readFileSync(source+'/failed.json','utf8'));
  if(fs.existsSync(source+'/'+name))return;
  await delay(50);
 }
 throw new Error('systemd fixture timed out awaiting '+name);
}
function failMarker(source,error){
 if(!fs.existsSync(source+'/failed.json'))writeMarker(source,'failed.json',JSON.stringify(template270PublisherJobFailure(error)));
}
export async function runTemplate270PublisherJobParent(){
 const {operation,target,baseline,source}=fixtureArguments();
 if(operation==='recover'){writeMarker(source,'recovered');return;}
 assert.equal(operation,'run');
 const child=spawn('/usr/bin/node',[source+'/scripts/online-traffic-release.mjs','stage-application',target,baseline],{cwd:source,stdio:'ignore'});
 try{
  const result=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',(code,signal)=>resolve({code,signal}));});
  assert.deepEqual(result,{code:0,signal:null});
 }catch(error){failMarker(source,error);throw error;}
}
export async function runTemplate270PublisherJobChild(){
 const {operation,target,baseline,source}=fixtureArguments();assert.equal(operation,'stage-application');
 const unit='faolla-application-publish-'+target+'.service';
 try{
  writeMarker(source,'ready');await waitFor(source,'go-positive');
  const caller=captureProcessFact(process.pid),parent=captureProcessFact(process.ppid);
  const observation={context:{lane:'stage-application',target},baseline,source,jobs:jobs(),unitText:show(unit),caller,parent,
   callerCgroup:fs.readFileSync('/proc/'+caller.pid+'/cgroup','utf8'),parentCgroup:fs.readFileSync('/proc/'+parent.pid+'/cgroup','utf8')};
  writeMarker(source,'positive-observation.json',JSON.stringify(template270PublisherJobDiagnostic(observation)));
  // The positive case receives the COMPLETE real list, just like production.
  assert.deepEqual(completeSystemdJobArguments('/usr/bin/systemctl',['list-jobs','--no-legend','--no-pager']),
   ['list-jobs','--no-legend','--no-pager','--full']);
  assert.equal(assertTemplate270PublisherJob(observation).unit,unit);
  writeMarker(source,'positive.json',JSON.stringify({fullJobTableAccepted:true,explicitFullJobNames:true,realAncestry:true,realCgroup:true}));
  await waitFor(source,'go-negative');
  const blocked='faolla-template270-native-blocked-'+target+'.service',full=jobs();
  const waiting=full.trim().split('\n').map(line=>line.trim().split(/\s+/u)).find(row=>row[1]===blocked);
  assert.ok(waiting,'real external job must be present');assert.equal(waiting.length,4);assert.deepEqual(waiting.slice(1),[blocked,'start','waiting']);
  assert.throws(()=>assertTemplate270PublisherJob({...observation,jobs:full}),/queued_systemd_job/u);
  const again=captureProcessFact(process.pid),parentAgain=captureProcessFact(process.ppid);
  for(const key of ['pid','parentPid','startTicks','uid','cwd','executable','commandLineDigest']){
   assert.equal(again[key],caller[key]);assert.equal(parentAgain[key],parent[key]);
  }
  assert.equal(show(unit),observation.unitText);
  assert.equal(fs.readFileSync('/proc/'+caller.pid+'/cgroup','utf8'),observation.callerCgroup);
  assert.equal(fs.readFileSync('/proc/'+parent.pid+'/cgroup','utf8'),observation.parentCgroup);
  writeMarker(source,'accepted.json',JSON.stringify({fullJobTableAccepted:true,explicitFullJobNames:true,externalWaitingJobRejected:true,realAncestry:true,realCgroup:true}));
 }catch(error){failMarker(source,error);throw error;}
}
function privateDirectory(location){
 const info=fs.lstatSync(location);assert.ok(info.isDirectory());assert.equal(info.uid,0);assert.equal(info.mode&0o022,0);return info;
}
function sameDirectory(location,before){
 const after=privateDirectory(location);assert.equal(after.dev,before.dev);assert.equal(after.ino,before.ino);
}
function stopFixture(unit,source){
 const text=systemctl(['show',unit,'--no-pager','--all','--property=Id,LoadState,Transient,WorkingDirectory']);
 const properties=Object.fromEntries(text.trim().split('\n').map(line=>{const at=line.indexOf('=');return [line.slice(0,at),line.slice(at+1)];}));
 if(properties.LoadState==='not-found')return;
 assert.equal(properties.Id,unit);assert.equal(properties.Transient,'yes');assert.equal(properties.WorkingDirectory,source);
 try{systemctl(['stop',unit]);}
 catch(error){
  // --collect may unload the completed oneshot between show and stop. Only
  // an independent readback proving that exact unit is gone closes this race.
  if(systemctl(['show',unit,'--property=LoadState','--value']).trim()!=='not-found')throw error;
 }
}
function preserveDiagnostic(source,directory,error){
 const report={kind:'template270-native-publisher-job-diagnostic-v1',publicationAuthority:false,completed:!error};
 for(const [name,key]of [['positive-observation.json','observation'],['failed.json','failure']]){
  const file=source+'/'+name;if(!fs.existsSync(file))continue;
  const info=fs.lstatSync(file);assert.ok(info.isFile());assert.equal(info.uid,0);assert.equal(info.nlink,1);assert.ok(info.size<64*1024);
  report[key]=JSON.parse(fs.readFileSync(file,'utf8'));
 }
 if(error&&!report.failure)report.failure=template270PublisherJobFailure(error);
 const text=JSON.stringify(report),file=directory+'/reports/publisher-job.json';fs.writeFileSync(file,text+'\n',{flag:'wx',mode:0o644});fs.chmodSync(file,0o644);
 if(error)console.error(text);
}
function createDiagnosticDirectory(){
 const directory=fs.mkdtempSync('/tmp/faolla-release-toolchain-lab-template270-job-');fs.chmodSync(directory,0o755);
 fs.mkdirSync(directory+'/reports',{mode:0o755});fs.chmodSync(directory+'/reports',0o755);return directory;
}
function preserveReadiness(directory,report){
 const text=JSON.stringify(report),file=directory+'/reports/readiness.json';
 fs.writeFileSync(file,text+'\n',{flag:'wx',mode:0o644});fs.chmodSync(file,0o644);console.log(text);
}
export async function acceptTemplate270NativePublisherJob(){
 guard();
 const target=randomBytes(20).toString('hex'),baseline='b'.repeat(40);assert.notEqual(target,baseline);
 const source=ROOT+'/'+target,unit='faolla-application-publish-'+target+'.service',blocked='faolla-template270-native-blocked-'+target+'.service';
 assert.equal(fs.existsSync(source),false);
 for(const name of [unit,blocked])assert.equal(systemctl(['show',name,'--property=LoadState','--value']).trim(),'not-found');
 // Create the public synthetic-report directory before readiness so even an
 // early timeout is preserved by the existing always() artifact upload.
 const evidence=createDiagnosticDirectory();
 try{preserveReadiness(evidence,await waitForTemplate270CiIdle({onProgress:report=>console.log(JSON.stringify(report))}));}
 catch(error){
  preserveReadiness(evidence,error.readiness??template270PublisherJobFailure(error));
  throw new Error(template270PublisherJobFailure(error).reason);
 }
 const rootCreated=!fs.existsSync(ROOT);if(rootCreated)fs.mkdirSync(ROOT,{mode:0o700});
 const rootIdentity=privateDirectory(ROOT);fs.mkdirSync(source,{mode:0o700});const sourceIdentity=privateDirectory(source);
 fs.mkdirSync(source+'/scripts',{mode:0o700});const scriptsIdentity=privateDirectory(source+'/scripts');
 const scripts=path.dirname(fileURLToPath(import.meta.url));let complete=false,launched=false,blockedLaunched=false;
 try{
  for(const name of MODULES)fs.copyFileSync(path.join(scripts,name),source+'/scripts/'+name,fs.constants.COPYFILE_EXCL);
  fs.writeFileSync(source+'/scripts/application-release-publish.mjs',"import {runTemplate270PublisherJobParent} from './application-release-template270-native-job-kernel.mjs';\nawait runTemplate270PublisherJobParent();\n",{flag:'wx',mode:0o600});
  fs.writeFileSync(source+'/scripts/online-traffic-release.mjs',"import {runTemplate270PublisherJobChild} from './application-release-template270-native-job-kernel.mjs';\nawait runTemplate270PublisherJobChild();\n",{flag:'wx',mode:0o600});
  const entry=source+'/scripts/application-release-publish.mjs';launched=true;
  command('/usr/bin/systemd-run',['--no-block','--collect','--unit='+unit,'--description='+MULTILINE_DESCRIPTION,'--property=Type=oneshot','--property=Restart=no',
   '--property=TimeoutStartSec=60','--property=TimeoutStopSec=5','--property=KillMode=control-group','--property=WorkingDirectory='+source,
   '--property=Environment=GITHUB_ACTIONS=true RUNNER_ENVIRONMENT=github-hosted FAOLLA_TEMPLATE270_NATIVE_CI=1',
   '--property=ExecStopPost=/usr/bin/node '+entry+' recover '+target+' '+baseline,'/usr/bin/node',entry,'run',target,baseline]);
  await waitFor(source,'ready');const unitInventory=acceptUnitInventory(unit,evidence);
  writeMarker(source,'go-positive');await waitFor(source,'positive.json');
  blockedLaunched=true;
  command('/usr/bin/systemd-run',['--no-block','--collect','--unit='+blocked,'--property=Type=oneshot','--property=After='+unit,
   '--property=TimeoutStartSec=30','--property=TimeoutStopSec=5','--property=WorkingDirectory='+source,'/usr/bin/true']);
  writeMarker(source,'go-negative');await waitFor(source,'accepted.json');await waitFor(source,'recovered');
  const report=JSON.parse(fs.readFileSync(source+'/accepted.json','utf8'));
  assert.deepEqual(report,{fullJobTableAccepted:true,explicitFullJobNames:true,externalWaitingJobRejected:true,realAncestry:true,realCgroup:true});complete=true;
  preserveDiagnostic(source,evidence,null);
  return {kind:'template270-native-running-publisher-job-kernel-accepted',...report,unitInventory,publicationAuthority:false};
 }catch(error){
  preserveDiagnostic(source,evidence,error);throw new Error('template270_native_kernel_fixture_rejected');
 }finally{
  // Only these random, prechecked transient units and inode-bound directories
  // belong to the fixture. A failed fixture retains its bounded local files.
  if(blockedLaunched)stopFixture(blocked,source);if(launched)stopFixture(unit,source);
  if(complete){
   sameDirectory(source,sourceIdentity);sameDirectory(source+'/scripts',scriptsIdentity);
   for(const name of [...MODULES,'application-release-publish.mjs','online-traffic-release.mjs']){
    const file=source+'/scripts/'+name,info=fs.lstatSync(file);assert.ok(info.isFile());assert.equal(info.uid,0);assert.equal(info.nlink,1);fs.unlinkSync(file);
   }
   fs.rmdirSync(source+'/scripts');
   for(const name of MARKERS){const file=source+'/'+name;if(!fs.existsSync(file))continue;const info=fs.lstatSync(file);assert.ok(info.isFile());assert.equal(info.uid,0);assert.equal(info.nlink,1);fs.unlinkSync(file);}
   fs.rmdirSync(source);if(rootCreated){sameDirectory(ROOT,rootIdentity);fs.rmdirSync(ROOT);}
  }
 }
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url)console.log(JSON.stringify(await acceptTemplate270NativePublisherJob()));
