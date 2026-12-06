import {createHash} from 'node:crypto';
import {isDeepStrictEqual as same} from 'node:util';

export const TEMPLATE270_TARGET='2b1716c08a0f93607fcc0a1efec8383af5dac83c';
export const TEMPLATE270_BASELINE='732a0a4b60f4d7ce497bae06f5b2740da0071b3b';
export const TEMPLATE270_STATE_SHA256='bf03962a7a0cd3a32de5bff2cdde2eeabb1b362d63d37dd82eecde405f1b0787';
export const TEMPLATE270_HISTORY=Object.freeze(['e007e45cfaa9677f5b03e61cc1567a34f2f7621d49fb41c62508f805fa111036','f851dd7f2b1f98bc19e2f582a96dd10770900ccbe265370fbaa147a6a229dc61']);
export const TEMPLATE270_PRODUCTION_KIND='reviewed-template270-unpublished-closure';
export const TEMPLATE270_ISOLATED_KIND='template270-closure-isolated-test-only';
export const TEMPLATE270_LANE='reviewed-application-code-only-v1';
// A local implementation is not production approval. A later independently
// reviewed change must pin the live observation mechanism, exact source and
// private evidence inventory. Do not populate this with fixture-derived facts.
export const TEMPLATE270_PRODUCTION_BINDING=null;

const fail=reason=>{throw Error('template270_closure_'+reason);};
export const needTemplate270=(ok,reason)=>{if(!ok)fail(reason);};
export const template270Hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const hash=s=>typeof s==='string'&&/^[a-f0-9]{64}(?![\s\S])/.test(s);
const revision=s=>typeof s==='string'&&/^[a-f0-9]{40}(?![\s\S])/.test(s);
const isObj=o=>!!o&&Object.getPrototypeOf(o)===Object.prototype;
const exact=(o,k)=>isObj(o)&&same(Object.keys(o).sort(),[...k].sort());
export function template270Canonical(value){
 if(Array.isArray(value))return '['+value.map(template270Canonical).join(',')+']';
 if(isObj(value))return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+template270Canonical(value[k])).join(',')+'}';
 needTemplate270(value===null||typeof value==='boolean'||typeof value==='string'||Number.isSafeInteger(value),'evidence_encoding');
 return JSON.stringify(value);
}

export const TEMPLATE270_ARTIFACT_KEYS=Object.freeze(['state','runtime','buildJournal','sourceInventory','controllerAttempts','preservedConfigs']);
export const TEMPLATE270_WINDOW_KEYS=Object.freeze(['activeState','rollbackState','retentionHead','routeConfig','processRegistry','processSave','worker','jobIndex','maintenance','releaseIndex']);
export const TEMPLATE270_NEGATIVE_KEYS=Object.freeze(['portListener','routeReference','runningProcess','savedProcess','workerReference','systemUnit','scheduledTask','buildOutput','migrationEvidence','otherOperation','retentionReference','publicationCompletion']);
const copy=structuredClone;
const fixed=(digests,keys)=>exact(digests,keys)&&Object.values(digests).every(hash);
export function assertTemplate270Approval(approval,{isolated=false}={}){
 if(!isolated)needTemplate270(TEMPLATE270_PRODUCTION_BINDING!==null&&approval===TEMPLATE270_PRODUCTION_BINDING,'production_binding_missing');
 needTemplate270(exact(approval,['kind','candidatePort','toolRevision','bootstrapSha256','artifacts','historicalReceipts'])&&
  approval.kind===(isolated?TEMPLATE270_ISOLATED_KIND:TEMPLATE270_PRODUCTION_KIND)&&revision(approval.toolRevision)&&
  approval.toolRevision!==TEMPLATE270_TARGET&&approval.toolRevision!==TEMPLATE270_BASELINE&&
  Number.isSafeInteger(approval.candidatePort)&&approval.candidatePort>=3103&&approval.candidatePort<=3110&&
  hash(approval.bootstrapSha256)&&fixed(approval.artifacts,TEMPLATE270_ARTIFACT_KEYS)&&Array.isArray(approval.historicalReceipts)&&approval.historicalReceipts.length===2&&
  approval.historicalReceipts.every(hash)&&approval.historicalReceipts[0]<approval.historicalReceipts[1],'approval_invalid');
 if(!isolated)needTemplate270(approval.artifacts.state===TEMPLATE270_STATE_SHA256&&same(approval.historicalReceipts,TEMPLATE270_HISTORY),'production_pin_mismatch');
 return approval;
}

export function assertTemplate270Observation(value,approval,{isolated=false}={}){
 assertTemplate270Approval(approval,{isolated});
 needTemplate270(exact(value,['candidate','historicalReceipts','artifacts','window','negative'])&&
  exact(value.candidate,['target','baseline','lane','status','port'])&&same(value.candidate,{target:TEMPLATE270_TARGET,
   baseline:TEMPLATE270_BASELINE,lane:TEMPLATE270_LANE,status:'preparing',port:approval.candidatePort})&&
  same(value.historicalReceipts,approval.historicalReceipts)&&same(value.artifacts,approval.artifacts),'original_evidence_changed');
 needTemplate270(exact(value.window,['active','rollback','identities','maintenanceEnded','referenceIndexVerified'])&&
  revision(value.window.active)&&revision(value.window.rollback)&&value.window.active!==value.window.rollback&&
  ![value.window.active,value.window.rollback].includes(TEMPLATE270_TARGET)&&fixed(value.window.identities,TEMPLATE270_WINDOW_KEYS)&&
  value.window.maintenanceEnded===true&&value.window.referenceIndexVerified===true,'protected_window_unconfirmed');
 needTemplate270(exact(value.negative,TEMPLATE270_NEGATIVE_KEYS)&&Object.values(value.negative).every(v=>v===false),'candidate_usage_unconfirmed');
 return value;
}

export function createTemplate270ClosureReceipt({before,after,approval,at,isolated=false}){
 assertTemplate270Observation(before,approval,{isolated});assertTemplate270Observation(after,approval,{isolated});
 needTemplate270(same(before,after),'evidence_changed');
 needTemplate270(typeof at==='string'&&Number.isFinite(Date.parse(at))&&new Date(at).toISOString()===at,'timestamp_invalid');
 return {kind:approval.kind,schemaVersion:1,target:TEMPLATE270_TARGET,toolRevision:approval.toolRevision,originalStatePreserved:true,
  approvalSha256:template270Hash(template270Canonical(approval)),observation:copy(before),observedAt:at};
}

export function assertTemplate270ClosureReceipt({receipt,current,approval,isolated=false}){
 needTemplate270(exact(receipt,['kind','schemaVersion','target','toolRevision','originalStatePreserved','approvalSha256','observation','observedAt']),'receipt_invalid');
 const expected=createTemplate270ClosureReceipt({before:receipt.observation,after:receipt.observation,approval,at:receipt.observedAt,isolated});
 needTemplate270(same(receipt,expected),'receipt_invalid');assertTemplate270Observation(current,approval,{isolated});
 // At future reads, current active/rollback may have legitimately advanced.
 // Revalidate all the original/candidate-negative facts and the current
 // independently verified window. The receipt cannot freeze an old route.
 needTemplate270(same(receipt.observation.candidate,current.candidate)&&same(receipt.observation.artifacts,current.artifacts)&&
  same(receipt.observation.historicalReceipts,current.historicalReceipts),'receipt_binding_changed');
 return true;
}
