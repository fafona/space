// Disposable GitHub-hosted systemd acceptance. Exercises the pure reader with
// real oneshot ancestry, cgroups and unit declarations; never mints authority.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {randomBytes} from 'node:crypto';
import {spawn,spawnSync} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {captureProcessFact} from './application-release-template270-native-process.mjs';
import {assertTemplate270PublisherJob,TEMPLATE270_PUBLISHER_PROPERTIES} from './application-release-template270-native-job.mjs';

const ROOT='/var/lib/faolla-online-code';
const MODULES=['application-release-template270-native-job-kernel.mjs','application-release-template270-native-job.mjs',
 'application-release-template270-native-policy.mjs','ordinary-unpublished-template-closure-policy.mjs','application-release-template270-native-process.mjs'];
const MARKERS=['ready','go-positive','positive.json','go-negative','accepted.json','recovered','failed.json'];
function guard(){
 assert.equal(process.platform,'linux');assert.equal(process.getuid(),0);assert.equal(process.execPath,'/usr/bin/node');
 assert.equal(process.version,'v20.20.1');assert.equal(process.env.GITHUB_ACTIONS,'true');
 assert.equal(process.env.RUNNER_ENVIRONMENT,'github-hosted');assert.equal(process.env.FAOLLA_TEMPLATE270_NATIVE_CI,'1');
 for(const name of ['/root/.pm2/pm2.pid','/var/lib/faolla-online-release/active.json','/www/wwwroot/merchant-space.current'])assert.equal(fs.existsSync(name),false,name);
 assert.equal(fs.readFileSync('/proc/1/comm','utf8').trim(),'systemd');
}
function command(program,args){
 const result=spawnSync(program,args,{encoding:'utf8',timeout:10000,maxBuffer:256*1024,env:{PATH:'/usr/bin:/bin',LANG:'C',LC_ALL:'C'}});
 assert.equal(result.error,undefined,'fixture command did not complete');
 assert.equal(result.status,0,'fixture command failed: '+program+' '+args[0]);
 return result.stdout;
}
const systemctl=args=>command('/usr/bin/systemctl',args);
const jobs=()=>systemctl(['list-jobs','--no-legend','--no-pager']);
const show=unit=>systemctl(['show',unit,'--no-pager','--all','--property='+TEMPLATE270_PUBLISHER_PROPERTIES.join(',')]);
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
 if(!fs.existsSync(source+'/failed.json'))writeMarker(source,'failed.json',JSON.stringify({name:error.name,message:error.message}));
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
  // The positive case receives the COMPLETE real list, just like production.
  assert.equal(assertTemplate270PublisherJob(observation).unit,unit);
  writeMarker(source,'positive.json',JSON.stringify({fullJobTableAccepted:true,realAncestry:true,realCgroup:true}));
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
  writeMarker(source,'accepted.json',JSON.stringify({fullJobTableAccepted:true,externalWaitingJobRejected:true,realAncestry:true,realCgroup:true}));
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
export async function acceptTemplate270NativePublisherJob(){
 guard();
 const target=randomBytes(20).toString('hex'),baseline='b'.repeat(40);assert.notEqual(target,baseline);
 const source=ROOT+'/'+target,unit='faolla-application-publish-'+target+'.service',blocked='faolla-template270-native-blocked-'+target+'.service';
 assert.equal(fs.existsSync(source),false);
 for(const name of [unit,blocked])assert.equal(systemctl(['show',name,'--property=LoadState','--value']).trim(),'not-found');
 const until=Date.now()+15000;while(jobs().trim()&&Date.now()<until)await delay(100);
 assert.equal(jobs().trim(),'','fixture requires an idle systemd job queue');
 const rootCreated=!fs.existsSync(ROOT);if(rootCreated)fs.mkdirSync(ROOT,{mode:0o700});
 const rootIdentity=privateDirectory(ROOT);fs.mkdirSync(source,{mode:0o700});const sourceIdentity=privateDirectory(source);
 fs.mkdirSync(source+'/scripts',{mode:0o700});const scriptsIdentity=privateDirectory(source+'/scripts');
 const scripts=path.dirname(fileURLToPath(import.meta.url));let complete=false,launched=false,blockedLaunched=false;
 try{
  for(const name of MODULES)fs.copyFileSync(path.join(scripts,name),source+'/scripts/'+name,fs.constants.COPYFILE_EXCL);
  fs.writeFileSync(source+'/scripts/application-release-publish.mjs',"import {runTemplate270PublisherJobParent} from './application-release-template270-native-job-kernel.mjs';\nawait runTemplate270PublisherJobParent();\n",{flag:'wx',mode:0o600});
  fs.writeFileSync(source+'/scripts/online-traffic-release.mjs',"import {runTemplate270PublisherJobChild} from './application-release-template270-native-job-kernel.mjs';\nawait runTemplate270PublisherJobChild();\n",{flag:'wx',mode:0o600});
  const entry=source+'/scripts/application-release-publish.mjs';launched=true;
  command('/usr/bin/systemd-run',['--no-block','--collect','--unit='+unit,'--property=Type=oneshot','--property=Restart=no',
   '--property=TimeoutStartSec=60','--property=TimeoutStopSec=5','--property=KillMode=control-group','--property=WorkingDirectory='+source,
   '--property=Environment=GITHUB_ACTIONS=true RUNNER_ENVIRONMENT=github-hosted FAOLLA_TEMPLATE270_NATIVE_CI=1',
   '--property=ExecStopPost=/usr/bin/node '+entry+' recover '+target+' '+baseline,'/usr/bin/node',entry,'run',target,baseline]);
  await waitFor(source,'ready');writeMarker(source,'go-positive');await waitFor(source,'positive.json');
  blockedLaunched=true;
  command('/usr/bin/systemd-run',['--no-block','--collect','--unit='+blocked,'--property=Type=oneshot','--property=After='+unit,
   '--property=TimeoutStartSec=30','--property=TimeoutStopSec=5','--property=WorkingDirectory='+source,'/usr/bin/true']);
  writeMarker(source,'go-negative');await waitFor(source,'accepted.json');await waitFor(source,'recovered');
  const report=JSON.parse(fs.readFileSync(source+'/accepted.json','utf8'));
  assert.deepEqual(report,{fullJobTableAccepted:true,externalWaitingJobRejected:true,realAncestry:true,realCgroup:true});complete=true;
  return {kind:'template270-native-running-publisher-job-kernel-accepted',...report,publicationAuthority:false};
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
