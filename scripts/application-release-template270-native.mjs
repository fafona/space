// Fixed managed prebuild-failure closure. No process control, route mutation,
// database access, target/path overrides, or supplied observation is accepted.
import * as fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {TEMPLATE270_NATIVE as P,TEMPLATE270_NATIVE_FILES as FILES,nativeNeed as need,nativeDigest,
 assertTemplate270NativeObservation,assertTemplate270NativeReceipt,template270NativeStable} from './application-release-template270-native-policy.mjs';
import {assertNoTemplate270Reference as noReference,sampleTemplate270Processes,assertTemplate270ProcessEnvironment} from './application-release-template270-native-proc.mjs';
import {hashTemplate270File,hashTemplate270Dependencies,template270ReceiptStorage} from './application-release-template270-native-files.mjs';
import {template270Canonical} from './ordinary-unpublished-template-closure-policy.mjs';
import {readTemplate270NativeHistoryContext,withTemplate270OrdinaryHistoryWindow} from './ordinary-unpublished-template-occupied-history-gate.mjs';
import {assertOnlineToolOwnedPath,withOnlineToolPreparationLocks,createOnlineReleaseToolPlan,verifyOrdinaryHistoryBootstrap} from './prepare-online-release-tool.mjs';
import {inspectPinnedExecutionSource,parseSourceTree,sourceGit,collectRemoteReleaseReview,assertReviewFresh} from './release-toolchain-source.mjs';
import {captureApplicationHistoryObservation} from './application-release-history-observation.mjs';
import {collectFormalBookingPm2Registry} from './application-release-template270-native-pm2.mjs';
import {normalizeResurrectedRetirementProcess as normalizeProcess} from './release-toolchain-process-observation.mjs';
import {inspectOnlineRetentionWindow,retentionHash} from './online-release-retention-policy.mjs';
import {assertOnlineRetentionPersistedProcesses} from './online-release-retention-writer.mjs';
import {latestBookingVerifierCertificate,REBOOT_WORKER_NAME} from './release-toolchain-host-reboot-contract.mjs';
import {assertBookingAtomicWorkerGate,assertBookingAtomicWorkerEnvironment} from './booking-atomic-worker.mjs';
import {assertBookingWorkerExecutionRevision} from './release-toolchain-worker-release-contract.mjs';
import {captureProcessFact} from './application-release-template270-native-process.mjs';
import {assertSameNodeProcess} from './release-toolchain-process-identity.mjs';
import {TEMPLATE270_PUBLISHER_PROPERTIES,template270PublisherJob,assertTemplate270PublisherJob,
 TEMPLATE270_UNIT_INVENTORY_ARGS,TEMPLATE270_UNIT_DECLARATION_PROPERTIES,template270UnitInventory} from './application-release-template270-native-job.mjs';
import {bookingHostRun} from './booking-handoff-host-io.mjs';
import {WEB_RELEASE_PROXY,WEB_RELEASE_FILES} from './web-presentation-release-policy.mjs';
const APP='/www/wwwroot/merchant-space',ROOT='/var/lib/faolla-online-release',MAINTENANCE='/var/lib/faolla-maintenance/merchant-space';
const SOURCE=path.dirname(path.dirname(fileURLToPath(import.meta.url))),RECEIPT=P.terminal+'/closed.json',PREPARED=P.terminal+'.preparing';
const hash=b=>createHash('sha256').update(b).digest('hex');
const equal=(a,b,c)=>need(isDeepStrictEqual(a,b),c);
// Diagnostic-only state never enters a receipt or grants a history capability.
// Keep the full comparison below; missing/broken diagnostics still refuse.
const observationDiagnostics=new WeakMap(),failureDiagnostics=new WeakMap();
const DIAGNOSTIC_BYTES=16384,DIAGNOSTIC_RECORDS=20000,DIAGNOSTIC_CHANGES=128;
const COMPARISON_CODES=['observation_changed','recovery_observation_changed','post_prepare_observation_changed'];
const STABLE_FIELDS=['kind','target','baseline','bootId','artifacts','sourceRevision','sourceInventorySha256','sourceHead',
 'prebuildFailure','buildAbsent','managedReferencesAbsent','scope','window','owner','sockets','declarations'];
