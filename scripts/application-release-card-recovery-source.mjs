// Read-only source and CI binding for the single card bridge candidate. This
// module issues no execution capability and never changes the ordinary gate.
import * as fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
import {assertFreshEvidence} from './release-toolchain-contracts.mjs';
import {assertUnchangedApplicationSource,inspectPinnedExecutionSource,collectRemoteReleaseReview,assertReviewFresh,parseSourceTree,sourceGit,RELEASE_REPOSITORY,RELEASE_REQUIRED_JOBS,RELEASE_SAFETY_JOB} from './release-toolchain-source.mjs';
import {createOnlineReleaseToolPlan,readOnlineToolInventory} from './prepare-online-release-tool.mjs';

export const CARD_RECOVERY_TARGET='ab73da04131a0f8075ca5e8d1382176f954f4f93';
export const CARD_RECOVERY_BASELINE='b938dcc3d9d4f77d967592b4e7bbd6192bbb5638';
export const CARD_RECOVERY_APPLICATION_TREE='930761566831cfbe38fadb410a0f99dabe77a448';
export const CARD_RECOVERY_MANIFEST_BLOB='b16133f9105cdc0f3aeca707d56fe8d759d7d11b';
export const CARD_RECOVERY_RETIRED_TOOL='27b81d3599b7e862ab4210d684d757e86159c966';
const RETIRED_TOOL_TREE='411300ba6a447ab5df74db96a45913ce2257e4ef';
const RETIRED_TOOL_INVENTORY='1f4a39c047637a58b29ad37659806433a8c63a83483d54fa33b6927bfd766db2';
export const CARD_RECOVERY_ORIGINAL_PR=Object.freeze({number:308,head:'1d7f85f0516cb7081bafd461874508bb240980c0',branch:'codex/card-duration-bridge-20261201'});
const APP='/www/wwwroot/merchant-space',TOOLS='/var/lib/faolla-online-code';
const GITHUB='https://api.github.com/repos/'+RELEASE_REPOSITORY;
const MANIFEST='release/application-release.json',MAX_BODY=4*1024**2;
const REVISION=/^[a-f0-9]{40}$/;
const REVIEW_WINDOW_MS=600000;
const ORIGINAL_WORKFLOWS=[['.github/workflows/ci.yml',RELEASE_REQUIRED_JOBS],['.github/workflows/release-toolchain.yml',[RELEASE_SAFETY_JOB]]];
const originalProofKeys=['branch','createdAt','event','expiresAt','kind','main','productionEligible','revision','runs'];
const originalRunKeys=['attempt','headSha','jobs','runId','workflow'];
const STANDBY_ENTRY='scripts/application-release-card-standby-recovery.mjs';
const BRIDGE_ENTRY='scripts/application-release-card-bridge-publish.mjs';
const TRAFFIC_ENTRY='scripts/online-traffic-release.mjs';
const NEED_FILES=['scripts/application-release-card-recovery-source.mjs','scripts/application-release-card-recovery-source.test.mjs',STANDBY_ENTRY];
const SUCCESSOR_FILES=[
 'scripts/application-release-authority.mjs',
 'scripts/application-release-host-reboot.mjs',
 BRIDGE_ENTRY,
 ...NEED_FILES,
 'scripts/application-release-card-standby-recovery-policy.mjs',
 'scripts/application-release-card-standby-recovery.test.mjs',
 'scripts/online-release-retention-writer.mjs',
];
// Every additional file must be explicitly reviewed and named here. In
// particular, the app manifest, any workflow, lockfile, app or SQL is forbidden.
export const CARD_RECOVERY_TOOL_FILES=Object.freeze([
 ...NEED_FILES,
 'scripts/application-release-card-standby-diagnose.mjs',
 'scripts/application-release-card-standby-diagnose.test.mjs',
 'scripts/application-release-card-standby-recovery-policy.mjs',
 'scripts/application-release-card-standby-recovery.test.mjs',
 'scripts/application-release-card-standby-witness.mjs',
 'scripts/application-release-card-standby-witness.test.mjs',
 'scripts/application-release-card-standby-install.mjs',
 'scripts/application-release-card-standby-install.test.mjs',
 'scripts/application-release-card-retirement-storage.mjs',
 'scripts/application-release-card-retirement-storage.test.mjs',
 'scripts/application-release-persisted-retirement-receipt.mjs',
 'scripts/application-release-persisted-retirement-receipt.test.mjs',
 'scripts/application-release-audit.mjs',
 'scripts/application-release-authority.mjs',
 'scripts/application-release-host-reboot.mjs',
 BRIDGE_ENTRY,
 TRAFFIC_ENTRY,
 'scripts/online-release-retention-writer.mjs',
 'scripts/online-release-retention-writer.test.mjs',
]);
const need=(value,reason)=>{if(!value)throw Error('card_recovery_source_'+reason);};
const issuedSources=new WeakSet();
const seal=value=>{
 if(value&&typeof value==='object'){
  for(const entry of Object.values(value))seal(entry);
  Object.freeze(value);
 }
 return value;
};

