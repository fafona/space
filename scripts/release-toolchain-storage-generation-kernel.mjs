// Disposable systemd acceptance of the shared generation engine. No production
// entry, scheduler, retention record, cleanup plan or publication is invoked.
import * as fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash,randomBytes} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {executeStorageGenerationUpgrade,executeStorageGenerationRecovery} from './release-toolchain-storage-generation-policy.mjs';
import {storageServiceTimeouts,assertStorageServiceTimeouts,STORAGE_SERVICE_TIMEOUT_PROPERTIES} from './release-toolchain-storage-timeouts.mjs';

const PREFIX='storage_generation_ci_',hash=value=>createHash('sha256').update(value).digest('hex');
const ENV={PATH:'/usr/bin:/bin',LANG:'C',LC_ALL:'C',GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',FAOLLA_STORAGE_GENERATION_CI:'1'};
const MODULES=['release-toolchain-storage-generation-kernel.mjs','release-toolchain-storage-generation-policy.mjs','release-toolchain-storage-timeouts.mjs','release-toolchain-storage-policy.mjs','online-release-cache-policy.mjs'];
const SCENARIOS=['normal','failed','killed'],ROLES=['daily','post','run','recover'];
const MARKERS=['storage-start','storage-release','storage-done','paused','first-swapped','continue','completed','committed','restored','failure','old-poll','new-poll'];
const CODES=['guard','command','shape','timeout','identity','marker','jobs','timer','service','partial','unexpected','restore','cleanup'];
const need=(value,code)=>{if(!value)throw Error(PREFIX+code);};
const reason=error=>CODES.some(code=>error?.message===PREFIX+code)?error.message:PREFIX+'unconfirmed';
function guard(){
 need(process.platform==='linux'&&process.getuid?.()===0&&process.execPath==='/usr/bin/node'&&process.version==='v20.20.1'&&
  !process.execArgv.length&&!process.env.NODE_OPTIONS&&!process.env.NODE_PATH&&process.env.GITHUB_ACTIONS==='true'&&
  process.env.RUNNER_ENVIRONMENT==='github-hosted'&&process.env.FAOLLA_STORAGE_GENERATION_CI==='1','guard');
 for(const file of ['/root/.pm2/pm2.pid','/var/lib/faolla-online-release/active.json','/var/lib/faolla-storage-lifecycle/installed.json','/www/wwwroot/merchant-space.current'])need(!fs.existsSync(file),'guard');
 need(fs.readFileSync('/proc/1/comm','utf8').trim()==='systemd','guard');
}
function command(program,args,{cwd,allowMissing=false}={}){
 const result=spawnSync(program,args,{cwd,env:ENV,encoding:'utf8',timeout:10000,killSignal:'SIGKILL',maxBuffer:1024*1024});
 need(!result.error&&!result.signal&&(result.status===0||allowMissing&&result.status===1),'command');return result;
}
const ctl=args=>command('/usr/bin/systemctl',args).stdout;
function properties(name,keys,{allowMissing=false}={}){
 const result=command('/usr/bin/systemctl',['show','--all','--no-pager','--property='+keys.join(','),name],{allowMissing}),rows=Object.create(null);
 for(const line of result.stdout.split('\n').filter(Boolean)){
  const at=line.indexOf('=');need(at>0&&!Object.hasOwn(rows,line.slice(0,at)),'shape');rows[line.slice(0,at)]=line.slice(at+1);
 }
 need(Object.keys(rows).length===keys.length&&keys.every(key=>Object.hasOwn(rows,key))&&rows.Id===name,'shape');
 need(result.status===0||rows.LoadState==='not-found','shape');return rows;
}
// Pure fixture parsing only. As in maintenanceUnitState, an unloaded service
// can omit both process properties; a loaded service must supply both.
export function storageGenerationFixtureUnitState(text,name){
 need(typeof text==='string'&&text.length<65536&&typeof name==='string','shape');
 const service=name.endsWith('.service'),base=['Id','LoadState','ActiveState','SubState'],keys=service?[...base,'MainPID','ControlPID']:base;
 const value=Object.create(null);
 for(const line of text.split('\n').filter(Boolean)){
  const at=line.indexOf('=');need(at>0&&!Object.hasOwn(value,line.slice(0,at)),'shape');value[line.slice(0,at)]=line.slice(at+1);
 }
 const exact=expected=>Object.keys(value).length===expected.length&&expected.every(key=>Object.hasOwn(value,key));
 const missingService=service&&value.LoadState==='not-found'&&exact(base);
 need((missingService||exact(keys))&&value.Id===name,'shape');
 if(!service||missingService){value.MainPID='0';value.ControlPID='0';}
 need(['loaded','not-found'].includes(value.LoadState)&&['active','inactive','failed','activating','deactivating','reloading'].includes(value.ActiveState)&&/^[a-z-]+$/u.test(value.SubState),'shape');
 for(const key of ['MainPID','ControlPID'])need(/^(0|[1-9][0-9]*)$/u.test(value[key])&&Number.isSafeInteger(Number(value[key])),'shape');
 const settled=['inactive','failed'].includes(value.ActiveState)&&['dead','failed'].includes(value.SubState)&&value.MainPID==='0'&&value.ControlPID==='0';
 need(value.LoadState!=='not-found'||settled&&value.ActiveState==='inactive'&&value.SubState==='dead','shape');
 return {...value,settled};
}
function state(name){
 const keys=['Id','LoadState','ActiveState','SubState',...(name.endsWith('.service')?['MainPID','ControlPID']:[])];
 const result=command('/usr/bin/systemctl',['show','--all','--no-pager','--property='+keys.join(','),name],{allowMissing:true});
 const value=storageGenerationFixtureUnitState(result.stdout,name);
 need(result.status===0||value.LoadState==='not-found'&&value.settled,'shape');return value;
}
function jobs(){
 const text=ctl(['list-jobs','--no-legend','--no-pager','--full']),seen=new Set();
 return text.split('\n').filter(line=>line.trim()).map(line=>{
  const match=/^\s*([1-9][0-9]*)\s+([A-Za-z0-9_.@:\\-]+)\s+(start|stop|restart|reload|verify-active)\s+(waiting|running)\s*$/u.exec(line);
  need(match&&!seen.has(match[1]),'jobs');seen.add(match[1]);return{id:match[1],unit:match[2],type:match[3],state:match[4]};
 });
}
async function wait(check,ms=30000){const end=performance.now()+ms;while(performance.now()<end){const result=check();need(performance.now()<end,'timeout');if(result)return result;await delay(100);}throw Error(PREFIX+'timeout');}
function waitSync(check,ms=30000){const end=performance.now()+ms;while(performance.now()<end){const result=check();need(performance.now()<end,'timeout');if(result)return result;Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,100);}throw Error(PREFIX+'timeout');}
function directory(file){const st=fs.lstatSync(file);need(st.isDirectory()&&!st.isSymbolicLink()&&st.uid===0&&(st.mode&0o022)===0,'identity');return st;}
function identity(file){const st=fs.lstatSync(file);need(st.isFile()&&!st.isSymbolicLink()&&st.uid===0&&st.nlink===1&&(st.mode&0o022)===0,'identity');return{dev:st.dev,ino:st.ino,sha256:hash(fs.readFileSync(file))};}
function same(file,pin){const current=identity(file);need(current.dev===pin.dev&&current.ino===pin.ino&&current.sha256===pin.sha256,'identity');}
function fixture(root,scenario){
 need(/^\/tmp\/faolla-storage-generation-private-[A-Za-z0-9]+$/u.test(root)&&SCENARIOS.includes(scenario),'identity');
 const st=directory(root),record=JSON.parse(fs.readFileSync(root+'/fixture.state','utf8'));
 need(record.root===root&&record.dev===st.dev&&record.ino===st.ino&&/^[a-f0-9]{24}$/u.test(record.nonce),'identity');
 const dir=root+'/'+scenario;directory(dir);const prefix='faolla-generation-ci-'+record.nonce+'-'+scenario;
 return{root,scenario,dir,script:root+'/'+MODULES[0],units:{daily:prefix+'-daily.service',post:prefix+'-post.service',upgrade:prefix+'-upgrade.service'},timers:[prefix+'-daily.timer',prefix+'-post.timer']};
}
function durable(file,bytes,mode=0o600){
 const fd=fs.openSync(file,fs.constants.O_WRONLY|fs.constants.O_CREAT|fs.constants.O_EXCL|fs.constants.O_NOFOLLOW,mode);
 try{fs.writeFileSync(fd,bytes);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
 const parent=fs.openSync(path.dirname(file),fs.constants.O_RDONLY|fs.constants.O_DIRECTORY|fs.constants.O_NOFOLLOW);try{fs.fsyncSync(parent);}finally{fs.closeSync(parent);}
}
function marker(f,name,value={}){need(MARKERS.includes(name),'marker');durable(f.dir+'/'+name+'.state',JSON.stringify(value)+'\n');}
const has=(f,name)=>fs.existsSync(f.dir+'/'+name+'.state');
const signal=(f,name)=>{if(!has(f,name))marker(f,name);};
const readMarker=(f,name)=>{need(MARKERS.includes(name),'marker');return JSON.parse(fs.readFileSync(f.dir+'/'+name+'.state','utf8'));};
function witness(pid){
 need(Number.isSafeInteger(pid)&&pid>1,'identity');const text=fs.readFileSync('/proc/'+pid+'/stat','utf8'),tail=text.slice(text.lastIndexOf(')')+2).trim().split(/\s+/u);
 need(/^[1-9][0-9]*$/u.test(tail[19]??''),'identity');return {pid,birth:tail[19]};
}
function recordOperation(f,value){
 need(['pause','drain','replace-new-0','replace-new-1','replace-old-0','replace-old-1','reload','start-timers','complete','commit','restore'].includes(value),'unexpected');
 const fd=fs.openSync(f.dir+'/operations.state',fs.constants.O_WRONLY|fs.constants.O_APPEND|fs.constants.O_NOFOLLOW);try{fs.writeSync(fd,value+'\n');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
}
function serviceText(f,role,generation){
 const recover='/usr/bin/node '+f.script+' child recover '+f.root+' '+f.scenario;
 const budget=role==='upgrade'?{start:90,stop:60}:storageServiceTimeouts(role==='daily'?'faolla-storage-daily.service':'faolla-storage-post-release.service',{generation:generation==='new'});
 return '[Unit]\nDescription=Faolla isolated storage generation\n[Service]\nType=oneshot\nRestart=no\nKillMode=control-group\nTimeoutStartSec='+budget.start+'\nTimeoutStopSec='+budget.stop+'\nWorkingDirectory='+f.dir+'\n'+
  Object.entries(ENV).map(([key,value])=>'Environment='+key+'='+value).join('\n')+'\nExecStart=/usr/bin/node '+f.script+' child '+(role==='upgrade'?'run':role)+' '+f.root+' '+f.scenario+(role==='upgrade'?'':' '+generation)+'\n'+(role==='upgrade'?'ExecStopPost='+recover+'\n':'');
}
function definitions(f,generation){
 const rows={[f.units.daily]:serviceText(f,'daily',generation),[f.units.post]:serviceText(f,'post',generation),[f.units.upgrade]:serviceText(f,'upgrade',generation)};
 for(const [index,name]of f.timers.entries())rows[name]='[Unit]\nDescription=Faolla isolated generation timer\n[Timer]\nUnit='+[f.units.daily,f.units.post][index]+'\nOnActiveSec='+(index===0?'1h':'1s')+'\nOnUnitInactiveSec=1h\nAccuracySec=1ms\n';
 return rows;
}
function owned(f,name){
 const pins=JSON.parse(fs.readFileSync(f.dir+'/units.state','utf8')),pin=pins[name];need(pin&&Object.hasOwn(definitions(f,'old'),name),'identity');
 const file='/run/systemd/system/'+name,current=identity(file);
 need(current.dev===pin.dev&&current.ino===pin.ino&&['old','new'].some(gen=>hash(definitions(f,gen)[name])===current.sha256),'identity');
 const loaded=properties(name,['Id','LoadState','FragmentPath']);need(loaded.LoadState==='loaded'&&loaded.FragmentPath===file,'identity');
 if(name.endsWith('.service'))need(properties(name,['Id','WorkingDirectory']).WorkingDirectory===f.dir,'identity');
 return {file,current};
}
function verify(f,generation){
 for(const [name,text]of Object.entries(definitions(f,generation))){
  const {file}=owned(f,name);need(hash(fs.readFileSync(file))===hash(text),'service');
  if(name.endsWith('.timer'))need(properties(name,['Id','Unit']).Unit===name.replace(/\.timer$/u,'.service'),'timer');
  else{
   const role=Object.entries(f.units).find(([,unit])=>unit===name)[0],props=properties(name,['Id','Type','ExecStart',...STORAGE_SERVICE_TIMEOUT_PROPERTIES]);
   const expected='/usr/bin/node '+f.script+' child '+(role==='upgrade'?'run':role)+' '+f.root+' '+f.scenario+(role==='upgrade'?'':' '+generation);
   need(props.Type==='oneshot'&&props.ExecStart.startsWith('{ path=/usr/bin/node ; argv[]='+expected+' ; ignore_errors=no ; ')&&props.ExecStart.endsWith(' }')&&!/[{}\r\n]/u.test(props.ExecStart.slice(2,-2)),'service');
   if(role!=='upgrade')assertStorageServiceTimeouts(Object.fromEntries(STORAGE_SERVICE_TIMEOUT_PROPERTIES.map(key=>[key,props[key]])),
    {name:role==='daily'?'faolla-storage-daily.service':'faolla-storage-post-release.service',generation:generation==='new'});
  }
 }
}
function timerStates(f,active){for(const name of f.timers){const value=state(name);need(value.LoadState==='loaded'&&(active?value.ActiveState==='active'&&['waiting','running'].includes(value.SubState):value.ActiveState==='inactive'&&value.settled),'timer');}}
function replace(f,index,generation){
 const name=[f.units.daily,f.units.post][index],{file,current}=owned(f,name),bytes=Buffer.from(definitions(f,generation)[name]);
 // Only these synthetic files use same-inode replacement. This fixture proves
 // manager/engine lifecycle, not the production writer's separate atomic I/O.
 const fd=fs.openSync(file,fs.constants.O_WRONLY|fs.constants.O_NOFOLLOW);
 try{const st=fs.fstatSync(fd);need(st.dev===current.dev&&st.ino===current.ino&&st.uid===0&&st.nlink===1,'identity');fs.writeFileSync(fd,bytes);fs.ftruncateSync(fd,bytes.length);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
 need(hash(fs.readFileSync(file))===hash(bytes),'service');recordOperation(f,'replace-'+generation+'-'+index);
}
function operations(f){
 const validate=()=>{fixture(f.root,f.scenario);for(const name of Object.keys(definitions(f,'old')))owned(f,name);};
 const pause=()=>{for(const name of f.timers){owned(f,name);ctl(['stop',name]);}timerStates(f,false);recordOperation(f,'pause');signal(f,'paused');};
 const drain=()=>{waitSync(()=>[f.units.daily,f.units.post].every(name=>state(name).settled)&&jobs().every(job=>job.unit===f.units.upgrade&&job.type==='start'&&job.state==='running'));recordOperation(f,'drain');};
 const reload=()=>{ctl(['daemon-reload']);recordOperation(f,'reload');};
 const restore=()=>{for(const name of f.timers){owned(f,name);ctl(['start',name]);}timerStates(f,true);recordOperation(f,'start-timers');};
 return{validate,pauseTimers:pause,drainServices:drain,reload,restoreTimers:restore,
  verifyNew:()=>verify(f,'new'),verifyOld:()=>verify(f,'old'),
  replaceService:index=>{replace(f,index,'new');if(index===0){marker(f,'first-swapped');if(f.scenario==='failed')throw Error(PREFIX+'partial');if(f.scenario==='killed')waitSync(()=>has(f,'continue'));}},
  restoreService:index=>replace(f,index,'old'),
  complete:()=>{marker(f,'completed');recordOperation(f,'complete');},commit:()=>{marker(f,'committed');recordOperation(f,'commit');},
  failed:error=>{need(error?.message===PREFIX+'partial','unexpected');marker(f,'failure',{reason:PREFIX+'partial'});},
  committed:()=>has(f,'committed'),restored:()=>has(f,'restored'),
  verifyCommitted:()=>{verify(f,'new');timerStates(f,true);need(has(f,'completed'),'restore');},
  verifyRestored:()=>timerStates(f,true),completeRecovery:()=>{marker(f,'restored');recordOperation(f,'restore');},
 };
}
async function child(role,root,scenario,generation){
 guard();need(ROLES.includes(role),'guard');const f=fixture(root,scenario);
 need(fileURLToPath(import.meta.url)===f.script&&process.cwd()===f.dir,'identity');
 if(role==='daily'||role==='post'){
  need(['old','new'].includes(generation),'guard');if(role==='daily')return;
  if(generation==='old'&&!has(f,'storage-done')){marker(f,'storage-start',witness(process.pid));await wait(()=>has(f,'storage-release'));marker(f,'storage-done');}
  else signal(f,generation+'-poll');return;
 }
 need(generation===undefined,'guard');
 const result=role==='run'?executeStorageGenerationUpgrade(operations(f)):executeStorageGenerationRecovery(operations(f));
 console.log(JSON.stringify({kind:'storage-generation-synthetic-result',status:result.status,publicationAuthority:false}));
}
async function scenario(root,name,files,report){
 const f=fixture(root,name),old=definitions(f,'old'),pins={};
 durable(f.dir+'/operations.state','');durable(f.dir+'/retained-original.state','synthetic original evidence\n');const original=identity(f.dir+'/retained-original.state');
 for(const [unit,bytes]of Object.entries(old)){
  need(state(unit).LoadState==='not-found','identity');const file='/run/systemd/system/'+unit;
  durable(file,bytes,0o644);pins[unit]=identity(file);files.add(file);
 }
 durable(f.dir+'/units.state',JSON.stringify(pins));ctl(['daemon-reload']);verify(f,'old');
 const enablement=f.timers.map(timer=>properties(timer,['Id','UnitFileState']).UnitFileState);
 ctl(['start',...f.timers]);await wait(()=>has(f,'storage-start'));timerStates(f,true);const storage=readMarker(f,'storage-start');
 need(state(f.units.post).MainPID===String(storage.pid)&&witness(storage.pid).birth===storage.birth,'service');
 ctl(['start','--no-block',f.units.upgrade]);await wait(()=>has(f,'paused'));
 timerStates(f,false);need(!has(f,'first-swapped')&&state(f.units.post).MainPID===String(storage.pid)&&witness(storage.pid).birth===storage.birth,'service');
 report.runningServicePreserved=true;signal(f,'storage-release');await wait(()=>has(f,'first-swapped'));need(has(f,'storage-done'),'service');report.servicesDrainedNaturally=true;
 if(name==='killed'){
  const first=fs.readFileSync('/run/systemd/system/'+f.units.daily),second=fs.readFileSync('/run/systemd/system/'+f.units.post);
  need(hash(first)===hash(definitions(f,'new')[f.units.daily])&&hash(second)===hash(old[f.units.post]),'partial');
  owned(f,f.units.upgrade);const value=state(f.units.upgrade),pid=Number(value.MainPID),before=witness(pid);
  need(value.ActiveState==='activating'&&value.SubState==='start'&&state(f.units.upgrade).MainPID===String(pid)&&witness(pid).birth===before.birth,'service');
  ctl(['kill','--kill-who=main','--signal=SIGKILL',f.units.upgrade]);report.realKillAfterFirstReplacement=true;
 }
 await wait(()=>state(f.units.upgrade).settled&&jobs().length===0);
 const generation=name==='normal'?'new':'old';verify(f,generation);timerStates(f,true);same(f.dir+'/retained-original.state',original);
 need(name==='normal'?has(f,'completed')&&has(f,'committed')&&!has(f,'restored'):has(f,'restored')&&!has(f,'completed')&&!has(f,'committed'),'restore');
 if(name==='failed')need(has(f,'failure')&&readMarker(f,'failure').reason===PREFIX+'partial','partial');
 await wait(()=>has(f,generation+'-poll'));await wait(()=>state(f.units.post).settled&&jobs().length===0);
 const before=hash(fs.readFileSync(f.dir+'/operations.state'));
 const replay=command('/usr/bin/node',[f.script,'child','recover',f.root,f.scenario],{cwd:f.dir});
 const returned=JSON.parse(replay.stdout);need(returned.kind==='storage-generation-synthetic-result'&&returned.status===(name==='normal'?'committed-no-op':'restored-no-op')&&returned.publicationAuthority===false,'restore');
 need(hash(fs.readFileSync(f.dir+'/operations.state'))===before,'restore');verify(f,generation);timerStates(f,true);same(f.dir+'/retained-original.state',original);
 need(f.timers.every((timer,index)=>properties(timer,['Id','UnitFileState']).UnitFileState===enablement[index]),'timer');
 report.engineCompleted=name==='normal';report.oldServicesRestored=name!=='normal';report.expectedRefusal=name!=='normal';report.originalTimersRestored=true;
 report.realRestoredSchedulerExecuted=true;report.timerEnablementUnchanged=true;report.recoveryRepeatPerformedNoMutation=true;report.retainedOriginalUnchanged=true;
 report.operationsSha256=before;report.completeJobTableQuiet=true;report.loadedStorageBudgetsMatched=true;
}
export async function acceptStorageGenerationKernel(){
 guard();
 const publicRoot=fs.mkdtempSync('/tmp/faolla-release-toolchain-lab-storage-generation-');fs.chmodSync(publicRoot,0o755);
 fs.mkdirSync(publicRoot+'/reports',{mode:0o755});fs.chmodSync(publicRoot+'/reports',0o755);
 const root=fs.mkdtempSync('/tmp/faolla-storage-generation-private-');fs.chmodSync(root,0o700);const st=directory(root);
 durable(root+'/fixture.state',JSON.stringify({root,dev:st.dev,ino:st.ino,nonce:randomBytes(12).toString('hex')}));
 for(const name of MODULES){const bytes=fs.readFileSync(path.dirname(fileURLToPath(import.meta.url))+'/'+name);durable(root+'/'+name,bytes);need(hash(fs.readFileSync(root+'/'+name))===hash(bytes),'identity');}
 for(const name of SCENARIOS)fs.mkdirSync(root+'/'+name,{mode:0o700});
 const files=new Set(),report={kind:'storage-generation-kernel-acceptance-v1',synthetic:true,publicationAuthority:false,formalHostTouched:false,productionWriterDurabilityTested:false,status:'running',phase:'readiness',normal:{},failed:{},killed:{}};let error;
 try{
  await wait(()=>jobs().length===0,300000);report.completeJobTableInitiallyQuiet=true;
  for(const name of SCENARIOS){report.phase=name;await scenario(root,name,files,report[name]);}
  report.phase='complete';report.status='accepted';
 }catch(cause){error=cause;report.status='refused';report.reason=reason(cause);}
 finally{
  try{
   for(const name of SCENARIOS){const f=fixture(root,name);signal(f,'storage-release');signal(f,'continue');
    for(const unit of [f.units.upgrade,...f.timers,f.units.daily,f.units.post])if(files.has('/run/systemd/system/'+unit)){owned(f,unit);ctl(['stop',unit]);}
   }
   const failed=[...files].map(file=>path.basename(file)).filter(name=>state(name).ActiveState==='failed');if(failed.length)ctl(['reset-failed',...failed]);
   for(const file of files){const f=SCENARIOS.map(name=>fixture(root,name)).find(candidate=>Object.hasOwn(definitions(candidate,'old'),path.basename(file)));need(f,'cleanup');owned(f,path.basename(file));fs.unlinkSync(file);}
   if(files.size)ctl(['daemon-reload']);report.ownedUnitsRemoved=true;
  }catch(cause){report.ownedUnitsRemoved=false;report.cleanupReason=reason(cause);if(!error)error=cause;report.status='refused';}
  const file=publicRoot+'/reports/storage-generation.json';durable(file,JSON.stringify(report)+'\n',0o644);fs.chmodSync(file,0o644);console.log(JSON.stringify(report));
 }
 if(error)throw Error(reason(error));return report;
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
 const [operation,role,root,scenario,generation,...extra]=process.argv.slice(2);
 try{need(extra.length===0,'guard');if(operation===undefined)await acceptStorageGenerationKernel();
  else{need(operation==='child'&&role&&root&&scenario,'guard');await child(role,root,scenario,generation);}
 }catch(error){console.error(JSON.stringify({kind:'storage-generation-kernel-refused',publicationAuthority:false,reason:reason(error)}));process.exitCode=1;}
}
