import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {RELEASE_REPOSITORY,RELEASE_REQUIRED_JOBS,RELEASE_SAFETY_JOB} from './release-toolchain-source.mjs';
import {CARD_RECOVERY_TARGET as target,CARD_RECOVERY_BASELINE as baseline,CARD_RECOVERY_MANIFEST_BLOB as manifest,CARD_RECOVERY_ORIGINAL_PR as originalPr,
 CARD_RECOVERY_RETIRED_TOOL as retiredTool,assertCardBridgeToolSuccessor,collectCardBridgeReviewSerially,
 assertCardRecoverySourceDelta,assertCardRecoveryInvocation,collectOriginalCardRecoveryReview,assertOriginalCardRecoveryReviewPair,assertCardRecoveryReviewFresh,assertInspectedCardRecoverySource,inspectReviewedCardRecoverySource} from './application-release-card-recovery-source.mjs';

const tool='a'.repeat(40),oldBlob='b'.repeat(40),newBlob='c'.repeat(40);
const directory='/var/lib/faolla-online-code/'+tool,nowMs=Date.parse('2026-12-01T10:00:00.000Z');
const originalRepo={full_name:RELEASE_REPOSITORY};
const row=(file,oid=oldBlob,mode='100644')=>({mode,oid,file});
const manifestFile='release/application-release.json',toolFile='scripts/online-release-retention-writer.mjs';
const sourceFile='scripts/application-release-card-recovery-source.mjs',sourceTest='scripts/application-release-card-recovery-source.test.mjs';
const standbyEntry='scripts/application-release-card-standby-recovery.mjs';
const retirement={toolRevision:retiredTool,headSha256:'1'.repeat(64),closureSha256:'2'.repeat(64)};
function treeFixture(){
 const application=[row(manifestFile,manifest),row('src/app/page.tsx'),row('package.json'),row('package-lock.json'),row('scripts/supabase-migrations/01.sql'),row(toolFile)];
 const reviewed=[...application.slice(0,-1),row(toolFile,newBlob),...[sourceFile,sourceTest,standbyEntry].map(file=>row(file,newBlob))];
 return{application,reviewed};
}
test('only the fixed tool changes are admitted; app manifest, application, dependencies, migrations and CI are identical',()=>{
 const {application,reviewed}=treeFixture();
 const result=assertCardRecoverySourceDelta(application,reviewed);
 assert.deepEqual(result.changedToolFiles,[sourceFile,sourceTest,standbyEntry,toolFile].sort());
 assert.equal(result.revision,target);
 for(const path of [manifestFile,'src/app/page.tsx','package.json','package-lock.json','scripts/supabase-migrations/01.sql','.github/workflows/ci.yml','scripts/release-toolchain-other.test.mjs','notes.md']){
  assert.throws(()=>assertCardRecoverySourceDelta(application,[...reviewed.filter(r=>r.file!==path),row(path,newBlob)]),/manifest_changed|exact_tool_scope/);
 }
 assert.throws(()=>assertCardRecoverySourceDelta(application,reviewed.filter(r=>r.file!==toolFile)),/tool_file_mode/);
 assert.throws(()=>assertCardRecoverySourceDelta(application,reviewed.filter(r=>r.file!==sourceTest)),/exact_tool_scope/);
 assert.throws(()=>assertCardRecoverySourceDelta(application,[...reviewed.filter(r=>r.file!==toolFile),row(toolFile,newBlob,'100755')]),/tool_file_mode/);
 assert.throws(()=>assertCardRecoverySourceDelta(application,[...reviewed,reviewed[0]]),/duplicate_tree_path/);
});