export function assertCardRecoverySourceDelta(applicationRows,toolRows){
 const indexed=rows=>new Map(rows.map(row=>[row.file,row]));
 const original=indexed(applicationRows),next=indexed(toolRows);
 need(original.size===applicationRows.length&&next.size===toolRows.length,'duplicate_tree_path');
 need(original.get(MANIFEST)?.mode==='100644'&&original.get(MANIFEST)?.oid===CARD_RECOVERY_MANIFEST_BLOB&&
  isDeepStrictEqual(original.get(MANIFEST),next.get(MANIFEST)),'manifest_changed');
 const changed=[...new Set([...original.keys(),...next.keys()])].filter(file=>!isDeepStrictEqual(original.get(file),next.get(file))).sort();
 need(NEED_FILES.every(file=>changed.includes(file))&&changed.every(file=>CARD_RECOVERY_TOOL_FILES.includes(file)),'exact_tool_scope');
 for(const file of changed)need(next.get(file)?.mode==='100644'&&(!original.has(file)||original.get(file).mode==='100644'),'tool_file_mode');
 const inputs=assertUnchangedApplicationSource(CARD_RECOVERY_TARGET,applicationRows,toolRows);
 return Object.freeze({...inputs,changedToolFiles:Object.freeze(changed)});
}

export function assertCardBridgeToolSuccessor({toolRevision,parents,retiredTree,retiredInventory,retiredRows,toolRows}){
 need(REVISION.test(toolRevision??'')&&toolRevision!==CARD_RECOVERY_RETIRED_TOOL&&
  parents===toolRevision+' '+CARD_RECOVERY_RETIRED_TOOL&&retiredTree===RETIRED_TOOL_TREE&&
  retiredInventory===RETIRED_TOOL_INVENTORY,'retired_tool_identity');
 const before=new Map(retiredRows.map(row=>[row.file,row])),after=new Map(toolRows.map(row=>[row.file,row]));
 need(before.size===retiredRows.length&&after.size===toolRows.length,'duplicate_tree_path');
 const changed=[...new Set([...before.keys(),...after.keys()])].filter(file=>!isDeepStrictEqual(before.get(file),after.get(file))).sort();
 need(isDeepStrictEqual(changed,[...SUCCESSOR_FILES].sort())&&
  changed.every(file=>before.get(file)?.mode==='100644'&&after.get(file)?.mode==='100644'),'successor_scope');
 return true;
}

export function assertCardRecoveryInvocation({argv,procArgv=argv,directory,cwd,platform,uid,executable}){
 const toolRevision=directory?.split('/').at(-1);
 need(platform==='linux'&&uid===0&&executable==='/usr/bin/node'&&REVISION.test(toolRevision??'')&&
  ![CARD_RECOVERY_TARGET,CARD_RECOVERY_BASELINE,CARD_RECOVERY_ORIGINAL_PR.head,CARD_RECOVERY_RETIRED_TOOL].includes(toolRevision)&&directory===TOOLS+'/'+toolRevision&&
  cwd===directory&&Array.isArray(argv)&&isDeepStrictEqual(argv,procArgv)&&argv[0]==='/usr/bin/node','invocation');
 const entry=argv[1],action=argv[2];
 const standby=entry===directory+'/'+STANDBY_ENTRY&&argv.length===3&&action==='audit';
 const bridge=entry===directory+'/'+BRIDGE_ENTRY&&argv.length===3&&['card-bridge-start','card-bridge-run','card-bridge-recover','card-bridge-audit'].includes(action);
 const reboot=entry===directory+'/scripts/application-release-host-reboot.mjs'&&argv.length===3&&action==='card-bridge-preflight';
 const controller=entry===directory+'/'+TRAFFIC_ENTRY&&argv[3]===CARD_RECOVERY_TARGET&&(
  action==='stage-application'&&argv.length===5&&argv[4]===CARD_RECOVERY_BASELINE||
  ['finish-stage','activate','finish-application'].includes(action)&&argv.length===4);
 need(standby||bridge||controller||reboot,'invocation');
 return Object.freeze({target:CARD_RECOVERY_TARGET,baseline:CARD_RECOVERY_BASELINE,toolRevision,action});
}

