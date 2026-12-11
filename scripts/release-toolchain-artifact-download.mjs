// CI-only readback of one uploaded source artifact. Only explicit ZIP 404s
// are retried; neither upload, registration nor release authority is replayed.
import * as fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
import {readTemplate270OccupiedV2ArchiveEntry} from './release-toolchain-template270-occupied-v2-observation.mjs';

const REPO='fafona/space',WORKFLOW='.github/workflows/release-toolchain.yml';
const KINDS=Object.freeze({
 'template270-standalone-source':{artifact:'template270-standalone-source-v1',directory:'template270-source-'},
 'template270-occupied-v2-source':{artifact:'template270-occupied-v2-review-source',directory:'template270-occupied-v2-'},
});
const MAX_ARCHIVE=4*1024**2,MAX_BUNDLE=2*1024**2;
const errors=new WeakMap();
const fail=code=>{const error=Error('artifact_download_'+code);errors.set(error,{code:'artifact_download_'+code});throw error;};
const need=(ok,code)=>{if(!ok)fail(code);};
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const decimal=value=>typeof value==='string'&&/^[1-9][0-9]{0,15}(?![\s\S])/u.test(value)&&Number.isSafeInteger(Number(value));
const hex=(value,length)=>typeof value==='string'&&value.length===length&&!/[^a-f0-9]/u.test(value);
function identity(input){
 const {runId,attempt,artifactId,repositoryId,head,digest,token,kind}=input;
 need([runId,attempt,artifactId,repositoryId].every(decimal)&&hex(head,40)&&hex(digest,64)&&
  typeof token==='string'&&token.length>0&&token.length<=8192&&Object.hasOwn(KINDS,kind),'input');
 return {runId:Number(runId),attempt:Number(attempt),artifactId:Number(artifactId),repositoryId:Number(repositoryId),head,digest,
  name:`${KINDS[kind].artifact}-r${runId}-a${attempt}`};
}
function assertRun(run,pin){
 need(run?.id===pin.runId&&run.run_attempt===pin.attempt&&run.head_sha===pin.head&&run.path===WORKFLOW&&
  run.status==='in_progress'&&run.event==='push'&&run.head_branch==='main'&&
  [run.repository,run.head_repository].every(repo=>repo?.id===pin.repositoryId&&repo.full_name===REPO),'run_identity');
}
function artifactIdentity(a,pin){
 need(a?.id===pin.artifactId&&a.name===pin.name&&a.expired===false&&a.digest==='sha256:'+pin.digest&&
  Number.isSafeInteger(a.size_in_bytes)&&a.size_in_bytes>0&&a.size_in_bytes<=MAX_ARCHIVE&&
  a.workflow_run?.id===pin.runId&&a.workflow_run.repository_id===pin.repositoryId&&
  a.workflow_run.head_repository_id===pin.repositoryId&&a.workflow_run.head_sha===pin.head&&a.workflow_run.head_branch==='main','artifact_identity');
 return {...pin,archiveSize:a.size_in_bytes};
}
export function artifactBlobLocation(location){
 need(typeof location==='string'&&location.length>0&&location.length<=8192&&!/[\x00-\x20\x7f]/u.test(location),'redirect');
 let url;try{url=new URL(location);}catch{fail('redirect');}
 // GitHub's documented artifact storage domain; Azure account labels are
 // lower-case letters/digits, 3-24 characters. Never send the API token here.
 need(url.protocol==='https:'&&url.username===''&&url.password===''&&url.hash===''&&url.port===''&&
  /^[a-z0-9]{3,24}\.blob\.core\.windows\.net$/u.test(url.hostname),'redirect');
 return url.href;
}
export function artifactDownloadFailure(error){return errors.get(error)??{code:'artifact_download_unconfirmed'};}

