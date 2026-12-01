// Source-only install for the approved card standby incident. The generated
// stdin launcher uses original, already-attested ab73 tools to select the
// exact Git blob. The staged successor cannot run until that selection passes.
import * as fs from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual as same} from 'node:util';

const application='ab73da04131a0f8075ca5e8d1382176f954f4f93', baseline='b938dcc3d9d4f77d967592b4e7bbd6192bbb5638';
const rollback='37854fc0ba8aebd923d6c189608304888fe40ae1',victim='6d3144b6368531778112b209aedf23c3547550b3';
const tree='930761566831cfbe38fadb410a0f99dabe77a448', manifest='b16133f9105cdc0f3aeca707d56fe8d759d7d11b';
const pr=Object.freeze({number:308,head:'1d7f85f0516cb7081bafd461874508bb240980c0',branch:'codex/card-duration-bridge-20261201'});
const app='/www/wwwroot/merchant-space', tools='/var/lib/faolla-online-code', original=tools+'/'+application;
const bootstrap='/var/lib/faolla-application-release-bootstrap', bootFile='scripts/application-release-card-standby-install.mjs';
const operation='/var/lib/faolla-maintenance/merchant-space/operation.lock', deployLock=app+'.deploy.lock';
const retention='/var/lib/faolla-online-retention', headFile=retention+'.head.json', tail=retention+'/000083';
const release='/var/lib/faolla-online-release', publication='/var/lib/faolla-application-publications';
const tailNames=['before.json','prepared.json','recovery-pm2.json'];
const knownLockBirth='2026-12-01T08:40:13.633Z';
const pinnedImports=Object.freeze({
 'release-toolchain-source.mjs':'b9fefe6b8a603e1fda03d9dddf18c44c405880c31141d0a6675dfd7eac3bc502',
 'release-toolchain-contracts.mjs':'b0a4a74976ff36c58032a63a6030aeb2ebbfb3dc7490abc24d92b78e25fdc360',
 'application-release-install.mjs':'4f42e3421d6e1cded01bdbe2b141faebb530875b0a31433db9e28080ceccf891',
});
const required=['scripts/application-release-card-recovery-source.mjs','scripts/application-release-card-recovery-source.test.mjs',
 'scripts/application-release-card-standby-recovery.mjs',bootFile,bootFile.replace(/\.mjs$/,'.test.mjs')];
const allowed=Object.freeze([...required,
 'scripts/application-release-card-standby-diagnose.mjs','scripts/application-release-card-standby-diagnose.test.mjs',
 'scripts/application-release-card-standby-recovery-policy.mjs','scripts/application-release-card-standby-recovery.test.mjs',
 'scripts/application-release-card-standby-witness.mjs','scripts/application-release-card-standby-witness.test.mjs',
 'scripts/application-release-card-retirement-storage.mjs','scripts/application-release-card-retirement-storage.test.mjs',
 'scripts/application-release-persisted-retirement-receipt.mjs','scripts/application-release-persisted-retirement-receipt.test.mjs',
 'scripts/application-release-audit.mjs','scripts/application-release-authority.mjs','scripts/application-release-card-bridge-publish.mjs',
 'scripts/application-release-host-reboot.mjs',
 'scripts/online-traffic-release.mjs','scripts/online-release-retention-writer.mjs','scripts/online-release-retention-writer.test.mjs',
]);
const never=['/var/lib/faolla-online-retention.head.json.pending'];
const fileMode=0o600,dirMode=0o700;
const need=(value,code)=>{if(!value)throw Error('card_standby_install_'+code);};
const revision=v=>typeof v==='string'&&/^[a-f0-9]{40}$/.test(v)&&![application,baseline,rollback,victim,pr.head].includes(v);
const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
const gitBlob=bytes=>createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
const bootstrapDirectory=v=>bootstrap+'/card-standby-'+v;
const identity=s=>Object.fromEntries(['dev','ino','uid','mode','nlink','size','mtimeNs','ctimeNs','birthtimeNs'].map(k=>[k,String(s[k])]));
const jsonText=value=>JSON.stringify(value)+'\n';