function exactRepo(value){return value?.full_name===RELEASE_REPOSITORY;}
function assertOriginalPullRequest(pr){
 const fixed=CARD_RECOVERY_ORIGINAL_PR;
 need(pr?.number===fixed.number&&pr.state==='closed'&&pr.merged===true&&typeof pr.merged_at==='string'&&Number.isFinite(Date.parse(pr.merged_at))&&
  pr.merge_commit_sha===CARD_RECOVERY_TARGET&&pr.head?.sha===fixed.head&&pr.head?.ref===fixed.branch&&exactRepo(pr.head?.repo)&&
  pr.base?.ref==='main'&&exactRepo(pr.base?.repo),'original_pr_changed');
}
async function checkedJson(response){
 need(response.status===200,'original_review_unavailable');
 const body=await response.text();need(Buffer.byteLength(body)<=MAX_BODY,'original_review_invalid');
 return JSON.parse(body);
}

export function assertOriginalCardRecoveryReviewPair(pair,toolRevision,{nowMs=Date.now(),requireFresh=false}={}){
 const fixed=CARD_RECOVERY_ORIGINAL_PR;
 need(REVISION.test(toolRevision??'')&&![CARD_RECOVERY_TARGET,CARD_RECOVERY_BASELINE,fixed.head].includes(toolRevision)&&
  Number.isSafeInteger(nowMs)&&typeof requireFresh==='boolean','original_review_input');
 const seen=new Set();
 for(const [proof,revision,event,branch] of [[pair?.originalMainReview,CARD_RECOVERY_TARGET,'push','main'],[pair?.originalPrReview,fixed.head,'pull_request',fixed.branch]]){
  need(proof&&isDeepStrictEqual(Object.keys(proof).sort(),originalProofKeys)&&proof.kind==='independently-verified-release-review'&&
   proof.revision===revision&&proof.main===toolRevision&&proof.productionEligible===false&&proof.event===event&&proof.branch===branch&&
   Array.isArray(proof.runs)&&proof.runs.length===ORIGINAL_WORKFLOWS.length,'original_review_invalid');
  const observed=Date.parse(proof.createdAt),expiry=Date.parse(proof.expiresAt);
  need(Number.isFinite(observed)&&Number.isFinite(expiry)&&observed<=nowMs&&expiry-observed===REVIEW_WINDOW_MS&&
   new Date(observed).toISOString()===proof.createdAt&&new Date(expiry).toISOString()===proof.expiresAt,'original_review_time');
  if(requireFresh)assertFreshEvidence(proof,{nowMs,maxAgeMs:REVIEW_WINDOW_MS});
  for(const [index,[workflow,jobs]] of ORIGINAL_WORKFLOWS.entries()){
   const run=proof.runs[index];
   need(run&&isDeepStrictEqual(Object.keys(run).sort(),originalRunKeys)&&run.workflow===workflow&&run.headSha===revision&&
    Number.isSafeInteger(run.runId)&&run.runId>0&&Number.isSafeInteger(run.attempt)&&run.attempt>0&&
    isDeepStrictEqual(run.jobs,jobs)&&!seen.has(run.runId),'original_review_jobs');
   seen.add(run.runId);
  }
 }
 return pair;
}

