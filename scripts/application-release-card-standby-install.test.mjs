import assert from 'node:assert/strict';
import test from 'node:test';
import {spawnSync} from 'node:child_process';
import * as fs from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {applicationReleaseInstallGitPlan} from './application-release-install.mjs';
import {CARD_RECOVERY_TOOL_FILES} from './application-release-card-recovery-source.mjs';
import {assertCardStandbyInstallInvocation,assertCardStandbyInstallDelta,assertCardStandbyInstallPlan,
 executeCardStandbySourceInstall,hasCardStandbyOriginalLockTimestamp,renderCardStandbyBootstrapLauncher,
 installCardStandbyRecoverySource} from './application-release-card-standby-install.mjs';

const target='5'.repeat(40),original='ab73da04131a0f8075ca5e8d1382176f954f4f93';
const cwd='/var/lib/faolla-online-code/'+original;
const entry='/var/lib/faolla-application-release-bootstrap/card-standby-'+target+'/install.mjs';
const context={cwd,platform:'linux',uid:0,executable:'/usr/bin/node'}, row=(file,oid='9'.repeat(40),mode='100644')=>({file,oid,mode});
const initial=()=>[{...row('release/application-release.json','b16133f9105cdc0f3aeca707d56fe8d759d7d11b')},row('src/app/page.tsx'),row('package-lock.json')];
const valid=()=>[...initial(),...CARD_RECOVERY_TOOL_FILES.map(file=>row(file))];

test('only exact stdin handoff and audit-owned absolute successor installs can be dispatched',()=>{
 assert.equal(assertCardStandbyInstallInvocation({...context,argv:['/usr/bin/node','-',target],procArgv:['/usr/bin/node','--input-type=module','-',target],stage:true}),target);
 assert.equal(assertCardStandbyInstallInvocation({...context,argv:['/usr/bin/node',entry],entry}),target);
 for(const patch of [{cwd:'/tmp'}, {uid:1}, {platform:'win32'}, {entry:'/tmp/install.mjs'},
  {argv:['/usr/bin/node',entry,'retry']}, {procArgv:['/usr/bin/node','-e',entry]}, {stage:true},
  {executable:'/usr/local/bin/node'}])assert.throws(()=>assertCardStandbyInstallInvocation({...context,argv:['/usr/bin/node',entry],entry,...patch}),/install_invocation/);
 for(const candidate of [original,'b938dcc3d9d4f77d967592b4e7bbd6192bbb5638','--eval','5'.repeat(39)])
  assert.throws(()=>assertCardStandbyInstallInvocation({...context,argv:['/usr/bin/node','-',candidate],
   procArgv:['/usr/bin/node','--input-type=module','-',candidate],stage:true}),/install_invocation/);
});

test('bootstrap allowlist exactly covers the incident authority allowlist; app/manifest/dependency drift is refused',()=>{
 assert.deepEqual(assertCardStandbyInstallDelta(initial(),valid()),[...CARD_RECOVERY_TOOL_FILES].sort());
 for(const bad of ['src/app/page.tsx','package-lock.json','release/application-release.json','.github/workflows/ci.yml',
  'scripts/release-toolchain-source.mjs','scripts/supabase-migrations/latest.sql','docs/unreviewed.md']){
  const rows=valid();const existing=rows.find(item=>item.file===bad);
  if(existing)existing.oid='4'.repeat(40);else rows.push(row(bad));
  assert.throws(()=>assertCardStandbyInstallDelta(initial(),rows),/^Error: card_standby_install_(?:tool_scope|application_manifest)$/);
 }
 const wrongMode=valid();wrongMode.at(-1).mode='100755';
 assert.throws(()=>assertCardStandbyInstallDelta(initial(),wrongMode),/install_tool_scope/);
 const absentInstaller=valid().filter(item=>!item.file.endsWith('standby-install.mjs'));
 assert.throws(()=>assertCardStandbyInstallDelta(initial(),absentInstaller),/install_tool_scope/);
 assert.throws(()=>assertCardStandbyInstallDelta(initial(),[...valid(),row('src/app/page.tsx')]),/install_application_manifest/);
});

test('reuse exactly the original sparse application worktree plan; audit before first mutation; no replay',()=>{
 const plan=applicationReleaseInstallGitPlan(target);assert.deepEqual(assertCardStandbyInstallPlan(target,plan),plan);
 const changed=structuredClone(plan);changed[0].args[2]='--force';
 assert.throws(()=>assertCardStandbyInstallPlan(target,changed),/install_git_plan/);
 const events=[];
 const operations={target,plan,revalidate:()=>events.push('checked'),ensureUnused:()=>events.push('unused'),attempt:()=>events.push('attempt'),
  run:action=>events.push(action.args.at(0)),hardenNewDirectory:()=>events.push('harden')};
 executeCardStandbySourceInstall(operations);
 assert.deepEqual(events,['checked','unused','attempt','checked','unused','worktree','harden','checked','-c','checked','config',
  'checked','config','checked','read-tree','checked']);
 events.length=0;assert.throws(()=>executeCardStandbySourceInstall({...operations,run:action=>{events.push(action.args[0]);throw Error('refused');}}),/refused/);
 assert.deepEqual(events,['checked','unused','attempt','checked','unused','worktree']);
 events.length=0;assert.throws(()=>executeCardStandbySourceInstall({...operations,ensureUnused:()=>{events.push('occupied');throw Error('old-attempt');}}),/old-attempt/);
 assert.deepEqual(events,['checked','occupied']);
});

