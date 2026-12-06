import * as fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {buildTemplate270StandaloneGitBundle} from '../../scripts/ordinary-unpublished-template-standalone-package.mjs';
import {template270Canonical,template270Hash} from '../../scripts/ordinary-unpublished-template-closure-policy.mjs';
import {buildTemplate270ArtifactRegistration,template270ArtifactNames} from '../../scripts/release-toolchain-template270-artifact-registration.mjs';

const REPO='fafona/space',REF='refs/heads/main',WORKFLOW='.github/workflows/release-toolchain.yml';
const MAX_FILE=2*1024*1024,flags=fs.constants;
const sha=(s,n)=>typeof s==='string'&&s.length===n&&!/[^a-f0-9]/.test(s);
const need=(ok,code)=>{if(!ok)throw new Error('template270_source_ci_'+code);};
const canonical=x=>Buffer.from(template270Canonical(x)+'\n');
const positiveInt=value=>{
 need(typeof value==='string'&&/^[1-9][0-9]{0,15}(?![\s\S])/.test(value)&&Number.isSafeInteger(Number(value)),'numeric_identity_invalid');
 return Number(value);
};
const sameFile=(a,b)=>a.dev===b.dev&&a.ino===b.ino&&a.uid===b.uid&&a.mode===b.mode&&a.nlink===b.nlink;

function safePath(file,{directory=false,privateMode=false}={}){
 need(typeof file==='string'&&/^\/[A-Za-z0-9_./-]+(?![\s\S])/.test(file)&&path.resolve(file)===file,'runner_path_invalid');
 const stat=fs.lstatSync(file,{bigint:true});
 need(!stat.isSymbolicLink()&&fs.realpathSync(file)===file&&stat.uid===BigInt(process.getuid())&&(stat.mode&0o022n)===0n&&
  (directory?stat.isDirectory():stat.isFile()&&stat.nlink===1n)&&
  (!privateMode||(stat.mode&0o777n)===(directory?0o700n:0o600n)),'runner_path_invalid');
 return stat;
}
const inTemp=(file,temp)=>need(typeof file==='string'&&file.startsWith(temp+'/'),'runner_temp_escape');
function readOwned(file,{privateMode=false}={}){
 const before=safePath(file,{privateMode});
 need(before.size>0n&&before.size<=BigInt(MAX_FILE),'file_size_invalid');
 const fd=fs.openSync(file,flags.O_RDONLY|flags.O_NOFOLLOW|flags.O_NONBLOCK);
 try{
  const opened=fs.fstatSync(fd,{bigint:true});
  const unchanged=s=>sameFile(before,s)&&before.size===s.size&&before.mtimeNs===s.mtimeNs&&before.ctimeNs===s.ctimeNs;
  need(unchanged(opened),'file_changed');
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
 // GitHub supplies these values. They are a fail-closed runner gate, not a
 // trust root: a local imitation cannot produce authentic Actions metadata.
 need(process.platform==='linux'&&env.GITHUB_ACTIONS==='true'&&env.RUNNER_ENVIRONMENT==='github-hosted'&&env.RUNNER_OS==='Linux'&&
  env.GITHUB_SERVER_URL==='https://github.com'&&env.GITHUB_API_URL==='https://api.github.com'&&env.GITHUB_REPOSITORY===REPO&&
  env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_REF===REF&&env.GITHUB_REF_PROTECTED==='true'&&env.GITHUB_JOB==='toolchain'&&
  env.GITHUB_WORKFLOW_REF===REPO+'/'+WORKFLOW+'@'+REF&&sha(env.GITHUB_SHA,40)&&env.GITHUB_WORKFLOW_SHA===env.GITHUB_SHA,'protected_main_required');
 const repositoryId=positiveInt(env.GITHUB_REPOSITORY_ID),runId=positiveInt(env.GITHUB_RUN_ID),runAttempt=positiveInt(env.GITHUB_RUN_ATTEMPT);
 const workspace=env.GITHUB_WORKSPACE,temp=env.RUNNER_TEMP,commit=env.GITHUB_SHA;
 safePath(workspace,{directory:true});safePath(temp,{directory:true});
 need(fs.realpathSync(process.cwd())===workspace,'checkout_unconfirmed');
 inTemp(env.GITHUB_EVENT_PATH,temp);
 const event=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(readOwned(env.GITHUB_EVENT_PATH)));
 need(event?.ref===REF&&event.after===commit&&event.created===false&&event.deleted===false&&event.forced===false&&
  event.repository?.id===repositoryId&&event.repository?.full_name===REPO,'push_event_unconfirmed');
 need(git(workspace,['rev-parse','--show-toplevel'])===workspace+'\n'&&git(workspace,['rev-parse','--verify','HEAD'])===commit+'\n'&&
  git(workspace,['status','--porcelain=v1','--untracked-files=no','--ignore-submodules=none'])==='','checkout_unconfirmed');
 const tree=git(workspace,['rev-parse','--verify',commit+'^{tree}']).trim();
 need(sha(tree,40)&&tree!==commit,'checkout_tree_unconfirmed');
 return {workspace,temp,commit,tree,repositoryId,runId,runAttempt};
}
function exactBundle({workspace,commit,tree}){
 const bytes=buildTemplate270StandaloneGitBundle(workspace,commit);
 const bundle=JSON.parse(bytes);
 need(bundle.reviewedCommit===commit&&bundle.reviewedTree===tree&&bundle.kind==='packaged-template270-reviewed-source-v1','bundle_unconfirmed');
 return bytes;
}
const planFor=({commit,tree,repositoryId,runId,runAttempt},bytes)=>({commit,tree,repositoryId,runId,runAttempt,bundleSha256:template270Hash(bytes)});
const exclusive=(filename,bytes)=>fs.writeFileSync(filename,bytes,{flag:'wx',mode:0o600});

