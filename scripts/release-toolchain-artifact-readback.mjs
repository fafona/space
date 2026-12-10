// Read-only bounded visibility check for a just-uploaded CI artifact. Never
// substitutes another artifact or turns a missing readback into success.
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const need=(ok,code)=>{if(!ok)throw Error('artifact_readback_'+code);};
const integer=v=>typeof v==='string'&&/^[1-9][0-9]{0,15}$/.test(v)&&Number.isSafeInteger(Number(v));
export async function awaitExactArtifact({runId,attempt,artifactId,digest,head,token,kind='synthetic-rehearsal'},
 {fetcher=fetch,sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms)),now=Date.now}={}){
 need(integer(runId)&&integer(attempt)&&integer(artifactId)&&/^[a-f0-9]{64}$/.test(digest??'')&&
  /^[a-f0-9]{40}$/.test(head??'')&&typeof token==='string'&&token.length>0,'input');
 const kinds={'template270-standalone-source':'template270-standalone-source-v1','template270-occupied-v2-source':'template270-occupied-v2-review-source'};
 need(kind==='synthetic-rehearsal'||Object.hasOwn(kinds,kind),'kind');
 const name=kind==='synthetic-rehearsal'?(attempt==='1'?'release-toolchain-ingress-evidence':`release-toolchain-ingress-evidence-r${runId}-a${attempt}`):`${kinds[kind]}-r${runId}-a${attempt}`;
 const deadline=now()+90000;
 for(let poll=0;poll<30&&now()<deadline;poll++){
  const response=await fetcher(`https://api.github.com/repos/fafona/space/actions/runs/${runId}/artifacts?per_page=100`,{
   redirect:'error',headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+token,
    'X-GitHub-Api-Version':'2022-11-28','User-Agent':'Faolla-CI-Artifact-Readback'},signal:AbortSignal.timeout(10000)});
  need(response.status===200,'api');
  const text=await response.text();need(Buffer.byteLength(text)<=1024*1024,'response_size');
  const listing=JSON.parse(text);
  need(Array.isArray(listing.artifacts)&&listing.total_count===listing.artifacts.length,'listing');
  const matches=listing.artifacts.filter(a=>a.id===Number(artifactId));
  need(matches.length<=1,'duplicate');
  if(matches.length){
   const a=matches[0];
   need(a.name===name&&a.expired===false&&a.digest==='sha256:'+digest&&
    a.workflow_run?.id===Number(runId)&&a.workflow_run.head_sha===head&&
    Number.isSafeInteger(a.size_in_bytes)&&a.size_in_bytes>0&&a.size_in_bytes<=4*1024*1024,'identity');
   return {kind:'exact-ci-artifact-visible',runId:Number(runId),attempt:Number(attempt),artifactId:a.id,archiveSha256:digest};
  }
  if(poll<29&&now()+2000<deadline)await sleep(2000);
 }
 throw Error('artifact_readback_visibility_timeout');
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
 const env=process.env;
 try{
  const kind=env.ARTIFACT_KIND??'synthetic-rehearsal';
  need(process.argv.length===2&&env.GITHUB_ACTIONS==='true'&&env.GITHUB_REPOSITORY==='fafona/space'&&env.RUNNER_ENVIRONMENT==='github-hosted'&&
   (kind==='synthetic-rehearsal'?env.GITHUB_EVENT_NAME==='pull_request':
    env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_REF==='refs/heads/main'&&env.GITHUB_REF_PROTECTED==='true'&&
    env.GITHUB_JOB==='toolchain'&&env.ARTIFACT_HEAD_SHA===env.GITHUB_SHA),'context');
  console.log(JSON.stringify(await awaitExactArtifact({runId:env.GITHUB_RUN_ID,attempt:env.GITHUB_RUN_ATTEMPT,
   artifactId:env.SAVED_ARTIFACT_ID,digest:env.SAVED_ARTIFACT_DIGEST,head:env.ARTIFACT_HEAD_SHA,token:env.GITHUB_TOKEN,kind})));
 }catch(error){
  console.error(/^artifact_readback_[a-z_]+$/.test(error?.message??'')?error.message:'artifact_readback_unconfirmed');
  process.exitCode=1;
 }
}
