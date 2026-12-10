// Export an existing synthetic rehearsal ZIP *before* a GitHub Actions rerun.
// Review-only: does not rerun workflows, create an artifact or authorize a release.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual} from 'node:util';

const repo='fafona/space';
const stem='release-toolchain-ingress-evidence';
const maxBytes=128*1024**2;
const allowed={
 '.github/workflows/release-toolchain.yml':{job:'Packaged Tools And Real Ingress Boundary',step:'Preserve Synthetic Reports'},
 '.github/workflows/release-evidence-rerun-isolated.yml':{job:'Synthetic Artifact Preservation',step:'Upload the synthetic artifact with the real release naming rule'},
};
const integer=value=>Number.isSafeInteger(value)&&value>0;
const sha=value=>typeof value==='string'&&value.length===40&&!/[^a-f0-9]/u.test(value);
const need=(ok,code)=>{if(!ok)throw Error('rehearsal_evidence_export_'+code);};
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');

function fromGitHub({runId,attempt,revision},get){
 const prefix=`repos/${repo}/actions/runs/${runId}`;
 const run=get(prefix);
 const policy=Object.hasOwn(allowed,run?.path)?allowed[run.path]:null;
 need(policy&&run.id===runId&&run.run_attempt===attempt&&run.head_sha===revision&&run.status==='completed'&&
  run.repository?.full_name===repo&&run.head_repository?.full_name===repo&&['success','failure','cancelled'].includes(run.conclusion)&&
  (run.event==='pull_request'||(run.path==='.github/workflows/release-toolchain.yml'&&run.event==='push'&&run.head_branch==='main')),'run');

 const jobs=get(`${prefix}/attempts/${attempt}/jobs?per_page=100`);
 need(Array.isArray(jobs?.jobs)&&jobs.total_count===jobs.jobs.length&&jobs.jobs.length===1,'jobs');
 const job=jobs.jobs[0];
 // The exact-attempt endpoint binds the attempt even when the job omits that field.
 need(integer(job?.id)&&job.name===policy.job&&job.run_id===runId&&
  (job.run_attempt===undefined||job.run_attempt===attempt)&&
  (job.head_sha===undefined||job.head_sha===revision)&&job.status==='completed','job');
 const steps=Array.isArray(job.steps)?job.steps.filter(step=>step?.name===policy.step):[];
 need(steps.length===1&&steps[0].status==='completed'&&steps[0].conclusion==='success','upload');
 const start=Date.parse(steps[0].started_at),end=Date.parse(steps[0].completed_at);
 need(Number.isFinite(start)&&Number.isFinite(end)&&start<=end,'upload_time');

 const listing=get(`${prefix}/artifacts?per_page=100`);
 need(Array.isArray(listing?.artifacts)&&listing.total_count===listing.artifacts.length,'listing');
 const name=attempt===1?stem:`${stem}-r${runId}-a${attempt}`;
 const matched=listing.artifacts.filter(item=>item?.name===name);
 need(matched.length===1,'artifact');
 const artifact=matched[0],created=Date.parse(artifact.created_at);
 need(integer(artifact.id)&&artifact.expired===false&&integer(artifact.size_in_bytes)&&artifact.size_in_bytes<=maxBytes&&
  artifact.workflow_run?.id===runId&&artifact.workflow_run.head_sha===revision&&Number.isFinite(created)&&created>=start&&created<=end&&
  typeof artifact.digest==='string'&&/^sha256:[a-f0-9]{64}(?![\s\S])/u.test(artifact.digest),'artifact_identity');

 return {runId,attempt,revision,workflow:run.path,runConclusion:run.conclusion,jobId:job.id,
  uploadedAt:artifact.created_at,uploadStartedAt:steps[0].started_at,uploadCompletedAt:steps[0].completed_at,
  artifactId:artifact.id,artifactName:name,archiveSha256:artifact.digest.slice(7),archiveSize:artifact.size_in_bytes};
}

