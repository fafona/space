import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {storageUnitFiles,storageDigest,STORAGE_UNITS} from './release-toolchain-storage-policy.mjs';
import {STORAGE_GENERATION_BASE,STORAGE_GENERATION_TIMERS,storageGenerationPlan,assertStorageGenerationIntent,
 storageGenerationTerminal,assertStorageGenerationTerminal,storageGenerationPointer,assertStorageGenerationPointer,
 assertStorageGenerationStep,storageGenerationPhase,executeStorageGenerationUpgrade,executeStorageGenerationRecovery} from './release-toolchain-storage-generation-policy.mjs';
import {durableGenerationFile,durableGenerationDirectory} from './release-toolchain-storage-generation-reader.mjs';
import {verifyStorageGenerationWitness,releaseStorageGenerationWitness} from './release-toolchain-storage-generation-reader.mjs';
import {assertStorageUpgradeWindowQuiescence} from './application-release-maintenance-window-policy.mjs';

const revision='a'.repeat(40),oldRevision='b'.repeat(40),hash='c'.repeat(64),at='2026-12-11T00:00:00.000Z';
function intent(){
 const units=storageUnitFiles(oldRevision);
 return {kind:'storage-lifecycle-generation-intent',schemaVersion:1,generation:'000001',revision,inventorySha256:hash,base:STORAGE_GENERATION_BASE,
  review:{revision,productionEligible:true},at,old:{revision:oldRevision,inventorySha256:hash,installationSha256:hash,reviewSha256:hash,
   units:Object.fromEntries(Object.entries(units).map(([name,value])=>[name,storageDigest(value)])),
   identities:Object.fromEntries(STORAGE_UNITS.map((name,index)=>[name,['1',String(index+10),'33188','0','1',String(Buffer.byteLength(units[name])),'100','100']]))},
  timers:STORAGE_GENERATION_TIMERS.map(name=>({name,wasActive:true,enabled:'enabled'})),reconciliationSha256:hash,
  protectedPins:['/var/lib/faolla-online-release/active.json','/var/lib/faolla-online-retention.head.json','/root/.pm2/dump.pm2','/root/.pm2/dump.pm2.bak'].map(file=>({file,sha256:hash}))};
}
test('one fixed generation preserves the old timer bytes and uses a separate crash-recoverable exact service',()=>{
 const plan=storageGenerationPlan(revision);
 assert.ok(plan.properties.includes('Type=oneshot'));assert.ok(plan.properties.includes('Restart=no'));assert.ok(plan.properties.includes('KillMode=control-group'));
 assert.deepEqual(plan.command,['/usr/bin/node',plan.entry,'run']);assert.ok(plan.properties.includes('ExecStopPost=/usr/bin/node '+plan.entry+' recover'));
 for(const name of STORAGE_GENERATION_TIMERS)assert.equal(storageUnitFiles(revision)[name],storageUnitFiles(oldRevision)[name]);
 for(const value of ['../other',revision+'\n',''])assert.throws(()=>storageGenerationPlan(value));
 assert.equal(assertStorageGenerationIntent(intent()).generation,'000001');
});
test('intent rejects unknown fields, wrong generation, altered old unit hashes/metadata and timer authority',()=>{
 const changes=[v=>{v.extra=true;},v=>{v.generation='000002';},v=>{v.base=oldRevision;},v=>{v.old.revision=revision;},v=>{v.old.extra=1;},
  v=>{v.review.productionEligible=false;},v=>{v.review.revision=oldRevision;},v=>{v.reconciliationSha256='bad';},v=>{v.at='bad';},
  v=>{v.old.units[STORAGE_UNITS[0]]=hash;},v=>{v.old.identities[STORAGE_UNITS[0]][3]='1000';},v=>{v.old.identities[STORAGE_UNITS[0]][4]='2';},
  v=>{v.old.identities[STORAGE_UNITS[0]][2]='33279';},v=>{v.timers.reverse();},v=>{v.timers[0].enabled='disabled';},v=>{v.timers[0].wasActive='true';},
  v=>{v.protectedPins.pop();},v=>{v.protectedPins[0].file='/other';}];
 for(const change of changes){const value=intent();change(value);assert.throws(()=>assertStorageGenerationIntent(value));}
});
test('completed configuration is not the final current pointer and cannot be mistaken for restored or another issuer',()=>{
 const value=intent(),completed=storageGenerationTerminal(value,hash,{at}),restored=storageGenerationTerminal(value,hash,{restored:true,at});
 assert.equal(assertStorageGenerationTerminal(completed,value,hash),completed);
 assert.equal(assertStorageGenerationTerminal(restored,value,hash,{restored:true}),restored);
 assert.throws(()=>assertStorageGenerationTerminal(restored,value,hash));assert.throws(()=>assertStorageGenerationTerminal(completed,value,hash,{restored:true}));
 const pointer=storageGenerationPointer(value,hash,'d'.repeat(64));assert.equal(assertStorageGenerationPointer(pointer,value,hash,'d'.repeat(64)),pointer);
 for(const patch of [{generation:'000002'},{revision:oldRevision},{intentSha256:'e'.repeat(64)},{completedSha256:hash},{reconciliationSha256:'f'.repeat(64)},{extra:true}])
  assert.throws(()=>assertStorageGenerationPointer({...pointer,...patch},value,hash,'d'.repeat(64)));
 for(const patch of [{timersRestored:false},{oldRecordsPreserved:false},{applicationPublished:true},{publicationAuthority:true},{serviceRevision:oldRevision},{at:'bad'}])
  assert.throws(()=>assertStorageGenerationTerminal({...completed,...patch},value,hash));
});
test('a pending or ambiguous generation never selects legacy or a completed installation',()=>{
 assert.equal(storageGenerationPhase({current:true,restored:false}),'committed');
 assert.equal(storageGenerationPhase({current:false,restored:true}),'restored');
 for(const value of [{current:false,restored:false},{current:true,restored:true},{current:undefined,restored:false},{current:true,restored:0}])assert.throws(()=>storageGenerationPhase(value),/terminal_missing_or_ambiguous/);
});
test('caller JSON and clones cannot reuse a generation source attestation',()=>{
 for(const value of [undefined,null,{}, {intent:intent(),intentSha256:hash,status:'committed'},JSON.parse(JSON.stringify(intent()))]){
  assert.throws(()=>verifyStorageGenerationWitness(value),/storage_generation_witness$/u);assert.doesNotThrow(()=>releaseStorageGenerationWitness(value));
 }
});
test('step records bind each action to the original intent and exact old/new service bytes',()=>{
 const value=intent(),name=STORAGE_UNITS[0],step={kind:'storage-lifecycle-generation-step',intentSha256:hash,unit:name,action:'replace',
  oldSha256:storageDigest(storageUnitFiles(oldRevision)[name]),newSha256:storageDigest(storageUnitFiles(revision)[name])};
 assert.equal(assertStorageGenerationStep('replace-0.json',step,value,hash),step);
 for(const patch of [{unit:STORAGE_UNITS[2]},{action:'restore'},{intentSha256:'d'.repeat(64)},{extra:true},{newSha256:hash}])
  assert.throws(()=>assertStorageGenerationStep('replace-0.json',{...step,...patch},value,hash));
 for(const name of ['replace-2.json','unknown.json','../replace-0.json'])assert.throws(()=>assertStorageGenerationStep(name,step,value,hash));
});
function operations({fail}={}){
 const h={events:[],units:['old','old'],timers:true,completed:false,current:false,restored:false};
 const event=name=>{h.events.push(name);if(name===fail)throw Error('injected_'+name);};
 h.upgrade={validate:()=>event('validate'),pauseTimers:()=>{event('pause');h.timers=false;},drainServices:()=>event('drain'),
  replaceService:i=>{event('replace-'+i);h.units[i]='new';},reload:()=>event('reload'),verifyNew:()=>{event('verify-new');assert.deepEqual(h.units,['new','new']);},
  restoreTimers:()=>{event('restore-timers');h.timers=true;},complete:()=>{event('complete');h.completed=true;},
  commit:()=>{event('commit');assert.equal(h.completed,true);assert.equal(h.timers,true);h.current=true;},failed:()=>event('failed')};
 h.recovery={validate:()=>event('recover-validate'),committed:()=>h.current,restored:()=>h.restored,
  verifyCommitted:()=>{event('verify-committed');assert.equal(h.completed,true);},verifyRestored:()=>event('verify-restored'),
  pauseTimers:()=>{event('recover-pause');h.timers=false;},drainServices:()=>event('recover-drain'),restoreService:i=>{event('restore-'+i);h.units[i]='old';},
  reload:()=>event('recover-reload'),verifyOld:()=>{event('verify-old');assert.deepEqual(h.units,['old','old']);},
  restoreTimers:()=>{event('recover-timers');h.timers=true;},completeRecovery:()=>{event('restored');h.restored=true;}};
 return h;
}
test('commit occurs only after both service definitions, reload, verification and original timers are restored',()=>{
 const h=operations();assert.equal(executeStorageGenerationUpgrade(h.upgrade).status,'committed');
 assert.deepEqual(h.events,['validate','pause','drain','replace-0','replace-1','reload','verify-new','restore-timers','verify-new','complete','commit']);
 h.events=[];assert.equal(executeStorageGenerationRecovery(h.recovery).status,'committed-no-op');assert.deepEqual(h.events,['recover-validate','verify-committed']);
});
test('every precommit interruption preserves the attempted generation and independent recovery restores old services/timers',()=>{
 for(const fail of ['pause','drain','replace-0','replace-1','reload','verify-new','restore-timers','complete','commit']){
  const h=operations({fail});assert.throws(()=>executeStorageGenerationUpgrade(h.upgrade),new RegExp('injected_'+fail));
  assert.equal(h.current,false);assert.equal(h.events.at(-1),'failed');h.events=[];
  assert.equal(executeStorageGenerationRecovery(h.recovery).status,'restored');assert.deepEqual(h.units,['old','old']);assert.equal(h.timers,true);
  assert.ok(h.events.indexOf('recover-drain')<h.events.indexOf('restore-0'));
  assert.ok(h.events.indexOf('recover-reload')<h.events.indexOf('recover-timers'));
  h.events=[];assert.equal(executeStorageGenerationRecovery(h.recovery).status,'restored-no-op');assert.deepEqual(h.events,['recover-validate','verify-old','verify-restored']);
 }
});
test('invalid intent and failed restoration never fabricate committed or recovered outcomes',()=>{
 const h=operations({fail:'validate'});assert.throws(()=>executeStorageGenerationUpgrade(h.upgrade));assert.deepEqual(h.events,['validate']);
 for(const fail of ['recover-validate','recover-pause','recover-drain','restore-0','restore-1','recover-reload','verify-old','recover-timers','restored']){
  const h=operations({fail});assert.throws(()=>executeStorageGenerationRecovery(h.recovery));assert.equal(h.restored,false);assert.equal(h.current,false);
 }
});
test('shared window admission refuses an open attempt, pending publisher or changed process before upgrade intent can be written',()=>{
 const attempts=[{restored:true,intent:{target:revision,unit:'faolla-application-maintenance-window-'+revision+'.service'}}];
 const quiet={settled:true,mainPid:0,controlPid:0};
 assert.equal(assertStorageUpgradeWindowQuiescence(attempts,()=>quiet,()=>[]),true);
 assert.throws(()=>assertStorageUpgradeWindowQuiescence([{...attempts[0],restored:false}],()=>assert.fail('must refuse before sampling'),()=>[]),/unrestored_window/);
 for(const unit of [attempts[0].intent.unit,'faolla-application-publish-'+revision+'.service','faolla-application-publish-'+oldRevision+'.service'])
  assert.throws(()=>assertStorageUpgradeWindowQuiescence(attempts,()=>quiet,()=>[{unit}]),/still_running/);
 assert.throws(()=>assertStorageUpgradeWindowQuiescence(attempts,()=>({...quiet,settled:false,controlPid:1}),()=>[]),/still_running/);
 let calls=0;assert.throws(()=>assertStorageUpgradeWindowQuiescence(attempts,()=>++calls<=2?quiet:{...quiet,mainPid:1},()=>[]),/still_running/);
});
test('real Linux rename-visible files require successful same-FD and directory fsync before acceptance',{skip:process.platform!=='linux'},()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'faolla-generation-durability-')),file=root+'/current.json',temporary=root+'/pending',data=Buffer.from('{"bound":true}\n');
 const check=(name,{directory=false}={})=>{
  assert.ok(name===file||name===root);const st=fs.lstatSync(name);
  assert.equal(st.isSymbolicLink(),false);assert.equal(st.uid,process.getuid());assert.equal(directory?st.isDirectory():st.isFile(),true);return st;
 };
 try{
  fs.writeFileSync(temporary,data,{flag:'wx',mode:0o600});fs.renameSync(temporary,file);
  let flushed=0;durableGenerationFile(file,data,{check,flush:fd=>{assert.equal(fs.fstatSync(fd).ino,fs.lstatSync(file).ino);fs.fsyncSync(fd);flushed++;}});
  durableGenerationDirectory(root,{check,flush:fd=>{assert.equal(fs.fstatSync(fd).isDirectory(),true);fs.fsyncSync(fd);flushed++;}});assert.equal(flushed,2);
  const failure=Object.assign(Error('fsync fault injected after real rename'),{code:'EIO'});
  assert.throws(()=>durableGenerationFile(file,data,{check,flush:()=>{throw failure;}}),error=>error===failure);
  assert.throws(()=>durableGenerationDirectory(root,{check,flush:()=>{throw failure;}}),error=>error===failure);
  assert.throws(()=>durableGenerationFile(file,Buffer.from('foreign'),{check}),/file_changed/);
  assert.throws(()=>durableGenerationFile(file,data,{check,flush:fd=>{fs.fsyncSync(fd);fs.renameSync(file,temporary);fs.writeFileSync(file,data,{flag:'wx',mode:0o600});}}),/file_changed/);
  assert.ok(fs.readFileSync(file).equals(data));
 }finally{for(const name of [file,temporary])if(fs.existsSync(name))fs.unlinkSync(name);fs.rmdirSync(root);}
});
test('real writer launch releases the original flock first and recover uses sealed source evidence without fresh CI',()=>{
 const text=readFileSync(new URL('./release-toolchain-storage-generation.mjs',import.meta.url),'utf8');
 const recovery=text.slice(text.indexOf('function recover(plan)'),text.indexOf('if(process.argv[1]'));
 assert.doesNotMatch(recovery,/collectRemoteReleaseReview|assertReviewFresh|origin\/main/);
 assert.match(recovery,/ownUnit\(plan,'recover'\)/);assert.match(recovery,/readStorageGenerationIntent\(\)/);
 assert.match(text,/withStorageDeploymentLock\(held=>\{/);assert.match(text,/Release the deployment flock before the queued service/);
 assert.doesNotMatch(text,/\['(?:disable|mask)'|\['stop',name\]|process\.kill|rmSync|unlinkSync/);
 const host=readFileSync(new URL('./release-toolchain-storage-host.mjs',import.meta.url),'utf8');
 const window=readFileSync(new URL('./application-release-maintenance-window.mjs',import.meta.url),'utf8');
 assert.match(host,/generationExists\(STORAGE_GENERATION_ROOT\)/);assert.match(window,/generationExists\(STORAGE_GENERATION_ROOT\)/);assert.match(window,/return generation.binding/);
});
test('the real systemd generation fixture is a required safety step before production-shaped rehearsal paths exist',()=>{
 const workflow=readFileSync(new URL('../.github/workflows/release-toolchain.yml',import.meta.url),'utf8');
 const start=workflow.indexOf('      - name: Storage Generation Upgrade And Independent Recovery');
 const end=workflow.indexOf('\n      - ',start+1),step=workflow.slice(start,end);
 assert.ok(start>workflow.indexOf('      - name: Prepare Native Storage Interpreter Path'));
 assert.ok(start<workflow.indexOf('      - name: Full New-Database Handoff And Recovery Rehearsal'));
 assert.match(step,/FAOLLA_STORAGE_GENERATION_CI=1 \/usr\/bin\/node/);
 assert.match(step,/release-toolchain-storage-generation-kernel\.mjs/);
 assert.doesNotMatch(step,/continue-on-error|if:|\|\| true/);
 assert.ok(workflow.includes('/tmp/faolla-release-toolchain-lab-*/**/*.json'));
});
