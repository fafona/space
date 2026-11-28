// Owned CI acceptance only. Not a production operator or a TLS setup tool.
import assert from 'node:assert/strict';
import {spawn, spawnSync} from 'node:child_process';
import {mkdtempSync, mkdirSync, realpathSync, rmdirSync, unlinkSync, writeFileSync} from 'node:fs';
import {createInterface} from 'node:readline';
import {setTimeout as delay} from 'node:timers/promises';
import path from 'node:path';

const branch = 'acceptance/member-checkout-pg-tls-preparation-20261128';
const image = 'postgres:15.8', database = 'faolla_owned_tls_reload';
const adminUser = 'checkout_tls_ci_admin', tlsUser = 'checkout_tls_ci_client';
const adminPassword = 'disposable-tls-reload-admin-only', tlsPassword = 'disposable-tls-reload-client-only';
const caName = 'faolla-owned-reload-ca.pem', keyName = 'faolla-owned-reload-key.pem', otherCaName = 'faolla-owned-reload-other-ca.pem';
const knownFiles = [caName,keyName,otherCaName];
const appTag = 'faolla_owned_tls_legacy_held';
const deniedEnvironment = /(?:SUPABASE|STRIPE|SMTP|DATABASE_URL|^PG|^FAOLLA_CHECKOUT_(?:RUNTIME_JWT|PG_)|^DOCKER_(?:HOST|CONTEXT|TLS_VERIFY|CERT_PATH))/i;
const guard = () => {
 assert.ok(process.argv.length===2&&process.platform==='linux'&&process.arch==='x64'&&process.getuid()>0);
 assert.equal(process.env.GITHUB_ACTIONS,'true'); assert.equal(process.env.RUNNER_ENVIRONMENT,'github-hosted');
 assert.equal(process.env.GITHUB_REPOSITORY,'fafona/space'); assert.equal(process.env.GITHUB_REF,'refs/heads/'+branch);
 for(const [key,value] of Object.entries(process.env)) if(deniedEnvironment.test(key)) assert.ok(!value,'preconfigured_connection_refused');
 assert.match(process.env.GITHUB_SHA??'',/^[a-f0-9]{40}$/);
 assert.match(process.env.CHECKOUT_TLS_OWNED_CONTAINER??'',/^[a-f0-9]{64}$/);
 const temp=process.env.RUNNER_TEMP;
 assert.equal(typeof temp,'string'); assert.ok(/^\/home\/runner\/work\/[A-Za-z0-9._/-]+$/.test(temp)); assert.equal(realpathSync(temp),temp);
 return {temp,container:process.env.CHECKOUT_TLS_OWNED_CONTAINER};
};
const {temp,container}=guard();
const output=path.join(temp,'faolla-owned-pg-tls-reload-report'); mkdirSync(output,{mode:0o700});
const report={v:1,scope:'owned-postgres-15.8-native-tls-reload',commit:process.env.GITHUB_SHA,checks:[],phase:'container_identity',passed:false,
 cleanupPassed:false,productionConnected:false,productionChanged:false,productionTopologyVerified:false};
