import test from 'node:test';import assert from 'node:assert/strict';
import {assertWorkerEntryAcceptance,selectWorkerEntryCiArtifact} from './release-toolchain-worker-release-ci.mjs';
const revision='a'.repeat(40),sourceHashes=Object.fromEntries(['release-toolchain-worker-entry.mjs','booking-atomic-worker.mjs','release-toolchain-worker-release-contract.mjs','release-toolchain-worker-application-acceptance.mjs'].map(v=>[v,'b'.repeat(64)]));
function report(){return{kind:'real-pm2-esm-booking-worker-entry-acceptance',toolRevision:revision,realPm2Version:'6.0.14',entryMode:'pm2',openedGateCompletedCycles:2,actualPm2Wrapper:true,argvUnchanged:true,closedGatePaused:true,closedAgainNoDispatch:true,syntheticTickOnly:true,missingDatabaseCredentialRefused:true,databaseClientConfigured:true,unrelatedSettingsNotImported:true,databaseContinuationKernel:{kind:'worker-database-continuation-kernel-verified',actualFlock:true,productionTokensRejected:true,originalOperationInodesRetained:true,originalFailureBytesRetained:true,unknownsNeverCompleted:true,formalHostTouched:false,publicationAuthority:false,cases:[{outcome:'normal',completed:true,archived:true},{outcome:'unknown-before-archive',completed:false,archived:false},{outcome:'unknown-after-archive',completed:false,archived:true},{outcome:'wrong-completion',completed:false,archived:true}]},compilerCleanup:{kind:'owned-application-compiler-cleanup',parentPid:123,parentIdentityVerified:true,parentExited:true,compilerChildren:[],compilerBinarySha256:'d'.repeat(64),compilerChildrenExited:true,compilerChildrenSignalled:false,otherThreeProcessesUnchanged:true,formalHostTouched:false},applicationSourceVerified:true,applicationProof:{kind:'actual-booking-application-synthetic-acceptance',actualApplicationInvoked:true,zeroSiteDynamicImport:true,multiSiteCompleted:true,sharedAtomicContext:true,syntheticCommits:2,claimCalls:2,completedTicks:2,realNetwork:false,formalDatabaseLoaded:false,mailEnabled:false},applicationOrDatabaseLoaded:true,formalDatabaseLoaded:false,formalHostTouched:false,publicationAuthority:false,sourceHashes};}
test('real wrapper, guarded actual loop and stopped private fixture evidence are required',()=>assertWorkerEntryAcceptance(report(),{revision,sourceHashes}));
test('only compiler descendants of the exact private parent may be reported; all must exit without direct signals',()=>{
 const proof=report();proof.compilerCleanup.compilerChildren=[{pid:124,parentPid:123,uid:0,startTicks:'100',cwd:'/var/lib/faolla-eq-AbCd/app',executable:'/var/lib/faolla-release-toolchain-application-'+revision+'/node_modules/@esbuild/linux-x64/bin/esbuild'}];assertWorkerEntryAcceptance(proof,{revision,sourceHashes});
 for(const mutate of [p=>p.compilerCleanup.compilerChildrenSignalled=true,p=>p.compilerCleanup.parentExited=false,p=>p.compilerCleanup.otherThreeProcessesUnchanged=false,p=>p.compilerCleanup.compilerChildren[0].parentPid++,p=>p.compilerCleanup.compilerChildren[0].executable='/usr/bin/node']){const bad=structuredClone(proof);mutate(bad);assert.throws(()=>assertWorkerEntryAcceptance(bad,{revision,sourceHashes}));}
});
test('CJS placeholder, foreign source, lost-gate dispatch, or mere online cannot satisfy native acceptance',()=>{
 for(const [key,value]of Object.entries({kind:'cjs-placeholder',toolRevision:'c'.repeat(40),realPm2Version:'6.0.15',entryMode:'direct',openedGateCompletedCycles:0,actualPm2Wrapper:false,argvUnchanged:false,closedGatePaused:false,closedAgainNoDispatch:false,syntheticTickOnly:false,missingDatabaseCredentialRefused:false,databaseClientConfigured:false,unrelatedSettingsNotImported:false,databaseContinuationKernel:null,compilerCleanup:null,applicationSourceVerified:false,applicationProof:null,applicationOrDatabaseLoaded:false,formalDatabaseLoaded:true,formalHostTouched:true,publicationAuthority:true,sourceHashes:{}}))assert.throws(()=>assertWorkerEntryAcceptance({...report(),[key]:value},{revision,sourceHashes}));
});
test('kernel evidence is semantic JSON, with every unknown kept and original inode required',()=>{
 const proof=report();proof.databaseContinuationKernel.cases=proof.databaseContinuationKernel.cases.map(({outcome,completed,archived})=>({archived,completed,outcome}));assertWorkerEntryAcceptance(proof,{revision,sourceHashes});
 for(const mutate of [p=>p.databaseContinuationKernel.actualFlock=false,p=>p.databaseContinuationKernel.originalOperationInodesRetained=false,p=>p.databaseContinuationKernel.cases[1].completed=true]){const bad=report();mutate(bad);assert.throws(()=>assertWorkerEntryAcceptance(bad,{revision,sourceHashes}));}
});

