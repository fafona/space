// Disposable GitHub-hosted Linux acceptance only. Never a production closure
// or a way to mint synthetic host evidence. Uses the real default lock paths
// so the ORIGINAL private lock-capability branch is exercised without ports.
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {withOnlineToolPreparationLocks,readOrdinaryPreparationHistoryWindow} from './prepare-online-release-tool.mjs';
import {withTemplate270OrdinaryHistoryWindow,readTemplate270NativeHistoryContext} from './ordinary-unpublished-template-occupied-history-gate.mjs';
import {captureProcessFact} from './application-release-template270-native-process.mjs';
import {assertSameNodeProcess} from './release-toolchain-process-identity.mjs';
import {acceptTemplate270NativePublisherJob} from './application-release-template270-native-job-kernel.mjs';
const DEPLOY='/www/wwwroot/merchant-space.deploy.lock',MAINTENANCE='/var/lib/faolla-maintenance/merchant-space';
export async function acceptTemplate270NativeLocks(){
 assert.equal(process.platform,'linux');assert.equal(process.getuid(),0);assert.equal(process.execPath,'/usr/bin/node');
 assert.equal(process.env.GITHUB_ACTIONS,'true');assert.equal(process.env.RUNNER_ENVIRONMENT,'github-hosted');
 assert.equal(process.env.FAOLLA_TEMPLATE270_NATIVE_CI,'1');
 for(const f of ['/root/.pm2/pm2.pid','/var/lib/faolla-online-release/active.json','/www/wwwroot/merchant-space.current',DEPLOY,MAINTENANCE+'/operation.lock'])assert.equal(fs.existsSync(f),false,f);
 const original=await import('./check-production-runtime-supervision.mjs');
 assertSameNodeProcess(captureProcessFact(process.pid),original.captureProcessFact(process.pid));
 const created=[],identities=new Map();let lockIdentity,tokenAfter;
 const directory=location=>{if(fs.existsSync(location))return;const parent=path.posix.dirname(location);if(parent!==location)directory(parent);fs.mkdirSync(location,{mode:0o700});created.push(location);identities.set(location,fs.lstatSync(location));};
 directory('/www/wwwroot');directory(MAINTENANCE);fs.writeFileSync(DEPLOY,'retained kernel fixture\n',{flag:'wx',mode:0o600});lockIdentity=fs.lstatSync(DEPLOY);
 try{
  withOnlineToolPreparationLocks({deployLock:DEPLOY,maintenance:MAINTENANCE},lock=>{
   const witness=readOrdinaryPreparationHistoryWindow(lock);assert.equal(witness.lane,'tool-preparation');
   const contender=spawnSync('/usr/bin/flock',['--nonblock',DEPLOY,'/usr/bin/true']);assert.equal(contender.status,1);
   const value=withTemplate270OrdinaryHistoryWindow({lane:'tool-preparation',target:'a'.repeat(40),lock},token=>{
    tokenAfter=token;
    // Authentic lock recognized; synthetic state is still refused before any
    // original artifact/host observation can run. No fixture gets authority.
    assert.throws(()=>readTemplate270NativeHistoryContext(token,'{}'),/history_original_record_changed/);
    assert.throws(()=>readTemplate270NativeHistoryContext({...token},'{}'),/history_lock_required/);
    return 'genuine-lock-window';
   });assert.equal(value,'genuine-lock-window');
   assert.throws(()=>readTemplate270NativeHistoryContext(tokenAfter,'{}'),/history_lock_required/);
  },{existingDeployLock:true});
  assert.equal(fs.existsSync(MAINTENANCE+'/operation.lock'),false);
  assert.equal(spawnSync('/usr/bin/flock',['--nonblock',DEPLOY,'/usr/bin/true']).status,0);
  assert.equal(fs.readFileSync(DEPLOY,'utf8'),'retained kernel fixture\n');
  assert.equal(fs.lstatSync(DEPLOY).ino,lockIdentity.ino);
 }finally{
  const actual=fs.lstatSync(DEPLOY);assert.equal(actual.dev,lockIdentity.dev);assert.equal(actual.ino,lockIdentity.ino);fs.unlinkSync(DEPLOY);
  for(const directory of created.reverse()){const before=identities.get(directory),actual=fs.lstatSync(directory);assert.equal(actual.dev,before.dev);assert.equal(actual.ino,before.ino);fs.rmdirSync(directory);}
 }
 const publisherJob=await acceptTemplate270NativePublisherJob();
 return {kind:'template270-native-original-kernel-lock-accepted',formalHostTouched:false,publicationAuthority:false,publisherJob};
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url)console.log(JSON.stringify(await acceptTemplate270NativeLocks()));
