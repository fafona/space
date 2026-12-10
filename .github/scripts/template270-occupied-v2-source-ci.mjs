// Protected-main CI provenance for a fixed component inventory, not production admission.
import * as fs from 'node:fs';
import path from 'node:path';
import {isDeepStrictEqual as same} from 'node:util';
import {pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {TEMPLATE270_TARGET,template270Canonical,template270Hash} from '../../scripts/ordinary-unpublished-template-closure-policy.mjs';
import {makeTemplate270V2LocalSourceBundle,TEMPLATE270_V2_REVIEW_FILES} from '../../scripts/ordinary-unpublished-template-occupied-source-admission.mjs';

const REPO='fafona/space',REF='refs/heads/main',WORKFLOW='.github/workflows/release-toolchain.yml',JOB='toolchain';
const SOURCE='template270-occupied-v2-review-source', REGISTRATION='template270-occupied-v2-review-registration';
const SCOPE='template270-occupied-v2-isolated-ci-source-review', KIND='template270-occupied-v2-component-bytes-review-only';
const MAX_FILE=2*1024*1024,flags=fs.constants;
const need=(ok,code)=>{if(!ok)throw Error('template270_v2_source_ci_'+code);};
const hex=(s,n)=>typeof s==='string'&&s.length===n&&!/[^a-f0-9]/u.test(s);
const positive=n=>Number.isSafeInteger(n)&&n>0;
const decimal=s=>{
 need(typeof s==='string'&&/^[1-9][0-9]{0,15}(?![\s\S])/u.test(s)&&positive(Number(s)),'numeric_identity_invalid');
 return Number(s);
};
const keys=(value,expected)=>!!value&&Object.getPrototypeOf(value)===Object.prototype&&same(Object.keys(value).sort(),[...expected].sort());
const canonical=x=>Buffer.from(template270Canonical(x)+'\n');
const sameFile=(a,b)=>a.dev===b.dev&&a.ino===b.ino&&a.uid===b.uid&&a.mode===b.mode&&a.nlink===b.nlink;

export function template270OccupiedV2ArtifactNames(runId,runAttempt){
 need(arguments.length===2&&positive(runId)&&positive(runAttempt),'run_invalid');
 const suffix=`-r${runId}-a${runAttempt}`;
 return Object.freeze({artifactName:SOURCE+suffix,registrationName:REGISTRATION+suffix});
}

// Testable runner-context validation, not authentication of caller-supplied data.
export function assertTemplate270OccupiedV2RunnerIdentity(env){
 need(arguments.length===1&&env?.GITHUB_ACTIONS==='true'&&env.RUNNER_ENVIRONMENT==='github-hosted'&&env.RUNNER_OS==='Linux'&&
  env.GITHUB_SERVER_URL==='https://github.com'&&env.GITHUB_API_URL==='https://api.github.com'&&env.GITHUB_REPOSITORY===REPO&&
  env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_REF===REF&&env.GITHUB_REF_PROTECTED==='true'&&env.GITHUB_JOB===JOB&&
  env.GITHUB_WORKFLOW_REF===`${REPO}/${WORKFLOW}@${REF}`&&hex(env.GITHUB_SHA,40)&&env.GITHUB_WORKFLOW_SHA===env.GITHUB_SHA,
 'protected_main_required');
 return Object.freeze({repositoryId:decimal(env.GITHUB_REPOSITORY_ID),runId:decimal(env.GITHUB_RUN_ID),
  runAttempt:decimal(env.GITHUB_RUN_ATTEMPT),commit:env.GITHUB_SHA});
}

const planKeys=['commit','tree','repositoryId','runId','runAttempt','bundleSha256'];
const immutableClaims=Object.freeze({sourceOnly:true,isolatedOnly:true,productionEligible:false,closureAuthorized:false});
export function buildTemplate270OccupiedV2Registration(input){
 need(arguments.length===1&&keys(input,[...planKeys,'artifactId','archiveSha256']),'registration_shape');
 const {commit,tree,repositoryId,runId,runAttempt,bundleSha256,artifactId,archiveSha256}=input;
 need(hex(commit,40)&&commit!==TEMPLATE270_TARGET&&hex(tree,40)&&tree!==commit&&positive(repositoryId)&&positive(artifactId)&&
  hex(bundleSha256,64)&&hex(archiveSha256,64)&&bundleSha256!==archiveSha256,'registration_identity');
 return Object.freeze({kind:REGISTRATION,schemaVersion:2,scope:SCOPE,historicalTarget:TEMPLATE270_TARGET,repository:REPO,
  repositoryId,event:'push',ref:REF,protectedRef:true,workflowPath:WORKFLOW,job:JOB,commit,tree,runId,runAttempt,bundleSha256,
  artifactId,archiveSha256,...template270OccupiedV2ArtifactNames(runId,runAttempt),
  archiveDigestSource:'actions/upload-artifact',archiveBytesVerified:false,innerBundleReadBack:true,...immutableClaims});
}

export function assertTemplate270OccupiedV2Registration(bytes,expected){
 need(arguments.length===2&&Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=16384,'registration_bytes');
 const wanted=buildTemplate270OccupiedV2Registration(expected);
 need(canonical(wanted).equals(bytes),'registration_unbound');
 return wanted;
}

function safePath(file,{directory=false,privateMode=false}={}){
 need(typeof file==='string'&&/^\/[A-Za-z0-9_./-]+(?![\s\S])/u.test(file)&&path.resolve(file)===file,'runner_path_invalid');
 const st=fs.lstatSync(file,{bigint:true});
 need(!st.isSymbolicLink()&&fs.realpathSync(file)===file&&st.uid===BigInt(process.getuid())&&(st.mode&0o022n)===0n&&
  (directory?st.isDirectory():st.isFile()&&st.nlink===1n)&&
  (!privateMode||(st.mode&0o777n)===(directory?0o700n:0o600n)),'runner_path_invalid');
 return st;
}
const inTemp=(file,temp)=>need(typeof file==='string'&&file.startsWith(temp+'/'),'runner_temp_escape');
function readOwned(file,{privateMode=false}={}){
 const before=safePath(file,{privateMode});
 need(before.size>0n&&before.size<=BigInt(MAX_FILE),'file_size_invalid');
 const fd=fs.openSync(file,flags.O_RDONLY|flags.O_NOFOLLOW|flags.O_NONBLOCK);
 try{
  const unchanged=s=>sameFile(before,s)&&before.size===s.size&&before.mtimeNs===s.mtimeNs&&before.ctimeNs===s.ctimeNs;
  need(unchanged(fs.fstatSync(fd,{bigint:true})),'file_changed');
  const bytes=Buffer.alloc(Number(before.size));
  let offset=0;
  while(offset<bytes.length){
   const got=fs.readSync(fd,bytes,offset,bytes.length-offset,null);need(got>0,'file_changed');offset+=got;
  }
  need(unchanged(fs.fstatSync(fd,{bigint:true}))&&unchanged(safePath(file,{privateMode})),'file_changed');
  return bytes;
 }finally{fs.closeSync(fd);}
}
function openOutput(file){
 const before=safePath(file);
 const fd=fs.openSync(file,flags.O_WRONLY|flags.O_APPEND|flags.O_NOFOLLOW|flags.O_NONBLOCK);
 try{need(sameFile(before,fs.fstatSync(fd,{bigint:true})),'output_changed');return fd;}
 catch(error){fs.closeSync(fd);throw error;}
}
function git(workspace,args){
 const r=spawnSync('/usr/bin/git',['--no-replace-objects','-c','core.hooksPath=/dev/null','-c','core.fsmonitor=false',...args],{
  cwd:workspace,encoding:'utf8',timeout:12000,maxBuffer:2*1024*1024,
  env:{PATH:'/usr/bin:/bin',LANG:'C',LC_ALL:'C',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',
   GIT_OPTIONAL_LOCKS:'0',GIT_TERMINAL_PROMPT:'0',GIT_NO_LAZY_FETCH:'1',GIT_ALLOW_PROTOCOL:''},
 });
 need(r.status===0&&!r.signal&&!r.error,'checkout_unconfirmed');return r.stdout;
}
function context(env){
 need(process.platform==='linux','runner_platform');
 const identity=assertTemplate270OccupiedV2RunnerIdentity(env),workspace=env.GITHUB_WORKSPACE,temp=env.RUNNER_TEMP;
 safePath(workspace,{directory:true});safePath(temp,{directory:true});
 need(fs.realpathSync(process.cwd())===workspace,'checkout_unconfirmed');
 inTemp(env.GITHUB_EVENT_PATH,temp);
 let event;
 try{event=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(readOwned(env.GITHUB_EVENT_PATH)));}
 catch{need(false,'push_event_unconfirmed');}
 const {commit,repositoryId}=identity;
 need(event?.ref===REF&&event.after===commit&&event.created===false&&event.deleted===false&&event.forced===false&&
  event.repository?.id===repositoryId&&event.repository?.full_name===REPO,'push_event_unconfirmed');
 need(git(workspace,['rev-parse','--show-toplevel'])===workspace+'\n'&&git(workspace,['rev-parse','--verify','HEAD'])===commit+'\n'&&
  git(workspace,['status','--porcelain=v1','--untracked-files=no','--ignore-submodules=none'])==='','checkout_unconfirmed');
 const tree=git(workspace,['rev-parse','--verify',commit+'^{tree}']).trim();
 need(hex(tree,40)&&tree!==commit,'checkout_tree_unconfirmed');
 return {workspace,temp,tree,...identity};
}
function exactBundle({workspace,commit,tree}){
 const bytes=makeTemplate270V2LocalSourceBundle(workspace,commit),bundle=JSON.parse(bytes);
 need(bundle.kind===KIND&&bundle.schemaVersion===2&&bundle.sourceOnly===true&&bundle.repository===REPO&&
  bundle.target===TEMPLATE270_TARGET&&bundle.sourceCommit===commit&&bundle.sourceTree===tree&&
  same(bundle.files.map(x=>x.path),[...TEMPLATE270_V2_REVIEW_FILES])&&canonical(bundle).equals(bytes),'bundle_unconfirmed');
 return bytes;
}
const planFor=({commit,tree,repositoryId,runId,runAttempt},bytes)=>({commit,tree,repositoryId,runId,runAttempt,bundleSha256:template270Hash(bytes)});
const exclusive=(filename,bytes)=>fs.writeFileSync(filename,bytes,{flag:'wx',mode:0o600});

