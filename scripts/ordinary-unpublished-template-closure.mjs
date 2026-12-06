import * as fs from 'node:fs';
import {randomUUID} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {isDeepStrictEqual as same} from 'node:util';
import {pathToFileURL} from 'node:url';
import {assertTemplate270IsolatedRoot,readTemplate270IsolatedObservation,template270Exists,template270FileIdentity,template270Path,template270Read} from './ordinary-unpublished-template-closure-fs.mjs';
import {inspectTemplate270StandaloneBootstrap,readTemplate270IsolatedApproval,template270IsolatedBootstrapManifest} from './ordinary-unpublished-template-closure-bootstrap.mjs';
import {readTemplate270IsolatedClosureReceipt} from './ordinary-unpublished-template-closure-reader.mjs';
import {assertTemplate270Observation,createTemplate270ClosureReceipt,needTemplate270,template270Canonical,template270Hash,
 TEMPLATE270_TARGET,TEMPLATE270_BASELINE,TEMPLATE270_LANE,TEMPLATE270_ISOLATED_KIND,TEMPLATE270_ARTIFACT_KEYS,TEMPLATE270_WINDOW_KEYS} from './ordinary-unpublished-template-closure-policy.mjs';

const sameInode=(a,b)=>a.dev===b.dev&&a.ino===b.ino&&a.uid===b.uid&&a.mode===b.mode;
const canonicalFile=x=>Buffer.from(template270Canonical(x)+'\n');
const flags=fs.constants;
const syncDir=directory=>{const fd=fs.openSync(directory,flags.O_RDONLY|flags.O_DIRECTORY|flags.O_NOFOLLOW);try{fs.fsyncSync(fd);}finally{fs.closeSync(fd);}};

// Nonblocking, independently opened file description; only the acquired
// marker inode may be removed. This implementation operates in lab paths only.
function withTemplate270IsolatedLocks(root,work){
 const lock=root+'/locks/deploy.lock',operation=root+'/locks/operation.lock';
 const before=template270Path(lock),fd=fs.openSync(lock,flags.O_RDWR|flags.O_NOFOLLOW|flags.O_NONBLOCK);
 let ownMarker;
 try{
  needTemplate270(sameInode(before,fs.fstatSync(fd,{bigint:true})),'deploy_lock_changed');
  const found=spawnSync('/usr/bin/flock',['--nonblock','3'],{stdio:['ignore','pipe','pipe',fd],env:{PATH:'/usr/bin:/bin',LANG:'C',LC_ALL:'C'},timeout:3000});
  needTemplate270(found.status===0&&!found.signal&&!found.error,'deploy_lock_busy');
  try{fs.mkdirSync(operation,{mode:0o700});}catch(error){if(error.code==='EEXIST')needTemplate270(false,'operation_lock_busy');throw error;}
  ownMarker=template270Path(operation,{directory:true});
  const verify=()=>{
   needTemplate270(sameInode(before,template270Path(lock))&&sameInode(before,fs.fstatSync(fd,{bigint:true})),'deploy_lock_changed');
   needTemplate270(sameInode(ownMarker,template270Path(operation,{directory:true}))&&fs.readdirSync(operation).length===0,'operation_lock_changed');
  };
  verify();const result=work(verify);verify();return result;
 }finally{
  try{if(ownMarker){const now=template270Path(operation,{directory:true});
   needTemplate270(sameInode(ownMarker,now)&&fs.readdirSync(operation).length===0,'operation_lock_changed');fs.rmdirSync(operation);
  }}finally{fs.closeSync(fd);}
 }
}

// No-clobber installation in a private, prevalidated terminal directory. On
// any uncertain / partial state the preimage is retained and retry refuses.
function publishTemplate270IsolatedReceipt(dir,receipt,verify){
 const before=template270Path(dir,{directory:true});
 needTemplate270(fs.readdirSync(dir).length===0,'terminal_namespace_unclean');
 const temporary=dir+'/pending-'+randomUUID(),final=dir+'/receipt.json',bytes=canonicalFile(receipt);
 const fd=fs.openSync(temporary,flags.O_WRONLY|flags.O_CREAT|flags.O_EXCL|flags.O_NOFOLLOW,0o600);
 let captured;
 try{
  fs.writeFileSync(fd,bytes);fs.fsyncSync(fd);captured=fs.fstatSync(fd,{bigint:true});
 }finally{fs.closeSync(fd);}
 verify();needTemplate270(sameInode(before,template270Path(dir,{directory:true}))&&
  fs.readdirSync(dir).join(',')===temporary.slice(dir.length+1)&&
  same(template270FileIdentity(captured),template270FileIdentity(template270Path(temporary)))&&
  template270Read(temporary).equals(bytes),'terminal_staging_changed');
 fs.linkSync(temporary,final); // unlike rename, does not overwrite an existing final basename
 const link=fs.lstatSync(final,{bigint:true}),temp=fs.lstatSync(temporary,{bigint:true});
 needTemplate270(sameInode(link,captured)&&sameInode(temp,captured)&&link.nlink===2n&&temp.nlink===2n,'terminal_link_changed');
 // Persist the link before removing the staging name. A failure at this barrier
 // leaves two names, which the reader refuses instead of treating as a commit.
 syncDir(dir);fs.unlinkSync(temporary);syncDir(dir);
 needTemplate270(template270Read(final).equals(bytes)&&sameInode(before,template270Path(dir,{directory:true})),'terminal_readback_changed');
}

