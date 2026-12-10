// Isolation-only qualification of storage/readback for already-signed V2 data.
// No executable entry, trust binding, signer, or import from production tooling.
import * as fs from 'node:fs';
import {isDeepStrictEqual as same} from 'node:util';
import {assertOnlineRetentionHeldLocks} from './online-release-retention-writer.mjs';
import {TEMPLATE270_TARGET,template270Canonical,template270Hash} from './ordinary-unpublished-template-closure-policy.mjs';
import {template270FileIdentity,template270Path,template270Read} from './ordinary-unpublished-template-closure-fs.mjs';

const KIND='template270-occupied-closure-v2-isolated-review-only';
const STAGE='receipt.v2.pending', FINAL='receipt.v2.json';
const MAX_BYTES=64*1024;
const rootPath=/^\/var\/lib\/faolla-template270-v2-store-lab-[0-9a-f]{12}(?![\s\S])/u;
const C=fs.constants;
const need=(value,reason)=>{if(!value)throw Error('template270_v2_store_'+reason);};
const obj=x=>x!==null&&typeof x==='object'&&Object.getPrototypeOf(x)===Object.prototype;
const exact=(x,names)=>obj(x)&&Object.keys(x).length===names.length&&names.every(k=>Object.hasOwn(x,k));
const hex=(x,n)=>typeof x==='string'&&x.length===n&&!/[^0-9a-f]/u.test(x);
const inode=(a,b)=>a.dev===b.dev&&a.ino===b.ino&&a.mode===b.mode&&a.uid===b.uid;

function assertLabRoot(root){
 need(typeof root==='string'&&rootPath.test(root)&&process.platform==='linux'&&process.getuid?.()===0&&
  process.execPath==='/usr/bin/node','isolation_required');
 need(fs.readFileSync('/LOCAL_ISOLATION_SENTINEL','utf8')==='isolated-fixed-linux-node-lab-only\n'&&
  ['/root','/run','/mnt','/var/lib/faolla-online-release','/var/lib/faolla-application-publications']
   .every(p=>!fs.existsSync(p)),'isolation_required');
 for(const [name,env] of [['net','FAOLLA_TEMPLATE270_OUTER_NETNS'],['mnt','FAOLLA_TEMPLATE270_OUTER_MNTNS']]){
  const outer=process.env[env]??'';
  need(outer.startsWith(name+':[')&&outer.endsWith(']')&&
   fs.readlinkSync('/proc/self/ns/'+name)!==outer,'isolation_required');
 }
}

function withStore(root,lock,work){
 assertLabRoot(root);
 assertOnlineRetentionHeldLocks(lock);
 const dir=template270Path(root,{directory:true});
 const fd=fs.openSync(root,C.O_RDONLY|C.O_DIRECTORY|C.O_NOFOLLOW);
 try{
  const stable=names=>{
   assertOnlineRetentionHeldLocks(lock);
   need(inode(dir,fs.fstatSync(fd,{bigint:true}))&&inode(dir,template270Path(root,{directory:true})),'directory_changed');
   need(same(fs.readdirSync(root).sort(),[...names].sort()),'namespace_unconfirmed');
  };
  return work(stable,()=>fs.fsyncSync(fd));
 }finally{fs.closeSync(fd);}
}