// Historical runs cannot use production:false on their own: that shared mode
// does not distinguish an original main push from a manual/foreign run. Filter
// exact repository / event / head ref first, then reuse full attempt/job checks.
// The replacement main must still match during each independent review read.
export async function collectOriginalCardRecoveryReview(toolRevision,{fetcher=fetch,nowMs=Date.now()}={}){
 need(REVISION.test(toolRevision??'')&&![CARD_RECOVERY_TARGET,CARD_RECOVERY_BASELINE,CARD_RECOVERY_ORIGINAL_PR.head].includes(toolRevision),'tool_revision');
 const fixed=CARD_RECOVERY_ORIGINAL_PR;
 const pr=await checkedJson(await fetcher(GITHUB+'/pulls/'+fixed.number,{redirect:'error',headers:{Accept:'application/vnd.github+json','User-Agent':'Faolla-Release-Toolchain','X-GitHub-Api-Version':'2022-11-28'},signal:AbortSignal.timeout(10000)}));
 assertOriginalPullRequest(pr);
 async function collect(revision,event,branch){
  const runsUrl=GITHUB+'/actions/runs?head_sha='+revision+'&per_page=100';
  const anchoredFetcher=async (url,options)=>{
   const response=await fetcher(url,options);
   if(url===GITHUB+'/branches/main'){
    const body=await checkedJson(response);need(body.commit?.sha===toolRevision,'main_changed');return Response.json(body);
   }
   if(url===runsUrl){
    const value=await checkedJson(response);need(Array.isArray(value.workflow_runs),'original_review_invalid');
    const runs=value.workflow_runs.filter(run=>run?.head_sha===revision&&run.event===event&&run.head_branch===branch&&
     exactRepo(run.repository)&&exactRepo(run.head_repository)&&
     (event!=='pull_request'||!Array.isArray(run.pull_requests)||run.pull_requests.length===0||run.pull_requests.some(link=>link.number===fixed.number)));
    return Response.json({workflow_runs:runs});
   }
   need(url.startsWith(GITHUB+'/actions/runs/')&&/^\d+\/attempts\/\d+\/jobs\?per_page=100$/.test(url.slice((GITHUB+'/actions/runs/').length)),'original_review_url');
   return response;
  };
  const review=await collectRemoteReleaseReview(revision,{production:false,fetcher:anchoredFetcher,nowMs});
  return Object.freeze({...review,runs:Object.freeze(review.runs.map(run=>Object.freeze({...run,jobs:Object.freeze(run.jobs)}))),event,branch});
 }
 const [originalMainReview,originalPrReview]=await Promise.all([
  collect(CARD_RECOVERY_TARGET,'push','main'),collect(fixed.head,'pull_request',fixed.branch),
 ]);
 return assertOriginalCardRecoveryReviewPair(Object.freeze({originalMainReview,originalPrReview}),toolRevision,{nowMs,requireFresh:true});
}

export function assertCardRecoveryReviewFresh(source,nowMs=Date.now()){
 const {toolRevision,review,originalReviewProvenance,retirement}=source;
 need(source.target===CARD_RECOVERY_TARGET&&source.baseline===CARD_RECOVERY_BASELINE,'application_identity');
 assertReviewFresh(review,toolRevision,nowMs);
 need(originalReviewProvenance==='retirement-closure'&&retirement?.toolRevision===CARD_RECOVERY_RETIRED_TOOL&&
  /^[a-f0-9]{64}$/.test(retirement.headSha256??'')&&/^[a-f0-9]{64}$/.test(retirement.closureSha256??''),'original_review_provenance');
 assertOriginalCardRecoveryReviewPair(source,CARD_RECOVERY_RETIRED_TOOL,{nowMs});
 return source;
}

export function assertInspectedCardRecoverySource(source){
 need(issuedSources.has(source),'source_not_issued');
 return assertCardRecoveryReviewFresh(source);
}

// Do not start a deadline until the synchronous history scan and historical
// proof validation have both finished. These callbacks issue no authority.
export async function collectCardBridgeReviewSerially({toolRevision,readClosure,reviewCurrent,nowMs=Date.now()}){
 const {headSha256,closureSha256,originalMainReview,originalPrReview}=await readClosure();
 const original=assertOriginalCardRecoveryReviewPair({originalMainReview,originalPrReview},CARD_RECOVERY_RETIRED_TOOL,{nowMs});
 need(/^[a-f0-9]{64}$/.test(headSha256??'')&&/^[a-f0-9]{64}$/.test(closureSha256??''),'retirement_binding');
 let review;
 try{review=await reviewCurrent(toolRevision);}
 catch(error){
  if(error?.name==='TimeoutError'||error?.name==='AbortError'||error?.cause?.code==='UND_ERR_CONNECT_TIMEOUT')
   need(false,'current_review_timeout');
  if(error instanceof TypeError)need(false,'current_review_transport');
  throw error;
 }
 return {review,...original,retirement:{toolRevision:CARD_RECOVERY_RETIRED_TOOL,headSha256,closureSha256}};
}

