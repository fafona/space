import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {
  assertOnlineCandidateVersion,assertOnlineProxyRestoreOwnership,assertOrdinaryReleaseReservedSlot,
  assertOrdinaryReleaseReservedSlotAdmission,ordinaryReservedOnlineProxy,
} from './online-release-reserved-slot-publication-policy.mjs';
import {onlineProxy} from './online-traffic-release-policy.mjs';
import {ORDINARY_RELEASE_RESERVED_PORT as port,STANDARD_ONLINE_CANDIDATE_PORTS,selectOnlineCandidatePort} from './online-release-ordinary-slot-policy.mjs';

const target='7'.repeat(40),baseline='8'.repeat(40),retentionHeadSha256='a'.repeat(64);
const identity={target,baseline,controller:target,retentionHeadSha256};
const admission={schemaVersion:1,kind:'ordinary-release-reserved-slot-admission',...identity,address:'127.0.0.1',port};
const canonical=json=>JSON.stringify(json)+'\n';
const digest=value=>createHash('sha256').update(value).digest('hex');
const oldText='proxy_pass http://127.0.0.1:3109;\nadd_header X-Faolla-Card-Release "'+baseline+'" always;\n';
const name='merchant-space-online-'+target.slice(0,12),cwd='/sample/'+target.slice(0,12)+'-online';
const expected={name,cwd,pid:7184,pmId:52};
const processes=[{...expected,status:'online',port,executable:cwd+'/node_modules/next/dist/bin/next',args:['start','-H','127.0.0.1','-p',String(port)]}];
const listeners=[{address:'127.0.0.1',port,pid:expected.pid}];
const vacant={phase:'vacant',listeners:[],connections:[],processes:[],nginxText:oldText};
const privateSlot={phase:'private',listeners,connections:[],processes,nginxText:oldText,expected};

test('requires a record bound to exact target, controller, baseline, head and reserved socket',()=>{
  const raw=canonical(admission);
  assert.deepEqual(assertOrdinaryReleaseReservedSlotAdmission(raw,identity),{admission,sha256:digest(raw)});
  for(const [key,value] of [['target','1'.repeat(40)],['baseline','2'.repeat(40)],['controller','3'.repeat(40)],
      ['retentionHeadSha256','4'.repeat(64)],['port',3107],['address','0.0.0.0'],['kind','anything'],['allowed',true]]) {
    assert.throws(()=>assertOrdinaryReleaseReservedSlotAdmission(canonical({...admission,[key]:value}),identity),/admission_invalid/);
  }
  assert.throws(()=>assertOrdinaryReleaseReservedSlotAdmission(raw.replace('"port":3111','"port":3107,"port":3111'),identity),/admission_invalid/);
  assert.throws(()=>assertOrdinaryReleaseReservedSlotAdmission(raw.slice(0,-1),identity),/admission_invalid/);
});

test('uses the original ports first, and skips reserved on occupied port or absent independent admission',()=>{
  const available=[...STANDARD_ONLINE_CANDIDATE_PORTS],full=new Set(available);
  assert.equal(selectOnlineCandidatePort({occupiedPorts:available.slice(1),ordinary:true,allowReserved:true}),available[0]);
  assert.equal(selectOnlineCandidatePort({occupiedPorts:full,ordinary:true,allowReserved:false}),null);
  assert.equal(selectOnlineCandidatePort({occupiedPorts:full,ordinary:false,allowReserved:true}),null);
  assert.equal(selectOnlineCandidatePort({occupiedPorts:full,ordinary:true,allowReserved:true}),port);
  full.add(port);
  assert.equal(selectOnlineCandidatePort({occupiedPorts:full,ordinary:true,allowReserved:true}),null);
});

test('rejects kernel, PM2, drained connection and Nginx ownership conflicts before creating the candidate',()=>{
  assert.equal(assertOrdinaryReleaseReservedSlot(vacant),true);
  for(const changed of [{listeners:[{address:'::',port,pid:711}]},{connections:[{peerPort:port}]},
      {connections:[{localPort:port}]},{processes},{processes:[{...processes[0],status:'launching'}]},
      {processes:[{...processes[0],port:3107,args:['start','--port=3111']}]},
      {nginxText:'listen 3111;'}, {nginxText:''}, {nginxText:undefined}]) {
    assert.throws(()=>assertOrdinaryReleaseReservedSlot({...vacant,...changed}),/ordinary_release_reserved_slot_/);
  }
});