const env={PATH:'/usr/local/bin:/usr/bin:/bin',LC_ALL:'C',HOME:output};
const dockerPrefix=['--host','unix:///var/run/docker.sock'];
const docker=(args,input)=>spawnSync('docker',[...dockerPrefix,...args],{input,encoding:'utf8',env,timeout:12000,maxBuffer:262144,shell:false});
const need=(value,code)=>{if(!value) throw Error(code);};
const done=(result,code)=>{need(result.status===0&&!result.signal&&!result.error,code);return result.stdout.trim();};
const dockerIdentity=()=>{
 const format='{"id":{{json .Id}},"image":{{json .Config.Image}},"label":{{json (index .Config.Labels "io.faolla.checkout-tls-reload")}},"running":{{json .State.Running}},"health":{{json .State.Health.Status}},"startedAt":{{json .State.StartedAt}},"restarts":{{json .RestartCount}},"bindings":{{json .HostConfig.PortBindings}},"network":{{json .HostConfig.NetworkMode}}}';
 const info=JSON.parse(done(docker(['inspect','--type=container','--format',format,container]),'fixture_inspection_failed'));
 need(info.id===container&&info.image===image&&info.label==='isolated-postgres-15-8'&&info.running===true&&info.health==='healthy'
  &&info.restarts===0&&Number.isFinite(Date.parse(info.startedAt))&&Object.keys(info.bindings??{}).length===0&&!['host','none','bridge'].includes(info.network),'fixture_identity_refused');
 return info;
};
const connectArgs=(user,mode='disable',identity='127.0.0.1',trust=caName,app='faolla_owned_tls_reload_probe',db=database)=>{
 const info=`host=${identity} hostaddr=127.0.0.1 dbname=${db} user=${user} port=5432 sslmode=${mode} sslrootcert=/tmp/${trust} connect_timeout=3 application_name=${app}`;
 return ['exec','-i','--user','postgres',container,'env','-i','PATH=/usr/lib/postgresql/15/bin:/usr/local/bin:/usr/bin:/bin','LC_ALL=C',
  'HOME=/var/lib/postgresql','PGOPTIONS=-c statement_timeout=6000 -c lock_timeout=1500',`PGPASSWORD=${user===adminUser?adminPassword:tlsPassword}`,
  'psql','-X','-w','-qAt','-v','ON_ERROR_STOP=1','-d',info];
};
const query=(sql,...options)=>docker(connectArgs(...options),sql+'\n');
const control=(sql,code='fixture_control_failed')=>done(query(sql,adminUser),code);
const legacySnapshot=`SELECT json_build_object('db',current_database(),'actor',current_user,'version',current_setting('server_version_num'),
 'pid',pg_backend_pid(),'postmaster',extract(epoch FROM pg_postmaster_start_time())::text,'ssl',(SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()),
 'setting',current_setting('ssl'),'sslContext',(SELECT context FROM pg_settings WHERE name='ssl'),'pendingRestart',(SELECT pending_restart FROM pg_settings WHERE name='ssl'));`;
const newLegacy=()=>JSON.parse(control(legacySnapshot,'legacy_probe_failed'));
const continuity=(left,right,mode,sameBackend)=>{
 need(right.db===database&&right.actor===adminUser&&right.version==='150008'&&right.ssl===false&&right.setting===mode
  &&right.postmaster===left.postmaster&&right.sslContext==='sighup'&&right.pendingRestart===false
  &&(sameBackend?right.pid===left.pid:right.pid!==left.pid),'legacy_continuity_failed');
};
const retryUntil=async (wanted,original)=>{
 const until=Date.now()+10000;
 do {
  const observed=newLegacy();
  need(observed.postmaster===original.postmaster,'postmaster_restarted');
  if(observed.setting===wanted)return observed;
  await delay(75);
 }while(Date.now()<until);
 throw Error('reload_did_not_converge');
};
const refuse=(result,reason,code)=>need(result.status===2&&!result.error&&!result.signal&&result.stdout.trim()===''&&reason.test(result.stderr),code);

function startLegacy() {
 const child=spawn('docker',[...dockerPrefix,...connectArgs(adminUser,'disable','127.0.0.1',caName,appTag)],{env,stdio:['pipe','pipe','pipe']});
 const input=createInterface({input:child.stdout,crlfDelay:Infinity});
 let pending=null,exit=null,stderrBytes=0;
 const rejectPending=()=>{if(pending){const {reject}=pending;pending=null;reject(Error('held_backend_disconnected'));}};
 const closed=new Promise(resolve=>{
  child.on('error',rejectPending);
  child.once('close',(code,signal)=>{exit={code,signal};rejectPending();resolve(exit);});
 });
 child.stderr.on('data',chunk=>{stderrBytes+=chunk.length;if(stderrBytes>8192) child.kill();});
 child.stdin.on('error',rejectPending);
 input.on('line',line=>{if(!pending)return;const {resolve}=pending;pending=null;resolve(line);});
 return {
  async query(){
   need(!pending&&!exit,'held_backend_unavailable');
   let timer;
   try {return JSON.parse(await new Promise((resolve,reject)=>{
    pending={resolve,reject}; timer=setTimeout(()=>{pending=null;reject(Error('held_backend_timeout'));},7000);
    child.stdin.write(legacySnapshot+'\n');
   }));}finally{clearTimeout(timer);}
  },
  async finish(){
   child.stdin.end('\\q\n');
   let timer;
   try {
    const exitValue=await Promise.race([closed,new Promise(resolve=>{timer=setTimeout(()=>resolve(null),3500);})]);
    if(!exitValue){child.kill('SIGKILL');return false;}
    return exitValue.code===0&&exitValue.signal===null&&stderrBytes===0;
   }finally{clearTimeout(timer);input.close();}
  },
 };
}

