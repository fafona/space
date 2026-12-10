import * as fs from 'node:fs';
import {createHash} from 'node:crypto';
import {assertOnlineToolOwnedPath} from './prepare-online-release-tool.mjs';
import {TEMPLATE270_NATIVE as P,nativeNeed as need} from './application-release-template270-native-policy.mjs';
import path from 'node:path';
const identity=s=>['dev','ino','mode','uid','nlink','size','mtimeNs','ctimeNs'].map(k=>String(s[k])).join(':');
// Large tracked archives and SWC libraries need bounded streaming, not the
// small JSON/log evidence reader's 32 MiB allocation. Test ports confer no
// receipt/lock/source authority and are never exposed by the production CLI.
export function hashTemplate270File(file,{gitBlob=false,io=fs,checkPath=assertOnlineToolOwnedPath}={}){
 checkPath(file,'file');const before=io.lstatSync(file,{bigint:true});
 need(before.isFile()&&!before.isSymbolicLink()&&before.nlink===1n&&before.size>=0n&&before.size<=512n*1024n**2n,'source_file_size');
 const fd=io.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK),hash=createHash(gitBlob?'sha1':'sha256');
 try{
  need(identity(io.fstatSync(fd,{bigint:true}))===identity(before),'source_file_replaced');
  if(gitBlob)hash.update('blob '+before.size+'\0');
  const buffer=Buffer.alloc(256*1024);let total=0;
  for(;;){const n=io.readSync(fd,buffer,0,buffer.length,null);if(!n)break;total+=n;need(BigInt(total)<=before.size,'source_file_grew');hash.update(buffer.subarray(0,n));}
  need(BigInt(total)===before.size&&identity(io.fstatSync(fd,{bigint:true}))===identity(before)&&identity(io.lstatSync(file,{bigint:true}))===identity(before),'source_file_changed');
  return {digest:hash.digest('hex'),mode:Number(before.mode&0o777n),bytes:total};
 }finally{io.closeSync(fd);}
}
// Storage primitives, not authority. The native controller supplies validated
// canonical bytes only after both live-lock observations. These routines have
// fixed paths; their IO seam supports crash tests with a private sandbox.
export function template270ReceiptStorage({io=fs,checkPath=assertOnlineToolOwnedPath}={}){
 const parent=path.posix.dirname(P.terminal),prepared=P.terminal+'.preparing';
 const exists=file=>{try{io.lstatSync(file);return true;}catch(e){if(e.code==='ENOENT')return false;throw e;}};
 const sync=directory=>{checkPath(directory);const fd=io.openSync(directory,fs.constants.O_RDONLY|fs.constants.O_DIRECTORY|fs.constants.O_NOFOLLOW);try{io.fsyncSync(fd);}finally{io.closeSync(fd);}};
 const privateDirectory=directory=>{checkPath(directory);need((io.lstatSync(directory).mode&0o777)===0o700,'private_receipt_directory');};
 return Object.freeze({
  prepare(text){
   need(typeof text==='string'&&Buffer.byteLength(text)>0&&Buffer.byteLength(text)<=1024*1024,'receipt_bytes');
   need(!exists(P.terminal)&&!exists(prepared),'closure_exists_audit_required');
   if(!exists(parent)){checkPath(path.posix.dirname(parent));io.mkdirSync(parent,{mode:0o700});sync(path.posix.dirname(parent));}
   privateDirectory(parent);io.mkdirSync(prepared,{mode:0o700});sync(parent);privateDirectory(prepared);
   const file=prepared+'/closed.json',fd=io.openSync(file,fs.constants.O_WRONLY|fs.constants.O_CREAT|fs.constants.O_EXCL|fs.constants.O_NOFOLLOW,0o600);
   try{io.writeFileSync(fd,text);io.fsyncSync(fd);}finally{io.closeSync(fd);}sync(prepared);
   checkPath(file,'file');need(io.readFileSync(file,'utf8')===text,'receipt_readback');
  },
  commit(){
   privateDirectory(parent);privateDirectory(prepared);need(!exists(P.terminal),'closure_exists_audit_required');
   need(io.readdirSync(prepared).join(',')==='closed.json','prepared_inventory');checkPath(prepared+'/closed.json','file');
   const before=io.lstatSync(prepared,{bigint:true}),fileBefore=io.lstatSync(prepared+'/closed.json',{bigint:true});
   need(fileBefore.size>0n&&fileBefore.size<=1024n*1024n,'receipt_bytes');const bytes=io.readFileSync(prepared+'/closed.json');
   io.renameSync(prepared,P.terminal);sync(parent);
   const after=io.lstatSync(P.terminal,{bigint:true});need(['dev','ino','mode','uid','nlink'].every(k=>before[k]===after[k]),'committed_directory_changed');
   need(io.readdirSync(P.terminal).join(',')==='closed.json'&&identity(io.lstatSync(P.terminal+'/closed.json',{bigint:true}))===identity(fileBefore)&&io.readFileSync(P.terminal+'/closed.json').equals(bytes),'committed_receipt_changed');
  },
  verifyDurable(expectedText){
   need(typeof expectedText==='string'&&Buffer.byteLength(expectedText)<=1024*1024,'receipt_bytes');privateDirectory(parent);privateDirectory(P.terminal);
   need(!exists(prepared)&&io.readdirSync(P.terminal).join(',')==='closed.json','receipt_inventory');
   const file=P.terminal+'/closed.json';checkPath(file,'file');const locations=[file,P.terminal,parent],opened=[];
   try{
    for(const [index,location]of locations.entries()){
     const before=io.lstatSync(location,{bigint:true});need(index!==0||(before.mode&0o777n)===0o600n&&before.nlink===1n,'receipt_mode');
     const fd=io.openSync(location,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|(index?fs.constants.O_DIRECTORY:0));opened.push({location,before,fd});
     need(identity(io.fstatSync(fd,{bigint:true}))===identity(before),'durability_path_changed');
    }
    need(io.readFileSync(opened[0].fd,'utf8')===expectedText,'durability_bytes_changed');
    for(const entry of opened)io.fsyncSync(entry.fd);
    for(const {location,before,fd}of opened)need(identity(io.fstatSync(fd,{bigint:true}))===identity(before)&&identity(io.lstatSync(location,{bigint:true}))===identity(before),'durability_path_changed');
    need(io.readdirSync(P.terminal).join(',')==='closed.json'&&io.readFileSync(file,'utf8')===expectedText,'durability_bytes_changed');
    return true;
   }finally{for(const entry of opened.reverse())io.closeSync(entry.fd);}
  },
 });
}
