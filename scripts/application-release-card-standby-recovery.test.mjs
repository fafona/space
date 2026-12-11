import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {retentionCanonicalText as canonical,retentionHash} from './online-release-retention-policy.mjs';
import {assertCardRetirementClosure,assertCardRetirementBinding,assertCardBridgeRecoveryTail,newCardRecoveryServicePlan} from './application-release-card-standby-recovery-policy.mjs';
import {CARD_RECOVERY_TARGET as target,CARD_RECOVERY_BASELINE as active,CARD_RECOVERY_RETIRED_TOOL as retiredTool} from './application-release-card-recovery-source.mjs';
import {applicationPublicationServicePlan} from './application-release-publish.mjs';
import {assertCardBridgeHostPreflightReceipt,cardBridgePublicationServicePlan} from './application-release-card-bridge-publish.mjs';
import {APPLICATION_RELEASE_TIMEOUT_SECONDS as time} from './application-release-timeouts.mjs';

const toolRevision='a'.repeat(40), rollback='37854fc0ba8aebd923d6c189608304888fe40ae1';
const victim='6d3144b6368531778112b209aedf23c3547550b3', window={id:'12345678-1000-4000-8000-0123456789ab'};
const archivedIdentity={dev:2,ino:10,uid:0,mode:0o40700};
const hash=value=>createHash('sha256').update(canonical(value)).digest('hex');