const workflow='.github/workflows/release-toolchain.yml';
const oldReport='release-toolchain-ingress-evidence';
function artifact(run,id,name){return {id,name,expired:false,size_in_bytes:100,digest:'sha256:'+String(id).repeat(64),
 workflow_run:{id:run.runId,head_sha:revision}};}
const list=(...artifacts)=>({total_count:artifacts.length,artifacts});

test('selects the retained first artifact or a rerun artifact by exact GitHub run and attempt',()=>{
 const initial={headSha:revision,workflow,runId:81,attempt:1},retry={...initial,attempt:2},again={...initial,attempt:3};
 const a=artifact(initial,1,oldReport),b=artifact(initial,2,oldReport+'-r81-a2'),c=artifact(initial,3,oldReport+'-r81-a3');
 const listing=list(a,b,c);
 assert.deepEqual(selectWorkerEntryCiArtifact(listing,{revision,run:initial}),{id:1,size:100,archiveSha256:'1'.repeat(64)});
 assert.deepEqual(selectWorkerEntryCiArtifact(listing,{revision,run:retry}),{id:2,size:100,archiveSha256:'2'.repeat(64)});
 assert.deepEqual(selectWorkerEntryCiArtifact(listing,{revision,run:again}),{id:3,size:100,archiveSha256:'3'.repeat(64)});
});

test('never substitutes legacy, partial, duplicated, expired or foreign evidence for the selected attempt',()=>{
 const run={headSha:revision,workflow,runId:81,attempt:2};
 const fallback=artifact(run,1,oldReport),good=artifact(run,2,oldReport+'-r81-a2');
 const wrongName={...good,name:oldReport+'-r92-a2'};
 const invalid=[list(fallback),list(fallback,wrongName),{...list(good),total_count:2},list(good,good),
  list(fallback,{...good,expired:true}),list({...good,workflow_run:{id:80,head_sha:revision}}),
  list({...good,workflow_run:{id:81,head_sha:'c'.repeat(40)}}),list({...good,digest:good.digest+'\n'}),
  list({...good,id:'2'}),list({...good,size_in_bytes:0})];
 for(const listing of invalid)assert.throws(()=>selectWorkerEntryCiArtifact(listing,{revision,run}),/evidence_invalid/u);
 for(const invalidRun of [{...run,attempt:'2'},{...run,attempt:0},{...run,headSha:'c'.repeat(40)},{...run,workflow:'ci.yml'}])
  assert.throws(()=>selectWorkerEntryCiArtifact(list(good),{revision,run:invalidRun}),/evidence_invalid/u);
});