test('only the exact direct child and bounded bridge delta can continue after T2 retirement',()=>{
 const names=[sourceFile,sourceTest,standbyEntry,'scripts/application-release-card-standby-recovery-policy.mjs',
  'scripts/application-release-card-standby-recovery.test.mjs','scripts/application-release-card-bridge-publish.mjs',
  'scripts/application-release-authority.mjs','scripts/application-release-host-reboot.mjs',toolFile];
 const before=[...names.map(name=>row(name)),row(manifestFile,manifest),row('src/app/page.tsx')];
 const after=[...names.map(name=>row(name,newBlob)),row(manifestFile,manifest),row('src/app/page.tsx')];
 const input={toolRevision:tool,parents:tool+' '+retiredTool,retiredTree:'411300ba6a447ab5df74db96a45913ce2257e4ef',
  retiredInventory:'1f4a39c047637a58b29ad37659806433a8c63a83483d54fa33b6927bfd766db2',retiredRows:before,toolRows:after};
 assert.equal(assertCardBridgeToolSuccessor(input),true);
 for(const patch of [{parents:tool+' '+retiredTool+' '+target},{parents:tool+' '+target},
  {toolRevision:retiredTool},{retiredTree:target},{retiredInventory:'0'.repeat(64)},{toolRows:after.slice(1)},
  {toolRows:[...after,row('tools/new.mjs')]},{toolRows:[...after.slice(1),row(sourceFile,newBlob,'100755')]}]){
  assert.throws(()=>assertCardBridgeToolSuccessor({...input,...patch}),/retired_tool_identity|successor_scope/);
 }
});

function invocation(entry=standbyEntry,action='audit',...args){
 const argv=['/usr/bin/node',directory+'/'+entry,action,...args];
 return {argv,procArgv:[...argv],directory,cwd:directory,platform:'linux',uid:0,executable:'/usr/bin/node'};
}
test('scope is bound to an exact installed Node executable, cwd and proc arguments, never caller target or alternate operation',()=>{
 assert.deepEqual(assertCardRecoveryInvocation(invocation()),{toolRevision:tool,target,baseline,action:'audit'});
 const publisher='scripts/application-release-card-bridge-publish.mjs',controller='scripts/online-traffic-release.mjs';
 for(const action of ['card-bridge-start','card-bridge-run','card-bridge-recover','card-bridge-audit'])assert.equal(assertCardRecoveryInvocation(invocation(publisher,action)).action,action);
 assert.equal(assertCardRecoveryInvocation(invocation(controller,'stage-application',target,baseline)).action,'stage-application');
 for(const action of ['finish-stage','activate','finish-application'])assert.equal(assertCardRecoveryInvocation(invocation(controller,action,target)).action,action);
 const f=invocation();
 for(const bad of [{uid:1000},{platform:'win32'},{cwd:'/tmp'},{executable:'/bin/node'},{procArgv:[...f.argv,'extra']},{argv:[...f.argv,target],procArgv:[...f.argv,target]},
  invocation(standbyEntry,'retire'),invocation(standbyEntry,'start'),invocation(standbyEntry,'run'),
  invocation(publisher,'run'),invocation(publisher,'card-bridge-run',tool),invocation('scripts/other.mjs','start'),
  invocation(controller,'stage-application',target,tool),invocation(controller,'stage-application',baseline,target),invocation(controller,'stage-application',target,baseline,'extra'),
  invocation(controller,'activate',tool),invocation(controller,'database',target),invocation(controller,'rollback',target),
  {directory:'/var/lib/faolla-online-code/'+target},{directory:'/var/lib/faolla-online-code/'+retiredTool},
  {directory:'/tmp/'+tool}])assert.throws(()=>assertCardRecoveryInvocation({...f,...bad}),/invocation/);
});

