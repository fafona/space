import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {applicationPublicationServicePlan,applicationPublicationLaunchArguments,assertExistingOrdinaryApplicationCompletion,assertOrdinaryApplicationRecoveryTarget,executeOrdinaryApplicationPublication,ordinaryPublicationSteps} from './application-release-publish.mjs';
const target='a'.repeat(40),baseline='b'.repeat(40);
function operations({failure,recoveredTarget=baseline,recoveryFails=false}={}){
 const events=[];let failed=false;
 const step=async name=>{events.push(name);if(name===failure&&!failed){failed=true;throw Error('injected_'+name);}return{target,certificateSha256:'c'.repeat(64)};};
 return {events,target,admit:()=>step('admit'),stage:()=>step('stage'),activate:()=>step('activate'),audit:()=>step('audit'),complete:()=>step('complete'),
  failed:()=>step('failed'),recover:async()=>{await step('recover');if(recoveryFails)throw Error('unknown_recovery');return{actualTarget:recoveredTarget};}};
}
test('a durable service has fixed limits, independent stop recovery and no maintenance/database/worker mutation command',()=>{
 const plan=applicationPublicationServicePlan(target,baseline);
 assert.equal(plan.unit,'faolla-application-publish-'+target);
 assert.ok(plan.properties.includes('Restart=no'));
 assert.ok(plan.properties.includes('TimeoutStartSec=2700'));
 assert.ok(plan.properties.includes('TimeoutStopSec=1500'));
 assert.ok(plan.properties.includes('ExecStopPost=/usr/bin/node '+plan.entry+' recover '+target+' '+baseline));
 assert.deepEqual(plan.command,['/usr/bin/node',plan.entry,'run',target,baseline]);
 assert.doesNotMatch(JSON.stringify(plan),/database|migrate|restart|deploy-production\.sh|maintenance\.sh/);
 for(const values of [[target,target],['../x',baseline],[target,baseline+'\n']])assert.throws(()=>applicationPublicationServicePlan(...values));
});
test('completion requires stage, activate and independent audit, not a process exit or green source report',async()=>{
 const op=operations();assert.equal((await executeOrdinaryApplicationPublication(op)).target,target);
 assert.deepEqual(op.events,['admit','stage','activate','audit','complete']);
});
test('the start command queues a durable oneshot without waiting for the build or falsely reporting a 20-second startup timeout',()=>{
 const plan=applicationPublicationServicePlan(target,baseline),args=applicationPublicationLaunchArguments(target,baseline);
 assert.deepEqual(args.slice(0,4),['--no-block','--unit',plan.unit,'--collect']);
 assert.deepEqual(args.slice(-6),['--',...plan.command]);
 assert.ok(args.includes('Type=oneshot'));assert.ok(args.includes('Restart=no'));
 assert.ok(args.includes('ExecStopPost=/usr/bin/node '+plan.entry+' recover '+target+' '+baseline));
 assert.ok(!args.includes('--wait'));
});
test('same-source continuation selects the observed phase; resource refusal never requires a new version or replays activation',()=>{
 assert.deepEqual(ordinaryPublicationSteps(target,baseline,null),{stage:['stage-application',target,baseline],activate:['activate',target]});
 const current={target,baseline};
 assert.deepEqual(ordinaryPublicationSteps(target,baseline,{...current,status:'preparing'}),{stage:['finish-stage',target],activate:['activate',target]});
 assert.deepEqual(ordinaryPublicationSteps(target,baseline,{...current,status:'ready-no-database'}),{stage:null,activate:['activate',target]});
 assert.deepEqual(ordinaryPublicationSteps(target,baseline,{...current,status:'active'}),{stage:null,activate:['finish-application',target]});
 assert.deepEqual(ordinaryPublicationSteps(target,baseline,{...current,status:'active',applicationCompletion:{status:'completed'}}),{stage:null,activate:null});
 for(const value of [{...current,status:'rolled-back'},{...current,status:'unknown'},{target:baseline,baseline,status:'ready-no-database'}])
  assert.throws(()=>ordinaryPublicationSteps(target,baseline,value));
});
test('each uncertain step preserves failure then recovers once; verified rollback is not falsely called a publication',async()=>{
 for(const failure of ['stage','activate','audit','complete']){
  const op=operations({failure});await assert.rejects(executeOrdinaryApplicationPublication(op),/recovered_not_published/);
  assert.equal(op.events.filter(value=>value==='recover').length,1);assert.ok(op.events.indexOf('failed')<op.events.indexOf('recover'));
  assert.equal(op.events.at(-1),'recover');assert.equal(op.events.filter(value=>value==='stage').length,1);assert.equal(op.events.filter(value=>value==='activate').length,failure==='stage'?0:1);
 }
 const refused=operations({failure:'admit'});await assert.rejects(executeOrdinaryApplicationPublication(refused));assert.deepEqual(refused.events,['admit']);
});
test('an already committed healthy release finishes by read-only re-verification, never by replaying activation',async()=>{
 const op=operations({failure:'audit',recoveredTarget:target});await executeOrdinaryApplicationPublication(op);
 assert.deepEqual(op.events,['admit','stage','activate','audit','failed','recover','audit','complete']);
 const unknown=operations({failure:'activate',recoveryFails:true});await assert.rejects(executeOrdinaryApplicationPublication(unknown),/unknown_recovery/);
 assert.ok(!unknown.events.includes('complete'));
});
test('a failed attempt journal write cannot suppress independent recovery or produce a success record',async()=>{
 for(const [failure,recoveredTarget] of [['stage',baseline],['activate',baseline],['audit',target]]){
  const op=operations({failure,recoveredTarget}),fault=Object.assign(Error('synthetic write failure'),{code:'ENOSPC'});
  op.failed=async()=>{op.events.push('failure_record_unavailable');throw fault;};
  await assert.rejects(executeOrdinaryApplicationPublication(op),error=>{
   assert.equal(error.message,'application_publication_failure_record_unconfirmed');
   assert.equal(error.cause,fault);
   return true;
  });
  assert.equal(op.events.filter(value=>value==='recover').length,1);
  assert.ok(op.events.indexOf('failure_record_unavailable')<op.events.indexOf('recover'));
  assert.equal(op.events.at(-1),'recover');
  assert.ok(!op.events.includes('complete'));
 }
});
test('failure to retain audit evidence does not mask an unconfirmed independent recovery',async()=>{
 const op=operations({failure:'activate',recoveryFails:true});
 op.failed=async()=>{op.events.push('failure_record_unavailable');throw undefined;};
 await assert.rejects(executeOrdinaryApplicationPublication(op),/unknown_recovery/);
 assert.deepEqual(op.events,['admit','stage','activate','failure_record_unavailable','recover']);
});
test('ordinary recovery only calls the baseline a rollback; missing or third versions cannot pass',async()=>{
 for(const [result,expected] of [[{actualTarget:baseline},'recovered_not_published'],[{actualTarget:'c'.repeat(40)},'independent_recovery_unconfirmed'],[{},'independent_recovery_unconfirmed'],[null,'independent_recovery_unconfirmed']]){
  const op=operations({failure:'activate'});
  op.recover=async()=>{op.events.push('recover');return assertOrdinaryApplicationRecoveryTarget(result,{target,baseline});};
  await assert.rejects(executeOrdinaryApplicationPublication(op),error=>error.message==='application_publication_'+expected);
  assert.deepEqual(op.events,['admit','stage','activate','failed','recover']);
 }
 assert.deepEqual(assertOrdinaryApplicationRecoveryTarget({actualTarget:target},{target,baseline}),{actualTarget:target});
});
const existingProof={kind:'ordinary-application-release-readonly-verified',target,baseline,certificateSha256:'c'.repeat(64),manifestSha256:'d'.repeat(64)};
const recordFixture=()=>({kind:'ordinary-application-publication-completed',target,baseline,mailEnabled:false,proof:{...existingProof}});
const verificationContext=()=>({target,baseline,proof:{...existingProof,certificateSha256:'e'.repeat(64)}});
test('an earlier completion may be reused after retention maintenance only with matching identity and manifest',async()=>{
 const saved=recordFixture(),before=JSON.stringify(saved),witness=verificationContext();
 let calls=0;
 await assertExistingOrdinaryApplicationCompletion(saved,witness,value=>{calls++;assert.equal(value,saved);return value.proof.certificateSha256===existingProof.certificateSha256;});
 assert.equal(calls,1);assert.equal(JSON.stringify(saved),before);
 await assert.rejects(assertExistingOrdinaryApplicationCompletion(saved,witness,()=>false),/application_publication_completion_changed/);
});
test('a known retention certificate cannot excuse a different release, manifest, or reserved-slot witness',async()=>{
 const altered='f'.repeat(40),slot={port:3111,rollbackPort:3109,rollbackTarget:baseline};
 for(const alter of [
  saved=>{saved.kind='not-a-completion';},saved=>{saved.target=altered;},saved=>{saved.baseline=altered;},
  saved=>{saved.proof.target=altered;},saved=>{saved.proof.baseline=altered;},saved=>{saved.proof.manifestSha256='f'.repeat(64);},
  saved=>{saved.proof.kind='not-a-verified-proof';},saved=>{saved.proof.reservedSlot={...slot};},saved=>{saved.mailEnabled=true;},
 ]){
  const saved=recordFixture();alter(saved);assert.equal(saved.proof.certificateSha256,existingProof.certificateSha256);
  const before=JSON.stringify(saved);
  await assert.rejects(assertExistingOrdinaryApplicationCompletion(saved,verificationContext(),()=>assert.fail('mismatch must refuse before checking retention')),/application_publication_completion_changed/);
  assert.equal(JSON.stringify(saved),before);
 }
 const saved=recordFixture(),witness=verificationContext();
 saved.proof.reservedSlot={...slot};witness.proof.reservedSlot={...slot};
 await assertExistingOrdinaryApplicationCompletion(saved,witness,()=>true);
 witness.proof.reservedSlot.rollbackPort=3107;
 await assert.rejects(assertExistingOrdinaryApplicationCompletion(saved,witness,()=>true),/application_publication_completion_changed/);
});
test('ordinary journal and independent recovery both validate existing completion bytes without rewriting them',()=>{
 const source=readFileSync(new URL('./application-release-publish.mjs',import.meta.url),'utf8');
 const recover=source.slice(source.indexOf('export async function recoverOrdinaryApplicationPublication('),source.indexOf('export async function runJournaledOrdinaryApplicationPublication('));
 const publish=source.slice(source.indexOf('export async function runJournaledOrdinaryApplicationPublication('));
 assert.match(recover,/if\(fs.existsSync\(root\+'\/completed\.json'\)\)await verifyExisting\(\);/);
 assert.match(recover,/assertExistingOrdinaryApplicationCompletion\(readOrdinaryApplicationPublicationRecord\(root,'completed\.json',plan\)\.value,\s*\{target,baseline,proof\},completionInCurrentRetention\)/);
 assert.match(publish,/assertExistingOrdinaryApplicationCompletion\(readOrdinaryApplicationPublicationRecord\(root,'completed\.json',authority\)\.value,\s*\{target,baseline,proof\},verifyExistingCompletion\);return;/);
 assert.match(publish,/verifyExistingCompletion:completionInCurrentRetention/);
 assert.match(publish,/assertOrdinaryApplicationRecoveryTarget\(await recover\(attempt\),\{target,baseline\}\)/);
});
test('importing the actual controller and publisher is inert on ordinary developer machines',()=>{
 const result=spawnSync(process.execPath,['--input-type=module','-e',"await import('./scripts/online-traffic-release.mjs');await import('./scripts/application-release-publish.mjs');",'application-import-fixture.mjs'],
  {encoding:'utf8',timeout:10000,maxBuffer:65536,windowsHide:true});
 assert.equal(result.status,0,result.stderr);assert.equal(result.stdout,'');assert.equal(result.stderr,'');
});
test('ordinary manifests and tooling trigger the existing mandatory safety workflow without removing any real acceptance',()=>{
 const workflow=readFileSync(new URL('../.github/workflows/release-toolchain.yml',import.meta.url),'utf8');
 const triggers=workflow.replace(/\r\n/g,'\n').split('\npermissions:')[0].replace(/^ +#.*\n/gm,'');
 assert.match(triggers,/^on:\n  pull_request:\n  push:\n    branches: \[main, master\]\s*$/m);
 for(const value of ['node --test scripts/release-toolchain-*.test.mjs','scripts/application-release-*.test.mjs',
  'release-toolchain-full-rehearsal.mjs','release-toolchain-full-active-rehearsal.mjs','release-toolchain-pm2-real-acceptance.mjs',
  'release-toolchain-origin-gate-native.mjs','booking-atomic-worker.test.mjs'])assert.ok(workflow.includes(value),value);
 assert.doesNotMatch(workflow,/continue-on-error: true/);
});
