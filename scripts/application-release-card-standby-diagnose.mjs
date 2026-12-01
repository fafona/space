// Incident-specific, read-only host diagnosis. This does not acquire or transfer
// operation ownership, authorize recovery, save the registry, or launch PM2.
import * as fs from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {dirname} from 'node:path';
import {isDeepStrictEqual as same} from 'node:util';

const candidate='ab73da04131a0f8075ca5e8d1382176f954f4f93';
const baseline='b938dcc3d9d4f77d967592b4e7bbd6192bbb5638';
const rollback='37854fc0ba8aebd923d6c189608304888fe40ae1';
const victim='6d3144b6368531778112b209aedf23c3547550b3';
const victimName='merchant-space-online-6d3144b63685', worker='merchant-space-booking-atomic-f274ad615550';
const source='/var/lib/faolla-online-code/'+candidate, tools=source+'/scripts/';
const retention='/var/lib/faolla-online-retention', tail=retention+'/000083';
const operation='/var/lib/faolla-maintenance/merchant-space/operation.lock', release='/var/lib/faolla-online-release';
const app='/var/lib/faolla-application-publications', pm='/root/.pm2';
const lockBorn='2026-12-01T08:40:13.633Z';
const digest=value=>createHash('sha256').update(value).digest('hex');
const peerFiles=Object.freeze({
 'production-maintenance-pm2-control.py':'94da8cfb9d2a9b944946d6da431c79a5d44c695b2fe6d427d3e25f0fdbbc98c5',
 'production-maintenance-pm2-connection.py':'2ac9a51736605bfe3715060d25ed38e408771faaca4e9ea4768dbfabab8cfa54',
 'release-toolchain-registry-capacity.py':'801acab8693d9fdfab50d4fcda4adca9415b210df796ff7f4f542d85f8740c6f',
});
const output=(classification,reason)=>({version:1,kind:'card-standby-persistence-diagnostic',classification,reason,mutationPerformed:false,publicationAuthority:false});
const unknown=reason=>output('unverified',reason);
export function cardStandbyDiagnosticExitCode(result){
 if(result?.classification==='persisted'||result?.classification==='not-persisted')return 0;
 const reasons={'host-assets-not-exact':11,'host-evidence-not-exact':12,'host-runtime-not-exact':13,'host-rpc-not-exact':14};
 return Object.hasOwn(reasons,result?.reason)?reasons[result.reason]:15;
}
const pid=v=>Number.isSafeInteger(v)&&v>0&&v<=2147483647;
const need=value=>{if(!value)throw Error('standby_diagnostic_rejected');};
const iso=value=>Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;

// Whole-registry matching occurs in private memory, without returning any
// normalized fields, raw credentials, digests, or dependency messages.
export function classifyCardStandbyPersistence({before,live,confirmLive,dump,recovery},{normalize,verify}){
 try{
  need(Array.isArray(before)&&before.length>2&&before.length<=128&&Array.isArray(live)&&
   Array.isArray(confirmLive)&&live.length===before.length&&confirmLive.length===before.length&&
   new Set(before.map(p=>p.name)).size===before.length&&new Set(before.map(p=>p.pmId)).size===before.length);
  const original=before.find(p=>p.name===victimName);
  need(original?.port===3108&&original.status==='online'&&pid(original.pid));
  const stopped={...original,pid:0,status:'stopped'}, expected=before.map(p=>p===original?stopped:p);
  const normalized=rows=>rows.map(normalize).sort((a,b)=>a.pmId-b.pmId);
  if(!same(normalized(live),expected)||!same(normalized(confirmLive),expected))return unknown('runtime-not-exact');
  if(!Array.isArray(dump)||!same(normalize(recovery),original))return unknown('private-evidence-not-exact');
  const agrees=(rows,processes)=>{try{verify(rows,dump,{processes});return true;}catch{return false;}};
  if(agrees(live,expected)&&agrees(confirmLive,expected))return output('persisted','exact-stopped-registry-and-dump');
  const beforeStop=rows=>rows.map(p=>p.name===victimName?recovery:p);
  if(agrees(beforeStop(live),before)&&agrees(beforeStop(confirmLive),before))return output('not-persisted','exact-old-victim-dump');
  return unknown('persisted-registry-not-exact');
 }catch{return unknown('private-evidence-not-exact');}
}

