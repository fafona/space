// Exact source-admission adapter only. README content grants no runtime authority.
// Keep the immutable worker policy and historical source identity unchanged.
import {isDeepStrictEqual} from 'node:util';
import {applicationReleaseHash} from './application-release-policy.mjs';

export const APPLICATION_README_FILE=Object.freeze({
 kind:'root-readme-documentation-only-v1',file:'README.md',role:'documentation',
});
const need=(value,reason)=>{if(!value)throw Error('application_readme_'+reason);};
const project=rows=>rows.filter(row=>row.file!==APPLICATION_README_FILE.file);
const projected=input=>({...input,baselineRows:project(input.baselineRows),targetRows:project(input.targetRows)});
function artifact(rows){
 need(Array.isArray(rows)&&rows.length>0,'inventory');
 const seen=new Set();let found;
 for(const row of rows){
  need(row&&typeof row.file==='string'&&!seen.has(row.file)&&/^[a-f0-9]{40}$/.test(row.oid)&&
   ['100644','100755'].includes(row.mode),'inventory');
  seen.add(row.file);if(row.file===APPLICATION_README_FILE.file)found=row;
 }
 return found;
}
function readmeChange(input){
 const a=artifact(input.baselineRows),b=artifact(input.targetRows);
 if(isDeepStrictEqual(a,b))return null;
 // Only content modification of this existing, non-executable regular file.
 need(a?.mode==='100644'&&b?.mode==='100644'&&a.oid!==b.oid,'source_shape');
 return{file:APPLICATION_README_FILE.file,role:APPLICATION_README_FILE.role,before:[a.mode,a.oid],after:[b.mode,b.oid]};
}
const changes=(base,change)=>[...base.changes,change].sort((a,b)=>a.file<b.file?-1:a.file>b.file?1:0);
function assertDescriptor(value){
 need(value?.schemaVersion===6&&[1,2,3,4,5].includes(value.readmeBaseSchemaVersion)&&
  isDeepStrictEqual(value.readmeFile,APPLICATION_README_FILE),'descriptor');
}
export function readmeSchemaManifest(value){
 if(value?.schemaVersion!==6&&value?.readmeFile===undefined&&value?.readmeBaseSchemaVersion===undefined)return value;
 assertDescriptor(value);need(Array.isArray(value.changes),'scope_changed');
 const plain={...value,schemaVersion:value.readmeBaseSchemaVersion,
  changes:value.changes.filter(row=>row.file!==APPLICATION_README_FILE.file)};
 delete plain.readmeBaseSchemaVersion;delete plain.readmeFile;return plain;
}

export function createReadmeApplicationManifest(input,createBase,assertBase){
 const change=readmeChange(input);
 if(!change)return createBase(input);
 const base=createBase(projected(input));
 const value={...base,schemaVersion:6,readmeBaseSchemaVersion:base.schemaVersion,
  readmeFile:{...APPLICATION_README_FILE},changes:changes(base,change)};
 assertReadmeApplicationManifest(value,input,createBase,assertBase);return value;
}
export function assertReadmeApplicationManifest(value,input,createBase,assertBase){
 if(value?.schemaVersion!==6&&value?.readmeFile===undefined&&value?.readmeBaseSchemaVersion===undefined)return assertBase(value,input);
 assertDescriptor(value);
 const change=readmeChange(input);need(change,'unchanged_source');
 const selected=projected(input);
 const base=createBase({...selected,purpose:value.purpose,focusedTests:value.focusedTests});
 need(value.readmeBaseSchemaVersion===base.schemaVersion&&isDeepStrictEqual(value.changes,changes(base,change)),'scope_changed');
 const proof=assertBase(readmeSchemaManifest(value),selected);
 return{...proof,manifestSha256:applicationReleaseHash(value),changedPaths:value.changes.length,readmeFileVerified:true};
}