export function assertCardStandbyInstallInvocation({argv,procArgv=argv,cwd,platform,uid,executable,entry,stage=false}){
 need(platform==='linux'&&uid===0&&executable==='/usr/bin/node'&&cwd===original&&Array.isArray(argv)&&Array.isArray(procArgv),'invocation');
 const match=stage?null:/^\/var\/lib\/faolla-application-release-bootstrap\/card-standby-([a-f0-9]{40})\/install\.mjs$/.exec(entry??'');
 const target=stage?argv[2]:match?.[1];
 need(revision(target),'invocation');
 const expected=stage?['/usr/bin/node','-',target]:['/usr/bin/node',bootstrapDirectory(target)+'/install.mjs'];
 const expectedKernel=stage?['/usr/bin/node','--input-type=module','-',target]:expected;
 need(same(argv,expected)&&same(procArgv,expectedKernel)&&(!stage?entry===expected[1]:entry===undefined),'invocation');
 return target;
}

export function assertCardStandbyInstallDelta(oldRows,nextRows){
 const index=rows=>new Map(rows.map(row=>[row.file,row]));
 const old=index(oldRows),next=index(nextRows),filename='release/application-release.json';
 need(old.size===oldRows.length&&next.size===nextRows.length&&old.get(filename)?.oid===manifest&&
  old.get(filename)?.mode==='100644'&&same(old.get(filename),next.get(filename)),'application_manifest');
 const changed=[...new Set([...old.keys(),...next.keys()])].filter(file=>!same(old.get(file),next.get(file))).sort();
 need(required.every(file=>changed.includes(file))&&changed.every(file=>allowed.includes(file)&&
  next.get(file)?.mode==='100644'&&(!old.has(file)||old.get(file)?.mode==='100644')),'tool_scope');
 return changed;
}

