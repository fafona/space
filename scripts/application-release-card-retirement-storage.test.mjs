import test from 'node:test';
import assert from 'node:assert/strict';
import {constants} from 'node:fs';
import {posix as path} from 'node:path';
import {retentionCanonicalText as text, retentionHash} from './online-release-retention-policy.mjs';
import {appendCardRetirementEvidence as append, readIsolatedCardRetirementStorageForTest as read} from './application-release-card-retirement-storage.mjs';

const root='/isolated/card-retirement', head=root+'.head.json', tail=root+'/000083';
const headSha256='1'.repeat(64), active={target:'b938dcc3d9d4f77d967592b4e7bbd6192bbb5638'}, rollback={target:'37854fc0ba8aebd923d6c189608304888fe40ae1'};
const process={name:'merchant-space-online-6d3144b63685',port:3108};
const preparedAt='2026-12-01T08:45:00.000Z';
const before={kind:'retire',sequence:83,previousSha256:headSha256,active,rollback,toolRevision:'ab73da04131a0f8075ca5e8d1382176f954f4f93',
 processes:[process],victim:{target:'6d3144b6368531778112b209aedf23c3547550b3',process}};
const prepared={preparedAt,marker:'synthetic-exact-preparation'};
const recovery={version:2,process:{environment:'private-fake-environment'}};
const after={processes:[{...process,status:'stopped'}]};
const certificate={status:'completed',sequence:83,completedAt:'2026-12-01T09:00:00.000Z'};
const originalNames=['before.json','prepared.json','recovery-pm2.json'];
const oldDir=root+'/000082', oldFile=oldDir+'/certificate.json';

function fixture(){
 const records=new Map(), fds=new Map(), events=[], born=BigInt(Date.parse(preparedAt))*1000000n;
 let nextInode=1, nextFd=1, failWhen, lockFailures=0, gates=0;
 const put=(name,directory,content)=>records.set(name,{directory,bytes:directory?null:Buffer.from(content),
  dev:51,ino:nextInode++,uid:0,mode:directory?0o40700:0o100600,nlink:1,mtimeNs:born,ctimeNs:born,birthtimeNs:born});
 const missing=()=>Object.assign(Error('missing fixture path'),{code:'ENOENT'});
 const stat=name=>{
  const found=records.get(name);if(!found)throw missing();
  return {...found,size:found.bytes?.length??0,isDirectory:()=>found.directory,isFile:()=>!found.directory,isSymbolicLink:()=>false};
 };
 const point=(method,target)=>{events.push([method,target]);if(failWhen?.(method,target))throw Error('fixture_interruption');};
 const io={
  lstatSync:stat, realpathSync:name=>{stat(name);return name;},
  readdirSync:name=>{assert.equal(stat(name).isDirectory(),true);return [...records.keys()].filter(file=>file!==name&&path.dirname(file)===name).map(file=>path.basename(file));},
  openSync:(name,flags,mode)=>{
   if(flags&constants.O_CREAT){
    point('exclusive-open',name);assert.equal(flags,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW);
    assert.equal(mode,0o600);assert.ok(!records.has(name));put(name,false,Buffer.alloc(0));
   }else stat(name);
   fds.set(nextFd,name);return nextFd++;
  },
  fstatSync:fd=>stat(fds.get(fd)),
  readFileSync:fd=>Buffer.from(stat(fds.get(fd)).bytes),
  writeFileSync:(fd,data)=>{const name=fds.get(fd);point('write',name);records.get(name).bytes=Buffer.from(data);},
  fsyncSync:fd=>point('fsync',fds.get(fd)),
  closeSync:fd=>{assert.ok(fds.delete(fd));},
 };
 for(const p of ['/','/isolated',root])put(p,true);
 for(let i=1;i<=83;i++)put(root+'/'+String(i).padStart(6,'0'),true);
 put(head,false,text({sequence:82,headSha256}));
 put(oldFile,false,text({sequence:82,active,rollback,processes:before.processes}));
 put(tail+'/before.json',false,text(before));put(tail+'/prepared.json',false,text(prepared));put(tail+'/recovery-pm2.json',false,text(recovery));
 const contents=new Map([...originalNames.map(name=>[name,records.get(tail+'/'+name).bytes.toString()]),['after.json',text(after)],['certificate.json',text(certificate)]]);
 const initialOriginals=Object.fromEntries(originalNames.map(name=>[name,structuredClone(records.get(tail+'/'+name))]));
 const assertHeld=()=>{gates++;if(lockFailures===gates)throw Error('fixture_lock_lost');};
 const readHistory=(provided,reader)=>{
  assert.equal(provided,root);assert.equal(reader.readdirSync(root).length,82);
  assert.deepEqual(reader.readdirSync(oldDir),['certificate.json']);
  reader.lstatSync(head);reader.lstatSync(oldFile);return {headSha256,entries:[...Array(81).fill(null),JSON.parse(records.get(oldFile).bytes)]};
 };
 const prepare=(old,rec,history,at)=>{
  assert.deepEqual(old,before);assert.deepEqual(rec,recovery);assert.equal(history.headSha256,headSha256);assert.equal(at,preparedAt);
  return {beforeText:text(before),preparedText:text(prepared),recoveryText:text(recovery)};
 };
 const buildReceipt=(...args)=>{
  const [old,late,rec,history,time]=args;prepare(old,rec,history,time.preparedAt);
  assert.deepEqual(late,after);assert.equal(time.completedAt,certificate.completedAt);return {certificate,files:new Map(contents)};
 };
 const receipt={certificate:structuredClone(certificate),missing:new Map([['after.json',text(after)],['certificate.json',text(certificate)]])};
 return {records,put,io,events,fds,gates:()=>gates,receipt,assertHeld,readHistory,prepare,buildReceipt,
  open:(held=assertHeld)=>read({io,readHistory,prepare,buildReceipt,assertHeld:held}),
  interrupt:(predicate)=>{failWhen=predicate;}, loseLockAt:when=>{lockFailures=when;},
  unchanged:()=>{for(const name of originalNames)assert.deepEqual(structuredClone(records.get(tail+'/'+name)),initialOriginals[name]);},
 };
}

