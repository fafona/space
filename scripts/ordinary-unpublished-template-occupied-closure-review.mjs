// Review-only protocol. No production trust source, filesystem entry or signer.
// Nothing in the installed production tool or standalone launcher imports this file.
import {createPublicKey, verify} from 'node:crypto';
import {isDeepStrictEqual as same} from 'node:util';
import {
 TEMPLATE270_TARGET, TEMPLATE270_BASELINE, TEMPLATE270_LANE, TEMPLATE270_STATE_SHA256,
 TEMPLATE270_HISTORY, TEMPLATE270_ARTIFACT_KEYS, TEMPLATE270_WINDOW_KEYS, TEMPLATE270_NEGATIVE_KEYS,
 template270Canonical, template270Hash,
} from './ordinary-unpublished-template-closure-policy.mjs';

export const OCCUPIED_KIND='template270-occupied-closure-v2-isolated-review-only';
export const OCCUPIED_OWNER='c2c8e09ef6addb662c4dab278f27e49526e16424';
export const OCCUPIED_SCOPES=Object.freeze({
 route:Object.freeze(['baota-public', 'other-nginx-public-or-proven-inapplicable', 'active-and-draining-generations', 'internal-direct-and-indirect']),
 task:Object.freeze(['running', 'paused-recoverable', 'scheduled', 'indirect-and-external']),
 host:Object.freeze(['ipv4-and-ipv6-and-netns', 'kernel-socket-to-process', 'saved-process-and-release-history', 'current-and-rollback-retention']),
});
const ROLES=['issuer','route','task','host'];
const MAX_WINDOW=120000, MAX_AGE=10000, MAX_RECEIPT=86400000;
const own=(o,k)=>Object.hasOwn(o,k);
const obj=o=>o!==null&&typeof o==='object'&&Object.getPrototypeOf(o)===Object.prototype;
const fields=(o,k)=>obj(o)&&Object.keys(o).length===k.length&&k.every(x=>own(o,x));
const h=x=>typeof x==='string'&&x.length===64&&!/[^a-f0-9]/.test(x);
const rev=x=>typeof x==='string'&&x.length===40&&!/[^a-f0-9]/.test(x);
const nat=x=>Number.isSafeInteger(x)&&x>=0;
const pos=x=>nat(x)&&x>0;
const allHashes=(o,k)=>fields(o,k)&&k.every(x=>h(o[x]));
const need=(b,code)=>{if(!b)throw Error('template270_occupied_review_'+code);};
const sha=x=>template270Hash(template270Canonical(x));
const bounded=value=>{
 let nodes=0;
 function visit(x,d){
  need(++nodes<=1500&&d<=12,'evidence_size');
  if(typeof x==='string'){need(x.length<=2048,'evidence_size');return;}
  if(x===null||typeof x==='boolean'||Number.isSafeInteger(x))return;
  if(Array.isArray(x)){need(x.length<=64,'evidence_size');for(const v of x)visit(v,d+1);return;}
  need(obj(x)&&Object.keys(x).length<=64,'evidence_encoding');
  for(const [k,v] of Object.entries(x)){need(k.length<=128,'evidence_size');visit(v,d+1);}
 }
 visit(value,0);
};
const expectedHistory={target:TEMPLATE270_TARGET,baseline:TEMPLATE270_BASELINE,lane:TEMPLATE270_LANE,status:'preparing',port:3108};

