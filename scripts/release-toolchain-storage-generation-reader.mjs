// Read-only resolver. A partial/invalid generation never falls back to legacy.
import * as fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {inspectPinnedExecutionSource,ownedReleasePath,assertReviewFresh,assertUnchangedApplicationSource,parseSourceTree,sourceGit} from './release-toolchain-source.mjs';
import {STORAGE_ROOT,STORAGE_UNITS,storageUnitFiles,storageDigest} from './release-toolchain-storage-policy.mjs';
import {WINDOW_STORAGE_SERVICE_PROPERTIES,assertMaintenanceStorageDefinition,maintenanceUnitState,WINDOW_UNIT_PROPERTIES,WINDOW_TIMER_PROPERTIES,maintenanceSystemdJobs} from './application-release-maintenance-window-policy.mjs';
import {STORAGE_SERVICE_TIMEOUT_PROPERTIES,assertStorageServiceTimeouts} from './release-toolchain-storage-timeouts.mjs';
import {STORAGE_RECONCILIATION} from './release-toolchain-storage-reconciliation-policy.mjs';
import {readStorageReconciliationReceipt,verifyStorageReconciliationReceipt,releaseStorageReconciliationReceipt} from './release-toolchain-storage-reconciliation-reader.mjs';
import {STORAGE_GENERATION_ROOT as ROOT,STORAGE_GENERATION_DIRECTORY as DIRECTORY,STORAGE_GENERATION_BASE as BASE,generationNeed as need,generationEqual as equal,
 assertStorageGenerationIntent,assertStorageGenerationTerminal,assertStorageGenerationPointer,assertStorageGenerationStep,storageGenerationPhase,storageGenerationUnits} from './release-toolchain-storage-generation-policy.mjs';

