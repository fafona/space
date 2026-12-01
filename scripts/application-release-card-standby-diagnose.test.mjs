import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizeResurrectedRetirementProcess as normalize} from './release-toolchain-process-observation.mjs';
import {assertOnlineRetentionPersistedProcesses as verify} from './online-release-retention-writer.mjs';
import {classifyCardStandbyPersistence,diagnoseCardStandbyPersistenceOnHost,cardStandbyDiagnosticExitCode} from './application-release-card-standby-diagnose.mjs';

const marker='PRIVATE-SYNTHETIC-NEVER-EMIT';
const name='merchant-space-online-6d3144b63685';
const make=(name,port,pm_id)=>{
 const cwd='/synthetic/'+name;
 return {name,pm_id,pid:1000+pm_id,pm2_env:{name,status:'online',pm_cwd:cwd,pm_exec_path:cwd+'/app',
  exec_interpreter:'/usr/bin/node',args:['start','-p',String(port)],PORT:String(port),
  env:{PORT:String(port),PRIVATE:marker},restart_time:0,created_at:123}};
};
const fixture=()=>{
 const before=[make('exact-active',3106,1),make('exact-rollback',3109,2),make(name,3108,3),make('independent-worker',3102,4)];
 const live=structuredClone(before);live[2].pid=0;live[2].pm2_env.status='stopped';
 return {before:before.map(normalize),live,confirmLive:structuredClone(live),recovery:before[2],
  dump:live.map(row=>structuredClone(row.pm2_env))};
};
const inspect=(fixture,reason,classification='unverified')=>{
 const result=classifyCardStandbyPersistence(fixture,{normalize,verify});
 assert.deepEqual(result,{version:1,kind:'card-standby-persistence-diagnostic',classification,reason,
  mutationPerformed:false,publicationAuthority:false});
 assert.doesNotMatch(JSON.stringify(result),/PRIVATE|synthetic\/|6d3144b63685|pm_cwd|environmentSha256/);
};

test('strict stopped live and dump with no other PM2 changes is persisted',()=>
 inspect(fixture(),'exact-stopped-registry-and-dump','persisted'));
test('confirmed stopped live with exact pre-stop victim alone in dump is not persisted',()=>{
 const f=fixture();f.dump[2]=structuredClone(f.recovery.pm2_env);
 inspect(f,'exact-old-victim-dump','not-persisted');
});
test('normalizes PID-less stopped representation without inferring an online process',()=>{
 const f=fixture();delete f.live[2].pid;delete f.confirmLive[2].pid;
 inspect(f,'exact-stopped-registry-and-dump','persisted');
});
test('does not trust one snapshot after second changes; unchanged normalized rows alone cannot hide raw mismatch',()=>{
 const f=fixture();f.confirmLive[0].pid++;
 inspect(f,'runtime-not-exact');
 const g=fixture();g.confirmLive[0].pm2_env.port_unknown_secret=marker;
 inspect(g,'persisted-registry-not-exact');
});
for(const change of ['foreign-dump-secret','reordered','victim-old-other-mismatch','duplicate-dump','missing-dump','tampered-recovery']){
 test('does not mistake '+change+' for narrowly proved stale persistence',()=>{
  const f=fixture();
  if(change==='foreign-dump-secret')f.dump[0].env.PRIVATE=marker+'-altered';
  if(change==='victim-old-other-mismatch'){f.dump[2]=structuredClone(f.recovery.pm2_env);f.dump[3].pm_cwd='/another';}
  if(change==='duplicate-dump')f.dump[0]=f.dump[1];
  if(change==='missing-dump')f.dump.pop();
  if(change==='tampered-recovery')f.recovery.pm2_env.env.PRIVATE='mismatch';
  if(change==='reordered'){f.dump.reverse();f.live.reverse();f.confirmLive.reverse();inspect(f,'exact-stopped-registry-and-dump','persisted');return;}
  inspect(f,change==='tampered-recovery'?'private-evidence-not-exact':'persisted-registry-not-exact');
 });
}
test('host entry outside the exact installed approved source refuses before IO',async()=>{
 const result=await diagnoseCardStandbyPersistenceOnHost();
 assert.equal(result.classification,'unverified');assert.equal(result.reason,'host-assets-not-exact');
 assert.equal(result.publicationAuthority,false);
 assert.equal(cardStandbyDiagnosticExitCode(result),11);
});
test('only fixed rejection codes and known class exit statuses are exposed',()=>{
 const values=['assets','evidence','runtime','rpc'].map(stage=>cardStandbyDiagnosticExitCode({classification:'unverified',reason:'host-'+stage+'-not-exact'}));
 assert.deepEqual(values,[11,12,13,14]);
 assert.equal(cardStandbyDiagnosticExitCode({classification:'unverified',reason:'constructor'}),15);
 assert.equal(cardStandbyDiagnosticExitCode({classification:'persisted'}),0);
 assert.equal(cardStandbyDiagnosticExitCode({classification:'not-persisted'}),0);
});
test('host source contains no PM2 lifecycle, shell fallback, unbounded log or public exception path',()=>{
 const source=readFileSync(new URL('./application-release-card-standby-diagnose.mjs',import.meta.url),'utf8');
 assert.match(source,/['"]getVersion['"]/);assert.match(source,/['"]getMonitorData['"]/);
 assert.match(source,/RegistryCapacitySession/);assert.match(source,/pm2-control\.py.*94da8c/);
 assert.doesNotMatch(source,/['"](?:stopProcessId|deleteProcessId|startProcessId|save|jlist|stop|resurrect|restart)['"]|console\.|\/environ['"]/);
});