// Use the original installed authenticated Unix peer transport, not PM2 CLI.
// The private cross-process pipe stays on the host. Its transient raw response
// is captured in this process only, and is never part of a public result/error.
const readBridge=`import importlib.util,json,os,socket,sys,time
try:
    fixed="/var/lib/faolla-online-code/${candidate}/scripts/release-toolchain-registry-capacity.py"
    spec=importlib.util.spec_from_file_location("faolla_standby_pm2_read",fixed)
    ctl=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(ctl)
    peer=ctl._control._peer
    inp=sys.stdin.buffer.read(256)
    req=json.loads(inp)
    if os.getuid()!=0 or set(req)!={"pid","startTicks"} or type(req["pid"]) is not int or req["pid"]<1: raise ValueError()
    expected=peer._read_daemon_identity(req["pid"])
    if expected["uid"]!=0 or expected["startTicks"]!=req["startTicks"] or expected["executable"]!="/usr/bin/node": raise ValueError()
    title="/proc/"+str(req["pid"])+"/cmdline"
    if peer._bounded_read(title,1024).rstrip(b"\\0")!=b"PM2 v6.0.14: God Daemon (/root/.pm2)": raise ValueError()
    path="/root/.pm2/rpc.sock"
    deadline=time.monotonic()+5
    proof=peer._path_chain(path,0)
    with socket.socket(socket.AF_UNIX,socket.SOCK_STREAM) as conn:
        peer._timeout(conn,deadline)
        conn.connect(path)
        session=ctl.RegistryCapacitySession(conn,expected,path,proof,deadline)
        if session.call("getVersion",{})!="6.0.14": raise ValueError()
        rows=session.call("getMonitorData",{})
        if type(rows) is not list or not 1<=len(rows)<=128: raise ValueError()
        session.verify()
        if peer._bounded_read(title,1024).rstrip(b"\\0")!=b"PM2 v6.0.14: God Daemon (/root/.pm2)": raise ValueError()
    sys.stdout.write(json.dumps(rows,ensure_ascii=False,allow_nan=False,separators=(",",":")))
except BaseException:
    sys.exit(1)
`;

const statFields=['dev','ino','uid','mode','nlink','size','mtimeNs','ctimeNs','birthtimeNs'];
const ident=path=>{const stat=fs.lstatSync(path,{bigint:true});return statFields.map(k=>String(stat[k]));};
function safeSource(file){
 for(let p=file;;p=dirname(p)){
  const s=fs.lstatSync(p);need(s.uid===0&&!(s.mode&0o022)&&!s.isSymbolicLink()&&fs.realpathSync(p)===p&&
   (p===file?s.isFile()&&s.nlink===1:s.isDirectory()));if(p==='/')return file;
 }
}
function absent(path){try{fs.lstatSync(path);return false;}catch(e){if(e.code==='ENOENT')return true;throw e;}}
function verifyPeerSources(){
 return Object.entries(peerFiles).map(([name,sha])=>{
  const file=safeSource(tools+name),first=ident(file);
  need(digest(fs.readFileSync(file))===sha&&same(ident(file),first));return first;
 });
}
function verifyUnusedPort(){
 const allowed=['/usr/sbin/ss','/usr/bin/ss'];
 const entry=allowed.find(name=>!absent(name));need(entry);
 const executable=fs.realpathSync(entry);need(allowed.includes(executable));safeSource(executable);
 const r=spawnSync(executable,['-H','-ltn','sport','=',':3108'],{cwd:'/',shell:false,
  env:{PATH:'/usr/bin:/bin',LANG:'C',LC_ALL:'C'},stdio:['ignore','pipe','pipe'],encoding:'utf8',timeout:3000,maxBuffer:16384});
 need(r.status===0&&!r.signal&&!r.error&&r.stderr===''&&!r.stdout.trim());
}
function verifyPid(record){
 need(pid(record?.pid)&&record.uid===0&&/^\d+$/.test(record.startTicks));
 const name='/proc/'+record.pid, start=fs.readFileSync(name+'/stat','utf8');
 const parts=start.slice(start.lastIndexOf(')')+2).split(/\s+/);
 need(fs.lstatSync(name).uid===0&&parts[0]!=='Z'&&parts[19]===record.startTicks);
}