function reviewFixture(){
 const revisions=[{sha:target,event:'push',branch:'main'},{sha:originalPr.head,event:'pull_request',branch:originalPr.branch}];
 const workflows=[{path:'.github/workflows/ci.yml',jobNames:RELEASE_REQUIRED_JOBS},{path:'.github/workflows/release-toolchain.yml',jobNames:[RELEASE_SAFETY_JOB]}];
 const jobs={},runs={};
 for(const {sha,event,branch} of revisions)runs[sha]=workflows.map(({path,jobNames},i)=>{
  const id=Object.keys(jobs).length+1;
  const result={id,path,head_sha:sha,event,head_branch:branch,run_attempt:1,status:'completed',conclusion:'success',repository:originalRepo,head_repository:originalRepo};
  if(event==='pull_request')result.pull_requests=[{number:originalPr.number}];
  jobs[id]=jobNames.map(name=>({name,run_attempt:1,status:'completed',conclusion:'success'}));return result;
 });
 const pr={number:308,state:'closed',merged:true,merged_at:'2026-12-01T09:00:00Z',merge_commit_sha:target,head:{sha:originalPr.head,ref:originalPr.branch,repo:originalRepo},base:{ref:'main',repo:originalRepo}};
 return{runs,jobs,pr,main:tool};
}
function mockReview(f){return async (url,options)=>{
 const base='https://api.github.com/repos/'+RELEASE_REPOSITORY;
 assert.ok(url.startsWith(base+'/'));assert.equal(options.redirect,'error');assert.ok(options.signal);
 const endpoint=url.slice(base.length);
 if(endpoint==='/branches/main')return Response.json({commit:{sha:f.main}});
 if(endpoint==='/pulls/308')return Response.json(f.pr);
 const runs=/^\/actions\/runs\?head_sha=([a-f0-9]{40})&per_page=100$/.exec(endpoint);
 if(runs)return Response.json({workflow_runs:f.runs[runs[1]]});
 const jobPath=/^\/actions\/runs\/(\d+)\/attempts\/1\/jobs\?per_page=100$/.exec(endpoint);
 if(!jobPath||!f.jobs[jobPath[1]])throw Error('unexpected_review_url');
 const jobs=f.jobs[jobPath[1]];return Response.json({total_count:jobs.length,jobs});
};}
const collect=f=>collectOriginalCardRecoveryReview(tool,{fetcher:mockReview(f),nowMs});
test('historical main and the original merged PR independently prove exactly 13 original jobs without minting production authority',async()=>{
 const f=reviewFixture();
 // Newer retries under a manual event or external repository are not the
 // original formal push and are not permitted to shadow its proof.
 f.runs[target].push({...f.runs[target][0],id:99,event:'workflow_dispatch'},{...f.runs[target][0],id:98,repository:{full_name:'foreign/repo'}});
 const got=await collect(f);
 assert.deepEqual(got.originalMainReview.runs.map(r=>r.runId),[1,2]);
 assert.deepEqual(got.originalPrReview.runs.map(r=>r.runId),[3,4]);
 assert.equal(got.originalMainReview.revision,target);assert.equal(got.originalMainReview.main,tool);
 assert.equal(got.originalPrReview.revision,originalPr.head);
 for(const r of Object.values(got)){assert.equal(r.productionEligible,false);assert.equal(r.runs.flatMap(r=>r.jobs).length,13);}
 assert.throws(()=>assertOriginalCardRecoveryReviewPair(got,tool,{nowMs:nowMs+600000,requireFresh:true}),/evidence_stale/);
});
const collectRetired=()=>collectOriginalCardRecoveryReview(retiredTool,{fetcher:mockReview({...reviewFixture(),main:retiredTool}),nowMs});
test('sealed original evidence retains actual past timestamps while the current tool must be fresh',async()=>{
 const historical=await collectRetired();
 const later=nowMs+3600000;
 const review={kind:'independently-verified-release-review',revision:tool,main:tool,productionEligible:true,createdAt:new Date(later).toISOString(),expiresAt:new Date(later+600000).toISOString()};
 const cached={...historical,review,target,baseline,toolRevision:tool,retirement,originalReviewProvenance:'retirement-closure'};
 assert.equal(assertCardRecoveryReviewFresh(cached,later),cached);
 assert.equal(cached.originalMainReview.createdAt,new Date(nowMs).toISOString());
 assert.throws(()=>assertCardRecoveryReviewFresh({...cached,originalReviewProvenance:'live'},later),/original_review_provenance/);
 assert.throws(()=>assertCardRecoveryReviewFresh({...cached,originalReviewProvenance:'user-supplied'},later),/original_review_provenance/);
 assert.throws(()=>assertCardRecoveryReviewFresh(cached,later+600000),/evidence_stale/);
 assert.throws(()=>assertCardRecoveryReviewFresh({...cached,review:{...review,main:retiredTool}},later),/evidence_invalid/);
 assert.throws(()=>assertCardRecoveryReviewFresh({...cached,retirement:{...retirement,toolRevision:tool}},later),/original_review_provenance/);
 assert.throws(()=>assertInspectedCardRecoverySource(cached),/source_not_issued/);
 for(const change of [p=>{p.originalMainReview.main=target;},p=>{p.originalMainReview.runs[0].headSha=tool;},
  p=>{p.originalMainReview.runs[0].jobs.pop();},p=>{p.originalMainReview.runs[1].attempt=0;},
  p=>{p.originalPrReview.runs[0].runId=p.originalMainReview.runs[0].runId;},p=>{p.originalMainReview.expiresAt=new Date(later+600000).toISOString();},
  p=>{p.originalPrReview.extra='untrusted';},p=>{p.originalMainReview.runs[0].unexpected=true;}]){
  const changed=structuredClone(historical);change(changed);
  assert.throws(()=>assertOriginalCardRecoveryReviewPair(changed,retiredTool,{nowMs:later}),/original_review_/);
 }
});
test('finishes and validates the archived proof before even starting the current network request',async()=>{
 const original=await collectRetired(),observations=[];
 let complete;
 const slow=new Promise(resolve=>{complete=resolve;});
 const current={kind:'fresh review marker'};
 const options={toolRevision:tool,nowMs,readClosure:()=>{observations.push('read');return slow;},
  reviewCurrent:revision=>{assert.equal(revision,tool);observations.push('request');return current;}};
 const outstanding=collectCardBridgeReviewSerially(options);
 await Promise.resolve();
 assert.deepEqual(observations,['read']);
 complete({...retirement,...original});
 assert.deepEqual(await outstanding,{review:current,...original,retirement});
 assert.deepEqual(observations,['read','request']);
 const forged={...original,originalPrReview:{...original.originalPrReview,main:tool}};
 await assert.rejects(collectCardBridgeReviewSerially({...options,readClosure:()=>({...retirement,...forged}),
  reviewCurrent:()=>assert.fail('never start review on invalid historical evidence')}),/original_review_invalid/);
 for(const [cause,code] of [[new DOMException('secret detail','TimeoutError'),/current_review_timeout/],
  [new TypeError('secret detail'),/current_review_transport/]]){
  await assert.rejects(collectCardBridgeReviewSerially({...options,reviewCurrent:()=>{throw cause;}}),err=>{
   assert.match(err.message,code);assert.doesNotMatch(err.message,/secret/);return true;
  });
 }
});
test('declines moved main, altered PR, incomplete or failed latest original CI, and absent exact event or workflow',async()=>{
 const cases=[f=>{f.main=target;},f=>{f.pr.head.sha=tool;},f=>{f.pr.merge_commit_sha=tool;},f=>{f.pr.merged=false;},
  f=>{f.runs[target][0].event='workflow_dispatch';},f=>{f.runs[target][0].head_branch='wrong-branch';},f=>{f.runs[originalPr.head][0].head_branch='wrong-branch';},
  f=>{f.runs[originalPr.head][0].pull_requests=[{number:999}];},f=>{f.runs[originalPr.head][0].head_repository={full_name:'foreign/repo'};},
  f=>{f.runs[target][1].path='renamed.yml';},f=>{f.jobs[1].pop();},f=>{f.jobs[3][0].run_attempt=2;},
  f=>{f.runs[target].push({...f.runs[target][0],id:21,conclusion:'failure'});f.jobs[21]=f.jobs[1];},
  f=>{f.runs[originalPr.head].push({...f.runs[originalPr.head][0],id:22,status:'in_progress',conclusion:null});f.jobs[22]=f.jobs[3];}];
 for(const mutate of cases){const f=reviewFixture();mutate(f);await assert.rejects(collect(f),/card_recovery_source_|toolchain_evidence_invalid/);}
});
test('unowned standalone invocation refuses before filesystem or network, while import has no side effects',async()=>{
 await assert.rejects(inspectReviewedCardRecoverySource(),/card_recovery_source_invocation/);
 const moduleUrl=new URL('./application-release-card-recovery-source.mjs',import.meta.url);
 assert.equal(execFileSync(process.execPath,['--input-type=module','-e',`await import(${JSON.stringify(moduleUrl.href)})`],{cwd:fileURLToPath(new URL('../',import.meta.url)),encoding:'utf8'}),'');
});