test('reads only exact prefix and writes only the absent new evidence, with file and folder fsync',()=>{
 const f=fixture(),storage=f.open(), initialHead=Buffer.from(f.records.get(head).bytes);
 assert.equal(f.events.length,0);assert.equal(storage.prefix.entries.length,82);
 assert.equal(storage.partial.size,3);assert.equal(storage.recheck(),true);
 assert.equal(JSON.stringify(storage),'{}');
 const detached=storage.recovery;detached.process.environment='should not mutate snapshot';
 const result=append({storage,receipt:f.receipt,assertHeld:f.assertHeld});
 assert.equal(result.headSha256,retentionHash(certificate));assert.equal(result.recheck(),true);
 assert.deepEqual(f.events,[...['after.json','certificate.json'].flatMap(name=>[
  ['exclusive-open',tail+'/'+name],['write',tail+'/'+name],['fsync',tail+'/'+name],['fsync',tail]])]);
 assert.deepEqual(f.records.get(head).bytes,initialHead);f.unchanged();assert.equal(f.fds.size,0);
 assert.throws(()=>append({storage,receipt:f.receipt,assertHeld:f.assertHeld}),/single_use_handle_required/);
 assert.throws(()=>f.open(),/tail_listing_changed/);
});

test('refuses foreign pending head, foreign tail files, wrong prior sequence, and linked files',()=>{
 for(const change of [f=>f.put(head+'.pending',false,'foreign'),f=>f.put(tail+'/foreign',false,'foreign'),
  f=>{f.records.get(oldFile).bytes=Buffer.from(text({sequence:81,active,rollback,processes:[process]}));},
  f=>{f.records.get(tail+'/recovery-pm2.json').nlink=2;},
  f=>{f.records.get(tail+'/recovery-pm2.json').mode=0o100640;},
  f=>{f.records.get(tail+'/prepared.json').mtimeNs=0n;},
  f=>{f.records.get(tail+'/prepared.json').bytes=Buffer.from(text({...prepared,preparedAt:'2026-12-02T00:00:00.000Z'}));}]){
  const f=fixture();change(f);assert.throws(()=>f.open());assert.equal(f.events.length,0);assert.equal(f.fds.size,0);
 }
});

test('rejects stale historical metadata, original inode swap, changed head, unheld and different writer callback',()=>{
 for(const [change,code] of [[f=>{f.records.get(oldFile).mtimeNs++;},'history_identity_changed'],
  [f=>{f.records.get(tail+'/before.json').ino++;},'retained_evidence_changed'],
  [f=>{f.records.get(head).bytes=Buffer.from(text({sequence:82,headSha256:'2'.repeat(64)}));},'original_head_changed']]){
  const f=fixture(),storage=f.open();change(f);
  assert.throws(()=>append({storage,receipt:f.receipt,assertHeld:f.assertHeld}),new RegExp(code));
  assert.equal(f.events.length,0);assert.equal(f.fds.size,0);
 }
 for(const held of [()=>{},async()=>{},()=>false]){
  const f=fixture(),storage=f.open();assert.throws(()=>append({storage,receipt:f.receipt,assertHeld:held}),/held_callback/);
  assert.equal(f.events.length,0);
 }
 const f=fixture(),unheld=read({io:f.io,readHistory:f.readHistory,prepare:f.prepare,buildReceipt:f.buildReceipt,assertHeld:undefined});
 assert.throws(()=>append({storage:unheld,receipt:f.receipt,assertHeld:f.assertHeld}),/different_held_callback/);
});

test('every interrupted write keeps the original evidence; no blind continuation after any visible partial tail',()=>{
 const dry=fixture();append({storage:dry.open(),receipt:dry.receipt,assertHeld:dry.assertHeld});
 for(let cut=0;cut<dry.events.length;cut++){
  const f=fixture(),storage=f.open();let ordinal=0;f.interrupt(()=>ordinal++===cut);
  assert.throws(()=>append({storage,receipt:f.receipt,assertHeld:f.assertHeld}),/fixture_interruption/);
  f.unchanged();assert.equal(f.fds.size,0);
  assert.equal(f.records.has(head+'.pending'),false);
  assert.throws(()=>append({storage,receipt:f.receipt,assertHeld:f.assertHeld}),/single_use_handle_required/);
  if(cut>0)assert.throws(()=>f.open(),/tail_listing_changed/);
 }
 const f=fixture(),storage=f.open();f.loseLockAt(f.gates()+3);
 assert.throws(()=>append({storage,receipt:f.receipt,assertHeld:f.assertHeld}),/fixture_lock_lost/);
 assert.ok(f.records.has(tail+'/after.json'));assert.ok(!f.records.has(tail+'/certificate.json'));f.unchanged();
});

test('receipt bytes must be canonical, match the serializer, and name only the two missing files',()=>{
 for(const change of [r=>r.certificate.sequence++,r=>r.missing.set('after.json',r.missing.get('after.json')+' '),
  r=>r.missing.set('foreign','test'),r=>r.missing.set('after.json',text({wrong:true}))]){
  const f=fixture(),storage=f.open();change(f.receipt);
  assert.throws(()=>append({storage,receipt:f.receipt,assertHeld:f.assertHeld}));assert.equal(f.events.length,0);
 }
});
