// One reviewed historical event is abandoned, never relabelled completed.
// This module neither reads a host nor grants authority to write or delete.
import {isDeepStrictEqual} from 'node:util';
import {createHash} from 'node:crypto';
const freeze=value=>{if(value&&typeof value==='object'){Object.values(value).forEach(freeze);Object.freeze(value);}return value;};
export const storageReconciliationNeed=(value,code)=>{if(!value)throw Error('storage_reconciliation_'+code);};
const need=storageReconciliationNeed;
export const storageReconciliationDigest=bytes=>createHash('sha256').update(bytes).digest('hex');
export const STORAGE_RECONCILIATION=freeze({
 version:1,eventKey:'171a70b1fedc2a262a1b7efe845b44fec1c1fdc5e92e1f72c714c48b6747485e',
 sourceRevision:'ced209732bee0e36cadc1ef9ab42a00f9731bb4e',
 sourceInventorySha256:'c0c5320674131d0378420ec6c51ffb7569bba67250afbd8a701d89962f5923bb',
 installed:{bytes:2070,sha256:'a4468f1736e55d09123857217d484869cdb0442748e1dedc52e1b1f33ac2a25a',identity:'64769:2496492:33152:0:1:2070:1794615030142253954:1794615030142253954'},
 event:{target:'66645e5c5741179a918cf7488d5c99abc5aa7736',baseline:'3bbbe054fab2e6a1634599a90d4fbaa94edec946',
  certificateSha256:'1c6f58dd0cfeb278b10553e750c3011ef5a8d6083dee2eb615155b5e9a95ef0f',publicationSha256:'69533f2be19c220e9708d15a5cc3058e67c3aee29034a9eb10d5359cd42fb2ef',
  retentionHead:'1c6f58dd0cfeb278b10553e750c3011ef5a8d6083dee2eb615155b5e9a95ef0f',key:'171a70b1fedc2a262a1b7efe845b44fec1c1fdc5e92e1f72c714c48b6747485e'},
 files:[
  {name:'attempt.json',bytes:601,sha256:'2dad42e057634c55cbd0e88bdde1f8d9730ee1705fd3ba5f02e91e27362b34e7',identity:'64769:2512600:33152:0:1:601:1794761880324481999:1794761880324481999'},
  {name:'cleanup-started.json',bytes:39,sha256:'3b7c7017840cd7204deb744ed182f6b3e3aec72a19ec314772426159774b1df0',identity:'64769:2512601:33152:0:1:39:1794762031222087888:1794762031222087888'},
  {name:'plan.json',bytes:78397,sha256:'cf1d60663fa593f131d7d97cdf268c935df88d01a0954df45badd5f9d0fcd499',identity:'64769:2512599:33152:0:1:78397:1794761880321481967:1794761880321481967'},
 ],
 caches:[
  {path:'/www/wwwroot/merchant-space.web-releases/f42a76d6c359-online/.next/cache/webpack',manifestSha256:'78af870a1fc86e561d9b9d5854a2ddfd6aebf6847d1d92ab1bf8327b8e678c4e',fileCount:7,totalBytes:1593466640,entryCount:11},
  {path:'/www/wwwroot/merchant-space.web-releases/fca0817b3226-online/.next/cache/webpack',manifestSha256:'f6ac696c52691f723b8d4f466fc4f0f1e570e978006cfe79a3468ee6b3f8f0c8',fileCount:7,totalBytes:1619101095,entryCount:11},
 ],
 receiptPath:'/var/lib/faolla-storage-lifecycle-generations/000001/reconciliation.json',
});
export function assertStorageReconciliationPlan(plan,attempt,started){
 const p=STORAGE_RECONCILIATION;
 need(plan?.version===1&&plan.toolRevision===p.sourceRevision&&isDeepStrictEqual(plan.event,p.event)&&isDeepStrictEqual(attempt?.event,p.event),'event_binding');
 need(attempt.at==='2026-11-15T16:58:00.325Z'&&attempt.beforeAvailableBytes===22490787840&&attempt.automaticRetryAllowed===false&&started?.at==='2026-11-15T17:00:31.222Z','attempt_binding');
 need(Array.isArray(plan.caches)&&plan.caches.length===p.caches.length,'cache_binding');
 plan.caches.forEach((cache,index)=>{
  const expected=p.caches[index];
  need(cache?.cachePath===expected.path&&cache.releaseDirectory===expected.path.slice(0,-20)&&cache.fileCount===expected.fileCount&&cache.totalBytes===expected.totalBytes&&
   Array.isArray(cache.entries)&&cache.entries.length===expected.entryCount&&storageReconciliationDigest(JSON.stringify(cache))===expected.manifestSha256,'cache_binding');
 });
 return true;
}
export function createStorageReconciliationRecord({issuerRevision,issuerInventorySha256,reviewedAt}){
 need(typeof issuerRevision==='string'&&/^[a-f0-9]{40}$/u.test(issuerRevision)&&typeof issuerInventorySha256==='string'&&/^[a-f0-9]{64}$/u.test(issuerInventorySha256),'issuer');
 need(typeof reviewedAt==='string'&&reviewedAt.length===24&&Number.isFinite(Date.parse(reviewedAt))&&new Date(Date.parse(reviewedAt)).toISOString()===reviewedAt,'time');
 const p=STORAGE_RECONCILIATION;
 return {version:1,kind:'reviewed-storage-event-abandoned-no-replay',eventKey:p.eventKey,historicalOutcome:'unknown',
  oldSource:{revision:p.sourceRevision,inventorySha256:p.sourceInventorySha256},oldInstalled:structuredClone(p.installed),originalFiles:structuredClone(p.files),
  plannedCaches:structuredClone(p.caches),issuer:{revision:issuerRevision,inventorySha256:issuerInventorySha256},reviewedAt,
  plannedCacheRootsAbsentAtReview:true,originalRecordsModified:false,deletionsPerformed:false,oldEventReplayAllowed:false,futureEventsRequireOriginalQualification:true};
}
export function assertStorageReconciliationRecord(value){
 need(value&&typeof value==='object'&&!Array.isArray(value),'record');
 const expected=createStorageReconciliationRecord({issuerRevision:value.issuer?.revision,issuerInventorySha256:value.issuer?.inventorySha256,reviewedAt:value.reviewedAt});
 need(isDeepStrictEqual(value,expected),'record');
 return true;
}
