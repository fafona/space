// Fresh, read-only witness for one already-exited standalone retirement.
// It consumes a caller's flock revalidation callback; it owns no mutation.
import * as fs from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual as same} from 'node:util';
import {collectCardStandbyPrivateState} from './application-release-card-standby-diagnose.mjs';

const target='ab73da04131a0f8075ca5e8d1382176f954f4f93';
const baseline='b938dcc3d9d4f77d967592b4e7bbd6192bbb5638';
const rollback='37854fc0ba8aebd923d6c189608304888fe40ae1';
const standby='6d3144b6368531778112b209aedf23c3547550b3';
export const CARD_STANDBY_RETIRE_UNIT='faolla-application-standby-retire-'+target+'.service';
const unit=CARD_STANDBY_RETIRE_UNIT, lock='/var/lib/faolla-maintenance/merchant-space/operation.lock';
const startUs=BigInt(Date.parse('2026-12-01T08:40:13Z'))*1000n, timeoutUs=startUs+600000000n;
const bootIdPattern=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const idPattern=/^[a-f0-9]{32}$/;
const validId=value=>typeof value==='string'&&idPattern.test(value)&&!/^0+$/.test(value);
const strictTime=value=>typeof value==='string'&&/^[1-9]\d{0,19}$/.test(value);
const need=value=>{if(!value)throw Error('card_standby_witness_refused');};
const hash=value=>createHash('sha256').update(value).digest('hex');
const freeze=value=>{if(value&&typeof value==='object'){for(const child of Object.values(value))freeze(child);Object.freeze(value);}return value;};
const failSafe=callback=>{try{return callback();}catch{throw Error('card_standby_witness_refused');}};

// PID 1's UNIT field binds the messages to this service. If its per-unit
// INVOCATION_ID is unavailable on the installed systemd, trust only the
// exact UTC-second + ~600s monotonic pair from the SAME boot and unit.
// _SYSTEMD_INVOCATION_ID on a PID 1 message can describe init itself, not us.
export function assertCardStandbyTimeoutJournal(rows,bootId){
 need(typeof bootId==='string'&&bootIdPattern.test(bootId)&&Array.isArray(rows)&&rows.length>=3&&rows.length<=24);
 const session=bootId.replaceAll('-',''), proof=[];
 for(const row of rows){
  need(row&&typeof row==='object'&&typeof row.MESSAGE==='string'&&row.MESSAGE.length<=2048);
  const message=row.MESSAGE;
  // The RHEL-family systemd build recorded the same PID 1 startup timeout
  // with a lowercase initial. Only these exact, unit-prefixed forms qualify.
  const deadline=message===unit+': Start operation timed out. Terminating.'||
   message===unit+': start operation timed out. Terminating.';
  const kind=/^Starting\s/.test(message)?'start'
   :deadline?'deadline'
    :message===unit+": Failed with result 'timeout'."?'timeout':null;
  if(kind===null)continue;
  need(row._PID==='1'&&row.UNIT===unit&&row._BOOT_ID===session&&strictTime(row.__REALTIME_TIMESTAMP)&&strictTime(row.__MONOTONIC_TIMESTAMP));
  const minimum=kind==='start'?startUs:timeoutUs,realtime=BigInt(row.__REALTIME_TIMESTAMP);
  need(realtime>=minimum&&realtime<minimum+1000000n);
  if(row.INVOCATION_ID!==undefined)need(validId(row.INVOCATION_ID));
  if(row.MESSAGE_ID!==undefined)need(validId(row.MESSAGE_ID));
  if(kind==='timeout'){
   if(row.RESULT!==undefined)need(row.RESULT==='timeout');
   if(row.UNIT_RESULT!==undefined)need(row.UNIT_RESULT==='timeout');
  }
  proof.push({kind,realtimeUs:row.__REALTIME_TIMESTAMP,monotonicUs:row.__MONOTONIC_TIMESTAMP,
   invocation:row.INVOCATION_ID??null,messageId:row.MESSAGE_ID??null});
 }
 need(same(proof.map(r=>r.kind),['start','deadline','timeout']));
 const [a,b,c]=proof.map(r=>BigInt(r.monotonicUs));
 need(b-a>=599000000n&&b-a<601000000n&&c>=b&&c-b<1000000n);
 const ids=new Set(proof.map(r=>r.invocation).filter(Boolean));need(ids.size<=1);
 return freeze({unit,bootId,events:proof,invocationId:[...ids][0]??null});
}