export function template270OccupiedV2SourceCiMain(argv=process.argv.slice(2),env=process.env){
 need(argv.length===1&&argv[0]==='prepare'||argv.length===2&&argv[0]==='register','invocation_invalid');
 const c=context(env),bytes=exactBundle(c),plan=planFor(c,bytes);
 const {artifactName,registrationName}=template270OccupiedV2ArtifactNames(c.runId,c.runAttempt);
 if(argv[0]==='prepare'){
  inTemp(env.GITHUB_OUTPUT,c.temp);
  const output=openOutput(env.GITHUB_OUTPUT);
  try{
   const directory=fs.mkdtempSync(c.temp+'/template270-occupied-v2-');safePath(directory,{directory:true,privateMode:true});
   const sourcePath=directory+'/bundle.json',registrationPath=directory+'/registration.json',downloadDirectory=directory+'/downloaded';
   exclusive(sourcePath,bytes);exclusive(directory+'/plan.json',canonical(plan));
   fs.writeFileSync(output,`directory=${directory}\nsource_path=${sourcePath}\nartifact_name=${artifactName}\nregistration_name=${registrationName}\nregistration_path=${registrationPath}\ndownload_directory=${downloadDirectory}\n`);
  }finally{fs.closeSync(output);}
  return;
 }
 const directory=argv[1],archiveSha256=env.TEMPLATE270_V2_ARCHIVE_SHA256,artifactId=decimal(env.TEMPLATE270_V2_ARTIFACT_ID);
 need(hex(archiveSha256,64),'uploaded_zip_digest_invalid');
 need(typeof directory==='string'&&path.dirname(directory)===c.temp&&
  /^template270-occupied-v2-[A-Za-z0-9]{6}(?![\s\S])/u.test(path.basename(directory)),'staging_directory_invalid');
 const before=safePath(directory,{directory:true,privateMode:true});
 const preparedInventory=()=>same(fs.readdirSync(directory).sort(),['bundle.json','downloaded','plan.json']);
 need(preparedInventory(),'staging_inventory_changed');
 need(readOwned(directory+'/plan.json',{privateMode:true}).equals(canonical(plan))&&
  readOwned(directory+'/bundle.json',{privateMode:true}).equals(bytes),'prepared_package_changed');
 const downloaded=directory+'/downloaded',readback=safePath(downloaded,{directory:true});
 need(same(fs.readdirSync(downloaded),['bundle.json'])&&readOwned(downloaded+'/bundle.json').equals(bytes)&&
  same(fs.readdirSync(downloaded),['bundle.json'])&&sameFile(readback,safePath(downloaded,{directory:true})),'downloaded_package_changed');
 need(sameFile(before,safePath(directory,{directory:true,privateMode:true}))&&preparedInventory(),'staging_inventory_changed');
 // The upload action reports the ZIP digest. We independently compare only the
 // extracted inner JSON; checking the original ZIP is a later offline review.
 exclusive(directory+'/registration.json',canonical(buildTemplate270OccupiedV2Registration({...plan,artifactId,archiveSha256})));
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 try{template270OccupiedV2SourceCiMain();}
 catch(error){
  const reason=error?.message??'';
  console.error(/^template270_v2_source_(?:ci_)?[a-z_]+(?![\s\S])/u.test(reason)?reason:'template270_v2_source_ci_unconfirmed');
  process.exitCode=1;
 }
}
