// Host transport for a single native, disconnected verification of the lock bridge.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';

const [runner,log]=process.argv.slice(2);
assert.equal(process.platform,'win32');
assert.equal(process.argv.length,4,'pass the pinned offline runner and a new log path');
assert.equal(fs.existsSync(log),false);
const digest=b=>createHash('sha256').update(b).digest('hex');
const runnerUrl=pathToFileURL(runner);
const runnerSha='30977ae4c2f7d24a2f8b0be8e46443493d9071161e71bbd96a49f3dc1cd90591';
assert.equal(digest(fs.readFileSync(runnerUrl)),runnerSha);
const {runOfflineLab,readExactLabGitSource,runtimeSha256}=await import(runnerUrl);
assert.equal(digest(fs.readFileSync(runnerUrl)),runnerSha);
assert.equal(runtimeSha256,'a03953a7b16bff002b94d6fb58ada900b68241cbcaee6efc400b20dadd36dddc');
const base='cf5e69c658c510b23c7b13b464e5947282fbe19b';
const repo=fileURLToPath(new URL('../../',import.meta.url));
const overlay=[
 'scripts/application-release-history-preflight.mjs',
 'scripts/booking-handoff-pending.mjs',
 'scripts/online-release-retention-writer.mjs',
 'scripts/ordinary-unpublished-template-occupied-history-gate.mjs',
 'scripts/prepare-online-release-tool.mjs',
];
const packet=new Map([['scenario.mjs',fs.readFileSync(new URL('./template270-v2-locked-history-native.scenario.mjs',import.meta.url))]]);
// One passive, checked-in policy datum is consumed by a top-level import.
// The pinned transport's Git helper is scripts-only, so bind this Git blob here.
const datum='docs/booking-publication-scope-20261026.json';
const git=args=>execFileSync('git.exe',['--no-replace-objects','-c','core.hooksPath=NUL','-c','core.fsmonitor=false',...args],{
 cwd:repo,env:{Path:process.env.Path,SystemRoot:process.env.SystemRoot,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'NUL',
 GIT_OPTIONAL_LOCKS:'0',GIT_TERMINAL_PROMPT:'0',GIT_NO_LAZY_FETCH:'1',GIT_ALLOW_PROTOCOL:''},
 stdio:['ignore','pipe','pipe'],timeout:5000,maxBuffer:16384,windowsHide:true,
});
const row=/^100644 blob ([a-f0-9]{40})\tdocs\/booking-publication-scope-20261026\.json\u0000$/u.exec(git(['ls-tree','-z','--full-tree',base,'--',datum]).toString());
assert.ok(row,'expected immutable booking policy JSON');
const data=git(['cat-file','blob',row[1]]);
assert.equal(createHash('sha1').update(`blob ${data.length}\0`).update(data).digest('hex'),row[1]);
packet.set(datum,data);
const tracked=new Map();
for(const name of overlay){
 const file=path.join(repo,...name.split('/'));
 const before=fs.lstatSync(file,{bigint:true});
 assert.ok(before.isFile()&&!before.isSymbolicLink()&&before.size>0n&&before.size<256n*1024n);
 const contents=fs.readFileSync(file);
 const after=fs.lstatSync(file,{bigint:true});
 for(const field of ['dev','ino','size','mtimeNs','ctimeNs'])assert.equal(after[field],before[field]);
 packet.set(name,contents);tracked.set(name,{file,sha256:digest(contents)});
}
const pending=[...overlay];
// Test entry modules are explicitly seeded above. Static dependency closure
// only: optional dynamic production branches are not invoked or transported.
const imports=/\b(?:from\s+|import\s+)['"](\.\/[a-zA-Z0-9._/-]+\.mjs)['"]/gu;
const allowed=/^scripts\/[a-zA-Z0-9._-]+\.mjs$/u;
while(pending.length){
 const current=pending.pop(),text=packet.get(current).toString('utf8');
 for(const match of text.matchAll(imports)){
  const name=new URL(match[1],new URL(current,'https://offline.invalid/')).pathname.slice(1);
  assert.match(name,allowed);
  if(packet.has(name))continue;
  assert.ok(packet.size<170,'unexpected expanded dependency scope');
  packet.set(name,readExactLabGitSource(repo,base,[name]).get(name));pending.push(name);
 }
}
const result=runOfflineLab(packet,{timeout:55000});
const verifiedFiles=Object.fromEntries([...packet].map(([name,data])=>[name,digest(data)]));
const worktreeOverlayUnchanged=[...tracked.values()].every(row=>digest(fs.readFileSync(row.file))===row.sha256);
fs.writeFileSync(log,JSON.stringify({base,runnerSha,runtimeSha256,overlay,verifiedFiles,packetSha256:result.packetSha256,worktreeOverlayUnchanged})+'\n'+
 result.stdout+result.stderr+JSON.stringify({status:result.status,signal:result.signal})+'\n',{flag:'wx'});
process.stdout.write(result.stdout);process.stderr.write(result.stderr);
assert.equal(worktreeOverlayUnchanged,true,'working source changed during experiment');
assert.equal(result.signal,null);assert.equal(result.status,0);