test('known lock birth uses the recorded nearest millisecond, with exact nanosecond ctime equality',()=>{
 const second=BigInt(Date.parse('2026-12-01T08:40:13Z'))*1000000n;
 const matches=(part,ctime=part)=>hasCardStandbyOriginalLockTimestamp({birthtimeNs:second+part,ctimeNs:second+ctime});
 assert.equal((second+632700000n)/1000000n,BigInt(Date.parse('2026-12-01T08:40:13.632Z')));
 // At this epoch Node's ordinary Stats uses Float64 milliseconds before rounding.
 for(const part of [632499878n,632500000n,632700000n,632999999n,633000000n,633499877n])assert.equal(matches(part),true);
 for(const part of [632499877n,633499878n,633500000n,634000000n,1632700000n])assert.equal(matches(part),false);
 assert.equal(matches(632700000n,632700001n),false);
 assert.equal(matches(632700000n,633000000n),false);
 assert.equal(hasCardStandbyOriginalLockTimestamp({birthtimeNs:0n,ctimeNs:0n}),false);
 assert.equal(hasCardStandbyOriginalLockTimestamp({birthtimeNs:Number(second)+632700000,ctimeNs:Number(second)+632700000}),false);
});

test('generated launcher parses, deterministically uses original reviewed Git blob and safely refuses outside exact host cwd',()=>{
 const launcher=renderCardStandbyBootstrapLauncher();assert.equal(launcher,renderCardStandbyBootstrapLauncher());
 assert.match(launcher,/pinnedOriginalReviewer/);assert.match(launcher,/collectRemoteReleaseReview\(target\)/);
 assert.match(launcher,/git\('show',target\+': '\+bootFile\)|git\('show',target\+':'\+bootFile\)/);
 assert.ok(launcher.includes(hasCardStandbyOriginalLockTimestamp.toString()));
 assert.match(launcher,/need\(hasCardStandbyOriginalLockTimestamp\(lock\)&&/);
 assert.match(launcher,/O_EXCL/);assert.doesNotMatch(launcher,/applicationReleaseInstallGitPlan|eval\(|pm2\s+(?:stop|save)|rmSync\(/);
 const parsed=spawnSync(process.execPath,['--check','--input-type=module'],{input:launcher,encoding:'utf8',timeout:5000});
 assert.equal(parsed.status,0,parsed.stderr);
 const denied=spawnSync(process.execPath,['--input-type=module','-',target],{input:launcher,encoding:'utf8',timeout:5000});
 assert.equal(denied.status,1);assert.equal(denied.stdout,'');
 assert.deepEqual(JSON.parse(denied.stderr),{kind:'card-standby-bootstrap-refused',publicationAuthority:false});
});
test('the installed entry refuses a local/test invocation before any file read',async()=>{
 await assert.rejects(installCardStandbyRecoverySource(),/^Error: card_standby_install_invocation$/);
});

test('native read-only descriptor flock survives child exit and prevents another contender',{
 skip:process.platform!=='linux'||!fs.existsSync('/usr/bin/flock')},()=>{
 const folder=fs.mkdtempSync(join(tmpdir(),'faolla-card-install-flock-')),file=join(folder,'existing.lock');
 const marker='local synthetic lock, no mutation\n';
 fs.writeFileSync(file,marker,{flag:'wx',mode:0o600});
 try{
  const before=fs.lstatSync(file),fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);
  try{
   const acquired=spawnSync('/usr/bin/flock',['--nonblock','3'],{stdio:['ignore','pipe','pipe',fd],timeout:3000});
   assert.equal(acquired.status,0);
   const refused=spawnSync('/usr/bin/flock',['--nonblock',file,'/usr/bin/true'],{timeout:3000});
   assert.equal(refused.status,1);
  }finally{fs.closeSync(fd);}
  assert.equal(spawnSync('/usr/bin/flock',['--nonblock',file,'/usr/bin/true'],{timeout:3000}).status,0);
  const after=fs.lstatSync(file);assert.equal(before.ino,after.ino);assert.equal(before.mtimeMs,after.mtimeMs);
  assert.equal(fs.readFileSync(file,'utf8'),marker);
 }finally{fs.unlinkSync(file);fs.rmdirSync(folder);}
});
