// Private fixture: verifies the real lock managers and actual history handlers,
// not the full traffic controller, recovery, candidate startup or a V2 receipt.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';

const release='/var/lib/faolla-online-release', maintenance='/var/lib/faolla-maintenance/merchant-space';
const operation=maintenance+'/operation.lock', deploy='/www/wwwroot/merchant-space.deploy.lock';
const head='/var/lib/faolla-online-retention.head.json', journal='/var/lib/faolla-application-operations';
const target='5'.repeat(40), baseline='4'.repeat(40), other='7'.repeat(40);
const template='2b1716c08a0f93607fcc0a1efec8383af5dac83c';
const stageDir='/var/lib/faolla-online-code/'+target, stageDriver=stageDir+'/scripts/online-traffic-release.mjs';
const env={PATH:'/usr/sbin:/usr/bin:/sbin:/bin',LC_ALL:'C',HOME:'/nonexistent',
 FAOLLA_TEMPLATE270_OUTER_NETNS:process.env.FAOLLA_TEMPLATE270_OUTER_NETNS,
 FAOLLA_TEMPLATE270_OUTER_MNTNS:process.env.FAOLLA_TEMPLATE270_OUTER_MNTNS};
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const readhash=file=>hash(fs.readFileSync(file));
const write=(file,value)=>fs.writeFileSync(file,JSON.stringify(value)+'\n',{flag:'wx',mode:0o600});
const mkdir=dir=>fs.mkdirSync(dir,{recursive:true,mode:0o700});
const withPending=(name,test)=>{
 const dir=release+'/'+name;
 mkdir(dir);write(dir+'/state.json',{target:name,status:'preparing'});
 try{return test();}finally{fs.unlinkSync(dir+'/state.json');fs.rmdirSync(dir);}
};
const report=(scenario,fields={})=>console.log(JSON.stringify({scenario,pass:true,...fields}));
const realFlockBusy=()=>{
 const r=spawnSync('/usr/bin/flock',['--nonblock',deploy,'/usr/bin/true'],{env,encoding:'utf8',timeout:2000});
 assert.ifError(r.error);assert.equal(r.signal,null);assert.equal(r.status,1);
};
const swapOperation=work=>{
 const parked=maintenance+'/lab-parked-operation';
 const inode=fs.lstatSync(operation,{bigint:true}).ino;
 fs.renameSync(operation,parked);mkdir(operation);
 assert.notEqual(fs.lstatSync(operation,{bigint:true}).ino,inode);
 try{return work();}finally{fs.rmdirSync(operation);fs.renameSync(parked,operation);}
};

assert.equal(process.platform,'linux');assert.equal(process.getuid(),0);assert.equal(process.execPath,'/usr/bin/node');
assert.equal(fs.readFileSync('/LOCAL_ISOLATION_SENTINEL','utf8'),'isolated-fixed-linux-node-lab-only\n');
for(const [ns,outer] of [['net',env.FAOLLA_TEMPLATE270_OUTER_NETNS],['mnt',env.FAOLLA_TEMPLATE270_OUTER_MNTNS]]){
 assert.match(outer??'',new RegExp(`^${ns}:\\[[0-9]+\\]$`));assert.notEqual(fs.readlinkSync('/proc/self/ns/'+ns),outer);
}
const interfaces=spawnSync('/usr/sbin/ip',['-j','link','show'],{env,encoding:'utf8',timeout:2000});
assert.ifError(interfaces.error);assert.equal(interfaces.status,0);assert.deepEqual(JSON.parse(interfaces.stdout).map(r=>[r.ifname,r.flags.includes('UP')]),[['lo',false]]);
for(const file of ['/root','/run','/mnt','/sys','/var/lib/faolla-application-publications'])assert.equal(fs.existsSync(file),false);