// Explicit export only; the verified files can be streamed via stdin in the
// original exact source cwd, with no install, temporary file, env or CLI flags.
async function observeCardStandbyState({assertHeld,progress,standalone}){
  need(process.platform==='linux'&&process.getuid?.()===0&&process.execPath==='/usr/bin/node'&&(!standalone||process.cwd()===source));
  assertHeld();
  const [{bookingHostRead:read},{ownedReleasePath:owned},{retentionCanonicalText:canonical,retentionHash},
   {normalizeResurrectedRetirementProcess:normalize},{assertOnlineRetentionPersistedProcesses:verify},
   {captureTrustedPython,verifyTrustedPython}]=await Promise.all([
   'booking-handoff-host-io.mjs','release-toolchain-source.mjs','online-release-retention-policy.mjs',
   'release-toolchain-process-observation.mjs','online-release-retention-writer.mjs',
   'production-maintenance-trusted-python.mjs'].map(file=>import(safeSource(tools+file))));
  const peerSourceFacts=verifyPeerSources();
  assertHeld();progress('evidence');
  const file={head:retention+'.head.json',prior:retention+'/000082/certificate.json',
   before:tail+'/before.json',prepared:tail+'/prepared.json',recovery:tail+'/recovery-pm2.json',
   active:release+'/active.json',completion:app+'/'+baseline+'/completed.json',dump:pm+'/dump.pm2',daemon:pm+'/pm2.pid'};
  const objects=Object.values(file), stamps=()=>[...objects,operation,tail].map(ident), start=stamps();
  const text=Object.fromEntries(Object.entries(file).map(([k,p])=>[k,read(p,{privateMode:!['dump','daemon'].includes(k)})]));
  const json=Object.fromEntries(Object.entries(text).filter(([k])=>k!=='daemon').map(([k,v])=>[k,JSON.parse(v)]));
  const {head,prior,before,prepared,recovery,active,completion,dump}=json;
  for(const field of ['head','prior','before','prepared','recovery'])need(text[field]===canonical(json[field]));
  const contextKeys=['kind','sequence','previousSha256','legacySha256','rollingHeadSha256','rollingHistorySha256',
   'toolRevision','active','rollback','victim','rollbackProof','bookingHandoff','workerRelease','hostReboot','applicationRelease'];
  const expectedPrepared={version:2,policy:before.policy,status:'prepared',beforeSha256:digest(text.before),
   recoverySha256:digest(text.recovery),preparedAt:prepared.preparedAt};
  for(const key of contextKeys)if(Object.hasOwn(before,key))expectedPrepared[key]=before[key];
  need(same(prepared,expectedPrepared)&&same(Object.keys(recovery).sort(),['process','version']));
  const unchanged=()=>{
   assertHeld();
   need(same(start,stamps())&&absent(retention+'.head.json.pending')&&
    absent(release+'/'+candidate)&&absent(app+'/'+candidate));
   need(owned(operation,{directory:true,privateMode:true}).birthtime.toISOString()===lockBorn&&
    fs.readdirSync(operation).length===0&&owned(tail,{directory:true,privateMode:true})&&
    same(fs.readdirSync(tail).sort(),['before.json','prepared.json','recovery-pm2.json']));
   need(absent('/proc/'+before.victim.process.pid));verifyUnusedPort();
   for(const name of [before.active.process.name,before.rollback.process.name,worker])
    verifyPid(before.identityProofs.find(x=>x.name===name));
   assertHeld();
  };
  need(head.sequence===82&&prior.sequence===82&&retentionHash(prior)===head.headSha256&&
   before.sequence===83&&before.previousSha256===head.headSha256&&before.toolRevision===candidate&&before.kind==='retire'&&
   prior.active.target===baseline&&before.active.target===baseline&&active.target===baseline&&same(active,before.activeFile)&&
   completion.target===baseline&&completion.proof.certificateSha256===head.headSha256&&
   prior.rollback.target===rollback&&before.rollback.target===rollback&&same(prior.active,before.active)&&same(prior.rollback,before.rollback)&&
   same(prior.processes,before.processes)&&before.victim.target===victim&&before.victim.process.name===victimName&&
   before.victim.process.port===3108&&same(before.victim.process,before.processes.find(p=>p.name===victimName))&&
   prepared.status==='prepared'&&prepared.kind==='retire'&&prepared.sequence===83&&prepared.toolRevision===candidate&&
   prepared.previousSha256===head.headSha256&&prepared.beforeSha256===digest(text.before)&&prepared.recoverySha256===digest(text.recovery)&&
   iso(prepared.preparedAt)&&recovery.version===2&&/^[1-9][0-9]{0,9}\n?$/.test(text.daemon)&&Number(text.daemon.trim())===before.daemon.fact.pid&&
   before.daemon.fact.executable==='/usr/bin/node');
  const live=()=>{
   assertHeld();
   verifyPid(before.daemon.fact);const python=captureTrustedPython();
   const run=spawnSync(python.target.path,['-I','-S','-B','-c',readBridge],{cwd:'/',shell:false,env:{PATH:'/usr/bin:/bin',LANG:'C',LC_ALL:'C'},
    input:JSON.stringify({pid:before.daemon.fact.pid,startTicks:before.daemon.fact.startTicks}),stdio:['pipe','pipe','pipe'],
    encoding:'utf8',timeout:6500,killSignal:'SIGKILL',maxBuffer:6*1024**2});
   verifyTrustedPython(python);verifyPid(before.daemon.fact);need(same(verifyPeerSources(),peerSourceFacts));
   need(run.status===0&&!run.signal&&!run.error&&run.stderr==='');assertHeld();return JSON.parse(run.stdout);
  };
  const freshness=()=>{
   progress('runtime');unchanged();
   progress('rpc');const first=live();
   progress('runtime');unchanged();
   progress('rpc');const confirmLive=live();
   progress('runtime');unchanged();
   const classification=classifyCardStandbyPersistence({before:before.processes,live:first,confirmLive,dump,recovery:recovery.process},{normalize,verify});
   return {classification,rows:confirmLive};
  };
  const fresh=freshness();
  if(standalone)return fresh.classification;
  need(fresh.classification.classification==='persisted');
  const files=Object.fromEntries(Object.keys(file).map((key,i)=>[key,{identity:Object.fromEntries(statFields.map((f,j)=>[f,start[i][j]])),sha256:digest(text[key])}]));
  // Internal capability object, not JSON evidence. Private bytes can be used
  // only via an explicitly named getter and never reach enumerable output.
  const internal=Object.freeze(Object.defineProperties({}, {
   before:{get:()=>structuredClone(before)},prepared:{get:()=>structuredClone(prepared)},recovery:{get:()=>structuredClone(recovery)},
   fileProof:{get:()=>structuredClone({files,operation:Object.fromEntries(statFields.map((f,i)=>[f,start.at(-2)[i]])),
    tail:Object.fromEntries(statFields.map((f,i)=>[f,start.at(-1)[i]])),headSha256:head.headSha256})},
   revalidate:{value:()=>{const result=freshness();need(result.classification.classification==='persisted');}},
   readPm2:{value:()=>{const result=freshness();need(result.classification.classification==='persisted');return {rows:result.rows,dump:structuredClone(dump)};}},
  }));
  return internal;
}

export async function diagnoseCardStandbyPersistenceOnHost(){
 let stage='assets';
 try{
  return await observeCardStandbyState({assertHeld:()=>{},progress:value=>{stage=value;},standalone:true});
 }catch{return unknown('host-'+stage+'-not-exact');}
}

// Used only with the incident recovery controller's own in-process lock
// assertion. This function never mints, acquires, moves, or releases a lock.
export async function collectCardStandbyPrivateState({assertHeld}){
 need(typeof assertHeld==='function');
 return observeCardStandbyState({assertHeld,progress:()=>{},standalone:false});
}
