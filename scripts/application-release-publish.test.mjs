import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {applicationPublicationServicePlan,applicationPublicationLaunchArguments,assertExistingOrdinaryApplicationCompletion,assertOrdinaryApplicationRecoveryTarget,executeOrdinaryApplicationPublication,ordinaryPublicationSteps} from './application-release-publish.mjs';
import {completeRecoveredOrdinaryApplicationPublication,ordinaryApplicationCompletionRecord} from './application-release-publish.mjs';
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
 assert.ok(plan.properties.includes('TimeoutStartSec=10800'));
 assert.ok(plan.properties.includes('TimeoutStopSec=3600'));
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
test('ordinary journal validates existing completion bytes without rewriting them',()=>{
 const source=readFileSync(new URL('./application-release-publish.mjs',import.meta.url),'utf8');
 const publish=source.slice(source.indexOf('export async function runJournaledOrdinaryApplicationPublication('));
 assert.match(publish,/assertExistingOrdinaryApplicationCompletion\(readOrdinaryApplicationPublicationRecord\(root,'completed\.json',authority\)\.value,\s*\{target,baseline,proof\},verifyExistingCompletion\);return;/);
 assert.match(publish,/verifyExistingCompletion:completionInCurrentRetention/);
 assert.match(publish,/assertOrdinaryApplicationRecoveryTarget\(await recover\(attempt\),\{target,baseline\}\)/);
});
test('both real recovery branches retain the private authorized completion wrapper',()=>{
 const source=readFileSync(new URL('./application-release-publish.mjs',import.meta.url),'utf8');
 const wrapper=source.slice(source.indexOf('function completeRecoveryReceipt('),source.indexOf('export async function recoverOrdinaryApplicationPublication('));
 const recovery=source.slice(source.indexOf('export async function recoverOrdinaryApplicationPublication('),source.indexOf('export async function runJournaledOrdinaryApplicationPublication('));
 assert.match(wrapper,/journalIdentity\(root,target,baseline,plan.inventorySha256,plan,'recover'\)/);
 assert.match(wrapper,/withControllerLock:work=>jobLock\(root,work,\{optional:true\}\)/);
 assert.match(recovery,/const plan=invocation\('recover',target,baseline\)/);
 assert.match(recovery,/await completeRecoveryReceipt\(plan,root,target,baseline,result\);\s*return result;/);
 assert.match(recovery,/const result=proof.result\?\?proof;\s*await completeRecoveryReceipt\(plan,root,target,baseline,result,\{recordRecovery:true\}\);\s*return result;/);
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

function recoveredCompletionHarness({recordRecovery=true}={}){
 const proof={...existingProof,certificateSha256:'e'.repeat(64),workerPid:123,
  savedProcessConfigurationVerified:true,rollbackRetained:true,otherProcessesUnchanged:true,
  businessDataWrittenByAudit:false,mailEnabled:false,at:'2026-01-01T00:00:00.000Z'};
 const h={events:[],completed:undefined,recoveries:[],busy:false,operation:false,
  certificates:new Set(['c'.repeat(64),'e'.repeat(64)]),
  failureEvidence:Buffer.from('original controller failure\n'),
  result:{kind:'ordinary-application-recovery-kept-completed-release',target,actualTarget:target,proof},
  state:{target,baseline,status:'active',name:'merchant-space-online-'+target.slice(0,12),directory:'/candidate',port:3107,
   applicationManifestSha256:proof.manifestSha256,applicationCompletion:{status:'completed',workerPid:proof.workerPid,certificateSha256:'c'.repeat(64)}}};
 h.active=Object.fromEntries(['target','name','directory','port'].map(key=>[key,h.state[key]]));
 h.operations={target,baseline,result:h.result,
  ...(recordRecovery?{preserveRecovery:async result=>{
   h.events.push('recovery');if(h.recoveryError)throw h.recoveryError;h.recoveries.push(structuredClone(result));
  }}:{}),
  readState:()=>structuredClone(h.state),readActive:()=>structuredClone(h.active),operationExists:()=>h.operation,
  readCompleted:()=>h.completed===undefined?undefined:structuredClone(h.completed),
  verifyRetention:async(record,current)=>{
   h.events.push('retention');h.duringRetention?.();
   return h.certificates.has(record.proof.certificateSha256)&&h.certificates.has(current.applicationCompletion.certificateSha256);
  },
  withControllerLock:async work=>{h.events.push('lock');if(h.busy)return null;h.beforeLock?.();return work();},
  writeCompletion:async record=>{
   h.events.push('complete');assert.equal(h.completed,undefined,'never overwrite a receipt');
   if(h.completionError)throw h.completionError;h.completed=structuredClone(record);
  },
 };
 h.run=()=>completeRecoveredOrdinaryApplicationPublication(h.operations);
 return h;
}

test('independent recovered target seals completion only after durable recovery and current retention verification',async()=>{
 const h=recoveredCompletionHarness(),failure=Buffer.from(h.failureEvidence);
 assert.deepEqual(await h.run(),{completed:true});
 assert.deepEqual(h.events,['recovery','lock','retention','complete']);
 assert.deepEqual(h.recoveries,[h.result]);assert.deepEqual(h.failureEvidence,failure);
 assert.deepEqual(h.completed,ordinaryApplicationCompletionRecord({target,baseline,proof:h.result.proof,recovered:true}));
 assert.equal(h.completed.at,h.result.proof.at);
 assert.equal(h.completed.controllerReceiptRecoveredWithoutReplay,true);
});

test('the already-completed recovery path uses the same receipt checks without adding another recovery record',async()=>{
 const h=recoveredCompletionHarness({recordRecovery:false});
 assert.deepEqual(await h.run(),{completed:true});
 assert.deepEqual(h.events,['lock','retention','complete']);assert.equal(h.recoveries.length,0);
});

test('a live parent controller defers new completion without waiting or rewriting recovery evidence',async()=>{
 const h=recoveredCompletionHarness();h.busy=true;
 assert.deepEqual(await h.run(),{completed:false,reason:'controller-held'});
 assert.deepEqual(h.events,['recovery','lock']);assert.equal(h.completed,undefined);
 assert.deepEqual(h.recoveries,[h.result]);
});

test('verified baseline recovery is preserved but never converted into publication completion',async()=>{
 const h=recoveredCompletionHarness();h.result.actualTarget=baseline;delete h.result.proof;
 for(const name of ['readState','readActive','operationExists','readCompleted','verifyRetention','withControllerLock','writeCompletion'])
  h.operations[name]=()=>assert.fail('baseline recovery must not enter completion');
 assert.deepEqual(await h.run(),{completed:false,reason:'baseline'});
 assert.deepEqual(h.events,['recovery']);assert.equal(h.completed,undefined);assert.deepEqual(h.recoveries,[h.result]);
});

test('existing completion accepts a retained predecessor certificate and is never replaced, even with a busy parent',async()=>{
 const h=recoveredCompletionHarness();h.busy=true;
 h.completed=ordinaryApplicationCompletionRecord({target,baseline,proof:{...h.result.proof,certificateSha256:'c'.repeat(64)}});
 const original=JSON.stringify(h.completed);
 assert.deepEqual(await h.run(),{completed:true});
 assert.deepEqual(h.events,['recovery','retention']);assert.equal(JSON.stringify(h.completed),original);
});

test('malformed or foreign existing receipt is rejected before optional parent-lock deferral',async()=>{
 for(const value of [null,false,0,{},
  {...recordFixture(),proof:{...existingProof,manifestSha256:'f'.repeat(64)}},
  {...recordFixture(),proof:{...existingProof,certificateSha256:'f'.repeat(64)}}]){
  const h=recoveredCompletionHarness();h.completed=structuredClone(value);h.busy=true;
  const original=JSON.stringify(h.completed);
  await assert.rejects(h.run(),/application_publication_completion_changed/);
  assert.equal(JSON.stringify(h.completed),original);assert.ok(!h.events.includes('lock'));assert.ok(!h.events.includes('complete'));
 }
});

test('a receipt created before the optional lock is acquired is verified rather than overwritten',async()=>{
 const h=recoveredCompletionHarness();let original;
 h.beforeLock=()=>{h.completed=ordinaryApplicationCompletionRecord({target,baseline,proof:h.result.proof});original=JSON.stringify(h.completed);};
 assert.deepEqual(await h.run(),{completed:true});
 assert.deepEqual(h.events,['recovery','lock','retention']);assert.equal(JSON.stringify(h.completed),original);
});

test('unproven recovery target, incomplete audit or changed completion state cannot seal a success receipt',async()=>{
 const mutations=[
  h=>{h.result.actualTarget='f'.repeat(40);},h=>{h.result.target=baseline;},h=>{delete h.result.proof;},
  h=>{h.result.proof.target=baseline;},h=>{h.result.proof.baseline=target;},h=>{h.result.proof.kind='unverified';},
  h=>{h.result.proof.workerPid=0;},h=>{h.result.proof.savedProcessConfigurationVerified=false;},
  h=>{h.result.proof.rollbackRetained=false;},h=>{h.result.proof.otherProcessesUnchanged=false;},
  h=>{h.result.proof.businessDataWrittenByAudit=true;},h=>{h.result.proof.mailEnabled=true;},h=>{h.result.proof.at='invalid';},
  h=>{h.state.status='activating';},h=>{h.state.applicationCompletion.status='pending';},
  h=>{h.state.applicationManifestSha256='f'.repeat(64);},h=>{h.state.applicationCompletion.workerPid++;},
  h=>{h.state.applicationCompletion.certificateSha256='f'.repeat(64);},h=>{h.active.target=baseline;},
  h=>{h.active.port++;},h=>{h.operation=true;},h=>{h.certificates.delete(h.result.proof.certificateSha256);},
 ];
 for(const mutate of mutations){const h=recoveredCompletionHarness();mutate(h);await assert.rejects(h.run());assert.equal(h.completed,undefined);assert.ok(!h.events.includes('complete'));}
});

test('operation or state drift while retention is checked refuses before creating completion',async()=>{
 for(const change of [h=>{h.operation=true;},h=>{h.state.applicationCompletion.certificateSha256='e'.repeat(64);},h=>{h.active.target=baseline;}]){
  const h=recoveredCompletionHarness();h.duringRetention=()=>change(h);
  await assert.rejects(h.run(),/application_publication_completion_(changed|operation_pending)/);
  assert.equal(h.completed,undefined);assert.deepEqual(h.events,['recovery','lock','retention']);
 }
});

test('a recovery or completion persistence callback error never reports a completed publication',async()=>{
 const recovery=recoveredCompletionHarness();recovery.recoveryError=Object.assign(Error('recovery fsync failed'),{code:'EIO'});
 await assert.rejects(recovery.run(),error=>error===recovery.recoveryError);
 assert.deepEqual(recovery.events,['recovery']);assert.equal(recovery.completed,undefined);
 const completion=recoveredCompletionHarness();completion.completionError=Object.assign(Error('completion fsync failed'),{code:'EIO'});
 await assert.rejects(completion.run(),error=>error===completion.completionError);
 assert.deepEqual(completion.events,['recovery','lock','retention','complete']);assert.equal(completion.completed,undefined);
 assert.deepEqual(completion.recoveries,[completion.result]);
});