function missing(file){try{fs.lstatSync(file);return false;}catch(e){if(e.code==='ENOENT')return true;throw e;}}
function owned(file,{directory=false,privateMode=false}={}){
 for(let current=file;;current=current.slice(0,current.lastIndexOf('/'))||'/'){
  const s=fs.lstatSync(current),dir=current!==file||directory;
  need(s.uid===0&&!s.isSymbolicLink()&&!(s.mode&0o022)&&fs.realpathSync(current)===current&&
   (dir?s.isDirectory():s.isFile()&&s.nlink===1),'unsafe_path');
  if(current==='/')break;
 }
 const result=fs.lstatSync(file,{bigint:true});
 need(!privateMode||(result.mode&0o777n)===BigInt(directory?dirMode:fileMode),'unsafe_path');return result;
}
function checkedFile(file,{privateMode=true,limit=32*1024**2}={}){
 const first=owned(file,{privateMode}),pin=identity(first);
 need(first.size>0n&&first.size<=BigInt(limit),'unsafe_size');
 const fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);
 try{
  need(same(identity(fs.fstatSync(fd,{bigint:true})),pin),'file_drift');
  const bytes=fs.readFileSync(fd);
  need(BigInt(bytes.length)===first.size&&same(identity(fs.fstatSync(fd,{bigint:true})),pin)&&same(identity(owned(file,{privateMode})),pin),'file_drift');
  return {bytes,pin};
 }finally{fs.closeSync(fd);}
}
function syncDirectory(directory){
 owned(directory,{directory:true,privateMode:true});
 const fd=fs.openSync(directory,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_DIRECTORY);
 try{fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
}
function writeOnce(directory,name,bytes){
 owned(directory,{directory:true,privateMode:true});
 need(Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=65536,'audit_bytes');
 const file=directory+'/'+name, fd=fs.openSync(file,fs.constants.O_WRONLY|fs.constants.O_EXCL|fs.constants.O_CREAT|fs.constants.O_NOFOLLOW,fileMode);
 try{fs.writeFileSync(fd,bytes);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
 syncDirectory(directory);need(checkedFile(file,{limit:65536}).bytes.equals(bytes),'audit_drift');
}
function exactProcArgv(){
 const bytes=fs.readFileSync('/proc/self/cmdline');need(bytes.length<=4096,'command_line');
 const args=bytes.toString().split('\0');
 need(args.pop()===''&&fs.realpathSync('/proc/self/exe')===fs.realpathSync('/usr/bin/node'),'command_line');return args;
}
function initialInvocation(options){
 const context={argv:process.argv,cwd:process.cwd(),platform:process.platform,uid:process.getuid?.(),executable:process.execPath,...options};
 // Reject unexpected users/working directories before reading any host state.
 const guessed=context.stage?['/usr/bin/node','--input-type=module','-',process.argv[2]]:process.argv;
 assertCardStandbyInstallInvocation({...context,procArgv:guessed});
 return assertCardStandbyInstallInvocation({...context,procArgv:exactProcArgv()});
}
async function withDeployLock(work){
 const pin=identity(owned(deployLock,{privateMode:true}));
 const fd=fs.openSync(deployLock,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);
 try{
  const check=()=>need(same(identity(fs.fstatSync(fd,{bigint:true})),pin)&&same(identity(owned(deployLock,{privateMode:true})),pin),'lock_drift');
  check();const result=spawnSync('/usr/bin/flock',['--nonblock','3'],{stdio:['ignore','pipe','pipe',fd],timeout:10000,shell:false,
   env:{PATH:'/usr/bin:/bin',LANG:'C',LC_ALL:'C'},encoding:'utf8'});
  need(result.status===0&&!result.error&&!result.signal,'lock_busy');check();return await work(check);
 }finally{fs.closeSync(fd);}
}

export function hasCardStandbyOriginalLockTimestamp({birthtimeNs,ctimeNs}){
 // The incident's fixed timestamp was captured via Stats.birthtime, which rounds
 // to the nearest millisecond. Keep the independent ctime match exact to the nanosecond.
 if(typeof birthtimeNs!=='bigint'||birthtimeNs<=0n||birthtimeNs!==ctimeNs)return false;
 const ms=Number(birthtimeNs/1000000000n)*1000+Number(birthtimeNs%1000000000n)/1000000;
 return Math.round(ms)===Date.parse(knownLockBirth);
}

function protectedSnapshot(target){
 const lock=owned(operation,{directory:true,privateMode:true}),slot=owned(tail,{directory:true,privateMode:true});
 need(hasCardStandbyOriginalLockTimestamp(lock)&&
  fs.readdirSync(operation).length===0&&same(fs.readdirSync(tail).sort(),tailNames)&&
  [...never,release+'/'+application,publication+'/'+application,release+'/'+target,publication+'/'+target].every(missing),'original_shape');
 const paths=[headFile,release+'/active.json',release+'/'+baseline+'/state.json',retention+'/000082/certificate.json',
  publication+'/'+baseline+'/completed.json',...tailNames.map(name=>tail+'/'+name),'/root/.pm2/dump.pm2'];
 const data=paths.map(file=>checkedFile(file,{privateMode:file!=='/root/.pm2/dump.pm2'}));
 const [head,active,state,previous,completed,before,prepared,recovery]=data.slice(0,8).map(x=>JSON.parse(x.bytes.toString('utf8')));
 need(head.version===2&&head.sequence===82&&/^[a-f0-9]{64}$/.test(head.headSha256)&&active.target===baseline&&state.target===baseline&&
  state.status==='active'&&state.applicationCompletion?.status==='completed'&&completed.target===baseline&&
  completed.proof?.certificateSha256===head.headSha256&&data[3].bytes.at(-1)===10&&sha256(data[3].bytes.subarray(0,-1))===head.headSha256&&
  previous.sequence===82&&previous.active?.target===baseline&&previous.rollback?.target===rollback&&
  before.kind==='retire'&&before.sequence===83&&before.previousSha256===head.headSha256&&before.toolRevision===application&&
  before.active?.target===baseline&&same(active,before.activeFile)&&same(state,before.activeState)&&
  before.rollback?.target===rollback&&before.victim?.target===victim&&before.victim?.process?.port===3108&&
  prepared.kind==='retire'&&prepared.version===2&&prepared.status==='prepared'&&prepared.sequence===83&&prepared.toolRevision===application&&
  prepared.previousSha256===head.headSha256&&prepared.beforeSha256===sha256(data[5].bytes)&&prepared.recoverySha256===sha256(data[7].bytes)&&
  recovery.version===2,'original_evidence');
 const old=before.victim.process.pid;
 need(Number.isSafeInteger(old)&&old>1&&missing('/proc/'+old),'standby_process_present');
 const kept=[before.active.process.name,before.rollback.process.name,'merchant-space-booking-atomic-f274ad615550'];
 for(const name of kept){
  const found=before.identityProofs.find(item=>item.name===name);
  need(Number.isSafeInteger(found?.pid)&&found.pid>1&&found.uid===0&&/^\d+$/.test(found.startTicks),'protected_birth');
  const proc='/proc/'+found.pid,stat=fs.readFileSync(proc+'/stat','utf8'),stop=stat.lastIndexOf(')');
  const fields=stat.slice(stop+2).trim().split(/\s+/);
  need(stat.length<=16384&&stat.startsWith(found.pid+' (')&&stop>0&&fs.lstatSync(proc).uid===0&&
   fields[0]!=='Z'&&fields[19]===found.startTicks&&Number(fields[1])===found.parentPid,'protected_birth');
 }
 need(same(identity(owned(operation,{directory:true,privateMode:true})),identity(lock))&&
  same(identity(owned(tail,{directory:true,privateMode:true})),identity(slot)),'original_shape');
 return {oldLock:identity(lock),slot:identity(slot),headSha256:head.headSha256,
  digest:sha256(jsonText(data.map(x=>({identity:x.pin,contentSha256:sha256(x.bytes)}))))};
}

function originalImportBytes(name){
 need(Object.hasOwn(pinnedImports,name),'original_source');
 const read=checkedFile(original+'/scripts/'+name,{privateMode:false,limit:131072});
 need(sha256(read.bytes)===pinnedImports[name],'original_source');return read;
}

async function pinnedOriginalReviewer(){
 owned(original,{directory:true,privateMode:true});
 const names=['release-toolchain-source.mjs','release-toolchain-contracts.mjs'],first=names.map(originalImportBytes);
 const file=original+'/scripts/'+names[0];
 const reviewer=await import('file://'+file);
 need(same(first,names.map(originalImportBytes)),'original_source');
 const inspected=reviewer.inspectPinnedExecutionSource({revision:application,directory:original});
 need(inspected.revision===application&&inspected.directory===original,'original_source');
 return {reviewer,inspected};
}
function proveSourceBranch({reviewer,inspected,target}){
 const git=(...args)=>reviewer.sourceGit(app,args);
 const text=(...args)=>git(...args).toString('utf8').trim();
 need(text('rev-parse','refs/remotes/origin/main')===target&&text('rev-list','--parents','-n1',application)===application+' '+baseline&&
  text('rev-parse',application+'^{tree}')===tree,'original_tree');
 git('merge-base','--is-ancestor',application,target);
 const old=reviewer.parseSourceTree(git('ls-tree','-r','-z',application)),next=reviewer.parseSourceTree(git('ls-tree','-r','-z',target));
 need(same(old,inspected.rows),'original_tree');
 const changed=assertCardStandbyInstallDelta(old,next);
 const appInput=reviewer.assertUnchangedApplicationSource(application,old,next);
 const bytes=git('show',target+':'+bootFile),row=next.find(item=>item.file===bootFile);
 need(row?.mode==='100644'&&bytes.length>0&&bytes.length<=65536&&gitBlob(bytes)===row.oid,'bootstrap_blob');
 return {changed,appInput,bytes,blob:row.oid,rows:next};
}

async function stageBootstrap(){
 const target=initialInvocation({stage:true});
 return withDeployLock(async locked=>{
  const snapshot=protectedSnapshot(target), check=()=>{locked();need(same(protectedSnapshot(target),snapshot),'original_drift');};
  const {reviewer,inspected}=await pinnedOriginalReviewer();
  const review=await reviewer.collectRemoteReleaseReview(target);reviewer.assertReviewFresh(review,target);check();
  const directory=bootstrapDirectory(target);owned(bootstrap,{directory:true,privateMode:true});
  need(missing(directory)&&missing(tools+'/'+target),'existing_attempt');
  reviewer.sourceGit(app,['fetch','--no-tags','origin','refs/heads/main:refs/remotes/origin/main']);
  const sourceProof=proveSourceBranch({reviewer,inspected,target});check();
  reviewer.assertReviewFresh(review,target);need(missing(directory)&&missing(tools+'/'+target),'existing_attempt');
  fs.mkdirSync(directory,{mode:dirMode});syncDirectory(bootstrap);
  writeOnce(directory,'install.mjs',sourceProof.bytes);
  const note={kind:'card-standby-bootstrap-selected',target,originalApplication:application,bootstrapBlob:sourceProof.blob,
   bootstrapSha256:sha256(sourceProof.bytes),protected:snapshot,publicationAuthority:false};
  writeOnce(directory,'bootstrap-selected.json',Buffer.from(jsonText(note)));check();
  return {kind:note.kind,target,bootstrapSha256:note.bootstrapSha256,originalStatePreserved:true,publicationAuthority:false};
 });
}

// Render the fixed minimal launcher from this reviewed source. The receiver
// executes the original attested reviewer BEFORE staging any successor bytes;
// nothing is fetched/executed from arbitrary URLs or caller-provided paths.
export function renderCardStandbyBootstrapLauncher(){
 const constants={application,baseline,rollback,victim,tree,manifest,pr,app,tools,original,bootstrap,bootFile,operation,
  deployLock,retention,headFile,tail,release,publication,tailNames,knownLockBirth,pinnedImports,required,allowed,never,fileMode,dirMode};
 const helpers={need,revision,sha256,gitBlob,bootstrapDirectory,identity,jsonText};
 const declarations=Object.entries(constants).map(([k,v])=>'const '+k+'='+JSON.stringify(v)+';');
 const arrows=Object.entries(helpers).map(([k,v])=>'const '+k+'='+v.toString()+';');
 const sections=["import * as fs from 'node:fs'; import {spawnSync} from 'node:child_process'; import {createHash} from 'node:crypto'; import {isDeepStrictEqual as same} from 'node:util';",
  ...declarations,...arrows,...[assertCardStandbyInstallInvocation,assertCardStandbyInstallDelta,missing,owned,checkedFile,
   syncDirectory,writeOnce,exactProcArgv,initialInvocation,withDeployLock,hasCardStandbyOriginalLockTimestamp,protectedSnapshot,
   originalImportBytes,pinnedOriginalReviewer,proveSourceBranch,stageBootstrap].map(fn=>fn.toString()),
  "const keep=setInterval(()=>{},1000); try{console.log(JSON.stringify(await stageBootstrap()));}catch{console.error(JSON.stringify({kind:'card-standby-bootstrap-refused',publicationAuthority:false}));process.exitCode=1;}finally{clearInterval(keep);}"];
 return sections.join('\n')+'\n';
}

// Recheck historical original-review provenance with the trusted old review
// implementation; original hashes are not permitted to look like latest main.
async function reviewOriginalApplication({reviewer,target,fetcher=fetch}){
 const name=reviewer.RELEASE_REPOSITORY, base='https://api.github.com/repos/'+name;
 const checked=async response=>{
  need(response.status===200,'original_review');const body=await response.text();
  need(Buffer.byteLength(body)<=4*1024**2,'original_review');return JSON.parse(body);
 };
 const saved=await checked(await fetcher(base+'/pulls/'+pr.number,{redirect:'error',headers:{Accept:'application/vnd.github+json',
  'User-Agent':'Faolla-Release-Toolchain','X-GitHub-Api-Version':'2022-11-28'},signal:AbortSignal.timeout(10000)}));
 const exactRepo=repo=>repo?.full_name===name;
 need(saved.number===pr.number&&saved.state==='closed'&&saved.merged===true&&typeof saved.merged_at==='string'&&Number.isFinite(Date.parse(saved.merged_at))&&
  saved.merge_commit_sha===application&&saved.head?.sha===pr.head&&saved.head?.ref===pr.branch&&exactRepo(saved.head?.repo)&&
  saved.base?.ref==='main'&&exactRepo(saved.base?.repo),'original_pr');
 const one=(rev,event,branch)=>reviewer.collectRemoteReleaseReview(rev,{production:false,fetcher:async(url,options)=>{
  const result=await fetcher(url,options);
  if(url===base+'/branches/main'){
   const branchProof=await checked(result);need(branchProof.commit?.sha===target,'main_changed');return Response.json(branchProof);
  }
  if(url===base+'/actions/runs?head_sha='+rev+'&per_page=100'){
   const parsed=await checked(result);need(Array.isArray(parsed.workflow_runs),'original_review');
   const runs=parsed.workflow_runs.filter(r=>r.head_sha===rev&&r.event===event&&r.head_branch===branch&&
    exactRepo(r.repository)&&exactRepo(r.head_repository)&&
    (event!=='pull_request'||!Array.isArray(r.pull_requests)||r.pull_requests.length===0||r.pull_requests.some(link=>link.number===pr.number)));
   return Response.json({workflow_runs:runs});
  }
  need(url.startsWith(base+'/actions/runs/')&&/^\d+\/attempts\/\d+\/jobs\?per_page=100$/.test(url.slice((base+'/actions/runs/').length)),'original_review');
  return result;
 }});
 const [main,pull]=await Promise.all([one(application,'push','main'),one(pr.head,'pull_request',pr.branch)]);
 for(const [proof,rev]of [[main,application],[pull,pr.head]])need(proof?.kind==='independently-verified-release-review'&&
  proof.revision===rev&&proof.main===target&&proof.productionEligible===false&&proof.runs.length===2&&
  Date.parse(proof.createdAt)<=Date.now()&&Date.parse(proof.expiresAt)>Date.now(),'original_review');
 const identityOf=value=>value.runs.map(r=>({workflow:r.workflow,runId:r.runId,attempt:r.attempt,headSha:r.headSha}));
 return {originalMainRuns:identityOf(main),originalPullRuns:identityOf(pull)};
}

// Pure comparison preventing scope expansion if the reused installation plan
// ever changes. The installer does not execute paths supplied by its caller.
export function assertCardStandbyInstallPlan(target,plan){
 need(revision(target),'invocation');const directory=tools+'/'+target;
 const expected=[{cwd:app,args:['worktree','add','--detach','--no-checkout',directory,target]},
  {cwd:directory,args:['-c','index.sparse=false','sparse-checkout','set','--no-cone','--stdin'],input:'/*\n!/public/downloads/\n'},
  {cwd:directory,args:['config','--worktree','core.sparseCheckoutCone','false']},
  {cwd:directory,args:['config','--worktree','index.sparse','false']},
  {cwd:directory,args:['read-tree','-mu','HEAD']}];
 need(same(plan,expected),'git_plan');return expected;
}

export function executeCardStandbySourceInstall({target,plan,attempt,revalidate,ensureUnused,run,hardenNewDirectory}){
 const commands=assertCardStandbyInstallPlan(target,plan);
 revalidate();ensureUnused();attempt();
 for(let i=0;i<commands.length;i++){
  revalidate();if(i===0)ensureUnused();run(commands[i]);
  if(i===0)hardenNewDirectory();
 }
 revalidate();
}

export async function installCardStandbyRecoverySource(){
 const entry=fileURLToPath(import.meta.url),target=initialInvocation({entry});
 return withDeployLock(async locked=>{
  const directory=bootstrapDirectory(target),selectedFile=directory+'/bootstrap-selected.json',destination=tools+'/'+target;
  owned(directory,{directory:true,privateMode:true});owned(tools,{directory:true});
  need(same(fs.readdirSync(directory).sort(),['bootstrap-selected.json','install.mjs'])&&missing(destination),'existing_attempt');
  const selected=checkedFile(selectedFile,{limit:65536}),bytes=checkedFile(entry,{limit:65536}), snapshot=protectedSnapshot(target);
  const note=JSON.parse(selected.bytes.toString('utf8'));
  need(selected.bytes.toString('utf8')===jsonText(note)&&note.kind==='card-standby-bootstrap-selected'&&note.target===target&&
   note.originalApplication===application&&note.bootstrapBlob===gitBlob(bytes.bytes)&&note.bootstrapSha256===sha256(bytes.bytes)&&
   same(note.protected,snapshot)&&note.publicationAuthority===false,'bootstrap_note');
  const check=()=>{
   locked();need(same(protectedSnapshot(target),snapshot)&&same(checkedFile(selectedFile,{limit:65536}),selected)&&
    same(checkedFile(entry,{limit:65536}),bytes),'original_drift');
  };
  const {reviewer,inspected}=await pinnedOriginalReviewer();
  const [review,oldReview]=await Promise.all([reviewer.collectRemoteReleaseReview(target),reviewOriginalApplication({reviewer,target})]);
  reviewer.assertReviewFresh(review,target);check();
  const input=proveSourceBranch({reviewer,inspected,target});
  need(input.bytes.equals(bytes.bytes)&&input.blob===note.bootstrapBlob,'bootstrap_blob');
  const trustedName='application-release-install.mjs',trusted=original+'/scripts/'+trustedName,originalPlanFile=originalImportBytes(trustedName);
  const {applicationReleaseInstallGitPlan}=await import('file://'+trusted);
  need(same(originalPlanFile,originalImportBytes(trustedName)),'original_source');
  const plan=assertCardStandbyInstallPlan(target,applicationReleaseInstallGitPlan(target));check();need(missing(destination),'existing_attempt');
  const attempt={kind:'card-standby-tool-install-attempt',target,originalApplication:application,bootstrapSha256:note.bootstrapSha256,
   protected:snapshot,toolReviewRuns:review.runs.map(r=>({workflow:r.workflow,runId:r.runId,attempt:r.attempt,headSha:r.headSha})),
   ...oldReview,applicationInputs:input.appInput,changedToolFiles:input.changed,publicationAuthority:false,at:new Date().toISOString()};
  executeCardStandbySourceInstall({target,plan,revalidate:check,ensureUnused:()=>need(missing(destination),'existing_attempt'),
   attempt:()=>writeOnce(directory,'source-install-attempt.json',Buffer.from(jsonText(attempt))),
   run:action=>reviewer.sourceGit(action.cwd,action.args,action.input),
   hardenNewDirectory:()=>{owned(destination,{directory:true});fs.chmodSync(destination,dirMode);owned(destination,{directory:true,privateMode:true});}});
  const installed=reviewer.inspectPinnedExecutionSource({revision:target,directory:destination});
  need(installed.revision===target&&installed.directory===destination&&same(installed.rows,input.rows),'installed_source');
  // The actual remote main is checked again by the original verifier; a local
  // origin/main cache alone cannot validate a delayed install.
  const finalReview=await reviewer.collectRemoteReleaseReview(target);
  reviewer.assertReviewFresh(finalReview,target);reviewer.assertReviewFresh(review,target);
  need(same(review.runs,finalReview.runs)&&reviewer.sourceGit(app,['rev-parse','refs/remotes/origin/main']).toString('utf8').trim()===target,'main_changed');
  check();const result={kind:'card-standby-recovery-tool-source-installed',target,originalApplication:application,
   inventorySha256:installed.inventorySha256,sourceFiles:installed.sourceFiles,oldLockAndTailPreserved:true,processControlPerformed:false,
   publicationAuthority:false,at:new Date().toISOString()};
  writeOnce(directory,'source-install-completed.json',Buffer.from(jsonText({...result,attemptSha256:sha256(Buffer.from(jsonText(attempt))),protectedSnapshotSha256:snapshot.digest})));
  check();return result;
 });
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const pending=setInterval(()=>{},1000);
 try{console.log(JSON.stringify(await installCardStandbyRecoverySource()));}
 catch(error){console.error(JSON.stringify({kind:'card-standby-recovery-tool-install-refused',publicationAuthority:false,
  code:/^card_standby_install_[a-z_]{1,80}$/.test(error?.message??'')?error.message:'unconfirmed'}));process.exitCode=1;}
 finally{clearInterval(pending);}
}