export async function downloadExactSourceArtifact(input,{fetcher=fetch,sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms)),now=()=>performance.now()}={}){
 const transitions=[];let attempts=0;
 try{
  const pin=identity(input),provided=input.bundleBytes;
  need(Buffer.isBuffer(provided)&&provided.length>0&&provided.length<=MAX_BUNDLE&&!(provided.buffer instanceof SharedArrayBuffer),'bundle_input');
  const expected=Buffer.from(provided);
  const deadline=now()+90000,api='https://api.github.com/repos/'+REPO;
  const remaining=()=>{const left=Math.floor(deadline-now());need(left>0,'deadline');return left;};
  const request=async(url,authenticated)=>{
   const headers=authenticated?{Accept:'application/vnd.github+json',Authorization:'Bearer '+input.token,
    'X-GitHub-Api-Version':'2022-11-28','User-Agent':'Faolla-CI-Artifact-Download'}:{Accept:'application/octet-stream'};
   let response;
   try{response=await fetcher(url,{method:'GET',redirect:authenticated?'manual':'error',headers,
    signal:AbortSignal.timeout(Math.min(10000,remaining()))});}
   catch(error){if(errors.has(error))throw error;fail('network');}
   remaining();return response;
  };
  const close=async response=>{try{await response.body?.cancel();}catch{/* No response text or URL is diagnostic evidence. */}};
  const body=async(response,limit)=>{
   need(response.body&&typeof response.body.getReader==='function','body');
   const reader=response.body.getReader(),parts=[];let length=0;
   try{for(;;){remaining();let next;try{next=await reader.read();}catch{fail('network');}remaining();
    if(next.done)break;length+=next.value.byteLength;need(length<=limit,'body_size');parts.push(Buffer.from(next.value));}}
   finally{try{await reader.cancel();}catch{/* Retain the original refusal. */}}
   return Buffer.concat(parts);
  };
  const json=async suffix=>{
   const response=await request(api+suffix,true);if(response.status!==200){await close(response);fail('metadata_api');}
   const bytes=await body(response,1024*1024);try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{fail('metadata_json');}
  };
  const observe=async()=>{
   assertRun(await json(`/actions/runs/${pin.runId}`),pin);
   return artifactIdentity(await json(`/actions/artifacts/${pin.artifactId}`),pin);
  };
  let first;
  for(let poll=0;poll<30;poll++){
   remaining();attempts++;
   const current=await observe();if(first)need(isDeepStrictEqual(current,first),'metadata_changed');else first=current;
   const response=await request(`${api}/actions/artifacts/${pin.artifactId}/zip`,true);
   let stage='archive-api',download=response;
   if(response.status===302){
    const rawLocation=response.headers.get('location');await close(response);remaining();
    download=await request(artifactBlobLocation(rawLocation),false);stage='blob';
   }else if(response.status!==404){await close(response);fail('archive_api');}
   if(download.status===404){
    await close(download);transitions.push({attempt:attempts,stage,status:404});remaining();
    if(poll===29)fail('visibility_timeout');
    need(remaining()>2000,'visibility_timeout');await sleep(2000);remaining();continue;
   }
   if(download.status!==200){await close(download);fail('blob_status');}
   const archive=await body(download,Math.min(MAX_ARCHIVE,first.archiveSize));
   need(archive.length===first.archiveSize&&hash(archive)===pin.digest,'archive_integrity');
   let bundle;try{bundle=readTemplate270OccupiedV2ArchiveEntry(archive,'bundle.json');}catch{fail('archive_entry');}
   need(bundle.equals(expected),'bundle_changed');remaining();
   need(isDeepStrictEqual(await observe(),first),'metadata_changed');remaining();
   return {bundle,proof:{kind:'exact-ci-source-artifact-downloaded',repository:REPO,...first,attempts,transient404:transitions,
    originalArchiveVerified:true,innerBundleVerified:true,currentAttemptRechecked:true,publicationAuthority:false}};
  }
  fail('visibility_timeout');
 }catch(error){
  const failure=errors.has(error)?error:Error('artifact_download_unconfirmed');
  errors.set(failure,{...artifactDownloadFailure(error),attempts,transient404:transitions});throw failure;
 }
}

const stable=s=>['dev','ino','uid','mode','nlink','size','mtimeNs','ctimeNs'].map(k=>String(s[k])).join(':');
const sameDirectory=(a,b)=>['dev','ino','uid','mode'].every(key=>a[key]===b[key]);
function owned(file,directory=false){
 const s=fs.lstatSync(file,{bigint:true});need(!s.isSymbolicLink()&&fs.realpathSync(file)===file&&s.uid===BigInt(process.getuid())&&
  (s.mode&0o022n)===0n&&(directory?s.isDirectory():s.isFile()&&s.nlink===1n),'local_path');return s;
}
function readOwned(file){
 const before=owned(file);need(before.size>0n&&before.size<=BigInt(MAX_BUNDLE),'local_size');
 const fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
 try{need(stable(fs.fstatSync(fd,{bigint:true}))===stable(before),'local_changed');
  const bytes=Buffer.alloc(Number(before.size));let offset=0;
  while(offset<bytes.length){const got=fs.readSync(fd,bytes,offset,bytes.length-offset,null);need(got>0,'local_changed');offset+=got;}
  need(stable(fs.fstatSync(fd,{bigint:true}))===stable(before)&&stable(owned(file))===stable(before),'local_changed');
  return {bytes,identity:stable(before)};
 }finally{fs.closeSync(fd);}
}
function syncDirectory(directory){const fd=fs.openSync(directory,fs.constants.O_RDONLY|fs.constants.O_DIRECTORY|fs.constants.O_NOFOLLOW);
 try{fs.fsyncSync(fd);}finally{fs.closeSync(fd);}}
