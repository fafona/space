// V2 source provenance, local review only. The package is a component
// inventory, NOT a standalone executable, issuer, or production trust root.
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {isDeepStrictEqual as same} from 'node:util';
import {RELEASE_REPOSITORY,parseSourceTree} from './release-toolchain-source.mjs';
import {TEMPLATE270_TARGET,template270Canonical,template270Hash} from './ordinary-unpublished-template-closure-policy.mjs';

export const TEMPLATE270_V2_REVIEW_FILES=Object.freeze([
 'scripts/ordinary-unpublished-template-closure-fs.mjs',
 'scripts/ordinary-unpublished-template-closure-policy.mjs',
 'scripts/ordinary-unpublished-template-dual-nginx-anchor.mjs',
 'scripts/ordinary-unpublished-template-occupied-closure-review.mjs',
 'scripts/ordinary-unpublished-template-occupied-closure-store.mjs',
 'scripts/ordinary-unpublished-template-occupied-source-admission.mjs',
]);
const REVIEW='template270-occupied-v2-local-source-review';
const BUNDLE='template270-occupied-v2-component-bytes-review-only';
const APPROVAL='template270-occupied-v2-isolated-source-approval';
const PRODUCTION_PIN=null; // No caller, file or environment setting can fill this.
const MAX_FILE=128*1024,MAX_BUNDLE=2*1024*1024,MAX_APPROVAL=16*1024,MAX_RUNTIME=128*1024*1024,MAX_TTL=10*60*1000;
const need=(ok,code)=>{if(!ok)throw Error('template270_v2_source_'+code);};
const obj=x=>x!==null&&typeof x==='object'&&Object.getPrototypeOf(x)===Object.prototype;
const keys=(x,expected)=>obj(x)&&Object.keys(x).length===expected.length&&expected.every(k=>Object.hasOwn(x,k));
const hex=(s,n)=>typeof s==='string'&&s.length===n&&!/[^a-f0-9]/u.test(s);
const within=(b,max)=>Buffer.isBuffer(b)&&b.length>0&&b.length<=max;
const canonical=x=>Buffer.from(template270Canonical(x)+'\n');
const gitOid=(type,bytes)=>createHash('sha1').update(type+' '+bytes.length+'\0').update(bytes).digest('hex');
function parse(bytes,max){
 need(within(bytes,max),'bytes_invalid');
 let value;
 try{value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}
 catch{need(false,'encoding_invalid');}
 // This parser only consumes small envelopes of canonical JSON; check depth
 // before recursing so an untrusted source cannot exhaust the verifier stack.
 let budget=256;
 function limit(x,depth){
  need(--budget>=0&&depth<=8,'encoding_invalid');
  if(x===null||typeof x==='string'||typeof x==='boolean'||Number.isSafeInteger(x))return;
  if(Array.isArray(x)){for(const v of x)limit(v,depth+1);return;}
  need(obj(x),'encoding_invalid');for(const v of Object.values(x))limit(v,depth+1);
 }
 limit(value,0);
 need(obj(value)&&canonical(value).equals(bytes),'encoding_invalid');
 return value;
}

function localSourceGit(directory,args){
 const disabled=process.platform==='win32'?'NUL':'/dev/null';
 const env={Path:process.env.Path,SystemRoot:process.env.SystemRoot,LANG:'C',LC_ALL:'C',
  GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:disabled,GIT_NO_REPLACE_OBJECTS:'1',
  GIT_NO_LAZY_FETCH:'1',GIT_ALLOW_PROTOCOL:'',GIT_OPTIONAL_LOCKS:'0',GIT_TERMINAL_PROMPT:'0'};
 const p=spawnSync('git',['--no-replace-objects','-c','core.hooksPath='+disabled,
  '-c','core.fsmonitor=false',...args],{cwd:directory,env,stdio:['ignore','pipe','pipe'],
  timeout:10000,maxBuffer:MAX_BUNDLE,windowsHide:true});
 need(p.status===0&&!p.error&&!p.signal,'git_unconfirmed');
 return p.stdout;
}

export function makeTemplate270V2LocalSourceBundle(directory,revision){
 need(typeof directory==='string'&&directory.length>0&&hex(revision,40)&&revision!==TEMPLATE270_TARGET,'revision_invalid');
 const git=(...args)=>localSourceGit(directory,args);
 need(git('cat-file','-t',revision).toString('ascii')==='commit\n','revision_invalid');
 const commit=git('cat-file','commit',revision);
 const tree=/^tree ([a-f0-9]{40})\n/u.exec(commit.subarray(0,46).toString('ascii'))?.[1];
 need(gitOid('commit',commit)===revision&&hex(tree,40)&&tree!==revision&&
  gitOid('tree',git('cat-file','tree',tree))===tree,'tree_invalid');
 const rows=parseSourceTree(git('ls-tree','-r','-z','--full-tree',tree,'--',...TEMPLATE270_V2_REVIEW_FILES));
 need(rows.length===TEMPLATE270_V2_REVIEW_FILES.length,'inventory_invalid');
 const files=TEMPLATE270_V2_REVIEW_FILES.map(path=>{
  const row=rows.find(e=>e.file===path);
  need(row?.mode==='100644'&&hex(row.oid,40),'inventory_invalid');
  const bytes=git('cat-file','blob',row.oid);
  need(within(bytes,MAX_FILE)&&gitOid('blob',bytes)===row.oid,'file_digest');
  return {path,mode:row.mode,gitBlob:row.oid,sha256:template270Hash(bytes),base64:bytes.toString('base64')};
 });
 return canonical({kind:BUNDLE,schemaVersion:2,scope:REVIEW,repository:RELEASE_REPOSITORY,
  target:TEMPLATE270_TARGET,sourceCommit:revision,sourceTree:tree,sourceOnly:true,files});
}

