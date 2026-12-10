// Read-only Linux process/socket sampling. Pure IO seams are for isolated tests;
// the production collector always supplies node:fs and no external projection.
import {TEMPLATE270_NATIVE as P,nativeNeed as need} from './application-release-template270-native-policy.mjs';
import {createHash} from 'node:crypto';
const needles=[P.target,P.target.slice(0,12),P.directory,P.name];
export function assertNoTemplate270Reference(value){
 const bytes=Buffer.isBuffer(value)?value:Buffer.from(typeof value==='string'?value:JSON.stringify(value));
 need(!needles.some(n=>bytes.includes(n)),'candidate_reference_present');
}
// Kernel startup metadata binds the socket owner to the certified PM2 row;
// return only a digest, never any environment values (which may be secrets).
export function assertTemplate270ProcessEnvironment(bytes,process,validate){
 need(Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=1024*1024&&bytes.at(-1)===0,'process_environment');
 const values=new Map();
 for(const record of new TextDecoder('utf-8',{fatal:true}).decode(bytes).slice(0,-1).split('\0')){
  const index=record.indexOf('=');need(index>0&&!values.has(record.slice(0,index)),'duplicate_process_environment');values.set(record.slice(0,index),record.slice(index+1));
 }
 const expected={name:process.name,pm_id:String(process.pmId),pm_cwd:process.cwd,pm_exec_path:process.executable,exec_mode:process.execMode,exec_interpreter:process.interpreter};
 for(const [key,value]of Object.entries(expected))need(typeof value==='string'&&values.get(key)===value,'process_startup_binding');
 for(const [key,value]of [['args',process.args],['node_args',process.nodeArgs]]){
  need(Array.isArray(value)&&value.every(v=>typeof v==='string'&&!v.includes(',')),'process_startup_arguments');
  need(values.get(key)===value.join(',')||!values.has(key)&&value.length===0,'process_startup_binding');
 }
 assertNoTemplate270Reference(bytes);
 if(validate!==undefined){need(typeof validate==='function','environment_validator');validate(Object.fromEntries(values));}
 return createHash('sha256').update(bytes).digest('hex');
}
function birth(io,base){
 const raw=io.readFileSync(base+'/stat','utf8'),end=raw.lastIndexOf(')'),fields=raw.slice(end+2).trim().split(/\s+/u);
 // Field 22 is unsigned clock ticks since boot; early tasks can start at zero.
 need(end>0&&fields.length>=20&&/^(?:0|[1-9][0-9]*)$/u.test(fields[19]),'process_stat');
 return {birth:fields[19],state:fields[0]};
}
const gone=e=>['ENOENT','ESRCH'].includes(e?.code);
export function sampleTemplate270Processes(io){
 const pids=io.readdirSync('/proc').filter(p=>/^[1-9][0-9]*$/u.test(p)).sort((a,b)=>Number(a)-Number(b));
 need(pids.length>0&&pids.length<32768,'process_inventory');
 const processes=[],namespaces=new Map();
 for(const name of pids){
  const base='/proc/'+name;let first;
  try{first=birth(io,base);}catch(e){if(gone(e)){try{io.lstatSync(base);}catch(x){if(gone(x))continue;throw x;}}throw e;}
  try{
   const command=io.readFileSync(base+'/cmdline'),maps=io.readFileSync(base+'/maps');
   assertNoTemplate270Reference(command);assertNoTemplate270Reference(maps);
   // Kernel threads and zombies have no executable userspace address space.
   // Permission failures and live userspace processes never take this branch.
   const noAddressSpace=command.length===0&&maps.length===0;
   let cwd=null,exe=null;
   for(const leaf of ['cwd','exe']){
    let value;try{value=io.readlinkSync(base+'/'+leaf);}catch(e){if(!(gone(e)&&noAddressSpace))throw e;}
    if(value!==undefined)assertNoTemplate270Reference(value);
    if(leaf==='cwd')cwd=value??null;else exe=value??null;
   }
   const environment=io.readFileSync(base+'/environ');assertNoTemplate270Reference(environment);
   const fds=[];
   for(const fd of io.readdirSync(base+'/fd')){
    let value;try{value=io.readlinkSync(base+'/fd/'+fd);}catch(e){
     if(!gone(e))throw e;
     // An fd may close during the sample; an unreadable live fd is not absent.
     try{io.lstatSync(base+'/fd/'+fd);}catch(x){if(gone(x))continue;throw x;}throw e;
    }
    assertNoTemplate270Reference(value);const socket=/^socket:\[([1-9][0-9]*)\]$/u.exec(value);if(socket)fds.push({fd,inode:socket[1]});
   }
   const after=birth(io,base);need(after.birth===first.birth,'process_replaced');
   if(first.state==='Z'&&after.state==='Z'&&noAddressSpace&&environment.length===0&&fds.length===0&&io.readdirSync(base+'/fd').length===0)continue;
   const net=io.readlinkSync(base+'/ns/net'),match=/^net:\[([1-9][0-9]*)\]$/u.exec(net);need(match,'network_namespace');
   const row={pid:Number(name),birth:first.birth,cwd,exe,netns:match[1],fds};processes.push(row);
   if(!namespaces.has(row.netns))namespaces.set(row.netns,{pid:row.pid,birth:row.birth});
  }catch(e){
   if(gone(e)){try{io.lstatSync(base);}catch(x){if(gone(x))continue;throw x;}}
   throw e;
  }
 }
 const sockets=[];
 for(const [netns,representative]of namespaces){
  const base='/proc/'+representative.pid;need(birth(io,base).birth===representative.birth,'namespace_process_replaced');
  for(const family of ['tcp','tcp6']){
   const text=io.readFileSync(base+'/net/'+family,'utf8');
   for(const line of text.trim().split('\n').slice(1)){
    const row=line.trim().split(/\s+/u);need(row.length>=10&&/^[0-9A-Fa-f]+:[0-9A-Fa-f]{4}$/u.test(row[1]),'socket_table');
    if(row[3]!=='0A'||parseInt(row[1].split(':')[1],16)!==P.port)continue;
    need(/^[1-9][0-9]*$/u.test(row[9]),'socket_inode');
    const owners=processes.filter(p=>p.netns===netns&&p.fds.some(f=>f.inode===row[9]));need(owners.length===1,'socket_owner_unknown');
    const owner=owners[0];need(birth(io,'/proc/'+owner.pid).birth===owner.birth,'socket_owner_replaced');
    for(const fd of owner.fds.filter(f=>f.inode===row[9]))need(io.readlinkSync('/proc/'+owner.pid+'/fd/'+fd.fd)==='socket:['+row[9]+']','socket_fd_changed');
    need(io.readlinkSync('/proc/'+owner.pid+'/ns/net')==='net:['+netns+']'&&birth(io,'/proc/'+owner.pid).birth===owner.birth,'socket_owner_replaced');
    sockets.push({family,netns,inode:row[9],pid:owner.pid,birth:owner.birth,port:P.port});
   }
  }
  need(birth(io,base).birth===representative.birth&&io.readlinkSync(base+'/ns/net')==='net:['+netns+']','namespace_changed');
 }
 return {processes,sockets:sockets.sort((a,b)=>(a.netns+':'+a.inode).localeCompare(b.netns+':'+b.inode))};
}