export function assertCardStandbyInactiveUnitState(text){
 need(typeof text==='string'&&text.length<4096);
 const pairs=text.trimEnd().split('\n').map(line=>{const at=line.indexOf('=');need(at>0);return [line.slice(0,at),line.slice(at+1)];});
 const result=Object.fromEntries(pairs);
 need(pairs.length===Object.keys(result).length&&result.LoadState==='not-found'&&result.ActiveState==='inactive'&&result.SubState==='dead');
 // D-Bus may omit service-only properties when the transient unit is freed.
 for(const [key,value]of Object.entries(result))need(['LoadState','ActiveState','SubState','MainPID','ControlPID','ControlGroup'].includes(key)&&
  (!['MainPID','ControlPID'].includes(key)||value==='0')&&(key!=='ControlGroup'||value===''));
 return {load:'not-found',active:'inactive',sub:'dead',noMainOrControlPid:true,noRuntimeControlGroup:true};
}

const boundedRead=(file,limit)=>{
 const v=fs.readFileSync(file,'utf8');need(v.length>0&&Buffer.byteLength(v)<=limit);return v;
};
function kernelAbsent(file){try{fs.lstatSync(file);return false;}catch(error){if(error.code==='ENOENT')return true;throw error;}}
function command(file,args){
 const s=fs.lstatSync(file);need(s.uid===0&&s.isFile()&&!(s.mode&0o022)&&fs.realpathSync(file)===file);
 const run=spawnSync(file,args,{cwd:'/',shell:false,env:{PATH:'/usr/bin:/bin',LC_ALL:'C',LANG:'C',SYSTEMD_PAGER:'cat'},
  stdio:['ignore','pipe','pipe'],encoding:'utf8',timeout:5000,killSignal:'SIGKILL',maxBuffer:65536});
 need(run.status===0&&!run.signal&&!run.error&&run.stderr==='');return run.stdout;
}
function verifyOldCgroupAbsent(){
 const mount='/sys/fs/cgroup',kind=fs.statfsSync(mount).type;
 const type=kind===0x63677270?'cgroup-v2':kind===0x01021994?'cgroup-v1':null;
 need(type!==null);
 const slice=(type==='cgroup-v2'?mount:mount+'/systemd')+'/system.slice';
 const s=fs.lstatSync(slice);need(s.isDirectory()&&!s.isSymbolicLink()&&s.uid===0&&fs.realpathSync(slice)===slice);
 need(kernelAbsent(slice+'/'+unit));
 return type;
}
function processWitness(fact,label){
 need(fact?.uid===0&&Number.isSafeInteger(fact.pid)&&fact.pid>1&&typeof fact.startTicks==='string'&&/^\d+$/.test(fact.startTicks));
 const p='/proc/'+fact.pid;
 const observe=()=>{
  const st=boundedRead(p+'/stat',16384),at=st.lastIndexOf(')');need(at>0&&st.startsWith(String(fact.pid)+' ('));
  const status=st.slice(at+2).trim().split(/\s+/);need(status[0]!=='Z'&&status[19]===fact.startTicks&&Number(status[1])===fact.parentPid);
  const cgroup=boundedRead(p+'/cgroup',16384);
  need(!cgroup.includes(unit)&&!cgroup.includes('(deleted)')&&cgroup.trimEnd().split('\n').every(row=>/^\d+:[^:\n]*:\/[^\n]*$/.test(row)));
  need(fs.lstatSync(p).uid===0&&fs.realpathSync(p+'/exe')===fact.executable&&fs.realpathSync(p+'/cwd')===fact.cwd);
  return {label,pid:fact.pid,startTicks:fact.startTicks,cgroupSha256:hash(cgroup)};
 };
 const first=observe();need(same(first,observe()));return first;
}
function captureCardStandbyPlatform({assertHeld,before,prepared}){
 return failSafe(()=>{
  need(typeof assertHeld==='function');assertHeld();
  const bootId=boundedRead('/proc/sys/kernel/random/boot_id',80).trim();need(bootIdPattern.test(bootId));
  const unitState=()=>assertCardStandbyInactiveUnitState(command('/usr/bin/systemctl',['show','--no-pager','-p','LoadState','-p','ActiveState','-p','SubState','-p','MainPID','-p','ControlPID','-p','ControlGroup',unit]));
  const first=unitState(),cgroup=verifyOldCgroupAbsent();assertHeld();
  const wantedFields='MESSAGE,_PID,UNIT,_BOOT_ID,MESSAGE_ID,INVOCATION_ID,UNIT_RESULT,RESULT';
  const lines=command('/usr/bin/journalctl',['--quiet','--no-pager','--utc','-u',unit,'--since','2026-12-01 08:40:12 UTC',
   '--until','2026-12-01 08:50:15 UTC','-n','24','-o','json','--output-fields='+wantedFields]);
  const journal=assertCardStandbyTimeoutJournal(lines.trim().split('\n').map(line=>JSON.parse(line)),bootId);
  const preparedAt=Date.parse(prepared.preparedAt);
  need(Number.isFinite(preparedAt)&&BigInt(preparedAt)*1000n>=BigInt(journal.events[0].realtimeUs)&&BigInt(preparedAt)*1000n<BigInt(journal.events[1].realtimeUs));
  const lockIdentity=fs.lstatSync(lock,{bigint:true});
  need(lockIdentity.isDirectory()&&!lockIdentity.isSymbolicLink()&&(lockIdentity.mode&0o777n)===0o700n&&lockIdentity.uid===0n&&
   lockIdentity.ino>0n&&lockIdentity.birthtimeNs===lockIdentity.ctimeNs&&fs.readdirSync(lock).length===0);
  const bornUs=lockIdentity.birthtimeNs/1000n;
  need(bornUs>=BigInt(journal.events[0].realtimeUs)&&bornUs<startUs+1000000n&&bornUs<=BigInt(preparedAt)*1000n);
  const workerName='merchant-space-booking-atomic-f274ad615550';
  const protectedProcesses=[[before.active.process.name,'active'],[before.rollback.process.name,'rollback'],[workerName,'worker']]
   .map(([name,label])=>processWitness(before.identityProofs.find(x=>x.name===name),label));
  protectedProcesses.push(processWitness(before.daemon.fact,'pm2-daemon'));
  const oldPid=before.victim.process.pid;
  need(Number.isSafeInteger(oldPid)&&oldPid>1&&kernelAbsent('/proc/'+oldPid)&&
   same(first,unitState())&&verifyOldCgroupAbsent()===cgroup&&boundedRead('/proc/sys/kernel/random/boot_id',80).trim()===bootId);
  assertHeld();
  return freeze({journal,unitState:first,cgroup,protectedProcesses,oldPidAbsent:true,
   oldLock:{device:String(lockIdentity.dev),inode:String(lockIdentity.ino),birthtimeNs:String(lockIdentity.birthtimeNs),ctimeNs:String(lockIdentity.ctimeNs)}});
 });
}

