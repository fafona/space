// Additive ordinary-release policy only; never use for historic release lanes.
import {createHash} from 'node:crypto';
import {isManagedOnlineReleasePort,ORDINARY_RELEASE_RESERVED_PORT} from './online-release-ordinary-slot-policy.mjs';

const reservedSlotFailure = condition => {throw Error(`ordinary_release_reserved_slot_${condition}`);};
const reservedSlotSha = /^[a-f0-9]{40}(?![\s\S])/;
const reservedSlotDigest = /^[a-f0-9]{64}(?![\s\S])/;
const reservedSlotAddress = '127.0.0.1';
export function assertOrdinaryReleaseReservedSlotAdmission(text,{target,baseline,controller,retentionHeadSha256}) {
  if (![target,baseline,controller].every(value=>typeof value==='string'&&reservedSlotSha.test(value)) ||
      target===baseline||typeof retentionHeadSha256!=='string'||!reservedSlotDigest.test(retentionHeadSha256)) reservedSlotFailure('admission_identity');
  const expected={schemaVersion:1,kind:'ordinary-release-reserved-slot-admission',target,baseline,controller,retentionHeadSha256,
    address:reservedSlotAddress,port:ORDINARY_RELEASE_RESERVED_PORT};
  // Exact canonical input (one terminal newline), including no duplicate keys or extra claims.
  if(text!==JSON.stringify(expected)+'\n')reservedSlotFailure('admission_invalid');
  return {admission:expected,sha256:createHash('sha256').update(text).digest('hex')};
}
export function assertOrdinaryReleaseReservedSlot({phase,listeners,connections,processes,nginxText,expected}) {
  if(!['vacant','private','routed'].includes(phase)||![listeners,connections,processes].every(Array.isArray))reservedSlotFailure('observation_invalid');
  // Only for the new candidate; an inherited reserved release has an existing, certified route.
  if(phase!=='routed'&&(typeof nginxText!=='string'||!nginxText.trim()||/\b3111\b/.test(nginxText)))reservedSlotFailure('nginx_already_references_port');
  const observed=listeners.filter(row=>row?.port===ORDINARY_RELEASE_RESERVED_PORT);
  const onPort=processes.filter(row=>row?.port===ORDINARY_RELEASE_RESERVED_PORT||
    (Array.isArray(row?.args)&&row.args.some((arg,i)=>['-p','--port'].includes(arg)&&String(row.args[i+1])===String(ORDINARY_RELEASE_RESERVED_PORT)||arg===`--port=${ORDINARY_RELEASE_RESERVED_PORT}`)));
  if(phase==='vacant'){
    if(expected!==undefined||observed.length||onPort.some(row=>row.status!=='stopped')||connections.some(row=>row?.localPort===ORDINARY_RELEASE_RESERVED_PORT||row?.peerPort===ORDINARY_RELEASE_RESERVED_PORT))reservedSlotFailure('port_occupied');
    return true;
  }
  if(!expected||!Number.isSafeInteger(expected.pid)||expected.pid<=0||!Number.isSafeInteger(expected.pmId)||expected.pmId<0||
      typeof expected.name!=='string'||!/^merchant-space-online-[a-f0-9]{12}(?![\s\S])/.test(expected.name)||
      typeof expected.cwd!=='string'||!expected.cwd.startsWith('/')||!expected.cwd.endsWith('/'+expected.name.slice(-12)+'-online'))reservedSlotFailure('candidate_identity');
  const candidate=processes.filter(row=>row?.name===expected.name||row?.pmId===expected.pmId||row?.pid===expected.pid);
  if(candidate.length!==1||onPort.filter(row=>row.status!=='stopped').length!==1||onPort.find(row=>row.status!=='stopped')!==candidate[0])reservedSlotFailure('candidate_identity');
  const [row]=candidate;
  if(row.name!==expected.name||row.pmId!==expected.pmId||row.pid!==expected.pid||row.cwd!==expected.cwd||row.status!=='online'||
      row.port!==ORDINARY_RELEASE_RESERVED_PORT||row.executable!==`${row.cwd}/node_modules/next/dist/bin/next`||
      JSON.stringify(row.args)!==JSON.stringify(['start','-H',reservedSlotAddress,'-p',String(ORDINARY_RELEASE_RESERVED_PORT)]))reservedSlotFailure('candidate_identity');
  if(observed.length!==1||observed[0].address!==reservedSlotAddress||observed[0].pid!==expected.pid)reservedSlotFailure('listener_owner');
  return true;
}
export function assertOnlineProxyRestoreOwnership(currentContents,{oldHash,newHash}) {
  const digest=createHash('sha256').update(currentContents).digest('hex');
  if(digest!==oldHash&&digest!==newHash)throw Error('rollback_proxy_not_owned');
}
export function assertOnlineCandidateVersion(payload,target) {
  if(payload?.buildId!==target)throw Error('candidate_version_mismatch');
}
export function ordinaryReservedOnlineProxy(original, oldPort, newPort, sha) {
  if (![oldPort,newPort].includes(ORDINARY_RELEASE_RESERVED_PORT)||![oldPort,newPort].every(isManagedOnlineReleasePort)||
      oldPort===newPort||!/^[a-f0-9]{40}$/.test(sha))throw Error('online_proxy_identity_invalid');
  const prior=`proxy_pass http://127.0.0.1:${oldPort};`;
  if (!original.includes(prior) || original.includes(`proxy_pass http://127.0.0.1:${newPort};`)) throw Error('online_proxy_baseline_invalid');
  return original.replaceAll(prior,`proxy_pass http://127.0.0.1:${newPort};`).replace(/X-Faolla-Card-Release "[a-f0-9]{40}"/g,`X-Faolla-Card-Release "${sha}"`);
}
