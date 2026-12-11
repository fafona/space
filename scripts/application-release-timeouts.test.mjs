import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import {spawn} from 'node:child_process';
import {APPLICATION_RELEASE_TIMEOUT_SECONDS as time,APPLICATION_RELEASE_TIMEOUT_ALLOWANCES as margin} from './application-release-timeouts.mjs';
import {applicationPublicationServicePlan,executeOrdinaryApplicationPublication} from './application-release-publish.mjs';
import {maintenanceWindowPlan,WINDOW_RUNTIME_SECONDS,WINDOW_RESTORE_SECONDS,WINDOW_PUBLISHER_WAIT_SECONDS} from './application-release-maintenance-window-policy.mjs';
import {waitForApplicationReleaseChild} from './application-release-child-supervision.mjs';

const target='a'.repeat(40),baseline='b'.repeat(40);
test('all operational deadlines are finite and the publisher covers every bounded phase plus explicit audit allowance',()=>{
 assert.ok(Object.isFrozen(time));assert.ok(Object.isFrozen(margin));
 for(const value of Object.values(time))assert.ok(Number.isSafeInteger(value)&&value>0&&value*1000<=2147483647);
 assert.equal(time.hostBoot,900);assert.equal(time.stage,1500);
 assert.equal(time.activate,2700);assert.equal(time.recovery,2700);
 const children=time.hostBoot+time.stage+time.activate+time.recovery;
 assert.ok(time.publisherStart>children+margin.publisherReviewAndAudit+2*margin.childTermination);
 assert.ok(time.publisherStop>=time.recovery+margin.recoverySourceAndAudit);
 const plan=applicationPublicationServicePlan(target,baseline);
 assert.ok(plan.properties.includes('TimeoutStartSec='+time.publisherStart));
 assert.ok(plan.properties.includes('TimeoutStopSec='+time.publisherStop));
 assert.ok(plan.properties.includes('Restart=no'));
});

test('window covers main termination AND the separate stop-post budget, preparation and restoration',()=>{
 // systemd v239 service_enter_signal and service_enter_stop_post independently
 // arm timeout_stop_usec. This covers two ordinary stop phases; an unkillable
 // process can still outlast the operational deadline and must remain refused.
 assert.equal(margin.publisherStopPhases,2);
 const publisherBound=time.publisherStart+margin.publisherStopPhases*time.publisherStop+margin.publisherObservation;
 assert.ok(time.windowPublisherWait>=publisherBound);
 assert.ok(time.windowRuntime>margin.windowPreparation+time.windowPublisherWait+margin.windowRestoration);
 assert.ok(time.windowRestore>time.windowPublisherWait+margin.windowRestoration);
 assert.equal(WINDOW_RUNTIME_SECONDS,time.windowRuntime);
 assert.equal(WINDOW_RESTORE_SECONDS,time.windowRestore);
 assert.equal(WINDOW_PUBLISHER_WAIT_SECONDS,time.windowPublisherWait);
 const plan=maintenanceWindowPlan(target,baseline);
 assert.ok(plan.properties.includes('RuntimeMaxSec='+time.windowRuntime));
 assert.ok(plan.properties.includes('TimeoutStopSec='+time.windowRestore));
 // The old outer budget would abandon a still-authorized stop-post phase.
 assert.ok(15000<publisherBound);
});