const hbaSource=()=>{
 const raw=docker(['exec','--user','postgres',container,'sh','-ceu','test "$PGDATA" = /var/lib/postgresql/data; cat -- "$PGDATA/pg_hba.conf"']);
 need(raw.status===0&&!raw.signal&&!raw.error&&raw.stdout.length>0&&raw.stdout.length<32768,'fixture_hba_read_failed');
 return raw.stdout;
};
const writeHba=(contents)=>done(docker(['exec','-i','--user','postgres',container,'sh','-ceu',
 'test "$PGDATA" = /var/lib/postgresql/data; umask 077; target=$(mktemp "$PGDATA/.faolla-ci-hba.XXXXXX"); trap \'rm -f -- "$target"\' EXIT; cat > "$target"; mv -- "$target" "$PGDATA/pg_hba.conf"'],contents),'fixture_hba_write_failed');
const check=async(name,body)=>{report.phase=name;await body();report.checks.push({name,passed:true});};
const goodCertArgs=(key,cert)=>['req','-x509','-newkey','rsa:2048','-nodes','-sha256','-days','1','-subj','/CN=owned-fixture.invalid',
 '-addext','subjectAltName=IP:127.0.0.1','-addext','basicConstraints=critical,CA:TRUE',
 '-addext','keyUsage=critical,digitalSignature,keyEncipherment,keyCertSign','-addext','extendedKeyUsage=serverAuth','-keyout',key,'-out',cert];
const openssl=(args,cwd)=>done(spawnSync('openssl',args,{cwd,env,encoding:'utf8',timeout:12000,maxBuffer:32768,shell:false}),'ephemeral_certificate_generation_failed');