function closureFixture(){
 const old={sequence:82},final={sequence:83,kind:'retire',toolRevision:target,active:{target:active},rollback:{target:rollback},
  victim:{target:victim,process:{port:3108}},stoppedProcess:{status:'stopped',pid:0},previousSha256:retentionHash(old),
  beforeSha256:'1'.repeat(64),preparedSha256:'2'.repeat(64),recoverySha256:'3'.repeat(64)};
 const witness={kind:'card-standby-persisted-retirement-witness',target,baseline:active,rollback,standby:victim,slot:83,
  headSequence:82,persisted:true,standbyPortFree:true,mutationPerformed:false,physical:{oldLock:{device:'2',inode:'10'}},
  files:{headSha256:final.previousSha256,files:{before:{sha256:final.beforeSha256},prepared:{sha256:final.preparedSha256},recovery:{sha256:final.recoverySha256}}}};
 const headSha256=retentionHash(final), closure={kind:'card-standby-retirement-closure',target,toolRevision,window,
  oldHeadSha256:final.previousSha256,newHeadSha256:headSha256,stopReplayed:false,saveReplayed:false,publicationAuthority:false,witness,
  originals:{'before.json':{sha256:final.beforeSha256},'prepared.json':{sha256:final.preparedSha256},'recovery-pm2.json':{sha256:final.recoverySha256}}};
 const closureSha256=hash(closure),archive={kind:'active-incident-original-operation-archived',window,closureSha256,
  source:'/var/lib/faolla-maintenance/merchant-space/operation.lock',
  destination:'/var/lib/faolla-card-standby-recovery/'+target+'/'+window.id+'/operation.lock',
  original:archivedIdentity,originalInodeRetained:true,publicationAuthority:false};
 const completed={kind:'card-standby-retirement-reconciled',toolRevision,target,closureSha256,archiveSha256:hash(archive),
  headSha256,originalInodeRetained:true,publicationAuthority:false};
 const released={kind:'card-standby-retirement-replacement-released',closureSha256,originalInodeRetained:true,publicationAuthority:false};
 const history={entries:[...Array(81).fill(null),old,final]};
 return structuredClone({history,toolRevision,closure,archive,completed,released,archivedIdentity});
}
test('bridge requires the exact archived operation, durable closure, and replacement release',()=>{
 const input=closureFixture();
 assert.deepEqual(assertCardRetirementClosure(input),{headSha256:input.closure.newHeadSha256,closureSha256:hash(input.closure)});
 for(const change of [i=>i.archive.original.ino++,i=>i.history.entries[82].victim.process.port++,
  i=>i.closure.toolRevision=target,i=>i.closure.stopReplayed=true,i=>i.closure.saveReplayed=true,
  i=>i.closure.originals['recovery-pm2.json'].sha256='9'.repeat(64),i=>i.closure.witness.physical.oldLock.inode='11',
  i=>i.released.publicationAuthority=true,i=>i.completed.archiveSha256='b'.repeat(64),
  i=>i.history.entries.length=82,i=>i.released={}]){
  const input=closureFixture();
  // Keep the witness object independent from the claimed archive identity.
  input.archivedIdentity=structuredClone(input.archivedIdentity);
  change(input);assert.throws(()=>assertCardRetirementClosure(input),/card_standby_recovery_/);
 }
});
test('bound checks preserve the T2 retirement while an incomplete new tail must belong to T3',()=>{
 const stored=closureFixture();
 for(const receipt of [stored.closure,stored.completed])receipt.toolRevision=retiredTool;
 stored.archive.closureSha256=stored.completed.closureSha256=stored.released.closureSha256=hash(stored.closure);
 stored.completed.archiveSha256=hash(stored.archive);
 const observed=assertCardRetirementClosure({...stored,toolRevision:retiredTool});
 assert.throws(()=>assertCardRetirementClosure(stored),/card_standby_recovery_closure/);
 const expected={...observed,toolRevision:retiredTool};
 assert.equal(assertCardRetirementBinding(expected,observed),observed);
 for(const patch of [{toolRevision},{headSha256:'8'.repeat(64)},{closureSha256:'9'.repeat(64)}]){
  assert.throws(()=>assertCardRetirementBinding({...expected,...patch},observed),/card_standby_recovery_binding/);
 }
 const tail={status:'complete-uncommitted-tail',previous:stored.history,before:{kind:'converge',victim:null,
  active:{target},rollback:{target:active},toolRevision,applicationRelease:{target,baseline:active}}};
 assert.equal(assertCardBridgeRecoveryTail(tail,toolRevision),stored.history);
 assert.throws(()=>assertCardBridgeRecoveryTail(tail,retiredTool),/bridge_recovery_evidence/);
 assert.throws(()=>assertCardBridgeRecoveryTail({...tail,before:{...tail.before,toolRevision:retiredTool}},toolRevision),/bridge_recovery_evidence/);
 assert.throws(()=>assertCardBridgeRecoveryTail({...tail,status:'partial-tail'},toolRevision),/bridge_recovery_evidence/);
});
test('recovery and bridge use fixed independent server-owned units without changing original plan',()=>{
 const recover=newCardRecoveryServicePlan(toolRevision), bridge=cardBridgePublicationServicePlan(toolRevision);
 const standard=applicationPublicationServicePlan(target,active);
 assert.equal(bridge.unit,standard.unit);
 assert.equal(bridge.source,recover.cwd);
 assert.deepEqual(standard.command,['/usr/bin/node',standard.source+'/scripts/application-release-publish.mjs','run',target,active]);
 assert.deepEqual(bridge.command,['/usr/bin/node',bridge.source+'/scripts/application-release-card-bridge-publish.mjs','card-bridge-run']);
 assert.ok(bridge.properties.includes('ExecStopPost=/usr/bin/node '+bridge.entry+' card-bridge-recover'));
 assert.ok(bridge.properties.includes('TimeoutStartSec='+time.publisherStart));
 assert.ok(bridge.properties.includes('TimeoutStopSec='+time.publisherStop));
 assert.deepEqual(recover.argv,['/usr/bin/node',recover.cwd+'/scripts/application-release-card-standby-recovery.mjs','run']);
 assert.notEqual(bridge.unit,recover.unit);
 assert.throws(()=>cardBridgePublicationServicePlan(target));
 assert.throws(()=>newCardRecoveryServicePlan(target));
});
test('only an exact completed host stability receipt can pass the bridge preflight',()=>{
 assert.doesNotThrow(()=>assertCardBridgeHostPreflightReceipt('{"kind":"host-boot-stable","changed":false}\n'));
 for(const log of ['', '{"kind":"host-boot-stable","changed":true}\n','{"kind":"host-boot-stable","changed":false,"pending":true}\n',
  '{"kind":"host-boot-stable","changed":false}\n{"kind":"unexpected"}\n'])assert.throws(()=>assertCardBridgeHostPreflightReceipt(log),/host_boot_receipt/);
});
