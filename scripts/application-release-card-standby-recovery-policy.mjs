import * as fs from 'node:fs';
import {createHash} from 'node:crypto';
import {dirname} from 'node:path';
import {isDeepStrictEqual} from 'node:util';
import {bookingHostRead,bookingHostSync} from './booking-handoff-host-io.mjs';
import {ownedReleasePath} from './release-toolchain-source.mjs';
import {readOnlineRetentionHistory} from './online-release-retention.mjs';
import {retentionCanonicalText,retentionHash} from './online-release-retention-policy.mjs';
import {inspectOnlineRetentionReconciliation} from './online-release-retention-writer.mjs';
import {CARD_RECOVERY_RETIRED_TOOL} from './application-release-card-recovery-source.mjs';

const target='ab73da04131a0f8075ca5e8d1382176f954f4f93';
const active='b938dcc3d9d4f77d967592b4e7bbd6192bbb5638';
const rollback='37854fc0ba8aebd923d6c189608304888fe40ae1';
const victim='6d3144b6368531778112b209aedf23c3547550b3';
const root='/var/lib/faolla-card-standby-recovery', incident=root+'/'+target;
const operation='/var/lib/faolla-maintenance/merchant-space/operation.lock';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const sha=/^[a-f0-9]{40}$/;
const need=(ok,code)=>{if(!ok)throw Error('card_standby_recovery_'+code);};
const hash=v=>createHash('sha256').update(v).digest('hex');

export function newCardRecoveryServicePlan(toolRevision) {
  need(sha.test(toolRevision??'')&&toolRevision!==target,'tool');
  const cwd='/var/lib/faolla-online-code/'+toolRevision;
  const argv=['/usr/bin/node',cwd+'/scripts/application-release-card-standby-recovery.mjs','run'];
  return {cwd,argv,unit:'faolla-card-standby-recovery-'+toolRevision,
    properties:['Type=oneshot','Restart=no','TimeoutStartSec=1200','KillMode=control-group',
      'WorkingDirectory='+cwd,'StandardOutput=journal','StandardError=journal']};
}

export function ensureCardRecoveryVault(windowId) {
  need(uuid.test(windowId??'')&&process.platform==='linux'&&process.getuid?.()===0,'window');
  const destination=incident+'/'+windowId;
  if(!fs.existsSync(root)) {ownedReleasePath(dirname(root),{directory:true});fs.mkdirSync(root,{mode:0o700});bookingHostSync(dirname(root));}
  ownedReleasePath(root,{directory:true,privateMode:true});
  // The incident directory is a durable one-shot barrier. An interrupted or
  // uncertain close never silently starts a second attempt.
  fs.mkdirSync(incident,{mode:0o700});bookingHostSync(root);
  const base=ownedReleasePath(incident,{directory:true,privateMode:true});
  const owner=ownedReleasePath(operation,{directory:true,privateMode:true});
  need(base.dev===owner.dev,'archive_device');
  fs.mkdirSync(destination,{mode:0o700});bookingHostSync(incident);
  ownedReleasePath(destination,{directory:true,privateMode:true});return destination;
}

export function assertCardRetirementClosure({history,toolRevision,closure,archive,completed,released,archivedIdentity}) {
  need(sha.test(toolRevision??'')&&toolRevision!==target&&history?.entries?.length>=83,'history');
  const old=history.entries[81], final=history.entries[82];
  need(old?.sequence===82&&final?.sequence===83&&final.kind==='retire'&&final.toolRevision===target&&
    final.active.target===active&&final.rollback.target===rollback&&final.victim?.target===victim&&final.victim.process.port===3108&&
    final.stoppedProcess?.status==='stopped'&&final.stoppedProcess.pid===0&&final.previousSha256===retentionHash(old),'history');
  const closureSha256=hash(retentionCanonicalText(closure)), headSha256=retentionHash(final);
  need(closure.kind==='card-standby-retirement-closure'&&closure.target===target&&closure.toolRevision===toolRevision&&
    uuid.test(closure.window?.id??'')&&closure.oldHeadSha256===final.previousSha256&&closure.newHeadSha256===headSha256&&
    closure.stopReplayed===false&&closure.saveReplayed===false&&closure.publicationAuthority===false,'closure');
  const witness=closure.witness, pinned=witness?.files;
  need(witness?.kind==='card-standby-persisted-retirement-witness'&&witness.target===target&&witness.baseline===active&&
    witness.rollback===rollback&&witness.standby===victim&&witness.slot===83&&witness.headSequence===82&&
    witness.persisted===true&&witness.standbyPortFree===true&&witness.mutationPerformed===false&&
    pinned?.headSha256===final.previousSha256,'original_witness');
  for(const [file,original,proof] of [['before.json','before','beforeSha256'],['prepared.json','prepared','preparedSha256'],
    ['recovery-pm2.json','recovery','recoverySha256']])
    need(/^[a-f0-9]{64}$/.test(final[proof]??'')&&closure.originals?.[file]?.sha256===final[proof]&&pinned.files?.[original]?.sha256===final[proof],'original_evidence');
  need(archive.kind==='active-incident-original-operation-archived'&&isDeepStrictEqual(archive.window,closure.window)&&
    archive.closureSha256===closureSha256&&archive.source===operation&&archive.destination===incident+'/'+closure.window.id+'/operation.lock'&&
    archive.originalInodeRetained===true&&isDeepStrictEqual(archive.original,archivedIdentity)&&archive.publicationAuthority===false&&
    String(archivedIdentity.dev)===witness.physical?.oldLock?.device&&String(archivedIdentity.ino)===witness.physical.oldLock.inode,'archive');
  need(completed.kind==='card-standby-retirement-reconciled'&&completed.target===target&&completed.toolRevision===toolRevision&&
    completed.closureSha256===closureSha256&&completed.archiveSha256===hash(retentionCanonicalText(archive))&&completed.headSha256===headSha256&&
    completed.originalInodeRetained===true&&completed.publicationAuthority===false,'completion');
  need(released.kind==='card-standby-retirement-replacement-released'&&released.closureSha256===closureSha256&&
    released.originalInodeRetained===true&&released.publicationAuthority===false,'release');
  return {headSha256,closureSha256};
}