function writeNewFile(file,bytes){
 const fd=fs.openSync(file,'wx',0o600);
 try{fs.writeFileSync(fd,bytes);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
 need(fs.readFileSync(file).equals(bytes),'readback');
}

function syncDirectory(directory){
 let fd;
 try{
  fd=fs.openSync(directory,fs.constants.O_RDONLY|fs.constants.O_DIRECTORY|fs.constants.O_NOFOLLOW);
  need(fs.fstatSync(fd).isDirectory(),'directory_type');
  fs.fsyncSync(fd);
 }catch{need(false,'directory_sync');}
 finally{if(fd!==undefined)fs.closeSync(fd);}
}

export function exportRehearsalEvidence({runId,attempt,revision,root},{get,getZip}){
 need(integer(runId)&&integer(attempt)&&sha(revision)&&typeof root==='string'&&path.isAbsolute(root),'input');
 // The operator chooses an existing local directory, never a link or a UNC share.
 need(!/^\\\\/.test(root)&&fs.lstatSync(root).isDirectory(),'destination');
 const destination=fs.realpathSync(root);
 need(!/^\\\\/.test(destination),'destination');
 // File fsync alone does not preserve a newly created directory entry after
 // a crash. Refuse an unsupported filesystem before fetching or writing data.
 syncDirectory(destination);
 syncDirectory(path.dirname(destination));
 const first=fromGitHub({runId,attempt,revision},get);
 const directory=path.join(destination,`faolla-release-r${runId}-a${attempt}-artifact-${first.artifactId}`);
 need(!fs.existsSync(directory),'target_exists');
 const bytes=getZip(`repos/${repo}/actions/artifacts/${first.artifactId}/zip`);
 need(Buffer.isBuffer(bytes)&&bytes.length===first.archiveSize&&bytes.subarray(0,4).equals(Buffer.from([0x50,0x4b,3,4]))&&
  hash(bytes)===first.archiveSha256,'archive_integrity');
 need(isDeepStrictEqual(first,fromGitHub({runId,attempt,revision},get)),'source_changed');

 // Only publish the local completion marker after the original ZIP is on disk
 // and its exact bytes read back. A partial directory is retained on failure.
 fs.mkdirSync(directory,{mode:0o700});
 syncDirectory(destination);
 const zip=path.join(directory,'original.zip'),marker=path.join(directory,'verified.json');
 writeNewFile(zip,bytes);
 syncDirectory(directory);
 need(isDeepStrictEqual(first,fromGitHub({runId,attempt,revision},get)),'source_changed');
 const report={kind:'faolla-synthetic-rehearsal-evidence-export-v1',repository:repo,...first,
  currentAttemptVerifiedAfterArchiveReadback:true,originalArchiveVerified:true,innerArchiveContentsVerified:false,
  productionEligibilityVerified:false,publicationAuthority:false};
 const staging=path.join(directory,'verified.pending');
 writeNewFile(staging,Buffer.from(JSON.stringify(report,null,2)+'\n'));
 syncDirectory(directory);
 // Publish only the already durable marker, atomically and without replacing a path.
 fs.linkSync(staging,marker);
 syncDirectory(directory);
 fs.unlinkSync(staging);
 syncDirectory(directory);
 return Object.freeze({...report,directory});
}

if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
 const [run,attempt,revision,root,...extra]=process.argv.slice(2);
 const gh=(request,size)=>{
  try{return execFileSync('gh',['api','--hostname','github.com',request],{encoding:null,timeout:60000,maxBuffer:size,windowsHide:true,stdio:['ignore','pipe','pipe']});}
  catch{need(false,'github_read');}
 };
 try{
  need(extra.length===0&&/^[1-9][0-9]*$/.test(run??'')&&/^[1-9][0-9]*$/.test(attempt??''),'input');
  console.log(JSON.stringify(exportRehearsalEvidence({runId:Number(run),attempt:Number(attempt),revision,root},{
   get:request=>JSON.parse(gh(request,4*1024**2)),getZip:request=>gh(request,maxBytes),
  })));
 }catch(error){
  console.error(/^rehearsal_evidence_export_[a-z_]{1,60}(?![\s\S])/u.test(error?.message??'')?error.message:'rehearsal_evidence_export_refused');
  process.exitCode=1;
 }
}