function assertTrust(pin){
 need(fields(pin,['kind','sourceRevision','sourceSha256','keys','host','boot','clock','ownerBuild','ownerRetention98','artifacts','historicalReceipts','scopeSha256'])&&
  pin.kind===OCCUPIED_KIND&&rev(pin.sourceRevision)&&h(pin.sourceSha256)&&fields(pin.keys,ROLES)&&
  [pin.host,pin.boot,pin.clock,pin.ownerBuild,pin.ownerRetention98].every(h)&&
  allHashes(pin.artifacts,TEMPLATE270_ARTIFACT_KEYS)&&pin.artifacts.state===TEMPLATE270_STATE_SHA256&&
  same(pin.historicalReceipts,TEMPLATE270_HISTORY)&&allHashes(pin.scopeSha256,Object.keys(OCCUPIED_SCOPES)),'trust_unqualified');
 const keys={};
 try{
  for(const role of ROLES){
   keys[role]=createPublicKey(pin.keys[role]);
   need(keys[role].asymmetricKeyType==='ed25519','trust_unqualified');
  }
 }catch{need(false,'trust_unqualified');}
 need(new Set(ROLES.map(r=>keys[r].export({type:'spki',format:'der'}).toString('hex'))).size===ROLES.length,'trust_not_independent');
 return keys;
}

function unwrap(envelope,role,key){
 need(fields(envelope,['body','signature'])&&typeof envelope.signature==='string'&&
  envelope.signature.length===128&&!/[^a-f0-9]/.test(envelope.signature),'signature_invalid');
 let verified=false;
 try{verified=verify(null,Buffer.from(template270Canonical([OCCUPIED_KIND,role,envelope.body])),key,Buffer.from(envelope.signature,'hex'));}catch{}
 need(verified,'signature_invalid');
 return envelope.body;
}

function windowFor({bundle,pin,keys,nonce,now,receiptId,purpose,maxAge}){
 need(fields(bundle,['route','task','host'])&&h(nonce)&&nat(now)&&h(receiptId),'window_invalid');
 let shared;
 for(const role of ['route','task','host']){
  const b=unwrap(bundle[role],role,keys[role]);
  need(fields(b,['context','inventory','scope','coverage','first','last','seen','dropped','drained','startSha256',
   'endSha256','streamSha256','candidateEvents','identityChanges','report'])&&
   same(b.coverage,OCCUPIED_SCOPES[role])&&b.inventory===pin.scopeSha256[role]&&b.scope===role&&
   nat(b.first)&&nat(b.last)&&pos(b.seen)&&b.last-b.first+1===b.seen&&
   b.dropped===0&&b.drained===true&&b.candidateEvents===0&&b.identityChanges===0&&
   [b.startSha256,b.endSha256,b.streamSha256].every(h)&&b.startSha256===b.endSha256,'coverage_unconfirmed');
  const c=b.context;
  need(fields(c,['nonce','host','boot','clock','from','until','receiptId','purpose','target'])&&
   c.target===TEMPLATE270_TARGET&&c.nonce===nonce&&c.host===pin.host&&c.boot===pin.boot&&c.clock===pin.clock&&
   c.receiptId===receiptId&&c.purpose===purpose&&nat(c.from)&&nat(c.until)&&
   c.until>c.from&&c.until-c.from<=MAX_WINDOW&&now>=c.until&&now-c.until<=maxAge,'window_invalid');
  if(shared)need(same(shared,c),'window_mismatch');
  shared=c;
  if(role==='route'||role==='task'){
   need(fields(b.report,['candidateReferences','inventorySha256'])&&b.report.candidateReferences===0&&
    b.report.inventorySha256===pin.scopeSha256[role],'references_unconfirmed');
  }
 }
 const host=bundle.host.body.report;
 need(fields(host,['candidate','historicalReceipts','artifacts','negative','listener','retention','lockWindow'])&&
  same(host.candidate,expectedHistory)&&same(host.historicalReceipts,pin.historicalReceipts)&&
  same(host.artifacts,pin.artifacts),'original_evidence_changed');
 need(fields(host.negative,TEMPLATE270_NEGATIVE_KEYS)&&TEMPLATE270_NEGATIVE_KEYS.every(
  k=>host.negative[k]===(k==='portListener')),'candidate_usage_unconfirmed');
 const l=host.listener;
 need(fields(l,['port','occupied','classification','owner','build','retention98','sockets'])&&
  l.port===3108&&l.occupied===true&&l.classification==='occupied-by-approved-other'&&l.owner===OCCUPIED_OWNER&&
  l.build===pin.ownerBuild&&l.retention98===pin.ownerRetention98&&Array.isArray(l.sockets)&&
  l.sockets.length>0&&l.sockets.length<=16,'listener_unconfirmed');
 const seen=new Set(),procs=new Map();
 for(const s of l.sockets){
  need(fields(s,['family','netns','inode','pid','birth','identitySha256','owner','build'])&&
   ['tcp4','tcp6'].includes(s.family)&&pos(s.netns)&&pos(s.inode)&&pos(s.pid)&&pos(s.birth)&&h(s.identitySha256)&&
   s.owner===OCCUPIED_OWNER&&s.build===pin.ownerBuild&&!seen.has(s.netns+':'+s.inode)&&
   (!procs.has(s.pid)||procs.get(s.pid)===sha([s.birth,s.identitySha256])),'listener_unconfirmed');
  seen.add(s.netns+':'+s.inode);procs.set(s.pid,sha([s.birth,s.identitySha256]));
 }
 const r=host.retention;
 need(fields(r,['active','rollback','identities','maintenanceEnded','referenceIndexVerified','chainVerified'])&&
  rev(r.active)&&rev(r.rollback)&&r.active!==r.rollback&&
  ![r.active,r.rollback].some(x=>x===TEMPLATE270_TARGET||x===OCCUPIED_OWNER)&&
  allHashes(r.identities,TEMPLATE270_WINDOW_KEYS)&&r.maintenanceEnded===true&&
  r.referenceIndexVerified===true&&r.chainVerified===true&&
  r.identities.retentionHead!==pin.ownerRetention98&&h(host.lockWindow),'protected_window_unconfirmed');
 return {shared,host};
}