export function seedTemplate270IsolatedFixture(root){
 assertTemplate270IsolatedRoot(root);needTemplate270(fs.readdirSync(root).length===0,'isolated_root_not_empty');
 const write=(f,o)=>fs.writeFileSync(root+'/'+f,canonicalFile(o),{flag:'wx',mode:0o600});
 for(const d of ['artifacts','history','window','signals','terminal','locks'])fs.mkdirSync(root+'/'+d,{mode:0o700});
 const standalone=template270IsolatedBootstrapManifest(root);write('bootstrap.json',standalone);
 const candidatePort=3105; // fixture only, not a discovery of the real port.
 write('artifacts/state.json',{target:TEMPLATE270_TARGET,baseline:TEMPLATE270_BASELINE,lane:TEMPLATE270_LANE,status:'preparing',port:candidatePort});
 for(const k of TEMPLATE270_ARTIFACT_KEYS.filter(k=>k!=='state'))write('artifacts/'+k+'.json',{labOnly:true,component:k});
 for(const n of [1,2])write('history/history-'+n+'.json',{kind:'template270-isolated-history-fixture',n,terminal:false});
 write('window/current.json',{active:'a'.repeat(40),rollback:'b'.repeat(40),maintenanceEnded:true,referenceIndexVerified:true});
 for(const k of TEMPLATE270_WINDOW_KEYS)write('window/'+k+'.json',{labOnly:true,component:k});
 write('locks/deploy.lock',{labOnly:true});
 const o=readTemplate270IsolatedObservation(root);
 write('approval.json',{kind:TEMPLATE270_ISOLATED_KIND,toolRevision:standalone.toolRevision,bootstrapSha256:template270Hash(canonicalFile(standalone)),
  candidatePort,artifacts:o.artifacts,historicalReceipts:o.historicalReceipts});
 return Object.freeze({isolated:true,sourceBootstrapOnly:true,productionEligible:false});
}

export function executeTemplate270IsolatedClosure(root,{mode}={}){
 assertTemplate270IsolatedRoot(root);
 needTemplate270(mode==='dry-run'||mode==='close','invocation_invalid');
 return withTemplate270IsolatedLocks(root,verify=>{
  const approval=readTemplate270IsolatedApproval(root),directory=root+'/terminal';template270Path(directory,{directory:true});
  if(template270Exists(directory+'/receipt.json')){
   const original=readTemplate270IsolatedClosureReceipt(root);verify();
   return {isolated:true,status:'isolated-already-recorded',kind:original.kind,productionEligible:false};
  }
  needTemplate270(fs.readdirSync(directory).length===0,'terminal_namespace_unclean');
  const before=readTemplate270IsolatedObservation(root);assertTemplate270Observation(before,approval,{isolated:true});verify();
  const after=readTemplate270IsolatedObservation(root);
  const value=createTemplate270ClosureReceipt({before,after,approval,at:new Date().toISOString(),isolated:true});
  verify();
  const stillSame=()=>{verify();needTemplate270(same(after,readTemplate270IsolatedObservation(root))&&
   same(approval,readTemplate270IsolatedApproval(root)),'evidence_changed');verify();};
  stillSame();
  if(mode==='dry-run')return {isolated:true,status:'isolated-proofs-qualified',productionEligible:false};
  publishTemplate270IsolatedReceipt(directory,value,stillSame);stillSame();
  needTemplate270(same(readTemplate270IsolatedClosureReceipt(root),value),'terminal_readback_changed');
  return {isolated:true,status:'isolated-recorded',kind:value.kind,productionEligible:false};
 });
}

export function template270HistoricalClosureMain(argv=process.argv.slice(2)){
 needTemplate270(argv.length===1&&argv[0]==='inspect-only','invocation_invalid');
 // The standalone named path never delegates to prepare, deploy, PM2, or a
 // credentialed connection. No real closure invocation is bound in this tree.
 return inspectTemplate270StandaloneBootstrap();
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 try{template270HistoricalClosureMain();}
 catch(error){console.error(/^template270_closure_[a-z_]+(?![\s\S])/.test(error?.message??'')?error.message:'template270_closure_unconfirmed');process.exitCode=1;}
}
