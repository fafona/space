import {randomBytes} from 'node:crypto';
import {readTemplate270ClosureReceipt} from './ordinary-unpublished-template-closure-reader.mjs';
import {TEMPLATE270_TARGET,TEMPLATE270_STATE_SHA256,template270Hash} from './ordinary-unpublished-template-closure-policy.mjs';
import {OCCUPIED_OWNER,assertTemplate270OccupiedReview} from './ordinary-unpublished-template-occupied-closure-review.mjs';
import {readOrdinaryPreparationHistoryWindow} from './prepare-online-release-tool.mjs';
import {readOrdinaryStageHistoryWindow} from './online-release-retention-writer.mjs';

const hex=(text,n)=>typeof text==='string'&&text.length===n&&!/[^a-f0-9]/u.test(text);
const need=(ok,code)=>{if(!ok)throw Error('template270_closure_'+code);};
const openWindows=new WeakMap();

// Accept only a capability recognized by the original lock managers, never
// a caller's "held" flag, readback callback, FD, or reconstructed identity.
export function withTemplate270OrdinaryHistoryWindow({lane,target,lock},work){
 need(['tool-preparation','stage-application'].includes(lane)&&hex(target,40)&&target!==TEMPLATE270_TARGET&&
  lock&&typeof work==='function','history_lock_required');
 const readWindow=()=>lane==='tool-preparation'?readOrdinaryPreparationHistoryWindow(lock):readOrdinaryStageHistoryWindow(lock,target);
 const before=readWindow();
 need(before&&before.lane===lane&&hex(before.lockWindowSha256,64),'history_lock_required');
 const token=Object.freeze({});
 const recheck=()=>need(readWindow()===before,'history_lock_changed');
 openWindows.set(token,{target,lane,lockWindowSha256:template270Hash(JSON.stringify([lane,target,before.lockWindowSha256])),recheck});
 try{
  recheck();
  const result=work(token);
  need(result?.then===undefined,'history_async_not_allowed');
  recheck();
  return result;
 }finally{openWindows.delete(token);}
}

function locked(token,stateText){
 const context=openWindows.get(token);
 need(context,'history_lock_required');
 context.recheck();
 need(typeof stateText==='string'&&Buffer.byteLength(stateText)<256*1024&&
  template270Hash(stateText)===TEMPLATE270_STATE_SHA256,'history_original_record_changed');
 return context;
}

// This is the formal-call seam, currently V1 only. No path, test flag, local
// proof, alternate reader, or externally supplied root can activate V2 here.
// V1 still enforces the empty-port rule; its independent trust state is unchanged.
export function readTemplate270LockedClosureReceipt(token,stateText){
 const context=locked(token,stateText);
 const result=readTemplate270ClosureReceipt();
 context.recheck();
 return result;
}

// Qualification of the future V2 proof exchange, never a production reader.
// The evidence source must answer a new nonce within the same locked window.
export function verifyTemplate270V2HistoryProofForReview(token,stateText,{readEvidence,sourceCommit,sourceSha256,active,rollback}={}){
 const context=locked(token,stateText);
 need(typeof readEvidence==='function'&&hex(sourceCommit,40)&&hex(sourceSha256,64)&&
  hex(active,40)&&hex(rollback,40)&&active!==rollback,'history_source_unconfirmed');
 const freshNonce=randomBytes(32).toString('hex');
 const response=readEvidence(Object.freeze({freshNonce,target:TEMPLATE270_TARGET,toolRevision:context.target,lane:context.lane,
  lockWindowSha256:context.lockWindowSha256,originalStateSha256:TEMPLATE270_STATE_SHA256,active,rollback}));
 context.recheck();
 need(response?.pin?.sourceRevision===sourceCommit&&response.pin.sourceSha256===sourceSha256,'history_source_unconfirmed');
 const result=assertTemplate270OccupiedReview({pin:response.pin,receipt:response.receipt,issuedEvidence:response.issuedEvidence,
  currentEvidence:response.currentEvidence,freshNonce,now:Date.now(),expectedLockWindow:context.lockWindowSha256,
  expectedActive:active,expectedRollback:rollback});
 context.recheck();
 need(result.target===TEMPLATE270_TARGET&&result.port===3108&&result.occupied&&result.owner===OCCUPIED_OWNER,'history_result_unconfirmed');
 return Object.freeze({historicalRecord:result.target,port:3108,occupied:true,occupant:OCCUPIED_OWNER,
  isolatedOnly:true,formalClosureAuthorized:false,productionEligible:false});
}