let witness,baseline,held,originalHba,keyDir,settingsTouched=false,hbaTouched=false,roleTouched=false,filesTouched=false;
try {
 await check('owned_unpublished_fixture_and_baseline',()=>{
  witness=dockerIdentity(); baseline=newLegacy(); continuity(baseline,baseline,'off',true);
  need(control("SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p');\nSELECT count(*) FROM pg_roles WHERE rolname='checkout_tls_ci_client';")==='0\n0','fixture_not_empty');
  originalHba=hbaSource();
 });
 await check('legacy_tcp_session_held_before_reload',async()=>{held=startLegacy();baseline=await held.query();continuity(baseline,baseline,'off',true);});
 await check('stage_tls_and_scope_only_the_synthetic_login',()=>{
  keyDir=mkdtempSync(path.join(temp,'faolla-owned-pg-tls-key-'));
  openssl(goodCertArgs(keyName,caName),keyDir);openssl(goodCertArgs('untrusted.key',otherCaName),keyDir);
  filesTouched=true;
  for(const file of knownFiles)done(docker(['cp',path.join(keyDir,file),container+':/tmp/'+file]),'fixture_copy_failed');
  done(docker(['exec','--user','0',container,'chown','postgres:postgres',...knownFiles.map(name=>'/tmp/'+name)]),'fixture_ownership_failed');
  done(docker(['exec','--user','0',container,'chmod','600','/tmp/'+keyName]),'fixture_key_mode_failed');
  roleTouched=true;
  control(`CREATE ROLE ${tlsUser} LOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION CONNECTION LIMIT 2 PASSWORD '${tlsPassword}';`);
  hbaTouched=true;
  writeHba(`hostssl ${database} ${tlsUser} 127.0.0.1/32 scram-sha-256\nhost all ${tlsUser} 0.0.0.0/0 reject\nhost all ${tlsUser} ::/0 reject\nlocal all ${tlsUser} reject\n`+originalHba);
  settingsTouched=true;
  control(`ALTER SYSTEM SET ssl_cert_file='/tmp/${caName}';\nALTER SYSTEM SET ssl_key_file='/tmp/${keyName}';\nALTER SYSTEM SET ssl='on';`);
  need(control('SELECT pg_reload_conf();')==='t','reload_on_signal_failed');
 });
 await check('ssl_on_no_restart_and_legacy_new_connections_keep_working',async()=>{
  continuity(baseline,await retryUntil('on',baseline),'on',false);
  need(control('SELECT count(*) FROM pg_hba_file_rules WHERE error IS NOT NULL;')==='0','fixture_hba_invalid');
  continuity(baseline,await held.query(),'on',true);
  continuity(baseline,newLegacy(),'on',false);
 });
 await check('verified_ip_san_for_exact_synthetic_role',()=>{
  const got=JSON.parse(done(query(legacySnapshot,tlsUser,'verify-full'),'verified_tls_probe_failed'));
  need(got.ssl===true&&got.actor===tlsUser&&got.db===database&&got.version==='150008'&&got.postmaster===baseline.postmaster,'wrong_verified_tls_identity');
 });
 await check('reject_wrong_ca_wrong_ip_plaintext_and_wrong_database',()=>{
  refuse(query(legacySnapshot,tlsUser,'verify-full','127.0.0.1',otherCaName),/certificate verify failed/i,'wrong_ca_not_rejected');
  refuse(query(legacySnapshot,tlsUser,'verify-full','127.0.0.2'),/does not match host name/i,'wrong_ip_not_rejected');
  refuse(query(legacySnapshot,tlsUser),/pg_hba\.conf rejects connection/i,'checkout_plaintext_not_rejected');
  refuse(query(legacySnapshot,tlsUser,'verify-full','127.0.0.1',caName,'faolla_owned_tls_reload_probe','postgres'),/pg_hba\.conf rejects connection/i,'checkout_wrong_database_not_rejected');
 });
 await check('ssl_off_new_tls_refused_while_legacy_sessions_remain',async()=>{
  control("ALTER SYSTEM SET ssl='off';");need(control('SELECT pg_reload_conf();')==='t','reload_off_signal_failed');
  continuity(baseline,await retryUntil('off',baseline),'off',false);
  refuse(query(legacySnapshot,tlsUser,'verify-full'),/server does not support SSL, but SSL was required/i,'new_tls_not_refused_after_off');
  continuity(baseline,await held.query(),'off',true);continuity(baseline,newLegacy(),'off',false);
  assert.deepEqual(dockerIdentity(),witness);
 });
 report.passed=true;
} catch (error) {
 report.failure={phase:report.phase,code:error.constructor===Error&&/^[a-z_]{1,70}$/.test(error.message)?error.message:'acceptance_failed'};
} finally {
 report.phase='cleanup';
 const clean=async()=>{
  let restored=true;
  try {
   if(roleTouched||settingsTouched||hbaTouched||filesTouched){
    assert.deepEqual(dockerIdentity(),witness);
    if(hbaTouched)writeHba(originalHba);
    if(settingsTouched)control('ALTER SYSTEM RESET ssl;\nALTER SYSTEM RESET ssl_cert_file;\nALTER SYSTEM RESET ssl_key_file;');
    if(settingsTouched||hbaTouched){need(control('SELECT pg_reload_conf();')==='t','cleanup_reload_signal_failed');await retryUntil('off',baseline);}
    if(roleTouched)control(`DROP ROLE IF EXISTS ${tlsUser};`);
    if(filesTouched)done(docker(['exec','--user','0',container,'rm','-f','--',...knownFiles.map(name=>'/tmp/'+name)]),'fixture_certificate_cleanup_failed');
    if(hbaTouched)need(hbaSource()===originalHba,'fixture_hba_not_restored');
   }
  }catch{restored=false;}
  try {if(held)need(await held.finish(),'held_backend_close_failed');}catch{restored=false;}
  try {
   if(held){need(control(`SELECT count(*) FROM pg_stat_activity WHERE application_name='${appTag}';`)==='0','legacy_backend_still_present');}
  }catch{restored=false;}
  try {
   if(keyDir){
    need(path.dirname(realpathSync(keyDir))===temp&&path.basename(keyDir).startsWith('faolla-owned-pg-tls-key-'),'owned_key_directory_refused');
    for(const name of [...knownFiles,'untrusted.key']){try{unlinkSync(path.join(keyDir,name));}catch(error){if(error.code!=='ENOENT')throw error;}}
    rmdirSync(keyDir);
   }
  }catch{restored=false;}
  return restored;
 };
 report.cleanupPassed=await clean(); report.passed=report.passed&&report.cleanupPassed;
 if(!report.cleanupPassed)report.cleanupError='fixture_cleanup_incomplete';
 writeFileSync(path.join(output,'report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx',mode:0o600});
 console.log(JSON.stringify({passed:report.passed,checks:report.checks.length,cleanupPassed:report.cleanupPassed,failure:report.failure??null}));
 if(!report.passed)process.exitCode=1;
}
