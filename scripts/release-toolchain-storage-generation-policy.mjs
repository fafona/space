// A single reviewed scheduler migration. It grants no application authority.
import {isDeepStrictEqual} from 'node:util';
import {storageDigest,storageUnitFiles,STORAGE_UNITS} from './release-toolchain-storage-policy.mjs';
import {STORAGE_GENERATION_TIMEOUT_SECONDS as TIMEOUT,storageServiceTimeouts} from './release-toolchain-storage-timeouts.mjs';

export const STORAGE_GENERATION_ROOT='/var/lib/faolla-storage-lifecycle-generations';
export const STORAGE_GENERATION_DIRECTORY=STORAGE_GENERATION_ROOT+'/000001';
export const STORAGE_GENERATION_PREPARING=STORAGE_GENERATION_ROOT+'.preparing';
export const STORAGE_GENERATION_BASE='77000cad451d89399136cc96378cb053573e3a3c';
export const STORAGE_GENERATION_SERVICES=Object.freeze(STORAGE_UNITS.filter(name=>name.endsWith('.service')));
export const STORAGE_GENERATION_TIMERS=Object.freeze(STORAGE_UNITS.filter(name=>name.endsWith('.timer')));
export const generationNeed=(value,code)=>{if(!value)throw Error('storage_generation_'+code);};
const need=generationNeed;
export const generationHash=value=>typeof value==='string'&&/^[a-f0-9]{64}$/u.test(value);
export const generationRevision=value=>typeof value==='string'&&/^[a-f0-9]{40}$/u.test(value);
export const generationEqual=(a,b,code)=>need(isDeepStrictEqual(a,b),code);
const exact=(value,keys)=>need(value&&typeof value==='object'&&!Array.isArray(value)&&isDeepStrictEqual(Object.keys(value).sort(),keys.slice().sort()),'record_shape');
const time=value=>typeof value==='string'&&value.length===24&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
export function storageGenerationPlan(revision){
 need(generationRevision(revision),'revision');
 const source='/var/lib/faolla-online-code/'+revision,entry=source+'/scripts/release-toolchain-storage-generation.mjs';
 return {revision,source,entry,unit:'faolla-storage-upgrade-'+revision+'.service',
  properties:['Type=oneshot','Restart=no','KillMode=control-group','TimeoutStartSec='+TIMEOUT.upgradeStart,'TimeoutStopSec='+TIMEOUT.upgradeStop,
   'WorkingDirectory='+source,'StandardOutput=journal','StandardError=journal',
   'ExecStopPost=/usr/bin/node '+entry+' recover'],command:['/usr/bin/node',entry,'run']};
}
export function assertStorageGenerationIntent(value){
 exact(value,['kind','schemaVersion','generation','revision','inventorySha256','base','review','at','old','timers','reconciliationSha256','protectedPins']);
 need(value.kind==='storage-lifecycle-generation-intent'&&value.schemaVersion===1&&value.generation==='000001'&&
  generationRevision(value.revision)&&generationHash(value.inventorySha256)&&value.base===STORAGE_GENERATION_BASE&&
  generationHash(value.reconciliationSha256)&&time(value.at),'intent');
 need(value.review?.revision===value.revision&&value.review.productionEligible===true,'review');
 exact(value.old,['revision','inventorySha256','installationSha256','reviewSha256','units','identities']);
 need(generationRevision(value.old.revision)&&value.old.revision!==value.revision&&generationHash(value.old.inventorySha256)&&
  generationHash(value.old.installationSha256)&&generationHash(value.old.reviewSha256),'old_binding');
 exact(value.old.units,STORAGE_UNITS);exact(value.old.identities,STORAGE_UNITS);
 for(const name of STORAGE_UNITS){
  need(value.old.units[name]===storageDigest(storageUnitFiles(value.old.revision)[name]),'old_unit');
  const identity=value.old.identities[name];
  need(Array.isArray(identity)&&identity.length===8&&identity.every(v=>typeof v==='string'&&/^\d+$/u.test(v)),'old_metadata');
  need(['33152','33188'].includes(identity[2])&&identity[3]==='0'&&identity[4]==='1'&&Number(identity[5])===Buffer.byteLength(storageUnitFiles(value.old.revision)[name]),'old_metadata');
 }
 need(Array.isArray(value.timers)&&value.timers.length===2,'timers');
 for(let i=0;i<2;i++){
  const timer=value.timers[i];exact(timer,['name','wasActive','enabled']);
  need(timer.name===STORAGE_GENERATION_TIMERS[i]&&typeof timer.wasActive==='boolean'&&timer.enabled==='enabled','timer');
 }
 const pins=['/var/lib/faolla-online-release/active.json','/var/lib/faolla-online-retention.head.json','/root/.pm2/dump.pm2','/root/.pm2/dump.pm2.bak'];
 need(Array.isArray(value.protectedPins)&&value.protectedPins.length===pins.length,'protected_pins');
 for(let i=0;i<pins.length;i++){exact(value.protectedPins[i],['file','sha256']);need(value.protectedPins[i].file===pins[i]&&generationHash(value.protectedPins[i].sha256),'protected_pins');}
 return value;
}
export function storageGenerationUnits(revision){
 const units=storageUnitFiles(storageGenerationPlan(revision).revision),old='\nTimeoutStartSec=600\n';
 for(const name of STORAGE_GENERATION_SERVICES){
  need(units[name].split(old).length===2,'legacy_timeout_template');
  const budget=storageServiceTimeouts(name,{generation:true});
  units[name]=units[name].replace(old,'\nTimeoutStartSec='+budget.start+'\nTimeoutStopSec='+budget.stop+'\n');
 }
 return units;
}
export function storageGenerationTerminal(intent,intentSha256,{restored=false,at}){
 assertStorageGenerationIntent(intent);need(generationHash(intentSha256)&&time(at),'terminal');
 return {kind:restored?'storage-lifecycle-generation-restored':'storage-lifecycle-generation-completed',schemaVersion:1,generation:'000001',
  revision:intent.revision,intentSha256,reconciliationSha256:intent.reconciliationSha256,
  serviceRevision:restored?intent.old.revision:intent.revision,timersRestored:true,oldRecordsPreserved:true,
  applicationPublished:false,businessDataWritten:false,publicationAuthority:false,at};
}
export function assertStorageGenerationTerminal(value,intent,intentSha256,{restored=false}={}){
 generationEqual(value,storageGenerationTerminal(intent,intentSha256,{restored,at:value?.at}),'terminal');return value;
}
export function storageGenerationPointer(intent,intentSha256,completedSha256){
 assertStorageGenerationIntent(intent);need(generationHash(intentSha256)&&generationHash(completedSha256),'pointer');
 return {kind:'storage-lifecycle-generation-current',schemaVersion:1,generation:'000001',revision:intent.revision,
  intentSha256,completedSha256,reconciliationSha256:intent.reconciliationSha256};
}
export function assertStorageGenerationPointer(value,intent,intentSha256,completedSha256){
 generationEqual(value,storageGenerationPointer(intent,intentSha256,completedSha256),'pointer');return value;
}
export function storageGenerationPhase({current,restored}){
 need(typeof current==='boolean'&&typeof restored==='boolean'&&current!==restored,'terminal_missing_or_ambiguous');
 return current?'committed':'restored';
}
export function assertStorageGenerationStep(name,value,intent,intentSha256){
 const match=/^(pause|replace|replaced|restore|restored-service)-([01])\.json$/u.exec(name);need(match,'step_name');
 const [,action,indexText]=match,index=Number(indexText),unit=STORAGE_GENERATION_SERVICES[index],old=storageUnitFiles(intent.old.revision),next=storageGenerationUnits(intent.revision);
 let fields;
 if(action==='pause')fields={timer:STORAGE_GENERATION_TIMERS[index],action:'pause'};
 else if(['replace','restore'].includes(action))fields={unit,action,oldSha256:storageDigest(old[unit]),newSha256:storageDigest(next[unit])};
 else fields={unit,action:action==='replaced'?'replaced':'restored',sha256:storageDigest(action==='replaced'?next[unit]:old[unit])};
 generationEqual(value,{kind:'storage-lifecycle-generation-step',intentSha256,...fields},'step_changed');return value;
}
export function executeStorageGenerationUpgrade(operations){
 operations.validate();
 try{
  operations.pauseTimers();operations.drainServices();
  for(let i=0;i<2;i++)operations.replaceService(i);
  operations.reload();operations.verifyNew();operations.restoreTimers();operations.verifyNew();
  operations.complete();operations.commit();return {status:'committed',generation:'000001',publicationAuthority:false};
 }catch(error){operations.failed(error);throw error;}
}
export function executeStorageGenerationRecovery(operations){
 operations.validate();
 if(operations.committed()){operations.verifyCommitted();return {status:'committed-no-op',generation:'000001',publicationAuthority:false};}
 if(operations.restored()){operations.verifyOld();operations.verifyRestored();return {status:'restored-no-op',generation:'000001',publicationAuthority:false};}
 operations.pauseTimers();operations.drainServices();
 for(let i=0;i<2;i++)operations.restoreService(i);
 operations.reload();operations.verifyOld();operations.restoreTimers();operations.verifyOld();operations.completeRecovery();
 return {status:'restored',generation:'000001',publicationAuthority:false};
}