// Inputs are from the disposable harness, not a way to authorize a formal run.
// In particular lock digests are NOT live lock capabilities. A formal adapter
// must establish both genuine locks and bind the independently collected events
// to them immediately before and after the authoritative read.
export function assertTemplate270OccupiedReview({pin,receipt,issuedEvidence,currentEvidence,freshNonce,now,
 expectedLockWindow,expectedActive,expectedRollback}){
 for(const value of [pin,receipt,issuedEvidence,currentEvidence])bounded(value);
 const keys=assertTrust(pin);
 const r=unwrap(receipt,'issuer',keys.issuer);
 need(fields(r,['kind','target','approvalSha256','receiptId','issued','expires','issuedNonce','evidenceSha256'])&&
  r.kind===OCCUPIED_KIND&&r.target===TEMPLATE270_TARGET&&r.approvalSha256===sha(pin)&&h(r.receiptId)&&
  h(r.issuedNonce)&&r.issuedNonce!==freshNonce&&h(freshNonce)&&nat(now)&&nat(r.issued)&&nat(r.expires)&&
  r.issued<=now&&now<r.expires&&r.expires-r.issued<=MAX_RECEIPT&&
  r.evidenceSha256===sha(issuedEvidence),'receipt_invalid');
 windowFor({bundle:issuedEvidence,pin,keys,nonce:r.issuedNonce,now:r.issued,receiptId:r.receiptId,purpose:'issue',maxAge:MAX_AGE});
 const current=windowFor({bundle:currentEvidence,pin,keys,nonce:freshNonce,now,receiptId:r.receiptId,purpose:'read',maxAge:MAX_AGE});
 need(current.shared.from>=r.issued&&h(expectedLockWindow)&&current.host.lockWindow===expectedLockWindow&&
  current.host.retention.active===expectedActive&&current.host.retention.rollback===expectedRollback,'binding_changed');
 return Object.freeze({target:TEMPLATE270_TARGET,port:3108,occupied:true,owner:OCCUPIED_OWNER,scope:'isolated-review-only'});
}