export const GENERATION_ENV=Object.freeze({PATH:'/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin',HOME:'/root',PM2_HOME:'/root/.pm2',LANG:'C.UTF-8',LC_ALL:'C.UTF-8',GIT_OPTIONAL_LOCKS:'0'});
const generationWitnesses=new WeakMap();
export const generationExists=file=>{try{fs.lstatSync(file);return true;}catch(error){if(error.code==='ENOENT')return false;throw error;}};
export const generationIdentity=stat=>['dev','ino','mode','uid','nlink','size','mtimeNs','ctimeNs'].map(key=>String(stat[key]));
export function readGenerationBytes(file,{privateMode=true}={}){
 ownedReleasePath(path.dirname(file),{directory:true});ownedReleasePath(file,{privateMode});const before=fs.lstatSync(file,{bigint:true});
 need(before.nlink===1n&&before.size>0n&&before.size<32n*1024n**2n,'file_shape');
 const fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
 try{
  equal(generationIdentity(fs.fstatSync(fd,{bigint:true})),generationIdentity(before),'file_changed');
  const bytes=fs.readFileSync(fd);
  equal(generationIdentity(fs.fstatSync(fd,{bigint:true})),generationIdentity(before),'file_changed');
  equal(generationIdentity(fs.lstatSync(file,{bigint:true})),generationIdentity(before),'file_changed');return bytes;
 }finally{fs.closeSync(fd);}
}
export const readGenerationJson=file=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(readGenerationBytes(file)));
// Re-establish durability when an earlier rename succeeded but fsync reported
// failure. The accepted bytes and inode must survive the same-FD flush.
export function durableGenerationFile(file,expected,{privateMode=true,check=ownedReleasePath,flush=fs.fsyncSync}={}){
 check(file,{privateMode});const before=fs.lstatSync(file,{bigint:true});need(before.isFile()&&before.nlink===1n,'file_shape');
 const fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
 try{
  equal(identitySnapshot(fs.fstatSync(fd,{bigint:true})),identitySnapshot(before),'file_changed');
  need(fs.readFileSync(fd).equals(expected),'file_changed');flush(fd);
  equal(identitySnapshot(fs.fstatSync(fd,{bigint:true})),identitySnapshot(before),'file_changed');
  equal(identitySnapshot(fs.lstatSync(file,{bigint:true})),identitySnapshot(before),'file_changed');
 }finally{fs.closeSync(fd);}
}
const identitySnapshot=generationIdentity;
export function durableGenerationDirectory(directory,{check=ownedReleasePath,flush=fs.fsyncSync}={}){check(directory,{directory:true});const fd=fs.openSync(directory,fs.constants.O_RDONLY|fs.constants.O_DIRECTORY|fs.constants.O_NOFOLLOW);try{flush(fd);}finally{fs.closeSync(fd);}}
function durableResolution(record,{restored=false,currentBytes,terminalBytes}){
 for(const name of ['intent.json','reconciliation.json',restored?'restored.json':'completed.json']){
  const file=DIRECTORY+'/'+name,expected=readGenerationBytes(file);durableGenerationFile(file,expected);
 }
 const units=restored?storageUnitFiles(record.intent.old.revision):storageGenerationUnits(record.intent.revision);
 for(const name of STORAGE_UNITS.filter(name=>name.endsWith('.service')))durableGenerationFile('/etc/systemd/system/'+name,Buffer.from(units[name]),{privateMode:false});
 if(!restored)durableGenerationFile(ROOT+'/current.json',currentBytes);
 for(const directory of ['/etc/systemd/system',DIRECTORY,ROOT,path.dirname(ROOT)])durableGenerationDirectory(directory);
 need(storageDigest(readGenerationBytes(DIRECTORY+'/intent.json'))===record.intentSha256&&
  storageDigest(readGenerationBytes(DIRECTORY+'/reconciliation.json'))===record.intent.reconciliationSha256&&
  readGenerationBytes(DIRECTORY+'/'+(restored?'restored':'completed')+'.json').equals(terminalBytes),'durable_record_changed');
 if(!restored)need(readGenerationBytes(ROOT+'/current.json').equals(currentBytes),'durable_record_changed');
}
export function generationCommand(command,args,{allowMissing=false}={}){
 const result=spawnSync(command,args,{encoding:'utf8',env:GENERATION_ENV,timeout:20000,maxBuffer:1024*1024});
 need(!result.error&&!result.signal&&(result.status===0||allowMissing&&result.status===1),'command');return result.stdout;
}
export function generationProperties(name,keys){
 const text=generationCommand('/usr/bin/systemctl',['show','--all','--no-pager','--property='+keys.join(','),name]),result={};
 for(const line of text.split('\n').filter(Boolean)){
  const at=line.indexOf('=');need(at>0&&!Object.hasOwn(result,line.slice(0,at)),'unit_properties');result[line.slice(0,at)]=line.slice(at+1);
 }
 equal(Object.keys(result).sort(),keys.slice().sort(),'unit_properties');need(result.Id===name,'unit_properties');return result;
}
export const generationUnit=name=>maintenanceUnitState(generationCommand('/usr/bin/systemctl',['show','--all','--no-pager',
 '--property='+(name.endsWith('.timer')?WINDOW_TIMER_PROPERTIES:WINDOW_UNIT_PROPERTIES).join(','),name],{allowMissing:true}),name);
