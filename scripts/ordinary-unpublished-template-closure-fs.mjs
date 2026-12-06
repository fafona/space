import * as fs from 'node:fs';
import path from 'node:path';
import {isDeepStrictEqual as same} from 'node:util';
import {spawnSync} from 'node:child_process';
import {needTemplate270,template270Canonical,template270Hash,TEMPLATE270_ARTIFACT_KEYS,TEMPLATE270_WINDOW_KEYS,TEMPLATE270_NEGATIVE_KEYS} from './ordinary-unpublished-template-closure-policy.mjs';

const MAX_FILE=4*1024*1024;
export const TEMPLATE270_ISOLATED_ROOT=/^\/var\/lib\/faolla-template270-close-lab-[A-Za-z0-9]{6}(?![\s\S])/;
export const template270FileIdentity=s=>Object.fromEntries(['dev','ino','mode','uid','nlink','size','mtimeNs','ctimeNs'].map(k=>[k,String(s[k])]));
export function template270Path(file,{directory=false,privateMode=true}={}){
 needTemplate270(process.platform==='linux'&&process.getuid?.()===0&&typeof file==='string'&&file.startsWith('/')&&
  path.posix.normalize(file)===file&&!/[\x00-\x1f]/.test(file),'path_invalid');
 let leaf;
 for(let p=file;;p=path.posix.dirname(p)){
  const s=fs.lstatSync(p,{bigint:true});const isDirectory=p!==file||directory;
  needTemplate270(!s.isSymbolicLink()&&s.uid===0n&&!(s.mode&0o022n)&&fs.realpathSync(p)===p&&
   (isDirectory?s.isDirectory():s.isFile()&&s.nlink===1n),'path_unsafe');
  if(p===file){leaf=s;needTemplate270(!privateMode||(s.mode&0o777n)===(directory?0o700n:0o600n),'permissions_invalid');}
  if(p==='/')break;
 }
 return leaf;
}
export function template270Read(file){
 const before=template270Path(file);needTemplate270(before.size>0n&&before.size<=BigInt(MAX_FILE),'file_size');
 const fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
 try{
  const identity=template270FileIdentity(before);
  needTemplate270(same(template270FileIdentity(fs.fstatSync(fd,{bigint:true})),identity),'file_replaced');
  const bytes=Buffer.alloc(Number(before.size));let read=0;
  while(read<bytes.length){const count=fs.readSync(fd,bytes,read,bytes.length-read,read);if(count===0)break;read+=count;}
  const extra=fs.readSync(fd,Buffer.alloc(1),0,1,read);
  for(const s of [fs.fstatSync(fd,{bigint:true}),template270Path(file)])needTemplate270(same(template270FileIdentity(s),identity),'file_changed');
  needTemplate270(read===bytes.length&&extra===0,'file_changed');return bytes;
 }finally{fs.closeSync(fd);}
}
export function template270Parse(bytes){
 let o;try{o=JSON.parse(bytes.toString('utf8'));}catch{needTemplate270(false,'invalid_json');}
 needTemplate270(bytes.equals(Buffer.from(template270Canonical(o)+'\n')),'noncanonical_evidence');return o;
}
export function template270Exists(file){
 try{fs.lstatSync(file);return true;}catch(error){if(error.code==='ENOENT')return false;throw error;}
}
const cmd=(args)=>{
 const r=spawnSync('/usr/sbin/ip',args,{encoding:'utf8',env:{PATH:'/usr/sbin:/usr/bin',LANG:'C',LC_ALL:'C'},timeout:3000,maxBuffer:16384});
 needTemplate270(r.status===0&&!r.signal&&!r.error,'isolated_network_probe');return JSON.parse(r.stdout);
};
export function assertTemplate270IsolatedRoot(root){
 needTemplate270(typeof root==='string'&&TEMPLATE270_ISOLATED_ROOT.test(root),'isolated_scope_required');
 template270Path(root,{directory:true});
 const read=kind=>fs.readlinkSync('/proc/self/ns/'+kind);
 const outer=process.env.FAOLLA_TEMPLATE270_OUTER_NETNS,outerMount=process.env.FAOLLA_TEMPLATE270_OUTER_MNTNS;
 needTemplate270(/^net:\[\d+\]$/.test(outer??'')&&/^mnt:\[\d+\]$/.test(outerMount??'')&&read('net')!==outer&&read('mnt')!==outerMount,'isolated_namespace_required');
 const links=cmd(['-j','link']);needTemplate270(links.length===1&&links[0].ifname==='lo'&&!links[0].flags.includes('UP')&&
  cmd(['-j','-4','route','show','table','all']).length===0&&cmd(['-j','-6','route','show','table','all']).length===0,'isolated_network_required');
 needTemplate270(!template270Exists('/var/lib/faolla-online-release')&&!template270Exists('/var/lib/faolla-application-publications'),'isolated_host_required');
 return root;
}
export function readTemplate270IsolatedObservation(root){
 assertTemplate270IsolatedRoot(root);
 const hashes=(dir,keys)=>Object.fromEntries(keys.map(k=>[k,template270Hash(template270Read(root+'/'+dir+'/'+k+'.json'))]));
 const candidate=template270Parse(template270Read(root+'/artifacts/state.json')),
  historicalReceipts=[1,2].map(n=>template270Hash(template270Read(root+'/history/history-'+n+'.json'))).sort();
 const window=template270Parse(template270Read(root+'/window/current.json'));
 const negative=Object.fromEntries(TEMPLATE270_NEGATIVE_KEYS.map(k=>[k,template270Exists(root+'/signals/'+k)]));
 return {candidate,historicalReceipts,artifacts:hashes('artifacts',TEMPLATE270_ARTIFACT_KEYS),
  window:{...window,identities:hashes('window',TEMPLATE270_WINDOW_KEYS)},negative};
}
