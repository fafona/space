// Fixed read-only evidence. The authenticated installed-generation resolver
// must bind receipt SHA and issuer; this reader alone is never authorization.
import * as fs from 'node:fs';
import path from 'node:path';
import {isDeepStrictEqual} from 'node:util';
import {inspectPinnedExecutionSource} from './release-toolchain-source.mjs';
import {STORAGE_RECONCILIATION as P,storageReconciliationNeed as need,storageReconciliationDigest as digest,
 assertStorageReconciliationPlan,assertStorageReconciliationRecord} from './release-toolchain-storage-reconciliation-policy.mjs';

const ROOT='/var/lib/faolla-storage-lifecycle',EVENT=ROOT+'/events/'+P.eventKey;
const receiptWitnesses=new WeakMap();
const identity=st=>['dev','ino','mode','uid','nlink','size','mtimeNs','ctimeNs'].map(key=>String(st[key])).join(':');
const nodeIdentity=st=>['dev','ino','mode','uid','nlink'].map(key=>String(st[key])).join(':');
const same=(a,b,code)=>need(isDeepStrictEqual(a,b),code);

// These helpers are also exercised on owned temporary Linux trees. They only
// return filesystem facts. Formal entrypoints below fix anchor '/', uid 0,
// original pins and paths; they accept no injected observations or I/O ports.
export function storageReconciliationAncestors(directory,{anchor='/',owner=0}={}){
 need(process.platform==='linux'&&path.posix.isAbsolute(directory)&&path.posix.normalize(directory)===directory&&
  path.posix.isAbsolute(anchor)&&path.posix.normalize(anchor)===anchor&&(directory===anchor||directory.startsWith(anchor==='/'?'/':anchor+'/')),'path');
 const names=[];for(let p=directory;;p=path.posix.dirname(p)){names.push(p);if(p===anchor)break;need(p!=='/','path');}
 return names.reverse().map(file=>{
  const st=fs.lstatSync(file,{bigint:true});need(st.isDirectory()&&!st.isSymbolicLink()&&st.uid===BigInt(owner)&&(st.mode&0o022n)===0n&&fs.realpathSync(file)===file,'ancestor');
  return {path:file,identity:nodeIdentity(st)};
 });
}
export function observeStorageAbsentLeaf(file,options={}){
 // Only the exact leaf may be missing. ENOENT from ANY ancestor propagates.
 const before=storageReconciliationAncestors(path.posix.dirname(file),options);
 const absent=()=>{try{fs.lstatSync(file);}catch(error){if(error.code==='ENOENT')return;throw error;}need(false,'cache_present');};
 absent();const after=storageReconciliationAncestors(path.posix.dirname(file),options);same(after,before,'ancestor_changed');absent();
 return {path:file,absent:true,ancestors:before};
}
export function readStorageReconciliationFile(file,{anchor='/',owner=0,maxBytes=131072,expected,privateMode=true}={}){
 const parents=storageReconciliationAncestors(path.posix.dirname(file),{anchor,owner}),before=fs.lstatSync(file,{bigint:true});
 need(before.isFile()&&!before.isSymbolicLink()&&before.uid===BigInt(owner)&&before.nlink===1n&&(before.mode&0o022n)===0n&&
  (!privateMode||(before.mode&0o777n)===0o600n)&&before.size>0n&&before.size<=BigInt(maxBytes),'file');
 const fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK|fs.constants.O_NOATIME);
 try{
  need(identity(fs.fstatSync(fd,{bigint:true}))===identity(before),'file_changed');
  const bytes=Buffer.alloc(Number(before.size));let offset=0;
  while(offset<bytes.length){const count=fs.readSync(fd,bytes,offset,bytes.length-offset,null);need(count>0,'file_changed');offset+=count;}
  need(fs.readSync(fd,Buffer.alloc(1),0,1,null)===0&&identity(fs.fstatSync(fd,{bigint:true}))===identity(before)&&identity(fs.lstatSync(file,{bigint:true}))===identity(before),'file_changed');
  same(storageReconciliationAncestors(path.posix.dirname(file),{anchor,owner}),parents,'ancestor_changed');
  const metadata={bytes:bytes.length,sha256:digest(bytes),identity:identity(before)};
  if(expected)same(metadata,expected,'original_changed');
  return {bytes,metadata};
 }finally{fs.closeSync(fd);}
}
export function storageReconciliationEventInventory(directory,options={}){
 storageReconciliationAncestors(directory,options);const before=fs.lstatSync(directory,{bigint:true});need((before.mode&0o777n)===0o700n,'event_directory');
 const names=fs.readdirSync(directory).sort();same(names,P.files.map(row=>row.name),'event_inventory');
 need(identity(fs.lstatSync(directory,{bigint:true}))===identity(before),'event_changed');return {names,identity:identity(before)};
}
const listing=()=>storageReconciliationEventInventory(EVENT);
const decode=bytes=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
function observe(attestSource=true){
 need(process.platform==='linux'&&process.getuid?.()===0,'runtime');
 if(attestSource){
  const source=inspectPinnedExecutionSource({revision:P.sourceRevision,directory:'/var/lib/faolla-online-code/'+P.sourceRevision});
  need(source.inventorySha256===P.sourceInventorySha256,'source_inventory');
 }
 const before=listing(),installed=readStorageReconciliationFile(ROOT+'/installed.json',{expected:P.installed}),installation=decode(installed.bytes);
 need(installation.revision===P.sourceRevision&&installation.inventorySha256===P.sourceInventorySha256&&installation.kind==='storage-lifecycle-installed'&&installation.applicationUnchanged===true,'installation');
 const values={},files=P.files.map(({name,...expected})=>{const read=readStorageReconciliationFile(EVENT+'/'+name,{expected});values[name]=decode(read.bytes);return {name,...read.metadata};});
 assertStorageReconciliationPlan(values['plan.json'],values['attempt.json'],values['cleanup-started.json']);
 const caches=P.caches.map(row=>observeStorageAbsentLeaf(row.path));
 for(const {name,...expected}of files)readStorageReconciliationFile(EVENT+'/'+name,{expected});
 readStorageReconciliationFile(ROOT+'/installed.json',{expected:P.installed});same(listing(),before,'event_changed');
 same(P.caches.map(row=>observeStorageAbsentLeaf(row.path)),caches,'cache_changed');
 return {kind:'storage-reconciliation-fixed-evidence-readonly',eventKey:P.eventKey,oldSource:{revision:P.sourceRevision,inventorySha256:P.sourceInventorySha256},
  installed:installed.metadata,files,caches,originalRecordsModified:false,deletionsPerformed:false,productionAuthority:false};
}
export function observeStorageReconciliationEvidence(){return observe();}
function receipt(attestSource){
 need(process.platform==='linux'&&process.getuid?.()===0,'runtime');
 const receipt=readStorageReconciliationFile(P.receiptPath,{maxBytes:65536}),record=decode(receipt.bytes);assertStorageReconciliationRecord(record);
 need(Date.parse(record.reviewedAt)<=Date.now(),'time');
 const evidence=observe(attestSource);readStorageReconciliationFile(P.receiptPath,{maxBytes:65536,expected:receipt.metadata});
 return {record,...receipt.metadata,evidence,productionAuthority:false};
}
export function readStorageReconciliationReceipt(){
 const witness=receipt(true);receiptWitnesses.set(witness,structuredClone(witness));return witness;
}
// Reuse only inside the same synchronous deployment-lock callback. The host
// releases this live token in finally and obtains a fresh complete source
// attestation for every later poll. JSON, clones and edited values cannot opt
// out of attestation. These facts still require the installed-generation bind.
export function verifyStorageReconciliationReceipt(witness){
 const original=receiptWitnesses.get(witness);need(original,'witness');same(witness,original,'witness_changed');
 same(receipt(false),original,'witness_changed');return witness;
}
export function releaseStorageReconciliationReceipt(witness){receiptWitnesses.delete(witness);}