// Only the explicit proof field is printable. All original byte-bearing
// objects and the connect-only PM2 getter live behind nonenumerable handles.
// Revalidate before any irreversible action while the original lock/tail are
// still in place; post-archive transition checks are the controller's job.
export async function observeCardStandbyRecoveryWitness({assertHeld}){
 try{
  need(typeof assertHeld==='function');assertHeld();
  const state=await collectCardStandbyPrivateState({assertHeld}), before=state.before,prepared=state.prepared;
  const snapshot=()=>captureCardStandbyPlatform({assertHeld,before,prepared});
  const physical=snapshot(),files=state.fileProof;
  need(files.operation.ino===physical.oldLock.inode&&files.operation.dev===physical.oldLock.device&&
   files.operation.birthtimeNs===physical.oldLock.birthtimeNs&&files.operation.ctimeNs===physical.oldLock.ctimeNs);
  state.revalidate();need(same(snapshot(),physical));assertHeld();
  const proof=freeze({kind:'card-standby-persisted-retirement-witness',target,baseline,rollback,standby,slot:83,
   headSequence:82,persisted:true,standbyPortFree:true,physical,files,mutationPerformed:false,publicationAuthority:false});
  const revalidate=()=>failSafe(()=>{assertHeld();need(same(snapshot(),physical));state.revalidate();need(same(snapshot(),physical));assertHeld();});
  const readPm2=()=>failSafe(()=>{assertHeld();need(same(snapshot(),physical));const result=state.readPm2();need(same(snapshot(),physical));assertHeld();return result;});
  return Object.freeze(Object.defineProperties({proof},{
   before:{get:()=>state.before},prepared:{get:()=>state.prepared},recovery:{get:()=>state.recovery},
   readPm2:{value:readPm2},revalidate:{value:revalidate},
  }));
 }catch{throw Error('card_standby_witness_refused');}
}