export function captureArtifactReadbackFiles(input){
 const pin=identity(input),{sourcePath,downloadDirectory,temporaryRoot,kind}=input;
 need(process.platform==='linux'&&typeof temporaryRoot==='string'&&path.resolve(temporaryRoot)===temporaryRoot&&
  typeof sourcePath==='string'&&path.resolve(sourcePath)===sourcePath&&typeof downloadDirectory==='string','local_path');
 owned(temporaryRoot,true);const directory=path.dirname(sourcePath),prefix=KINDS[kind].directory;
 need(path.dirname(directory)===temporaryRoot&&new RegExp('^'+prefix+'[A-Za-z0-9]{6}$','u').test(path.basename(directory))&&
  sourcePath===directory+'/bundle.json'&&downloadDirectory===directory+'/downloaded','local_path');
 const before=owned(directory,true);need((before.mode&0o777n)===0o700n&&isDeepStrictEqual(fs.readdirSync(directory).sort(),['bundle.json','plan.json']),'local_inventory');
 const source=readOwned(sourcePath),plan=readOwned(directory+'/plan.json');
 let record;try{record=JSON.parse(plan.bytes);}catch{fail('plan');}
 need(isDeepStrictEqual(Object.keys(record).sort(),['bundleSha256','commit','repositoryId','runAttempt','runId','tree'])&&
  record.commit===pin.head&&hex(record.tree,40)&&record.tree!==record.commit&&record.repositoryId===pin.repositoryId&&
  record.runId===pin.runId&&record.runAttempt===pin.attempt&&record.bundleSha256===hash(source.bytes),'plan');
 const checkFiles=()=>{
  for(const [file,snapshot]of [[sourcePath,source],[directory+'/plan.json',plan]]){const current=readOwned(file);
   need(current.identity===snapshot.identity&&current.bytes.equals(snapshot.bytes),'local_changed');}
 };
 const check=()=>{
  need(stable(owned(directory,true))===stable(before)&&isDeepStrictEqual(fs.readdirSync(directory).sort(),['bundle.json','plan.json']),'local_changed');checkFiles();
 };
 return {bytes:Buffer.from(source.bytes),publish(bundle){
  need(Buffer.isBuffer(bundle)&&bundle.equals(source.bytes),'bundle_changed');check();
  // No fallback over an existing directory, no overwrite and no cleanup of a
  // partial result. Registration remains a later independent Git comparison.
  fs.mkdirSync(downloadDirectory,{mode:0o700});syncDirectory(directory);
  need(sameDirectory(before,owned(directory,true)),'local_changed');const download=owned(downloadDirectory,true);
  const destination=downloadDirectory+'/bundle.json',fd=fs.openSync(destination,fs.constants.O_WRONLY|fs.constants.O_CREAT|fs.constants.O_EXCL|fs.constants.O_NOFOLLOW,0o600);
  try{fs.writeFileSync(fd,bundle);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
  syncDirectory(downloadDirectory);syncDirectory(directory);
  need(readOwned(destination).bytes.equals(bundle)&&sameDirectory(download,owned(downloadDirectory,true))&&
   sameDirectory(before,owned(directory,true))&&isDeepStrictEqual(fs.readdirSync(downloadDirectory),['bundle.json'])&&
   isDeepStrictEqual(fs.readdirSync(directory).sort(),['bundle.json','downloaded','plan.json']),'output_changed');
  checkFiles();
 }};
}
function context(env){
 need(process.platform==='linux'&&process.argv.length===2&&env.GITHUB_ACTIONS==='true'&&env.RUNNER_ENVIRONMENT==='github-hosted'&&
  env.RUNNER_OS==='Linux'&&env.GITHUB_SERVER_URL==='https://github.com'&&env.GITHUB_API_URL==='https://api.github.com'&&
  env.GITHUB_REPOSITORY===REPO&&env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_REF==='refs/heads/main'&&
  env.GITHUB_REF_PROTECTED==='true'&&env.GITHUB_JOB==='toolchain'&&env.GITHUB_WORKFLOW_REF===REPO+'/'+WORKFLOW+'@refs/heads/main'&&
  env.GITHUB_WORKFLOW_SHA===env.GITHUB_SHA&&env.ARTIFACT_HEAD_SHA===env.GITHUB_SHA,'context');
 return {runId:env.GITHUB_RUN_ID,attempt:env.GITHUB_RUN_ATTEMPT,artifactId:env.SAVED_ARTIFACT_ID,digest:env.SAVED_ARTIFACT_DIGEST,
  repositoryId:env.GITHUB_REPOSITORY_ID,head:env.ARTIFACT_HEAD_SHA,token:env.GITHUB_TOKEN,kind:env.ARTIFACT_KIND,
  sourcePath:env.ARTIFACT_SOURCE_PATH,downloadDirectory:env.ARTIFACT_DOWNLOAD_DIRECTORY,temporaryRoot:env.RUNNER_TEMP};
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
 try{const input=context(process.env),files=captureArtifactReadbackFiles(input);
  const result=await downloadExactSourceArtifact({...input,bundleBytes:files.bytes});files.publish(result.bundle);
  console.log(JSON.stringify({...result.proof,exclusiveReadbackWritten:true}));
 }catch(error){console.error(JSON.stringify({kind:'exact-ci-artifact-download-refused',...artifactDownloadFailure(error),publicationAuthority:false}));process.exitCode=1;}
}