if(process.argv[1]===stageDriver){
 assert.equal(process.cwd(),stageDir);assert.equal(process.argv.length,4);
 assert.equal(process.argv[3],target);
 const action=process.argv[2];
 const {readOrdinaryStageHistoryWindow,withApplicationPublicationLocks}=await import('./online-release-retention-writer.mjs');
 const {assertOrdinaryApplicationHistoryPreflight}=await import('./application-release-history-preflight.mjs');
 const {assertOrdinaryBookingCompatibleHistoryUnderStage}=await import('./booking-handoff-pending.mjs');
 let saved;
 await withApplicationPublicationLocks({target,action},async lock=>{
  saved=lock;realFlockBusy();assert.equal(fs.readdirSync(operation).length,0);
  if(action==='finish-stage'){
   assert.throws(()=>readOrdinaryStageHistoryWindow(lock,target),/ordinary_history_lock_required/u);
   assert.throws(()=>assertOrdinaryApplicationHistoryPreflight({target,baseline,lock}),/ordinary_history_lock_required/u);
   report('other-real-publication-lane-does-not-mint');return;
  }
  assert.equal(action,'stage-application');
  const witness=readOrdinaryStageHistoryWindow(lock,target);
  assert.equal(witness.lane,action);assert.match(witness.lockWindowSha256,/^[a-f0-9]{64}$/u);
  assert.equal(readOrdinaryStageHistoryWindow(lock,target),witness);
  assert.equal(assertOrdinaryApplicationHistoryPreflight({target,baseline,lock}),true);
  report('exact-stage-invocation-lock-and-actual-preflight', {isolatedDriver:true});
  assert.throws(()=>readOrdinaryStageHistoryWindow({...lock},target),/ordinary_history_lock_required/u);
  assert.throws(()=>readOrdinaryStageHistoryWindow(lock,other),/ordinary_history_lock_required/u);
  assert.throws(()=>assertOrdinaryApplicationHistoryPreflight({target:other,baseline,lock}),/ordinary_history_lock_required/u);
  assert.throws(()=>assertOrdinaryApplicationHistoryPreflight({target,baseline:other,lock}),/application_history_baseline/u);
  withPending(other,()=>assert.throws(()=>assertOrdinaryBookingCompatibleHistoryUnderStage(lock,target),/online_tool_release_pending/u));
  withPending(template,()=>assert.throws(()=>assertOrdinaryApplicationHistoryPreflight({target,baseline,lock}),/history_original_record_changed/u));
  report('stage-rejects-lock-copy-wrong-target-wrong-baseline-and-pending-records');
  swapOperation(()=>assert.throws(()=>readOrdinaryStageHistoryWindow(lock,target),/operation_lock_(?:birth_)?changed/u));
  assert.throws(()=>readOrdinaryStageHistoryWindow(lock,target),/operation_lock_(?:birth_)?changed|ordinary_history_lock_drift/u);
  report('stage-operation-inode-replacement-and-restoration-refused');
 });
 assert.throws(()=>readOrdinaryStageHistoryWindow(saved,target),/ordinary_history_lock_required/u);
 assert.equal(fs.existsSync(operation),false);
 report(action+'-scope-released');
}else{
 assert.equal(process.argv[1],'/app/scenario.mjs');
 for(const dir of ['/www',release,journal,'/var/lib/faolla-online-code',maintenance])assert.equal(fs.existsSync(dir),false);
 mkdir('/www/wwwroot');mkdir(release);mkdir(maintenance);
 write(deploy,{isolatedDeployLock:true});write(release+'/active.json',{target:baseline});
 write(maintenance+'/state.json',{phase:'ended'});write(head,{isolatedHead:true});
 const preserve=[deploy,release+'/active.json',maintenance+'/state.json',head].map(p=>[p,readhash(p),fs.lstatSync(p,{bigint:true}).ino]);
 const {readOrdinaryPreparationHistoryWindow,withOnlineToolPreparationLocks}=await import('./scripts/prepare-online-release-tool.mjs');
 const {assertOrdinaryBookingCompatibleHistoryUnderPreparation}=await import('./scripts/booking-handoff-pending.mjs');
 const {readOrdinaryStageHistoryWindow,withOnlineRetentionLocks}=await import('./scripts/online-release-retention-writer.mjs');
 const lockPaths={deployLock:deploy,maintenance}, options={existingDeployLock:true};
 let saved,first;
 await withOnlineToolPreparationLocks(lockPaths,async checker=>{
  saved=checker;first=readOrdinaryPreparationHistoryWindow(checker);
  assert.equal(first.lane,'tool-preparation');assert.match(first.lockWindowSha256,/^[a-f0-9]{64}$/u);
  assert.equal(readOrdinaryPreparationHistoryWindow(checker),first);realFlockBusy();
  assert.equal(assertOrdinaryBookingCompatibleHistoryUnderPreparation(checker,target),true);
  await Promise.resolve();
  assert.equal(readOrdinaryPreparationHistoryWindow(checker),first);realFlockBusy();
  withPending(other,()=>assert.throws(()=>assertOrdinaryBookingCompatibleHistoryUnderPreparation(checker,target),/online_tool_release_pending/u));
  withPending(template,()=>assert.throws(()=>assertOrdinaryBookingCompatibleHistoryUnderPreparation(checker,target),/history_original_record_changed/u));
  report('ordinary-preparation-holds-real-flock-across-await-and-scans-history');
  assert.throws(()=>readOrdinaryPreparationHistoryWindow(()=>true),/ordinary_history_lock_required/u);
  assert.throws(()=>readOrdinaryPreparationHistoryWindow(checker.bind(null)),/ordinary_history_lock_required/u);
  swapOperation(()=>assert.throws(()=>readOrdinaryPreparationHistoryWindow(checker),/operation_lock_changed/u));
  assert.throws(()=>readOrdinaryPreparationHistoryWindow(checker),/ordinary_history_lock_drift/u);
  report('preparation-copied-checker-operation-inode-replacement-and-restoration-refused');
 },options);
 assert.equal(fs.existsSync(operation),false);
 assert.throws(()=>readOrdinaryPreparationHistoryWindow(saved),/ordinary_history_lock_required/u);
 withOnlineToolPreparationLocks(lockPaths,checker=>{
  assert.notEqual(readOrdinaryPreparationHistoryWindow(checker).lockWindowSha256,first.lockWindowSha256);
 },options);
 withOnlineToolPreparationLocks(lockPaths,checker=>{
  assert.throws(()=>readOrdinaryPreparationHistoryWindow(checker),/ordinary_history_lock_required/u);
 },{...options,spawn:()=>({status:0})});
 await withOnlineRetentionLocks(lock=>{
  realFlockBusy();
  assert.throws(()=>readOrdinaryStageHistoryWindow(lock,target),/ordinary_history_lock_required/u);
 });
 report('released-injected-and-unrelated-real-locks-refused');
 mkdir(stageDir+'/scripts');
 mkdir(stageDir+'/docs');
 const policy='docs/booking-publication-scope-20261026.json';
 fs.copyFileSync('/app/'+policy,stageDir+'/'+policy,fs.constants.COPYFILE_EXCL);
 for(const name of fs.readdirSync('/app/scripts')){
  const src='/app/scripts/'+name;
  assert.ok(fs.lstatSync(src).isFile());
  // This launcher never transports the traffic controller; only the
  // lock manager and real history/preflight dependencies are under test.
  if(name!=='online-traffic-release.mjs')fs.copyFileSync(src,stageDir+'/scripts/'+name,fs.constants.COPYFILE_EXCL);
 }
 fs.copyFileSync('/app/scenario.mjs',stageDriver,fs.constants.COPYFILE_EXCL);
 for(const action of ['stage-application','finish-stage']){
  const child=spawnSync('/usr/bin/node',[stageDriver,action,target],{cwd:stageDir,env,encoding:'utf8',timeout:12000,maxBuffer:16384});
  process.stdout.write(child.stdout??'');process.stderr.write(child.stderr??'');
  assert.ifError(child.error);assert.equal(child.signal,null);assert.equal(child.status,0);
 }
 assert.deepEqual(fs.readdirSync(release),['active.json']);
 for(const [p,before,inode] of preserve){assert.equal(readhash(p),before);assert.equal(fs.lstatSync(p,{bigint:true}).ino,inode);}
 assert.equal(fs.existsSync(operation),false);assert.equal(fs.existsSync('/var/lib/faolla-application-publications'),false);
 const owners=fs.readdirSync(journal+'/'+target).map(n=>JSON.parse(fs.readFileSync(journal+'/'+target+'/'+n,'utf8')));
 assert.deepEqual(owners.map(r=>r.action).sort(),['finish-stage','stage-application']);
 assert.ok(owners.every(row=>row.kind==='ordinary-application-operation-owner'&&row.target===target&&row.controller.cwd===stageDir));
 report('history-and-retention-preserved',{nativeLockAcquisition:true,stageControllerFixture:true,fullTrafficControllerStarted:false,
  candidateStarted:false,productionConnected:false,v2ReceiptIssued:false,syntheticOwnershipJournalRows:owners.length});
}
