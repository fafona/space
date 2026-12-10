import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter,once} from 'node:events';
import {spawn,spawnSync} from 'node:child_process';
import {waitForApplicationReleaseChild} from './application-release-child-supervision.mjs';

const identity=()=>({pid:12345,uid:0,startTicks:'45678'});
function fixture(captureIdentity=identity,settings={}){
 const actor=new EventEmitter(),signals=[];actor.pid=12345;
 actor.unreferenced=false;actor.unref=()=>{actor.unreferenced=true;};
 actor.kill=value=>{signals.push(value);return true;};
 const promise=waitForApplicationReleaseChild(actor,{captureIdentity,timeoutMs:25,terminateGraceMs:15,exitGraceMs:15,...settings});
 return{actor,signals,promise};
}
const refused=(promise,reason)=>assert.rejects(promise,error=>error.message==='application_publication_'+reason);

test('a witnessed child can succeed only by an ordinary zero exit before its deadline',async()=>{
 const {actor,promise,signals}=fixture(identity,{timeoutMs:1000});
 actor.emit('close',0,null);
 assert.deepEqual(await promise,{code:0,signal:null});assert.deepEqual(signals,[]);
 assert.equal(actor.listenerCount('error'),0);assert.equal(actor.listenerCount('close'),0);
});

test('a failed initial witness has a deadline, performs no signals and never accepts a zero exit',async()=>{
 for(const code of ['EACCES','ENOENT','ESRCH','process_identity_drift']){
  for(const closes of [false,true]){
   let reads=0;
   const {actor,promise,signals}=fixture(()=>{reads++;throw Object.assign(Error('unreadable'),{code});});
   const result=refused(promise,'controller_identity_unconfirmed');
   if(closes)actor.emit('close',0,null);
   await result;assert.equal(reads,1);assert.deepEqual(signals,[]);assert.equal(actor.unreferenced,true);
   if(!closes)actor.emit('close',0,null);
  }
 }
});

test('spawn errors and abnormal exits reject without signals or an uncaught late child error',async()=>{
 const f=fixture(identity,{timeoutMs:1000});
 const result=refused(f.promise,'controller_start_failed');
 f.actor.emit('error',Error('spawn failed'));await result;
 assert.doesNotThrow(()=>f.actor.emit('error',Error('late failure')));
 f.actor.emit('close',-2,null);assert.deepEqual(f.signals,[]);
 for(const [code,signal]of [[1,null],[null,'SIGTERM']]){
  const {actor,promise,signals}=fixture(identity,{timeoutMs:1000});
  actor.emit('close',code,signal);await refused(promise,'controller_refused');assert.deepEqual(signals,[]);
 }
});

test('timeouts recheck the original birth before each bounded TERM and KILL, then fail without waiting forever for close',async()=>{
 let reads=0;
 const {actor,promise,signals}=fixture(()=>{reads++;return identity();});
 await refused(promise,'controller_timeout');
 assert.deepEqual(signals,['SIGTERM','SIGKILL']);assert.equal(reads,3);
 actor.emit('close',null,'SIGKILL');
});

test('a child that handles timeout SIGTERM and exits zero still fails the timed-out stage',async()=>{
 const {actor,promise,signals}=fixture();
 actor.kill=value=>{signals.push(value);actor.emit('close',0,null);return true;};
 await refused(promise,'controller_timeout');assert.deepEqual(signals,['SIGTERM']);
});

test('a late close cannot beat a deadline whose timer was delayed by synchronous identity observation',async()=>{
 const {actor,promise,signals}=fixture(()=>{
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,35);return identity();
 },{timeoutMs:10});
 actor.emit('close',0,null);
 await refused(promise,'controller_timeout');assert.deepEqual(signals,[]);
});

test('PID reuse, uid changes and observation errors never signal an unverified process',async()=>{
 for(const changed of [{...identity(),pid:12346},{...identity(),startTicks:'45679'},{...identity(),uid:1000},null]){
  let reads=0;
  const {actor,promise,signals}=fixture(()=>++reads===1?identity():changed);
  await refused(promise,'controller_identity_changed');assert.deepEqual(signals,[]);actor.emit('close',0,null);
 }
 for(const failure of ['EACCES','ENOENT','ESRCH','process_identity_drift']){
  let reads=0;
  const {actor,promise,signals}=fixture(()=>{
   if(++reads===1)return identity();throw Object.assign(Error('private diagnostic'),{code:failure});
  });
  await refused(promise,'controller_identity_unconfirmed');assert.deepEqual(signals,[]);actor.emit('close',0,null);
 }
});

test('identity is copied at birth and is rechecked again before escalating to KILL',async()=>{
 const initial=identity();let reads=0;
 const {actor,promise,signals}=fixture(()=>++reads===1?initial:identity());
 initial.startTicks='99999';
 actor.kill=value=>{signals.push(value);if(value==='SIGTERM')initial.startTicks='99999';return true;};
 await refused(promise,'controller_timeout');assert.deepEqual(signals,['SIGTERM','SIGKILL']);actor.emit('close',0,null);
 let secondReads=0;
 const second=fixture(()=>++secondReads<3?identity():{...identity(),startTicks:'99999'});
 await refused(second.promise,'controller_identity_changed');assert.deepEqual(second.signals,['SIGTERM']);second.actor.emit('close',0,null);
});

test('kill errors are caught by the awaited operation instead of escaping a timer callback',async()=>{
 for(const throws of [true,false]){
  const {actor,promise,signals}=fixture();
  actor.kill=value=>{signals.push(value);if(throws)throw Error('kill failed');return false;};
  await refused(promise,throws?'controller_identity_unconfirmed':'controller_signal_unconfirmed');
  assert.deepEqual(signals,['SIGTERM']);actor.emit('close',0,null);
 }
});

test('a real live local child cannot keep a failed-witness observation pending',async()=>{
 const actor=spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{stdio:'ignore',windowsHide:true});
 const closed=once(actor,'close');
 try{
  await once(actor,'spawn');
  const promise=waitForApplicationReleaseChild(actor,{captureIdentity:()=>{throw Object.assign(Error('synthetic unavailable witness'),{code:'EACCES'});},timeoutMs:30});
  await refused(promise,'controller_identity_unconfirmed');
  assert.equal(actor.exitCode,null);assert.equal(actor.killed,false);
 }finally{
  // Test cleanup owns this exact ChildProcess; the publication helper was
  // not given a valid process witness and never signalled it.
  actor.ref();actor.kill('SIGKILL');await closed;
 }
});

test('a failed-witness child cannot keep the supervisor CLI alive after its awaited failure',()=>{
 const moduleUrl=new URL('./application-release-child-supervision.mjs',import.meta.url).href;
 const script=`import {spawn} from 'node:child_process';
 import {waitForApplicationReleaseChild} from ${JSON.stringify(moduleUrl)};
 const actor=spawn(process.execPath,['-e','setTimeout(()=>{},8000)'],{stdio:'ignore',windowsHide:true});
 try{await waitForApplicationReleaseChild(actor,{captureIdentity:()=>{throw Error('missing witness');},timeoutMs:30});process.exitCode=2;}
 catch(error){console.log(JSON.stringify({code:error.message,killed:actor.killed,exitCode:actor.exitCode}));}`;
 const result=spawnSync(process.execPath,['--input-type=module','-e',script],{encoding:'utf8',timeout:3000,windowsHide:true});
 assert.equal(result.error,undefined);assert.equal(result.status,0,result.stderr);
 assert.deepEqual(JSON.parse(result.stdout),{code:'application_publication_controller_identity_unconfirmed',killed:false,exitCode:null});
});