test('host child invocations use the reviewed budget and the isolated window copies its new dependency',()=>{
 const read=name=>fs.readFileSync(new URL('./'+name,import.meta.url),'utf8');
 const publisher=read('application-release-publish.mjs');
 for(const phase of ['hostBoot','stage','activate','recovery'])assert.match(publisher,new RegExp('TIMEOUT\\.'+phase+'\\*1000'));
 assert.doesNotMatch(publisher,/timeout:900000|timeout:1500000|activate\.log',600000/u);
 assert.match(read('application-release-maintenance-window-kernel.mjs'),/const MODULES=\[[^\]]*'application-release-timeouts\.mjs'/u);
 const workflow=fs.readFileSync(new URL('../.github/workflows/release-toolchain.yml',import.meta.url),'utf8');
 assert.match(workflow,/sudo -n \/usr\/bin\/node --test scripts\/application-release-timeouts\.test\.mjs/u);
});

function birth(pid){
 const text=fs.readFileSync('/proc/'+pid+'/stat','utf8'),tail=text.slice(text.lastIndexOf(')')+2).trim().split(/\s+/u);
 return {pid,uid:fs.statSync('/proc/'+pid).uid,startTicks:tail[19]};
}
async function localChild(body){
 const actor=spawn(process.execPath,['-e',body],{stdio:['ignore','pipe','pipe'],windowsHide:true});
 const closed=new Promise(resolve=>actor.once('close',(code,signal)=>resolve({code,signal})));
 let timer;
 try{
  await new Promise((resolve,reject)=>{
   let output='';
   timer=setTimeout(()=>reject(Error('fixture_readiness_deadline')),5000);
   actor.once('error',reject);actor.once('exit',()=>reject(Error('fixture_early_exit')));
   actor.stdout.on('data',bytes=>{output+=bytes.toString();if(output==='ready\n')resolve();else reject(Error('fixture_output'));});
   actor.stderr.on('data',()=>reject(Error('fixture_stderr')));
  });
  return {actor,closed,original:birth(actor.pid)};
 }catch(error){
  if(actor.pid&&actor.exitCode===null&&actor.signalCode===null)actor.kill('SIGKILL');
  await closed;throw error;
 }finally{clearTimeout(timer);}
}
async function cleanup(child){
 if(child.actor.exitCode===null&&child.actor.signalCode===null){
  assert.deepEqual(birth(child.actor.pid),child.original);
  child.actor.kill('SIGKILL');
 }
 await child.closed;
}

test('real slow finisher exceeds the old relative cutoff and completes before the new deadline',
 {skip:process.platform!=='linux'||process.getuid?.()!==0,timeout:10000},async()=>{
 const deadline=2250,oldCutoff=deadline*600/time.activate;
 const child=await localChild("process.stdout.write('ready\\n');setTimeout(()=>process.exit(0),800);");
 const started=performance.now();
 try{
  assert.deepEqual(await waitForApplicationReleaseChild(child.actor,{captureIdentity:birth,timeoutMs:deadline}),{code:0,signal:null});
  const elapsed=performance.now()-started;
  assert.ok(elapsed>oldCutoff&&elapsed<deadline);assert.equal(child.actor.killed,false);
 }finally{await cleanup(child);}
});

test('real shortened TERM/KILL finishes before independent recovery and the parent test bound',
 {skip:process.platform!=='linux'||process.getuid?.()!==0,timeout:15000},async()=>{
 const actor=await localChild("process.on('SIGTERM',()=>{});process.stdout.write('ready\\n');setInterval(()=>{},1000);setTimeout(()=>process.exit(0),10000);");
 const events=[];let recovery,timer;
 try{
  const result=await Promise.race([
   executeOrdinaryApplicationPublication({target,
    admit:async()=>events.push('admit'),stage:async()=>events.push('stage'),
    activate:async()=>{
     events.push('activate');
     await waitForApplicationReleaseChild(actor.actor,{captureIdentity:birth,timeoutMs:80,terminateGraceMs:40,exitGraceMs:1000});
    },
    failed:async error=>{assert.equal(error.message,'application_publication_controller_timeout');events.push('timeout');},
    recover:async()=>{
     assert.deepEqual(await actor.closed,{code:null,signal:'SIGKILL'});events.push('stop-finished');
     recovery=await localChild("process.stdout.write('ready\\n');setTimeout(()=>process.exit(0),120);");
     await waitForApplicationReleaseChild(recovery.actor,{captureIdentity:birth,timeoutMs:2000});
     events.push('recovery-finished');return {actualTarget:target};
    },
    audit:async()=>{events.push('audit');return {target};},complete:async()=>events.push('completed'),
   }),
   new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('fixture_parent_deadline')),5000);}),
  ]);
  assert.deepEqual(result,{target});
  assert.deepEqual(events,['admit','stage','activate','timeout','stop-finished','recovery-finished','audit','completed']);
 }finally{clearTimeout(timer);await cleanup(actor);if(recovery)await cleanup(recovery);}
});