const WINDOW_FIELDS=['active','rollback','head','activeState','rollbackState','processes','saved','worker','phase','maintenanceEnded'];
const OWNER_FIELDS=['target','directory','name','buildId','stateSha256','pid','birth','identity','environment'];
const PROPERTY_FIELDS=[...new Set([...TEMPLATE270_UNIT_DECLARATION_PROPERTIES,...TEMPLATE270_PUBLISHER_PROPERTIES])];
const digestField=value=>nativeDigest({present:value!==undefined,value:value===undefined?null:value});
const diagnosticHash=value=>typeof value==='string'&&/^[a-f0-9]{64}$/u.test(value);
function commandCategory(args){
 if(isDeepStrictEqual(args,['list-jobs','--no-legend','--no-pager']))return 'jobs';
 if(isDeepStrictEqual(args,['list-units','--all','--plain','--no-legend','--no-pager','--type=service,timer,path,socket']))return 'unit-list';
 if(isDeepStrictEqual(args,TEMPLATE270_UNIT_INVENTORY_ARGS))return 'unit-ids';
 if(args[0]==='show'&&args.at(-1)==='--property='+TEMPLATE270_UNIT_DECLARATION_PROPERTIES.join(','))return 'unit-properties';
 if(args[0]==='show'&&args.at(-1)==='--property='+TEMPLATE270_PUBLISHER_PROPERTIES.join(','))return 'publisher';
 return 'other';
}
// Pure hashing helpers for diagnostics. They cannot associate caller facts
// with an observation or mint the private Error mark consumed by the CLI.
export function template270NativeCommandProjection(args,text){
 const result={records:[],parseComplete:true,omittedBlocks:0,omittedComponents:0};
 if(!['unit-properties','publisher'].includes(commandCategory(args)))return result;
 need(typeof text==='string'&&Buffer.byteLength(text)<=32*1024**2,'diagnostic_shape');
 const allowed=new Set(args.slice(1).filter(value=>/^[A-Za-z0-9@_.:\\-]+\.(?:service|timer|path|socket)$/u.test(value))),seen=new Set();
 for(const block of text.split(/\n\n+/u).filter(Boolean)){
  const lines=block.split('\n').filter(Boolean),ids=lines.filter(line=>line.startsWith('Id='));
  // Ambiguous blocks stay covered by the complete raw command hash.
  if(ids.length!==1||!allowed.has(ids[0].slice(3))||seen.has(ids[0].slice(3))||lines.length>DIAGNOSTIC_RECORDS){
   result.parseComplete=false;result.omittedBlocks++;continue;
  }
  seen.add(ids[0].slice(3));
  const unitSha256=hash(ids[0].slice(3)),fields=new Map();
  for(const line of lines){
   const at=line.indexOf('='),name=at>0&&PROPERTY_FIELDS.includes(line.slice(0,at))?line.slice(0,at):'other';
   if(!fields.has(name))fields.set(name,[]);
   fields.get(name).push(hash(name==='other'?line:line.slice(at+1)));
  }
  for(const [name,values]of fields){
   if(result.records.length>=DIAGNOSTIC_RECORDS){result.parseComplete=false;result.omittedComponents++;continue;}
   result.records.push({key:'s:'+unitSha256+':'+name,sha256:nativeDigest(values)});
  }
 }
 if(seen.size!==allowed.size)result.parseComplete=false;
 return result;
}
export function template270NativeDeclarationProjection(records,properties={records:[],parseComplete:true,omittedBlocks:0,omittedComponents:0}){
 need(Array.isArray(records)&&records.length<=DIAGNOSTIC_RECORDS&&Array.isArray(properties.records),'diagnostic_shape');
 const slots=new Map(),entries=records.map(record=>{
  let key;
  if(record[0]==='/usr/bin/systemctl'&&Array.isArray(record[1])){
   const category=commandCategory(record[1]),slot=slots.get(category)??0;slots.set(category,slot+1);need(slot<128,'diagnostic_shape');
   key='c:'+category+':'+slot;
  }else if(record[0]==='current-publisher')key='p:current-publisher';
  else{
   need(typeof record[0]==='string','diagnostic_shape');
   const kind=Array.isArray(record[1])?'directory':['absent','masked','no-jobs'].includes(record[1])?record[1]:diagnosticHash(record[1])?'file':'other';
   const file=WEB_RELEASE_FILES.includes(record[0])?WEB_RELEASE_PROXY+'/'+record[0]:record[0];
   key='f:'+hash(file)+':'+kind;
  }
  return {key,sha256:nativeDigest(record)};
 });
 const kept=properties.records.slice(0,DIAGNOSTIC_RECORDS),all=[...entries,...kept];
 return {sequenceKeysSha256:nativeDigest(all.map(record=>record.key)),recordSequenceSha256:nativeDigest(all),records:all,
  parseComplete:properties.parseComplete,omittedBlocks:properties.omittedBlocks,
  omittedComponents:properties.omittedComponents+Math.max(0,properties.records.length-kept.length)};
}
function diagnosticRecordKey(key){
 if(typeof key!=='string')throw Error('diagnostic_shape');
 let match=/^c:(jobs|unit-list|unit-ids|unit-properties|publisher|other):(0|[1-9][0-9]{0,2})$/u.exec(key);
 if(match&&Number(match[2])<128)return {category:'command',command:match[1],slot:Number(match[2])};
 match=/^f:([a-f0-9]{64}):(directory|absent|masked|no-jobs|file|other)$/u.exec(key);
 if(match)return {category:'filesystem',pathSha256:match[1],recordType:match[2]};
 match=/^s:([a-f0-9]{64}):([A-Za-z]+)$/u.exec(key);
 if(match&&(PROPERTY_FIELDS.includes(match[2])||match[2]==='other'))return {category:'systemd-property',unitSha256:match[1],property:match[2]};
 if(key==='p:current-publisher')return {category:'publisher-processes'};
 throw Error('diagnostic_shape');
}
export function template270NativeDeclarationDifference(before,after){
 const group=value=>{
  need(value&&diagnosticHash(value.sequenceKeysSha256)&&diagnosticHash(value.recordSequenceSha256)&&Array.isArray(value.records)&&value.records.length<=DIAGNOSTIC_RECORDS*2&&
   typeof value.parseComplete==='boolean'&&Number.isSafeInteger(value.omittedBlocks)&&value.omittedBlocks>=0&&
   Number.isSafeInteger(value.omittedComponents)&&value.omittedComponents>=0,'diagnostic_shape');
  const result=new Map();for(const record of value.records){diagnosticRecordKey(record.key);need(diagnosticHash(record.sha256),'diagnostic_shape');
   if(!result.has(record.key))result.set(record.key,[]);result.get(record.key).push(record.sha256);}
  return result;
 };
 const a=group(before),b=group(after),changes=[];let omittedChanges=0;
 for(const key of [...new Set([...a.keys(),...b.keys()])].sort()){
  const left=a.get(key)??[],right=b.get(key)??[];if(isDeepStrictEqual(left,right))continue;
  if(changes.length>=DIAGNOSTIC_CHANGES){omittedChanges++;continue;}
  changes.push({...diagnosticRecordKey(key),change:left.length===0?'added':right.length===0?'removed':'changed',
   beforeCount:left.length,afterCount:right.length,beforeSha256:nativeDigest(left),afterSha256:nativeDigest(right)});
 }
 return {available:true,parseComplete:before.parseComplete&&after.parseComplete,
  orderChanged:before.sequenceKeysSha256!==after.sequenceKeysSha256,beforeOrderSha256:before.sequenceKeysSha256,afterOrderSha256:after.sequenceKeysSha256,
  recordSequenceChanged:before.recordSequenceSha256!==after.recordSequenceSha256,
  beforeRecordsSha256:before.recordSequenceSha256,afterRecordsSha256:after.recordSequenceSha256,
  omittedBlocks:before.omittedBlocks+after.omittedBlocks,omittedComponents:before.omittedComponents+after.omittedComponents,omittedChanges,changes};
}
export function template270NativeStableDifference(before,after,code,{beforeDeclarations:a,afterDeclarations:b}={}){
 need(COMPARISON_CODES.includes(code),'diagnostic_reason');
 const fields=[],add=(field,a,b)=>{if(!isDeepStrictEqual(a,b))fields.push({field,beforeSha256:digestField(a),afterSha256:digestField(b)});};
 for(const field of STABLE_FIELDS)add(field,before[field],after[field]);
 for(const [parent,names]of [['window',WINDOW_FIELDS],['owner',OWNER_FIELDS]])for(const field of names)add(parent+'.'+field,before[parent]?.[field],after[parent]?.[field]);
 const artifactFiles=Object.keys(FILES);
 for(const [slot,file]of artifactFiles.entries())for(const field of ['sha256','identity'])add('artifacts.'+slot+'.'+field,before.artifacts?.[file]?.[field],after.artifacts?.[file]?.[field]);
 const other=(value,names)=>Object.fromEntries(Object.keys(value??{}).filter(key=>!names.includes(key)).map(key=>[key,value[key]]));
 const unknown=value=>[other(value,STABLE_FIELDS),other(value.window,WINDOW_FIELDS),other(value.owner,OWNER_FIELDS),
  other(value.artifacts,artifactFiles),artifactFiles.map(file=>other(value.artifacts?.[file],['sha256','identity'])),
  value.sockets?.map(socket=>other(socket,['family','netns','inode','pid','birth','port']))];
 add('other',unknown(before),unknown(after));
 const report={kind:'template270-native-observation-difference-v1',reason:code,beforeSha256:nativeDigest(before),afterSha256:nativeDigest(after),
  changedFields:fields.map(value=>value.field),fieldDigests:fields,omittedFieldDigests:0,
  declarations:before.declarations===after.declarations?{changed:false}:a&&b?{changed:true,...template270NativeDeclarationDifference(a,b)}:{changed:true,available:false}};
 let text=JSON.stringify(report);
 while(Buffer.byteLength(text)>DIAGNOSTIC_BYTES){
  if(report.declarations.changes?.length){report.declarations.changes.pop();report.declarations.omittedChanges++;}
  else if(report.fieldDigests.length){report.fieldDigests.pop();report.omittedFieldDigests++;}
  else throw Error('diagnostic_size');
  text=JSON.stringify(report);
 }
 return text;
}
export function assertTemplate270NativeStable(before,after,code){
 need(COMPARISON_CODES.includes(code),'diagnostic_reason');
 const first=template270NativeStable(before),second=template270NativeStable(after);
 if(isDeepStrictEqual(first,second))return;
 const error=new Error('template270_native_'+code);
 try{failureDiagnostics.set(error,template270NativeStableDifference(first,second,code,
  {beforeDeclarations:observationDiagnostics.get(before),afterDeclarations:observationDiagnostics.get(after)}));}
 catch{failureDiagnostics.set(error,JSON.stringify({kind:'template270-native-observation-difference-v1',reason:code,diagnosticUnavailable:true}));}
 throw error;
}
export function template270NativeFailureDiagnostic(error){return failureDiagnostics.get(error)??null;}
const identity=s=>['dev','ino','mode','uid','nlink','size','mtimeNs','ctimeNs'].map(k=>String(s[k])).join(':');
const exists=file=>{try{fs.lstatSync(file);return true;}catch(e){if(e.code==='ENOENT')return false;throw e;}};
const git=(directory,args)=>sourceGit(directory,args).toString('utf8').trim();
function trustedCommands(work){
 assertOnlineToolOwnedPath('/usr/bin/git','file');const before=process.env.PATH;process.env.PATH='/usr/bin:/bin';
 try{return work();}finally{if(before===undefined)delete process.env.PATH;else process.env.PATH=before;}
}
const stableFact=fact=>{
 assertSameNodeProcess(fact,fact);
 const fields=fact.processIdentity.split(':');
 return {...fact,processIdentity:{dev:fields[0],size:'0',nlink:fields[5],uid:fields[6],mode:fields[7]}};
};
function readOwned(file,privateMode=true){
 assertOnlineToolOwnedPath(file,'file');const before=fs.lstatSync(file,{bigint:true});
 need(before.nlink===1n&&before.size<=32n*1024n**2n&&(!privateMode||(before.mode&0o777n)===0o600n),'file_shape');
 const fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
 try{
  equal(identity(fs.fstatSync(fd,{bigint:true})),identity(before),'file_replaced');
  const bytes=fs.readFileSync(fd);need(BigInt(bytes.length)===before.size,'file_changed');
  equal(identity(fs.fstatSync(fd,{bigint:true})),identity(before),'file_changed');equal(identity(fs.lstatSync(file,{bigint:true})),identity(before),'file_replaced');
  return {bytes,identity:identity(before),sha256:hash(bytes)};
 }finally{fs.closeSync(fd);}
}
const json=file=>JSON.parse(readOwned(file).bytes.toString('utf8'));
function exactDirectory(directory,names){
 assertOnlineToolOwnedPath(directory);need((fs.lstatSync(directory).mode&0o777)===0o700,'private_directory');
 equal(fs.readdirSync(directory).sort(),[...names].sort(),'directory_inventory');
}
function source(context){
 need(process.platform==='linux'&&process.getuid?.()===0&&process.execPath==='/usr/bin/node'&&
  !process.execArgv.length&&!process.env.NODE_OPTIONS&&!process.env.NODE_PATH,'invocation');
 const revision=git(SOURCE,['rev-parse','HEAD']);need(revision===context.target,'source_context');
 if(SOURCE==='/var/lib/faolla-online-code/'+revision)return inspectPinnedExecutionSource({revision,directory:SOURCE});
 need(SOURCE==='/var/lib/faolla-online-bootstrap/'+revision&&context.lane==='tool-preparation','source_path');
 verifyOrdinaryHistoryBootstrap(createOnlineReleaseToolPlan(revision),SOURCE+'/scripts/prepare-online-release-tool.mjs');
 const rows=parseSourceTree(sourceGit(APP,['ls-tree','-r','-z',revision]));
 return {revision,inventorySha256:nativeDigest(rows)};
}
function candidateSource(state){
 assertOnlineToolOwnedPath(P.directory);
 need(git(P.directory,['rev-parse','HEAD'])===P.target&&git(P.directory,['rev-parse','--abbrev-ref','HEAD'])==='HEAD'&&
  !git(P.directory,['status','--porcelain=v1','--untracked-files=all']),'candidate_source');
 const rows=parseSourceTree(sourceGit(APP,['ls-tree','-r','-z',P.target])),allowed=new Set(['.git','node_modules','.env.local']);
 let total=0;for(const row of rows){
  const file=P.directory+'/'+row.file,read=hashTemplate270File(file,{gitBlob:true});total+=read.bytes;need(total<=8*1024**3,'candidate_bytes');
  need(read.digest===row.oid&&Boolean(read.mode&0o111)===(row.mode==='100755'),'candidate_blob_changed');const parts=row.file.split('/');while(parts.length){allowed.add(parts.join('/'));parts.pop();}
 }
 const walk=(folder,prefix='')=>{for(const entry of fs.readdirSync(folder,{withFileTypes:true})){
  const rel=prefix+entry.name;need(allowed.has(rel)&&!entry.isSymbolicLink(),'candidate_unexpected_entry');
  if(entry.isDirectory()&&!['.git','node_modules'].includes(rel))walk(folder+'/'+entry.name,rel+'/');
 }};
 walk(P.directory);need(!exists(P.directory+'/.next'),'build_output_present');
 need(hashTemplate270Dependencies(P.directory+'/node_modules')===state.applicationDependenciesSha256,'dependencies_changed');
 for(const [file,pin]of [['scripts/online-traffic-release.mjs',P.originalController],['scripts/application-release-publish.mjs',P.originalPublisher]])
  need(hash(sourceGit(APP,['show',P.target+':'+file]))===pin,'historical_ordering_changed');
 const log=readOwned(P.publication+'/'+P.attempt+'/stage.log').bytes.toString('utf8');
 for(const [key,value]of [['tests',176],['pass',165],['fail',11],['cancelled',0],['skipped',0]])
  need(new RegExp('^# '+key+' '+value+'\\r?$','m').test(log),'focused_test_diagnostic');
 need(log.includes('online_focused_tests')&&log.includes('online_command_failed')&&!/online_build_started|npm run build|next build|faolla-attendance-build-/u.test(log),'prebuild_journal');
}
function artifacts(){
 const values={};for(const [file,pin]of Object.entries(FILES)){const value=readOwned(file);need(value.sha256===pin,'original_artifact_changed');values[file]={sha256:value.sha256,identity:value.identity};}
 exactDirectory(P.operation,Object.keys(FILES).filter(f=>path.posix.dirname(f)===P.operation).map(f=>path.posix.basename(f)));
 exactDirectory(P.publication,[P.attempt,...Object.keys(FILES).filter(f=>path.posix.dirname(f)===P.publication).map(f=>path.posix.basename(f))]);
 exactDirectory(P.publication+'/'+P.attempt,Object.keys(FILES).filter(f=>path.posix.dirname(f)===P.publication+'/'+P.attempt).map(f=>path.posix.basename(f)));
 return values;
}
function declarations(context,baseline){
 const records=[],properties={records:[],parseComplete:true,omittedBlocks:0,omittedComponents:0};let diagnosticUnavailable=false;
 const observe=(name,args)=>{const text=bookingHostRun(name,args);noReference(text);records.push([name,args,hash(text)]);
  try{
   const next=template270NativeCommandProjection(args,text),kept=next.records.slice(0,DIAGNOSTIC_RECORDS-properties.records.length);
   properties.records.push(...kept);properties.parseComplete&&=next.parseComplete&&kept.length===next.records.length;
   properties.omittedBlocks+=next.omittedBlocks;properties.omittedComponents+=next.omittedComponents+next.records.length-kept.length;
  }catch{diagnosticUnavailable=true;}return text;};
 // Queued services can otherwise wait for our locks and start after close.
 const jobArgs=['list-jobs','--no-legend','--no-pager'],jobs=observe('/usr/bin/systemctl',jobArgs),job=template270PublisherJob(jobs,context);
 let verifyPublisher=()=>equal(bookingHostRun('/usr/bin/systemctl',jobArgs),jobs,'publisher_job_changed');
 if(job){
  context.recheck();const caller=captureProcessFact(process.pid),parent=captureProcessFact(caller.parentPid);
  need(caller.parentPid===process.ppid,'publisher_ancestry');
  const readGroup=pid=>fs.readFileSync('/proc/'+pid+'/cgroup','utf8'),callerCgroup=readGroup(caller.pid),parentCgroup=readGroup(parent.pid);
  const unitArgs=['show',job.unit,'--no-pager','--all','--property='+TEMPLATE270_PUBLISHER_PROPERTIES.join(',')],unitText=observe('/usr/bin/systemctl',unitArgs);
  assertTemplate270PublisherJob({context,baseline,source:SOURCE,jobs,unitText,caller,parent,callerCgroup,parentCgroup});
  verifyPublisher=()=>{
   assertSameNodeProcess(captureProcessFact(caller.pid),caller);assertSameNodeProcess(captureProcessFact(parent.pid),parent);
   equal(readGroup(caller.pid),callerCgroup,'publisher_cgroup_changed');equal(readGroup(parent.pid),parentCgroup,'publisher_cgroup_changed');
   equal(bookingHostRun('/usr/bin/systemctl',jobArgs),jobs,'publisher_job_changed');equal(bookingHostRun('/usr/bin/systemctl',unitArgs),unitText,'publisher_unit_changed');context.recheck();
  };verifyPublisher();
  records.push(['current-publisher',stableFact(caller),stableFact(parent),callerCgroup,parentCgroup]);
 }
 // show replaces multiline string values with [unprintable]. Keep the old
 // complete listing scan/hash for Description references; never parse its rows.
 observe('/usr/bin/systemctl',['list-units','--all','--plain','--no-legend','--no-pager','--type=service,timer,path,socket']);
 // D-Bus enumeration order is not authority. Preserve the complete sorted
 // inventory without retaining a second, unstable hash of the raw Id order.
 const inventory=template270UnitInventory(bookingHostRun('/usr/bin/systemctl',TEMPLATE270_UNIT_INVENTORY_ARGS)),units=inventory.units;
 records.push(['/usr/bin/systemctl',TEMPLATE270_UNIT_INVENTORY_ARGS,inventory.sha256]);
 for(let i=0;i<units.length;i+=48)observe('/usr/bin/systemctl',['show',...units.slice(i,i+48),
  '--property='+TEMPLATE270_UNIT_DECLARATION_PROPERTIES.join(',')]);
 let entries=0;
 const walk=(folder,depth=0)=>{
  if(!exists(folder)){records.push([folder,'absent']);return;}
  need(depth<12&&++entries<16000,'declaration_limit');const st=fs.lstatSync(folder);
  if(st.isSymbolicLink()){
   const destination=fs.realpathSync(folder);noReference(destination);
   // systemd's explicit disabled-unit link has no executable definition.
   if(destination==='/dev/null'){records.push([folder,'masked']);return;}
   need(destination.startsWith('/etc/')||destination.startsWith('/usr/')||destination.startsWith('/run/'),'declaration_link');walk(destination,depth+1);return;
  }
  assertOnlineToolOwnedPath(folder,st.isDirectory()?'directory':'file');
  if(st.isDirectory()){const names=fs.readdirSync(folder).sort();records.push([folder,names]);for(const n of names)walk(folder+'/'+n,depth+1);}
  else{const r=readOwned(folder,false);noReference(r.bytes);records.push([folder,r.sha256]);}
 };
 for(const dir of ['/etc/systemd/system','/run/systemd/system','/run/systemd/transient','/run/systemd/generator','/run/systemd/generator.early','/run/systemd/generator.late',
  '/etc/crontab','/etc/cron.d','/etc/cron.hourly','/etc/cron.daily','/etc/cron.weekly','/etc/cron.monthly','/var/spool/cron'])walk(dir);
 // Do not execute at jobs or recursively infer arbitrary wrapper semantics.
 for(const dir of ['/var/spool/at','/var/spool/atjobs'])if(exists(dir)){
  const visit=folder=>{for(const n of fs.readdirSync(folder)){const f=folder+'/'+n,s=fs.lstatSync(f);need(!s.isSymbolicLink(),'at_queue_link');
   if(s.isDirectory())visit(f);else need(n==='.SEQ'&&s.isFile(),'queued_at_job');}};visit(dir);records.push([dir,'no-jobs']);
 }
 for(const name of WEB_RELEASE_FILES){const r=readOwned(WEB_RELEASE_PROXY+'/'+name,false);noReference(r.bytes);records.push([name,r.sha256]);}
 verifyPublisher();
 const sha256=nativeDigest(records);let diagnostic=null;
 try{if(!diagnosticUnavailable)diagnostic=template270NativeDeclarationProjection(records,properties);}catch{/* Refusal decisions never depend on diagnostics. */}
 return {sha256,diagnostic};
}
function retainedWindow(snapshot){
 const historyObservation=captureApplicationHistoryObservation(),history=historyObservation.history,current=snapshot.rows.map(normalizeProcess);
 noReference(snapshot.rows);
 const dumps=['/root/.pm2/dump.pm2','/root/.pm2/dump.pm2.bak'].map(f=>{const r=readOwned(f,false);noReference(r.bytes);return {sha256:r.sha256,value:JSON.parse(r.bytes)};});
 const persistedRows=snapshot.rows.map(r=>r.pid===undefined&&!Object.hasOwn(r,'pid')&&r.pm2_env?.status==='stopped'?{...r,pid:0}:r);
 assertOnlineRetentionPersistedProcesses(persistedRows,dumps[0].value,{processes:current.slice().sort((a,b)=>a.pmId-b.pmId)});
 const actual=json(ROOT+'/active.json');noReference(actual);
 const window=inspectOnlineRetentionWindow({history,actualActive:actual,current});need(window.phase==='stable','retention_window');
 const stateProof=entry=>{
  const value=readOwned(ROOT+'/'+entry.target+'/state.json'),state=JSON.parse(value.bytes);noReference({target:state.target,directory:state.directory,name:state.name});
  need(state.target===entry.target&&state.name===entry.name&&state.directory===entry.directory&&state.port===entry.port&&state.status==='active'&&state.applicationCompletion?.status==='completed','retained_state');
  need(git(entry.directory,['rev-parse','HEAD'])===entry.target&&readOwned(entry.directory+'/.next/BUILD_ID',false).bytes.toString().trim().length>0,'retained_build');
  const p=current.find(p=>p.name===entry.name),fact=captureProcessFact(p.pid);need(fact.uid===0&&fact.parentPid===snapshot.daemon.pid&&fact.cwd===entry.directory&&fact.executable==='/usr/bin/node','retained_process');
  assertTemplate270ProcessEnvironment(fs.readFileSync('/proc/'+p.pid+'/environ'),p);assertSameNodeProcess(captureProcessFact(p.pid),fact);
  return value.sha256;
 };
 const activeState=stateProof(window.active),rollbackState=stateProof(window.stableRollback),certificate=latestBookingVerifierCertificate(history);need(certificate,'worker_certificate');
 const worker=snapshot.rows.find(r=>r.name===(certificate.workerRelease?.priorWorker.name??REBOOT_WORKER_NAME));
 need(worker?.pid>0&&worker.pm2_env.status==='online'&&worker.pm2_env.pm_exec_path==='/var/lib/faolla-online-code/'+certificate.toolRevision+'/scripts/booking-atomic-worker.mjs','worker');
 assertBookingAtomicWorkerEnvironment(worker.pm2_env);
 const gateFile='/var/lib/faolla-booking-handoff/'+(certificate.workerRelease?.candidate??'f274ad615550c83717aa7af2ad32339608e6f8aa')+'/worker-enabled.json',gateRead=readOwned(gateFile),gate=JSON.parse(gateRead.bytes);
 assertBookingWorkerExecutionRevision({gate,history,toolRevision:certificate.toolRevision});assertBookingAtomicWorkerGate({gate,history,actualActive:actual,current,toolRevision:gate.toolRevision});
 const verifier=certificate.workerRelease??certificate.hostReboot;
 need(gateRead.sha256===verifier.gateSha256&&inspectPinnedExecutionSource({revision:certificate.toolRevision,directory:'/var/lib/faolla-online-code/'+certificate.toolRevision}).inventorySha256===(verifier.inventorySha256??verifier.sourceInventorySha256),'worker_source');
 const fact=captureProcessFact(worker.pid);need(fact.uid===0&&fact.parentPid===snapshot.daemon.pid,'worker_process');
 const workerEnvironment=assertTemplate270ProcessEnvironment(fs.readFileSync('/proc/'+worker.pid+'/environ'),current.find(p=>p.name===worker.name),assertBookingAtomicWorkerEnvironment);assertSameNodeProcess(captureProcessFact(worker.pid),fact);
 const maintenance=json(MAINTENANCE+'/state.json');need(maintenance.phase==='ended','maintenance');noReference(fs.realpathSync(APP+'.current'));
 historyObservation.finish();
 return {history,current,value:{active:actual.target,rollback:window.stableRollback.target,head:history.headSha256,activeState,rollbackState,
  processes:nativeDigest(current),saved:nativeDigest(dumps.map(d=>d.sha256)),worker:nativeDigest([certificate.toolRevision,gateRead.sha256,stableFact(fact),workerEnvironment]),phase:'stable',maintenanceEnded:true}};
}
function observe(token,stateText){return trustedCommands(()=>observeProtected(token,stateText));}
function observeProtected(token,stateText){
 const context=readTemplate270NativeHistoryContext(token,stateText),tool=source(context),bootId=fs.readFileSync('/proc/sys/kernel/random/boot_id','utf8').trim();
 const original=artifacts(),state=JSON.parse(stateText);equal(readOwned(P.operation+'/state.json').bytes.toString('utf8'),stateText,'state_changed');candidateSource(state);
 const snapshot=collectFormalBookingPm2Registry(),window=retainedWindow(snapshot),owner=window.current.find(p=>p.name===P.ownerName);
 need(owner?.status==='online'&&owner.cwd===P.ownerDirectory&&owner.port===P.port,'owner_registry');
 const ownerState=readOwned(ROOT+'/'+P.owner+'/state.json');need(ownerState.sha256===P.ownerStateSha256,'owner_state');
 const certified=window.history.entries.find(e=>e.kind==='converge'&&e.active.target===P.owner&&e.applicationRelease?.target===P.owner);
 need(certified&&JSON.parse(ownerState.bytes).applicationCompletion?.certificateSha256&&
  window.history.entries.some(e=>retentionHash(e)===JSON.parse(ownerState.bytes).applicationCompletion.certificateSha256),'owner_certificate');
 // The full validated history has already checked every replacement edge;
 // bind the latest certified process, including a legitimate reboot lineage.
 equal(window.history.entries.at(-1).processes.find(p=>p.name===P.ownerName),owner,'owner_certified_process');
 need(git(P.ownerDirectory,['rev-parse','HEAD'])===P.owner&&!git(P.ownerDirectory,['status','--porcelain=v1','--untracked-files=all'])&&
  readOwned(P.ownerDirectory+'/.next/BUILD_ID',false).bytes.toString().trim()===P.ownerBuild,'owner_build');
 const fact=captureProcessFact(owner.pid);need(fact.uid===0&&fact.parentPid===snapshot.daemon.pid&&fact.cwd===P.ownerDirectory&&fact.executable==='/usr/bin/node','owner_process');
 const ownerEnvironment=assertTemplate270ProcessEnvironment(fs.readFileSync('/proc/'+owner.pid+'/environ'),owner);
 const processes=sampleTemplate270Processes(fs),declaration=declarations(context,window.value.active);
 assertSameNodeProcess(captureProcessFact(owner.pid),fact);equal(collectFormalBookingPm2Registry().rows.map(normalizeProcess),window.current,'registry_changed');
 equal(artifacts(),original,'originals_changed');need(fs.readFileSync('/proc/sys/kernel/random/boot_id','utf8').trim()===bootId,'boot_changed');context.recheck();
 const value={kind:P.kind,target:P.target,baseline:P.baseline,bootId,artifacts:original,sourceRevision:tool.revision,sourceInventorySha256:tool.inventorySha256,
  lockWindowSha256:context.lockWindowSha256,sourceHead:P.target,prebuildFailure:true,buildAbsent:true,managedReferencesAbsent:true,scope:'exact-managed-preparation-only',window:window.value,
  owner:{target:P.owner,directory:P.ownerDirectory,name:P.ownerName,buildId:P.ownerBuild,stateSha256:P.ownerStateSha256,pid:owner.pid,birth:fact.startTicks,
   identity:nativeDigest([bootId,stableFact(fact)]),environment:ownerEnvironment},sockets:processes.sockets,declarations:declaration.sha256,processesScanned:processes.processes.length};
 assertTemplate270NativeObservation(value);if(declaration.diagnostic)observationDiagnostics.set(value,declaration.diagnostic);return value;
}
export function template270NativeReceiptPresent(){return exists(RECEIPT)||exists(P.terminal)||exists(PREPARED);}
function readReceipt(directory=P.terminal){
 exactDirectory(directory,['closed.json']);const r=readOwned(directory+'/closed.json'),value=JSON.parse(r.bytes);
 equal(r.bytes.toString('utf8'),template270Canonical(value)+'\n','receipt_encoding');return value;
}
function verifyIssuer(receipt,current){return trustedCommands(()=>verifyIssuerProtected(receipt,current));}
function verifyIssuerProtected(receipt,current){
 assertTemplate270NativeReceipt(receipt,current);
 // Original issuer remains an exact protected reviewed source, not a local
 // JSON producer. Later ordinary source may differ and is independently checked.
 const issuer=receipt.observation.sourceRevision;
 need(inspectPinnedExecutionSource({revision:issuer,directory:'/var/lib/faolla-online-code/'+issuer}).inventorySha256===receipt.observation.sourceInventorySha256,'issuer_source');
 for(const name of ['policy','proc','files','pm2','process','job',null]){
  const file='scripts/application-release-template270-native'+(name?'-'+name:'')+'.mjs';
  need(sourceGit(APP,['show',issuer+':'+file]).equals(readOwned(SOURCE+'/'+file,false).bytes),'issuer_semantics');
 }
 assertReviewFresh(receipt.review,issuer,Date.parse(receipt.observedAt));
}
export function readTemplate270NativeClosure(token,stateText){
 readTemplate270NativeHistoryContext(token,stateText);
 need(!exists(PREPARED),'prepared_receipt_requires_recovery');
 const current=observe(token,stateText),receipt=readReceipt();verifyIssuer(receipt,current);
 const after=observe(token,stateText);assertTemplate270NativeStable(current,after,'observation_changed');
 equal(readReceipt(),receipt,'receipt_changed');
 // Visibility after rename is insufficient if the writer's directory flush
 // failed. Each locked admission independently establishes durability of this
 // new sidecar only, after validating its issuer and current host facts.
 template270ReceiptStorage().verifyDurable(template270Canonical(receipt)+'\n');readTemplate270NativeHistoryContext(token,stateText);
 return true;
}
async function main(args){
 need(args.length===1&&['dry-run','close','audit','recover'].includes(args[0]),'invocation');
 const revision=trustedCommands(()=>git(SOURCE,['rev-parse','HEAD']));need(SOURCE==='/var/lib/faolla-online-code/'+revision&&process.argv[1]===SOURCE+'/scripts/application-release-template270-native.mjs'&&process.cwd()===SOURCE,'source_path');
 const review=await collectRemoteReleaseReview(revision);assertReviewFresh(review,revision);
 return withOnlineToolPreparationLocks({deployLock:APP+'.deploy.lock',maintenance:MAINTENANCE},lock=>
  withTemplate270OrdinaryHistoryWindow({lane:'tool-preparation',target:revision,lock},token=>{
   assertReviewFresh(review,revision);const stateText=readOwned(P.operation+'/state.json').bytes.toString('utf8');
   if(args[0]==='audit'){readTemplate270NativeClosure(token,stateText);return {kind:P.kind,status:'closed-and-revalidated',target:P.target};}
   if(args[0]==='recover'){
    need(exists(PREPARED)&&!exists(P.terminal),'recover_prepared_only');const receipt=readReceipt(PREPARED),first=observe(token,stateText);verifyIssuer(receipt,first);
    const second=observe(token,stateText);assertTemplate270NativeStable(first,second,'recovery_observation_changed');assertReviewFresh(review,revision);
    template270ReceiptStorage().commit();
    readTemplate270NativeClosure(token,stateText);return {kind:P.kind,status:'closed-after-independent-revalidation',target:P.target,originalStatePreserved:true};
   }
   need(!template270NativeReceiptPresent(),'closure_exists_audit_required');
   const first=observe(token,stateText),second=observe(token,stateText);assertTemplate270NativeStable(first,second,'observation_changed');
   assertReviewFresh(review,revision);
   if(args[0]==='dry-run')return {kind:P.kind,status:'eligible-managed-prebuild-failure',target:P.target,writes:0};
   const receipt={kind:P.kind,schemaVersion:1,target:P.target,claim:'abandoned-before-build-after-focused-test-failure',originalStatePreserved:true,
    publicationAuthorized:false,processControlPerformed:false,observedAt:new Date().toISOString(),observation:first,observationSha256:nativeDigest(first),review};
   assertTemplate270NativeReceipt(receipt,second);
   // A crash cannot publish partial JSON. A complete prepared receipt can be
   // committed by recover only after the same full independent observation;
   // malformed partial evidence is preserved and refuses automatic recovery.
   template270ReceiptStorage().prepare(template270Canonical(receipt)+'\n');
   const final=observe(token,stateText);assertTemplate270NativeStable(first,final,'post_prepare_observation_changed');
   verifyIssuer(readReceipt(PREPARED),final);assertReviewFresh(review,revision);template270ReceiptStorage().commit();
   readTemplate270NativeClosure(token,stateText);
   return {kind:P.kind,status:'abandoned-before-build',target:P.target,originalStatePreserved:true,trafficChanged:false,processControlPerformed:false};
  }),{existingDeployLock:true});
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
 await main(process.argv.slice(2)).then(value=>console.log(JSON.stringify(value)),error=>{
  try{const diagnostic=template270NativeFailureDiagnostic(error);if(diagnostic)console.error(diagnostic);}catch{/* Keep the original refusal even if diagnostic output fails. */}
  console.error(/^template270_native_[a-z_]{1,100}$/u.test(error?.message)?error.message:'template270_native_unconfirmed');process.exitCode=1;
 });
}