const inventory=file=>({path:file.path,mode:file.mode,gitBlob:file.gitBlob,sha256:file.sha256});
export function verifyTemplate270V2LocalSourceOnly({bundleBytes,approvalBytes,runtimeBytes,expectedApprovalSha256,nowMs=Date.now()}){
 // This expected digest can come only from the caller's independent offline
 // review in the lab. It never grants production admission.
 need(hex(expectedApprovalSha256,64)&&within(approvalBytes,MAX_APPROVAL)&&
  template270Hash(approvalBytes)===expectedApprovalSha256,'independent_review_required');
 const a=parse(approvalBytes,MAX_APPROVAL);
 need(keys(a,['kind','schemaVersion','scope','repository','target','sourceCommit','sourceTree','bundleSha256',
  'node','notBeforeMs','expiresMs','files'])&&a.kind===APPROVAL&&a.schemaVersion===2&&a.scope===REVIEW&&
  a.repository===RELEASE_REPOSITORY&&a.target===TEMPLATE270_TARGET&&hex(a.sourceCommit,40)&&a.sourceCommit!==a.target&&
  hex(a.sourceTree,40)&&a.sourceTree!==a.sourceCommit&&hex(a.bundleSha256,64),'approval_scope');
 need([a.notBeforeMs,a.expiresMs,nowMs].every(x=>Number.isSafeInteger(x)&&x>0)&&
  a.notBeforeMs<=nowMs&&nowMs<a.expiresMs&&a.expiresMs-a.notBeforeMs<=MAX_TTL,'approval_expired_or_future');
 need(keys(a.node,['platform','architecture','version','sha256'])&&a.node.platform==='linux'&&
  a.node.architecture==='x64'&&a.node.version==='v20.20.1'&&hex(a.node.sha256,64)&&
  within(runtimeBytes,MAX_RUNTIME)&&runtimeBytes.length>=20&&runtimeBytes.subarray(0,4).equals(Buffer.from([0x7f,0x45,0x4c,0x46]))&&
  runtimeBytes[4]===2&&runtimeBytes[5]===1&&runtimeBytes.readUInt16LE(18)===62&&
  template270Hash(runtimeBytes)===a.node.sha256,'runtime_changed');
 need(within(bundleBytes,MAX_BUNDLE)&&template270Hash(bundleBytes)===a.bundleSha256,'bundle_changed');
 const b=parse(bundleBytes,MAX_BUNDLE);
 need(keys(b,['kind','schemaVersion','scope','repository','target','sourceCommit','sourceTree','sourceOnly','files'])&&
  b.kind===BUNDLE&&b.schemaVersion===2&&b.sourceOnly===true&&
  ['scope','repository','target','sourceCommit','sourceTree'].every(k=>b[k]===a[k]),'bundle_identity');
 need(Array.isArray(a.files)&&Array.isArray(b.files)&&a.files.length===TEMPLATE270_V2_REVIEW_FILES.length&&
  b.files.length===a.files.length,'inventory_invalid');
 for(const [i,f] of b.files.entries()){
  need(keys(f,['path','mode','gitBlob','sha256','base64'])&&f.path===TEMPLATE270_V2_REVIEW_FILES[i]&&f.mode==='100644'&&
   hex(f.gitBlob,40)&&hex(f.sha256,64)&&typeof f.base64==='string'&&f.base64.length<=Math.ceil(MAX_FILE/3)*4&&
   same(a.files[i],inventory(f)),'inventory_invalid');
  const bytes=Buffer.from(f.base64,'base64');
  need(within(bytes,MAX_FILE)&&bytes.toString('base64')===f.base64&&gitOid('blob',bytes)===f.gitBlob&&
   template270Hash(bytes)===f.sha256,'file_digest');
 }
 return Object.freeze({status:'isolated-source-bytes-verified',scope:REVIEW,sourceCommit:b.sourceCommit,
  sourceTree:b.sourceTree,bundleSha256:a.bundleSha256,files:b.files.length,nodeSha256:a.node.sha256,
  officialArtifact:false,productionEligible:false,executed:false,closureAuthorized:false});
}

export function inspectTemplate270V2ProductionSource(){
 // No side effects, loading or argument inspection before independent trust.
 need(PRODUCTION_PIN!==null,'production_binding_missing');
 need(false,'production_source_not_wired');
}