export function assertCardBridgeRecoveryTail(tail,toolRevision){
  const before=tail?.before;
  need(sha.test(toolRevision??'')&&toolRevision!==CARD_RECOVERY_RETIRED_TOOL&&toolRevision!==target&&
    tail?.status==='complete-uncommitted-tail'&&before?.kind==='converge'&&before.victim===null&&
    before.toolRevision===toolRevision&&before.active?.target===target&&before.rollback?.target===active&&
    before.applicationRelease?.target===target&&before.applicationRelease.baseline===active&&
    tail.previous?.entries?.length===83,'bridge_recovery_evidence');
  return tail.previous;
}

export function readCardRetirementClosure(toolRevision,{bridgeRecovery=false}={}) {
  need(sha.test(toolRevision??'')&&toolRevision!==CARD_RECOVERY_RETIRED_TOOL&&toolRevision!==target,'tool');
  ownedReleasePath(incident,{directory:true,privateMode:true});
  const names=fs.readdirSync(incident);need(names.length===1&&uuid.test(names[0]),'window');
  const directory=incident+'/'+names[0], savedOperation=directory+'/operation.lock';
  ownedReleasePath(directory,{directory:true,privateMode:true});
  const original=ownedReleasePath(savedOperation,{directory:true,privateMode:true});
  need(fs.readdirSync(savedOperation).length===0,'archive');
  const read=name=>{const bytes=bookingHostRead(directory+'/'+name+'.json'),doc=JSON.parse(bytes);need(bytes===retentionCanonicalText(doc),'encoding');return doc;};
  let history;
  if(bridgeRecovery){
    const tail=inspectOnlineRetentionReconciliation();
    if(tail.status==='already-committed')history=tail.history;
    else history=assertCardBridgeRecoveryTail(tail,toolRevision);
  }else history=readOnlineRetentionHistory();
  const closure=read('retirement-closure');need(closure.window?.id===names[0],'window');
  // The committed retirement was performed by T2. Any new incomplete bridge
  // tail must still be owned by this invocation's current tool, not T2.
  const result=assertCardRetirementClosure({history,toolRevision:CARD_RECOVERY_RETIRED_TOOL,closure,archive:read('operation-archived'),
    completed:read('reconciliation-completed'),released:read('replacement-released'),
    archivedIdentity:Object.fromEntries(['dev','ino','uid','mode'].map(k=>[k,original[k]]))});
  return Object.freeze(Object.defineProperties(result,{
    originalMainReview:{value:closure.originalMainReview},originalPrReview:{value:closure.originalPrReview},
  }));
}

export function assertCardRetirementBinding(expected,observed){
  need(expected?.toolRevision===CARD_RECOVERY_RETIRED_TOOL&&/^[a-f0-9]{64}$/.test(expected.headSha256??'')&&
    /^[a-f0-9]{64}$/.test(expected.closureSha256??'')&&expected.headSha256===observed?.headSha256&&
    expected.closureSha256===observed?.closureSha256,'binding');
  return observed;
}

export function readBoundCardRetirementClosure(source,{bridgeRecovery=false}={}){
  return assertCardRetirementBinding(source.retirement,readCardRetirementClosure(source.toolRevision,{bridgeRecovery}));
}