function bounded(x){
 let remaining=2400;
 function visit(v,d){
  need(--remaining>=0&&d<=16,'payload_limit');
  if(typeof v==='string'){need(v.length<=4096,'payload_limit');return;}
  if(v===null||typeof v==='boolean'||Number.isSafeInteger(v))return;
  if(Array.isArray(v)){need(v.length<=96,'payload_limit');for(const i of v)visit(i,d+1);return;}
  need(obj(v)&&Object.keys(v).length<=96,'payload_invalid');
  for(const [k,i] of Object.entries(v)){need(k.length<=128,'payload_limit');visit(i,d+1);}
 }
 visit(x,0);
}
function encode(payload){
 bounded(payload);
 need(exact(payload,['kind','receipt','issuedEvidence'])&&payload.kind===KIND&&
  exact(payload.receipt,['body','signature'])&&obj(payload.receipt.body)&&
  payload.receipt.body.kind===KIND&&payload.receipt.body.target===TEMPLATE270_TARGET&&
  hex(payload.receipt.body.receiptId,64)&&hex(payload.receipt.signature,128)&&obj(payload.issuedEvidence),'payload_invalid');
 const bytes=Buffer.from(template270Canonical(payload)+'\n');
 need(bytes.length<=MAX_BYTES,'payload_limit');
 return bytes;
}
function decode(bytes){
 need(bytes.length<=MAX_BYTES,'payload_limit');
 let value;
 try{value=JSON.parse(bytes.toString('utf8'));}catch{need(false,'payload_invalid');}
 need(encode(value).equals(bytes),'payload_encoding');
 return value;
}
function verify(op,bytes,code){
 need(typeof op==='function'&&op(decode(bytes))===true,code);
}

// authorize/independentReview are isolation collaborators, never formal trust.
// Reread the staged bytes with a separate opened descriptor before commitment.
export function persistTemplate270ReviewReceipt({root,lock,receipt,issuedEvidence,authorize,independentReview}){
 return withStore(root,lock,(stable,syncDir)=>{
  const bytes=encode({kind:KIND,receipt,issuedEvidence});
  const digest=template270Hash(bytes),temp=root+'/'+STAGE,final=root+'/'+FINAL;
  stable([]);
  verify(authorize,bytes,'authorization_unconfirmed');stable([]);
  const fd=fs.openSync(temp,C.O_WRONLY|C.O_CREAT|C.O_EXCL|C.O_NOFOLLOW,0o600);
  let written;
  try{
   fs.writeFileSync(fd,bytes);fs.fsyncSync(fd);written=fs.fstatSync(fd,{bigint:true});
  }finally{fs.closeSync(fd);}
  syncDir();
  const verifyStage=()=>{
   stable([STAGE]);
   need(same(template270FileIdentity(template270Path(temp)),template270FileIdentity(written))&&
    template270Read(temp).equals(bytes),'staging_changed');
  };
  verifyStage();
  verify(independentReview,template270Read(temp),'independent_readback_unconfirmed');
  verifyStage();verify(authorize,bytes,'authorization_unconfirmed');verifyStage();
  fs.linkSync(temp,final); // atomic no-replace; no other writer adopts a prior attempt
  syncDir();
  stable([STAGE,FINAL]);
  const a=fs.lstatSync(temp,{bigint:true}),b=fs.lstatSync(final,{bigint:true});
  need(inode(a,written)&&inode(b,written)&&a.nlink===2n&&b.nlink===2n&&
   a.size===written.size&&b.size===written.size&&a.mtimeNs===written.mtimeNs&&b.mtimeNs===written.mtimeNs,'commit_link_unconfirmed');
  // Both names are retained on ambiguous errors before the visibility point.
  // After that point any error is "unknown outcome", not a retry instruction.
  fs.unlinkSync(temp);
  syncDir();
  const observed=template270Read(final);
  need(observed.equals(bytes)&&inode(written,template270Path(final)),'committed_bytes_unconfirmed');
  stable([FINAL]);
  return Object.freeze({status:'isolated-review-receipt-persisted',sha256:digest,productionEligible:false});
 });
}

export function readTemplate270ReviewReceipt({root,lock,authorize}){
 return withStore(root,lock,(stable)=>{
  stable([FINAL]);
  const file=root+'/'+FINAL,before=template270Path(file),bytes=template270Read(file);
  verify(authorize,bytes,'authorization_unconfirmed');
  need(same(template270FileIdentity(before),template270FileIdentity(template270Path(file)))&&
   template270Read(file).equals(bytes),'readback_changed');
  stable([FINAL]);
  return Object.freeze({status:'isolated-review-receipt-verified',sha256:template270Hash(bytes),productionEligible:false});
 });
}
