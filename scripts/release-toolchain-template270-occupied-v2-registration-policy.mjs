// Pure registration contract shared by the CI producer and offline reviewer.
import {isDeepStrictEqual as same} from 'node:util';
import {TEMPLATE270_TARGET,template270Canonical} from './ordinary-unpublished-template-closure-policy.mjs';

export const TEMPLATE270_V2_REGISTRATION_CONTEXT=Object.freeze({
 repository:'fafona/space',ref:'refs/heads/main',workflow:'.github/workflows/release-toolchain.yml',
 job:'toolchain',jobName:'Packaged Tools And Real Ingress Boundary',
});
const {repository,ref,workflow,job}=TEMPLATE270_V2_REGISTRATION_CONTEXT;
const SOURCE='template270-occupied-v2-review-source', REGISTRATION='template270-occupied-v2-review-registration';
const SCOPE='template270-occupied-v2-isolated-ci-source-review';
const need=(ok,code)=>{if(!ok)throw Error('template270_v2_source_ci_'+code);};
const hex=(s,n)=>typeof s==='string'&&s.length===n&&!/[^a-f0-9]/u.test(s);
const positive=n=>Number.isSafeInteger(n)&&n>0;
const keys=(value,expected)=>!!value&&Object.getPrototypeOf(value)===Object.prototype&&same(Object.keys(value).sort(),[...expected].sort());

export function template270OccupiedV2ArtifactNames(runId,runAttempt){
 need(arguments.length===2&&positive(runId)&&positive(runAttempt),'run_invalid');
 const suffix=`-r${runId}-a${runAttempt}`;
 return Object.freeze({artifactName:SOURCE+suffix,registrationName:REGISTRATION+suffix});
}

const planKeys=['commit','tree','repositoryId','runId','runAttempt','bundleSha256'];
const immutableClaims=Object.freeze({sourceOnly:true,isolatedOnly:true,productionEligible:false,closureAuthorized:false});
export function buildTemplate270OccupiedV2Registration(input){
 need(arguments.length===1&&keys(input,[...planKeys,'artifactId','archiveSha256']),'registration_shape');
 const {commit,tree,repositoryId,runId,runAttempt,bundleSha256,artifactId,archiveSha256}=input;
 need(hex(commit,40)&&commit!==TEMPLATE270_TARGET&&hex(tree,40)&&tree!==commit&&positive(repositoryId)&&positive(artifactId)&&
  hex(bundleSha256,64)&&hex(archiveSha256,64)&&bundleSha256!==archiveSha256,'registration_identity');
 return Object.freeze({kind:REGISTRATION,schemaVersion:2,scope:SCOPE,historicalTarget:TEMPLATE270_TARGET,repository,
  repositoryId,event:'push',ref,protectedRef:true,workflowPath:workflow,job,commit,tree,runId,runAttempt,bundleSha256,
  artifactId,archiveSha256,...template270OccupiedV2ArtifactNames(runId,runAttempt),
  archiveDigestSource:'actions/upload-artifact',archiveBytesVerified:false,innerBundleReadBack:true,...immutableClaims});
}

export function assertTemplate270OccupiedV2Registration(bytes,expected){
 need(arguments.length===2&&Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=16384,'registration_bytes');
 const wanted=buildTemplate270OccupiedV2Registration(expected);
 need(Buffer.from(template270Canonical(wanted)+'\n').equals(bytes),'registration_unbound');
 return wanted;
}