export const generationJobs=()=>maintenanceSystemdJobs(generationCommand('/usr/bin/systemctl',['list-jobs','--full','--no-legend','--no-pager']));
export function assertGenerationStorageDefinition(text,{name,revision,generation}){
 need(typeof text==='string'&&text.length<65536,'loaded_definition');const budget={},definition=[],seen=new Set();
 for(const line of text.split('\n').filter(Boolean)){
  const at=line.indexOf('=');need(at>0&&!seen.has(line.slice(0,at)),'loaded_definition');const key=line.slice(0,at);seen.add(key);
  if(STORAGE_SERVICE_TIMEOUT_PROPERTIES.includes(key))budget[key]=line.slice(at+1);else definition.push(line);
 }
 assertMaintenanceStorageDefinition(definition.join('\n')+'\n',{name,revision});
 assertStorageServiceTimeouts(budget,{name,generation});return true;
}
export function observeGenerationUnits(revision,{old,allowMixed=false,requireOld=false}={}){
 const expected=old?storageGenerationUnits(revision):storageUnitFiles(revision),prior=old&&storageUnitFiles(old.revision),units={},identities={};
 for(const name of STORAGE_UNITS){
  const file='/etc/systemd/system/'+name,bytes=readGenerationBytes(file,{privateMode:false});
  const isOld=prior&&bytes.equals(Buffer.from(prior[name])),isNew=bytes.equals(Buffer.from(expected[name]));
  need(requireOld?isOld:allowMixed?isOld||isNew:isNew,'unit_bytes');
  const value=generationProperties(name,['Id','LoadState','FragmentPath','DropInPaths','UnitFileState']);
  need(value.LoadState==='loaded'&&value.FragmentPath===file&&value.DropInPaths===''&&value.UnitFileState===(name.endsWith('.timer')?'enabled':'static'),'unit_binding');
  identities[name]=generationIdentity(fs.lstatSync(file,{bigint:true}));units[name]=storageDigest(bytes);
  if(name.endsWith('.timer')){
   need(generationProperties(name,['Id','Unit']).Unit===name.replace(/\.timer$/u,'.service'),'timer_binding');
   if(old)equal(identities[name],old.identities[name],'timer_metadata_changed');
  }else{
   if(old){const expectedMode=isOld?Number(old.identities[name][2])&0o777:0o644;need((fs.lstatSync(file).mode&0o777)===expectedMode,'unit_mode');}
   // Before daemon-reload a known old/new definition may be cached. No other
   // command, environment or drop-in is allowed, even during recovery.
   // The loaded command AND its deadline come from the same manager reply.
   const definition=generationCommand('/usr/bin/systemctl',['show','--all','--no-pager','--property='+[...WINDOW_STORAGE_SERVICE_PROPERTIES,...STORAGE_SERVICE_TIMEOUT_PROPERTIES].join(','),name]);
   if(allowMixed){let accepted=false;for(const candidate of [{revision:old.revision,generation:false},{revision,generation:true}])try{assertGenerationStorageDefinition(definition,{name,...candidate});accepted=true;}catch{}
    need(accepted,'loaded_definition');
   }else assertGenerationStorageDefinition(definition,{name,revision:requireOld?old.revision:revision,generation:!!old&&!requireOld});
  }
 }
 return {units,identities};
}
function legacyStorageBinding({verifyUnits=true,attestSource=true}={}){
 const bytes=readGenerationBytes(STORAGE_ROOT+'/installed.json'),receipt=JSON.parse(bytes);
 need(receipt.kind==='storage-lifecycle-installed'&&receipt.applicationUnchanged===true&&receipt.review?.revision===receipt.revision&&receipt.review.productionEligible===true,'old_installation');
 if(attestSource){const source=inspectPinnedExecutionSource({revision:receipt.revision,directory:'/var/lib/faolla-online-code/'+receipt.revision});need(source.inventorySha256===receipt.inventorySha256,'old_source');}
 assertReviewFresh(receipt.review,receipt.revision,Date.parse(receipt.at));
 const expected=storageUnitFiles(receipt.revision);
 for(const name of STORAGE_UNITS)need(readGenerationBytes(STORAGE_ROOT+'/units/'+name).equals(Buffer.from(expected[name]))&&receipt.units?.[name]===storageDigest(expected[name]),'old_unit_backup');
 const observed=verifyUnits?observeGenerationUnits(receipt.revision):null;
 return {revision:receipt.revision,inventorySha256:receipt.inventorySha256,installationSha256:storageDigest(bytes),reviewSha256:storageDigest(JSON.stringify(receipt.review)),
  units:receipt.units,...(observed?{identities:observed.identities}:{})};
}
export function readLegacyStorageBinding({verifyUnits=true}={}){return legacyStorageBinding({verifyUnits});}
function readStorageGenerationJournal(){
 ownedReleasePath(ROOT,{directory:true,privateMode:true});ownedReleasePath(DIRECTORY,{directory:true,privateMode:true});
 const temporary=/^\.[a-z0-9-]+\.(?:json|service)\.tmp-[a-f0-9-]{36}$/u;
 const retainTemporary=file=>{ownedReleasePath(file,{privateMode:true});const st=fs.lstatSync(file);need(st.nlink===1&&st.size<32*1024**2,'temporary_shape');};
 const names=fs.readdirSync(ROOT);for(const name of names.filter(name=>temporary.test(name))){need(/^\.current\.json\.tmp-/u.test(name),'root_layout');retainTemporary(ROOT+'/'+name);}
 equal(names.filter(name=>!temporary.test(name)).sort(),generationExists(ROOT+'/current.json')?['000001','current.json']:['000001'],'root_layout');
 const allowed=/^(?:intent|reconciliation|completed|restored|pause-[01]|replace-[01]|replaced-[01]|restore-[01]|restored-service-[01]|failed-[a-f0-9-]{36})\.json$/u;
 const entries=fs.readdirSync(DIRECTORY);
 for(const name of entries){
  if(temporary.test(name)){retainTemporary(DIRECTORY+'/'+name);continue;}
  need(allowed.test(name)||/^old-service-[01]\.service$/u.test(name),'journal_layout');readGenerationBytes(DIRECTORY+'/'+name);
 }
 const bytes=readGenerationBytes(DIRECTORY+'/intent.json'),intent=assertStorageGenerationIntent(JSON.parse(bytes));
 const intentSha256=storageDigest(bytes);
 for(const name of entries.filter(name=>!temporary.test(name))){
  if(/^(?:pause|replace|replaced|restore|restored-service)-[01]\.json$/u.test(name))assertStorageGenerationStep(name,readGenerationJson(DIRECTORY+'/'+name),intent,intentSha256);
  if(['completed.json','restored.json'].includes(name))assertStorageGenerationTerminal(readGenerationJson(DIRECTORY+'/'+name),intent,intentSha256,{restored:name==='restored.json'});
  if(name.startsWith('failed-')){const value=readGenerationJson(DIRECTORY+'/'+name);need(typeof value.at==='string'&&value.at.length===24&&Number.isFinite(Date.parse(value.at))&&new Date(value.at).toISOString()===value.at,'failure_record');
   equal(value,{kind:'storage-lifecycle-generation-failed',intentSha256,at:value.at,automaticUpgradeRetryAllowed:false},'failure_record');}
 }
 return {intent,intentSha256};
}
export function readStorageGenerationIntent(){
 const {intent,intentSha256}=readStorageGenerationJournal();
 const source=inspectPinnedExecutionSource({revision:intent.revision,directory:'/var/lib/faolla-online-code/'+intent.revision});
 need(source.inventorySha256===intent.inventorySha256,'new_source');assertReviewFresh(intent.review,intent.revision,Date.parse(intent.at));
 assertUnchangedApplicationSource(BASE,parseSourceTree(sourceGit('/www/wwwroot/merchant-space',['ls-tree','-r','-z',BASE])),source.rows);
 // The fixed reconciliation reader below independently attests this exact old
 // source; do not inventory it twice within the same resolution.
 const old=legacyStorageBinding({verifyUnits:false,attestSource:false});equal(old,Object.fromEntries(Object.entries(intent.old).filter(([key])=>key!=='identities')),'old_changed');
 need(old.revision===STORAGE_RECONCILIATION.sourceRevision&&old.inventorySha256===STORAGE_RECONCILIATION.sourceInventorySha256&&
  old.installationSha256===STORAGE_RECONCILIATION.installed.sha256,'fixed_old_binding');
 for(let i=0;i<2;i++)need(readGenerationBytes(DIRECTORY+'/old-service-'+i+'.service').equals(Buffer.from(storageUnitFiles(old.revision)[STORAGE_UNITS.filter(n=>n.endsWith('.service'))[i]])),'service_backup');
 const reconciliation=readStorageReconciliationReceipt();
 need(reconciliation.sha256===intent.reconciliationSha256&&reconciliation.record.issuer.revision===intent.revision&&
  reconciliation.record.issuer.inventorySha256===intent.inventorySha256&&reconciliation.record.reviewedAt===intent.at,'reconciliation_binding');
 need(storageDigest(readGenerationBytes(DIRECTORY+'/intent.json'))===intentSha256,'intent_changed');
 // The directory rename or an earlier step rename may have become visible
 // before its parent fsync failed. No later timer action relies on mere names.
 for(const name of fs.readdirSync(DIRECTORY).filter(name=>!name.startsWith('.'))){const file=DIRECTORY+'/'+name;durableGenerationFile(file,readGenerationBytes(file));}
 for(const directory of [DIRECTORY,ROOT,path.dirname(ROOT)])durableGenerationDirectory(directory);
 return {intent,intentSha256,reconciliation};
}
function witness(record){
 generationWitnesses.set(record,{status:record.status,binding:structuredClone(record.binding),intent:structuredClone(record.intent),intentSha256:record.intentSha256,
  terminalSha256:storageDigest(readGenerationBytes(DIRECTORY+'/'+(record.status==='restored'?'restored':'completed')+'.json')),reconciliation:record.reconciliation});return record;
}
export function verifyStorageGenerationWitness(record){
 const original=generationWitnesses.get(record);need(original,'witness');
 equal({status:record.status,binding:record.binding,intent:record.intent,intentSha256:record.intentSha256},
  {status:original.status,binding:original.binding,intent:original.intent,intentSha256:original.intentSha256},'witness_changed');
 const fresh=readStorageGenerationJournal();equal(fresh.intent,original.intent,'intent_changed');need(fresh.intentSha256===original.intentSha256,'intent_changed');
 const restored=original.status==='restored',terminalBytes=readGenerationBytes(DIRECTORY+'/'+(restored?'restored':'completed')+'.json');
 need(storageDigest(terminalBytes)===original.terminalSha256,'terminal_changed');
 assertStorageGenerationTerminal(JSON.parse(terminalBytes),original.intent,original.intentSha256,{restored});
 need(generationExists(ROOT+'/current.json')!==restored&&generationExists(DIRECTORY+'/restored.json')===restored,'terminal_missing_or_ambiguous');
 if(!restored)assertStorageGenerationPointer(readGenerationJson(ROOT+'/current.json'),original.intent,original.intentSha256,storageDigest(terminalBytes));
 observeGenerationUnits(original.intent.revision,{old:original.intent.old,requireOld:restored});
 verifyStorageReconciliationReceipt(original.reconciliation);return record;
}
export function releaseStorageGenerationWitness(record){
 const original=generationWitnesses.get(record);if(original)releaseStorageReconciliationReceipt(original.reconciliation);generationWitnesses.delete(record);
}
export function resolveStorageGeneration(){
 need(generationExists(ROOT),'missing');const record=readStorageGenerationIntent(),{intent,intentSha256}=record;
 const current=generationExists(ROOT+'/current.json'),restored=generationExists(DIRECTORY+'/restored.json');
 storageGenerationPhase({current,restored});
 if(current){
  const bytes=readGenerationBytes(DIRECTORY+'/completed.json');assertStorageGenerationTerminal(JSON.parse(bytes),intent,intentSha256);
  const currentBytes=readGenerationBytes(ROOT+'/current.json');assertStorageGenerationPointer(JSON.parse(currentBytes),intent,intentSha256,storageDigest(bytes));
  observeGenerationUnits(intent.revision,{old:intent.old});
  durableResolution(record,{currentBytes,terminalBytes:bytes});
  return witness({...record,status:'committed',binding:{revision:intent.revision,inventorySha256:intent.inventorySha256,installationSha256:intent.old.installationSha256,
   reviewSha256:storageDigest(JSON.stringify(intent.review)),units:Object.fromEntries(Object.entries(storageGenerationUnits(intent.revision)).map(([name,value])=>[name,storageDigest(value)])),
   generation:'000001',intentSha256,completedSha256:storageDigest(bytes),reconciliationSha256:intent.reconciliationSha256}});
 }
 const terminalBytes=readGenerationBytes(DIRECTORY+'/restored.json');assertStorageGenerationTerminal(JSON.parse(terminalBytes),intent,intentSha256,{restored:true});
 observeGenerationUnits(intent.revision,{old:intent.old,requireOld:true});
 durableResolution(record,{restored:true,terminalBytes});
 return witness({...record,status:'restored',binding:{...Object.fromEntries(Object.entries(intent.old).filter(([key])=>key!=='identities')),
  generation:'000001-restored',intentSha256,reconciliationSha256:intent.reconciliationSha256}});
}