export function template270SourceCiMain(argv=process.argv.slice(2),env=process.env){
 need(argv.length===1&&argv[0]==='prepare'||argv.length===2&&argv[0]==='register','invocation_invalid');
 const c=context(env),bytes=exactBundle(c),plan=planFor(c,bytes);
 const {artifactName,registrationName}=template270ArtifactNames(c.runId,c.runAttempt);
 if(argv[0]==='prepare'){
  inTemp(env.GITHUB_OUTPUT,c.temp);
  const output=openOutput(env.GITHUB_OUTPUT);
  try{
   const directory=fs.mkdtempSync(c.temp+'/template270-source-');safePath(directory,{directory:true,privateMode:true});
   const sourcePath=directory+'/bundle.json',registrationPath=directory+'/registration.json',downloadDirectory=directory+'/downloaded';
   exclusive(sourcePath,bytes);exclusive(directory+'/plan.json',canonical(plan));
   fs.writeFileSync(output,`directory=${directory}\nsource_path=${sourcePath}\nartifact_name=${artifactName}\nregistration_name=${registrationName}\nregistration_path=${registrationPath}\ndownload_directory=${downloadDirectory}\n`);
  }finally{fs.closeSync(output);}
  return;
 }
 const directory=argv[1],archiveSha256=env.TEMPLATE270_ARCHIVE_SHA256,artifactId=positiveInt(env.TEMPLATE270_ARTIFACT_ID);
 need(sha(archiveSha256,64),'uploaded_zip_digest_invalid');
 need(typeof directory==='string'&&path.dirname(directory)===c.temp&&/^template270-source-[A-Za-z0-9]{6}(?![\s\S])/.test(path.basename(directory)),'staging_directory_invalid');
 safePath(directory,{directory:true,privateMode:true});
 need(fs.readdirSync(directory).sort().join(',')==='bundle.json,downloaded,plan.json','staging_inventory_changed');
 need(readOwned(directory+'/plan.json',{privateMode:true}).equals(canonical(plan))&&
  readOwned(directory+'/bundle.json',{privateMode:true}).equals(bytes),'prepared_package_changed');
 const downloaded=directory+'/downloaded';safePath(downloaded,{directory:true});
 need(fs.readdirSync(downloaded).join(',')==='bundle.json'&&readOwned(downloaded+'/bundle.json').equals(bytes),'downloaded_package_changed');
 const registration=buildTemplate270ArtifactRegistration({...plan,artifactId,archiveSha256});
 exclusive(directory+'/registration.json',canonical(registration));
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 try{template270SourceCiMain();}
 catch(error){
  const reason=error?.message??'';
  console.error(/^template270_(?:source_ci|closure)_[a-z_]+$/.test(reason)?reason:'template270_source_ci_unconfirmed');
  process.exitCode=1;
 }
}