test('accepts only the exact loopback listener/online registration and version',()=>{
  assert.equal(assertOrdinaryReleaseReservedSlot(privateSlot),true);
  assert.equal(assertOrdinaryReleaseReservedSlot({...privateSlot,phase:'routed',nginxText:undefined}),true);
  for(const changed of [{listeners:[]},{listeners:[...listeners,...listeners]},{listeners:[{...listeners[0],pid:1}]},
      {listeners:[{...listeners[0],address:'0.0.0.0'}]},{processes:[]},{processes:[{...processes[0],executable:'/lib/wrong'}]},
      {processes:[{...processes[0],cwd:'/wrong'}]},{processes:[{...processes[0],args:['start','-p','3111']}]},
      {processes:[...processes,{...processes[0],name:'different',pmId:4,pid:2}]},{expected:{...expected,pmId:4}}]) {
    assert.throws(()=>assertOrdinaryReleaseReservedSlot({...privateSlot,...changed}),/ordinary_release_reserved_slot_/);
  }
  assert.doesNotThrow(()=>assertOnlineCandidateVersion({buildId:target},target));
  assert.throws(()=>assertOnlineCandidateVersion({buildId:baseline},target),/candidate_version_mismatch/);
});

test('renders only the two exact managed endpoints and rollback protects owned bytes',()=>{
  assert.throws(()=>onlineProxy(oldText,3109,port,target),/online_proxy_identity_invalid/);
  assert.throws(()=>ordinaryReservedOnlineProxy(oldText,3109,3112,target),/online_proxy_identity_invalid/);
  assert.throws(()=>ordinaryReservedOnlineProxy(oldText,3102,port,target),/online_proxy_identity_invalid/);
  const newText=ordinaryReservedOnlineProxy(oldText,3109,port,target);
  assert.match(newText,/proxy_pass http:\/\/127\.0\.0\.1:3111;/);
  assert.equal(ordinaryReservedOnlineProxy(newText,port,3109,baseline),oldText);
  const saved={oldHash:digest(oldText),newHash:digest(newText)};
  assert.doesNotThrow(()=>assertOnlineProxyRestoreOwnership(oldText,saved));
  assert.doesNotThrow(()=>assertOnlineProxyRestoreOwnership(newText,saved));
  assert.throws(()=>assertOnlineProxyRestoreOwnership(newText+'foreign mutation',saved),/rollback_proxy_not_owned/);
});

test('requires live admission before bind/ingress, but independent recovery does not need it',()=>{
  const source=readFileSync(new URL('./online-traffic-release.mjs',import.meta.url),'utf8');
  assert.match(source,/if\(port===3111\)await verifyReservedForward\(s,heldLock,\{phase:'vacant',requireAdmission:true\}\);\s*run\('pm2',\['start'/);
  const active=source.slice(source.indexOf('async function activateCandidate('),source.indexOf('function bookingResumeOwnedPath('));
  assert.ok(active.indexOf("phase:'private',requireAdmission:true")<active.indexOf("s.status='activating'"));
  assert.ok(active.indexOf("run(nginx,['-s','reload'])")<active.indexOf("phase:'routed',requireAdmission:false"));
  assert.ok(active.indexOf("phase:'routed',requireAdmission:false")<active.indexOf("run('pm2',['save'])"));
  const recover=source.slice(source.indexOf('export async function recoverApplicationPublicationUnderLock'),source.indexOf('export async function runRetainedNavigationUnderLock'));
  assert.doesNotMatch(recover,/readReservedAdmission|requireAdmission:true/);
  assert.match(recover,/if\(s.status==='activating'\)\{\s*await verifyBase\(s\);restoreConfigs\(s\)/);
  assert.match(recover,/ready-no-database[\s\S]*configUnchanged\(s\);return confirmBaseline/);
});

test('stage and forward verification share a fixed admission directory outside the release journal',()=>{
  const source=readFileSync(new URL('./online-traffic-release.mjs',import.meta.url),'utf8');
  assert.match(source,/const RESERVED_SLOT_ADMISSIONS_DIRECTORY='\/var\/lib\/faolla-ordinary-release-slot-admissions'/);
  assert.match(source,/return readReservedSlotAdmissionFromDirectory\(RESERVED_SLOT_ADMISSIONS_DIRECTORY,identity\)/);
  assert.doesNotMatch(source,/\$\{root\}\/reserved-slot-admissions/);
  assert.match(source,/applicationReservedSlot=readReservedAdmission\(\{target,baseline,controller,retentionHeadSha256\}\);\s*if\(!applicationReservedSlot\)fail\('no_candidate_port'\)/);
  assert.match(source,/readReservedAdmission\(\{target:s\.target,[^\n]+\}\)\?\.sha256!==stateProof\.sha256/);
});