export async function inspectReviewedCardRecoverySource(){
 const directory=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
 // Reject foreign invocations before touching proc, release paths or GitHub.
 const context={argv:process.argv,directory,cwd:process.cwd(),platform:process.platform,uid:process.getuid?.(),executable:process.execPath};
 assertCardRecoveryInvocation(context);
 const procArgv=fs.readFileSync('/proc/self/cmdline','utf8').split('\0');
 need(procArgv.pop()===''&&fs.realpathSync('/proc/self/exe')===fs.realpathSync('/usr/bin/node'),'proc_invocation');
 const invocation=assertCardRecoveryInvocation({...context,procArgv});
 const {toolRevision}=invocation;
 const git=(...args)=>sourceGit(APP,args).toString().trim();
 need(git('rev-parse','origin/main')===toolRevision,'not_main');
 sourceGit(APP,['merge-base','--is-ancestor',CARD_RECOVERY_TARGET,toolRevision]);
 need(git('rev-list','--parents','-n1',CARD_RECOVERY_TARGET)===CARD_RECOVERY_TARGET+' '+CARD_RECOVERY_BASELINE&&
  git('rev-parse',CARD_RECOVERY_TARGET+'^{tree}')===CARD_RECOVERY_APPLICATION_TREE,'application_tree');
 const tool=inspectPinnedExecutionSource({revision:toolRevision,directory}),application=inspectPinnedExecutionSource({revision:CARD_RECOVERY_TARGET,directory:TOOLS+'/'+CARD_RECOVERY_TARGET});
 const retiredTool=inspectPinnedExecutionSource({revision:CARD_RECOVERY_RETIRED_TOOL,directory:TOOLS+'/'+CARD_RECOVERY_RETIRED_TOOL});
 assertCardBridgeToolSuccessor({toolRevision,parents:git('rev-list','--parents','-n1',toolRevision),
  retiredTree:git('rev-parse',CARD_RECOVERY_RETIRED_TOOL+'^{tree}'),retiredInventory:retiredTool.inventorySha256,
  retiredRows:retiredTool.rows,toolRows:tool.rows});
 need(isDeepStrictEqual(parseSourceTree(sourceGit(APP,['ls-tree','-r','-z',CARD_RECOVERY_TARGET])),application.rows),'application_tree');
 const inputs=assertCardRecoverySourceDelta(application.rows,tool.rows);
 // The failed retirement used the original online-retention inventory shape
 // ({mode,oid,name,excluded}), not the newer general tool-bundle fingerprint.
 const historicalRows=readOnlineToolInventory(createOnlineReleaseToolPlan(CARD_RECOVERY_TARGET));
 need(isDeepStrictEqual(historicalRows.map(({mode,oid,name})=>({mode,oid,file:name})),application.rows),'historical_inventory');
 const historicalInventorySha256=createHash('sha256').update(JSON.stringify(historicalRows)).digest('hex');
 // Do not re-spend the live historical review budget in each publication
 // subprocess. Only the exact successful retirement closure can supply it;
 // no cache path, caller input, env switch or fallback can replace this proof.
 const {readCardRetirementClosure}=await import('./application-release-card-standby-recovery-policy.mjs');
 const reviewed=await collectCardBridgeReviewSerially({toolRevision,reviewCurrent:collectRemoteReleaseReview,
  readClosure:()=>readCardRetirementClosure(toolRevision,{bridgeRecovery:invocation.action==='card-bridge-recover'})});
 need(git('rev-parse','origin/main')===toolRevision,'main_changed');
 const source=assertCardRecoveryReviewFresh(seal({...invocation,tool,application,inputs,historicalInventorySha256,...reviewed,
  originalReviewProvenance:'retirement-closure'}));
 issuedSources.add(source);
 return source;
}
