import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {CARD_STANDBY_RETIRE_UNIT as unit,assertCardStandbyTimeoutJournal,
 assertCardStandbyInactiveUnitState,observeCardStandbyRecoveryWitness} from './application-release-card-standby-witness.mjs';

const boot='f2123d3c-865e-48dd-a76e-e60d45ebda46', invocation='abcd'.repeat(8);
const first=BigInt(Date.parse('2026-12-01T08:40:13Z'))*1000n;
const fixture=()=>['Starting a synthetic old command with SECRET-DO-NOT-OUTPUT...',
 unit+': Start operation timed out. Terminating.',unit+": Failed with result 'timeout'."].map((MESSAGE,i)=>({
 MESSAGE,UNIT:unit,_PID:'1',_BOOT_ID:boot.replaceAll('-',''),INVOCATION_ID:invocation,
 __REALTIME_TIMESTAMP:String(first+(i===0?1000n:i===1?600003000n:600005000n)),
 __MONOTONIC_TIMESTAMP:String(i===0?5000n:i===1?600007000n:600009000n),
 ...(i===2?{RESULT:'timeout'}:{}),
}));

test('proves exact transient target, single timeout, same current boot and elapsed bound without log output',()=>{
 const facts=assertCardStandbyTimeoutJournal(fixture(),boot);
 assert.equal(facts.unit,unit);assert.equal(facts.bootId,boot);assert.equal(facts.invocationId,invocation);
 assert.deepEqual(facts.events.map(event=>event.kind),['start','deadline','timeout']);
 assert(Object.isFrozen(facts)&&Object.isFrozen(facts.events)&&Object.isFrozen(facts.events[0]));
 assert.doesNotMatch(JSON.stringify(facts),/MESSAGE|SECRET|synthetic old command|Terminating/);
});

test('exact monotonic pair from PID 1 remains required without an optional unit invocation ID',()=>{
 const rows=fixture();
 for(const r of rows){delete r.INVOCATION_ID;r._SYSTEMD_INVOCATION_ID='ed50'.repeat(8);}
 assert.equal(assertCardStandbyTimeoutJournal(rows,boot).invocationId,null);
 rows[1].__MONOTONIC_TIMESTAMP='1234';
 assert.throws(()=>assertCardStandbyTimeoutJournal(rows,boot),/^Error: card_standby_witness_refused$/);
});

test('accepts the exact older systemd startup-timeout spelling without relaxing its surrounding proof',()=>{
 const rows=fixture(), expected=assertCardStandbyTimeoutJournal(rows,boot);
 rows[1].MESSAGE=unit+': start operation timed out. Terminating.';
 assert.deepEqual(assertCardStandbyTimeoutJournal(rows,boot),expected);
 const altered=structuredClone(rows);altered[1]._BOOT_ID='ffff'.repeat(8);
 assert.throws(()=>assertCardStandbyTimeoutJournal(altered,boot),/^Error: card_standby_witness_refused$/);
 for(const message of ['start operation timed out. Terminating.','other.service: start operation timed out. Terminating.',
  unit+': start operation timed out. Terminating. extra',unit+': Start-pre operation timed out. Terminating.',
  unit+': Stopping timed out. Terminating.']){
  rows[1].MESSAGE=message;
  assert.throws(()=>assertCardStandbyTimeoutJournal(rows,boot),/^Error: card_standby_witness_refused$/);
 }
});

for(const change of ['foreign-id','wrong-boot','foreign-unit','false-sender','missing-terminal','duplicated-deadline',
 'reordered','right-second-wrong-duration','wrong-second','reported-success','malformed-time','raw-message-instead-of-timeout']){
 test('refuses '+change,()=>{
  const rows=fixture();
  if(change==='foreign-id')rows[2].INVOCATION_ID='bcda'.repeat(8);
  if(change==='wrong-boot')rows[0]._BOOT_ID='ffff'.repeat(8);
  if(change==='foreign-unit')rows[2].UNIT='other.service';
  if(change==='false-sender')rows[1]._PID='12';
  if(change==='missing-terminal')rows.pop();
  if(change==='duplicated-deadline')rows.push(rows[1]);
  if(change==='reordered')rows.reverse();
  if(change==='right-second-wrong-duration')rows[0].__MONOTONIC_TIMESTAMP='40000001';
  if(change==='wrong-second')rows[0].__REALTIME_TIMESTAMP=String(first-1n);
  if(change==='reported-success')rows[2].RESULT='success';
  if(change==='malformed-time')rows[2].__REALTIME_TIMESTAMP=Number(rows[2].__REALTIME_TIMESTAMP);
  if(change==='raw-message-instead-of-timeout')rows[2].MESSAGE='SECRET';
  assert.throws(()=>assertCardStandbyTimeoutJournal(rows,boot),/^Error: card_standby_witness_refused$/);
 });
}

test('collected default properties are optional but not contradictory',()=>{
 const prefix='LoadState=not-found\nActiveState=inactive\nSubState=dead\n';
 assert.deepEqual(assertCardStandbyInactiveUnitState(prefix),assertCardStandbyInactiveUnitState(prefix+'MainPID=0\nControlPID=0\nControlGroup=\n'));
 for(const text of ['LoadState=loaded\nActiveState=inactive\nSubState=dead\n',prefix+'MainPID=8\n',
  prefix+'ControlGroup=/unit\n',prefix+'ActiveState=inactive\n',prefix+'Result=success\n'])
  assert.throws(()=>assertCardStandbyInactiveUnitState(text),/^Error: card_standby_witness_refused$/);
});

test('caller lock failure is mandatory, immediate, and redacted',async()=>{
 await assert.rejects(observeCardStandbyRecoveryWitness({}),/^Error: card_standby_witness_refused$/);
 let calls=0;
 await assert.rejects(observeCardStandbyRecoveryWitness({assertHeld(){calls++;throw Error('SECRET');}}),/^Error: card_standby_witness_refused$/);
 assert.equal(calls,1);
});

test('host witness owns no kernel lock, process control, mutable effect or public raw export',()=>{
 const s=readFileSync(new URL('./application-release-card-standby-witness.mjs',import.meta.url),'utf8');
 assert.doesNotMatch(s,/\.(?:mkdir|rmdir|rename|unlink|writeFile|chmod|chown)Sync\(|\/(?:environ)['"]|console\.|['"](?:stop|restart|kill|save|jlist|flock)['"]\s*[,\]]/);
 assert.match(s,/defineProperties\(\{proof\},\{/);
 for(const pattern of ['state.readPm2()','state.revalidate()'])assert(s.includes(pattern));
});
