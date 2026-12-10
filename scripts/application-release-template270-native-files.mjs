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
 return hashStableFile(file,{gitBlob,io,checkPath});
}
function hashStableFile(file,{gitBlob=false,io,checkPath},closedDependency){
 // Only the complete dependency walker below can provide this private inode
 // witness. Tracked sources and receipts retain their single-link rule.
 if(closedDependency){checkPath(path.dirname(file));need(io.realpathSync(file)===file,'dependency_path');}
 else checkPath(file,'file');
 const before=io.lstatSync(file,{bigint:true});
 need(before.isFile()&&!before.isSymbolicLink()&&(closedDependency?identity(before)===identity(closedDependency):before.nlink===1n)&&before.size>=0n&&before.size<=512n*1024n**2n,'source_file_size');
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
export function hashTemplate270Dependencies(directory,{io=fs,checkPath=assertOnlineToolOwnedPath}={}){
 checkPath(directory);need(io.realpathSync(directory)===directory,'dependency_path');
 const root=io.lstatSync(directory,{bigint:true}),entries=[],directories=[],groups=new Map();let total=0;
 const walk=(folder,prefix='',depth=0)=>{
  need(depth<64&&entries.length<300000,'dependency_limit');checkPath(folder);
  const stat=io.lstatSync(folder,{bigint:true}),names=io.readdirSync(folder).sort();directories.push({file:folder,stat,names});
  for(const name of names){
   need(name!=='.'&&name!=='..'&&!/[\/\\\0]/u.test(name)&&entries.length<300000,'dependency_name');
   const file=folder+'/'+name,key=prefix?prefix+'/'+name:name,stat=io.lstatSync(file,{bigint:true});need(stat.uid===root.uid,'dependency_owner');
   if(stat.isSymbolicLink()){
    const target=io.realpathSync(file);need(target.startsWith(directory+'/'),'dependency_link');
    entries.push({file,key,stat,kind:'link',link:io.readlinkSync(file),target});
   }else{
    need(!(stat.mode&0o022n),'dependency_writable');
    if(stat.isDirectory()){entries.push({file,key,stat,kind:'directory'});walk(file,key,depth+1);}
    else{
     need(stat.isFile()&&stat.nlink>0n&&stat.size>=0n&&stat.size<=512n*1024n**2n,'dependency_type');
     need(io.realpathSync(file)===file,'dependency_path');total+=Number(stat.size);need(total<=8*1024**3,'dependency_bytes');
     const row={file,key,stat,kind:'file'};entries.push(row);const inode=stat.dev+':'+stat.ino,group=groups.get(inode)??[];group.push(row);groups.set(inode,group);
    }
   }
  }
 };
 walk(directory);
 // This is an exhaustive path inventory, not an esbuild filename exception.
 // Any extra link outside this owned tree makes nlink exceed its member count.
 for(const group of groups.values())for(const entry of group)
  need(BigInt(group.length)===entry.stat.nlink&&identity(entry.stat)===identity(group[0].stat),'dependency_external_hardlink');
 const digest=createHash('sha256');
 for(const entry of entries){
  need(identity(io.lstatSync(entry.file,{bigint:true}))===identity(entry.stat),'dependency_changed');
  if(entry.kind==='file'){
   const value=hashStableFile(entry.file,{io,checkPath},entry.stat);
   digest.update(JSON.stringify([entry.key,'file',Number(entry.stat.mode&0o777n),value.digest]));
  }else if(entry.kind==='directory')digest.update(JSON.stringify([entry.key,'directory',Number(entry.stat.mode&0o777n)]));
  else digest.update(JSON.stringify([entry.key,'link',entry.link]));
 }
 for(const entry of entries){
  need(identity(io.lstatSync(entry.file,{bigint:true}))===identity(entry.stat),'dependency_changed');
  if(entry.kind==='link')need(io.readlinkSync(entry.file)===entry.link&&io.realpathSync(entry.file)===entry.target,'dependency_link_changed');
 }
 for(const entry of directories){
  checkPath(entry.file);need(identity(io.lstatSync(entry.file,{bigint:true}))===identity(entry.stat)&&JSON.stringify(io.readdirSync(entry.file).sort())===JSON.stringify(entry.names),'dependency_inventory_changed');
 }
 // Recheck the whole link cohort after the complete directory readback too;
 // an outside link added after an individual file read is still a failure.
 for(const group of groups.values())for(const entry of group){
  const actual=io.lstatSync(entry.file,{bigint:true});need(identity(actual)===identity(entry.stat)&&actual.nlink===BigInt(group.length),'dependency_hardlink_changed');
 }
 return digest.digest('hex');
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
