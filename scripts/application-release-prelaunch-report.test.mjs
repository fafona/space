import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {reportApplicationPrelaunch} from './application-release-prelaunch-report.mjs';

const target='a'.repeat(40),baseline='b'.repeat(40),nowMs=Date.parse('2026-12-09T08:30:00Z');
const expected={target,baseline,nowMs};
const packet=result=>({kind:'faolla-ordinary-prelaunch-transcript-v1',target,baseline,observedAt:new Date(nowMs).toISOString(),result});
const refusal=code=>({exitCode:1,stdout:'',stderr:code+'\n'});
const okay={exitCode:0,stdout:JSON.stringify({kind:'ordinary-application-history-preflight',target,baseline,verified:true,publicationStarted:false})+'\n',stderr:''};
const evaluate=(value,identity=expected)=>reportApplicationPrelaunch(Buffer.from(JSON.stringify(value)),identity);
const noAuthority=report=>{
 assert.equal(report.diagnosticOnly,true);assert.equal(report.publicationAuthority,false);assert.equal(report.publicationStarted,false);
 assert.equal(report.protectedRecheckRequired,true);assert.deepEqual(report.candidatePort,{status:'not_evaluated'});
 assert.ok(!Object.hasOwn(report,'verified'));
};

test('only exact current Template270 codes get the Template270 diagnosis; no port fact is inferred',()=>{
 for(const [code,next] of [['template270_closure_production_binding_missing','review_independent_formal_source'],
   ['template270_closure_production_reader_not_qualified','qualify_protected_production_reader']]){
  const report=evaluate(packet(refusal(code)));
  assert.equal(report.history,'blocked');assert.equal(report.blocker,'template270');assert.equal(report.next,next);assert.equal(report.code,code);
  noAuthority(report);
 }
 const other=evaluate(packet(refusal('online_tool_release_pending')));
 assert.equal(other.blocker,'historical_operation');assert.doesNotMatch(JSON.stringify(other),/template270/i);noAuthority(other);
});

test('known contention and changed baseline call for the corresponding first action, not recovery or a new candidate',()=>{
 for(const [code,next] of [['online_tool_deploy_lock_busy','wait_for_existing_operation'],
  ['online_tool_maintenance_not_ended','review_existing_maintenance'],['application_history_baseline_changed','confirm_exact_online_baseline']]){
  const report=evaluate(packet(refusal(code)));assert.equal(report.history,'blocked');assert.equal(report.next,next);noAuthority(report);
 }
});

test('a correctly shaped pass is only a local observation, never admission',()=>{
 const report=evaluate(packet(okay));assert.equal(report.history,'no_refusal_recorded');
 assert.equal(report.next,'run_existing_protected_checks');assert.equal(report.source,'unverified_local_transcript');noAuthority(report);
 for(const altered of [{...okay,exitCode:1},{...okay,stderr:'info\n'},{...okay,stdout:'noise\n'+okay.stdout},
   {...okay,stdout:okay.stdout.replace(target,'c'.repeat(40))},{...okay,stdout:okay.stdout.replace('false','true')}]){
  const result=evaluate(packet(altered));assert.equal(result.history,'unconfirmed');noAuthority(result);
 }
});

test('unknown, contradictory or sensitive text is not emitted or guessed as a slot failure',()=>{
 for(const result of [refusal('no_candidate_port'),refusal('template270_closure_unknown'),refusal('known_prefix_secret_customer'),
   refusal('template270_closure_production_binding_missing\nprivate/path/key'),{...okay,exitCode:null},
   {...okay,exitCode:1,stderr:'online_tool_release_pending\n'}]){
  const report=evaluate(packet(result));assert.equal(report.history,'unconfirmed');noAuthority(report);
  assert.doesNotMatch(JSON.stringify(report),/secret_customer|private\/path|no_candidate_port|closure_unknown/);
 }
});

test('evidence is identity-bound, bounded, and fresh; slot hints and duplicate fields are refused',()=>{
 const fixture=packet(refusal('template270_closure_production_binding_missing'));
 for(const value of [{...fixture,target:'c'.repeat(40)},{...fixture,baseline:'c'.repeat(40)},
  {...fixture,observedAt:new Date(nowMs+1).toISOString()},{...fixture,observedAt:new Date(nowMs-15*60_000-1).toISOString()},
  {...fixture,observedAt:'2026-02-31T08:00:00.000Z'},{...fixture,alternativeSlot:3111},{...fixture,result:{...fixture.result,rollbackOkay:true}}]){
  const report=evaluate(value);assert.equal(report.history,'unconfirmed');noAuthority(report);
 }
 for(const raw of [Buffer.alloc(8193),Buffer.from([0xff]),Buffer.from(JSON.stringify(fixture).replace('"target":','"target":"impostor","target":'))]){
  const report=reportApplicationPrelaunch(raw,expected);assert.equal(report.history,'unconfirmed');noAuthority(report);
 }
 const invalid=evaluate(fixture,{...expected,target:target+'\n'});assert.equal(invalid.history,'unconfirmed');assert.equal(invalid.target,undefined);noAuthority(invalid);
});

test('actual offline CLI is nonzero even on a claimed good history and never invokes the gate or contacts a host',()=>{
 const script=fileURLToPath(new URL('./application-release-prelaunch-report.mjs',import.meta.url));
 const source=readFileSync(script,'utf8');
 assert.doesNotMatch(source,/node:(?:fs|child_process|http|https|net)|\bfetch\(|from '\.\//);
 for(const [input,exit,history] of [[refusal('template270_closure_production_binding_missing'),2,'blocked'],[okay,3,'no_refusal_recorded'],
   [refusal('unknown'),3,'unconfirmed']]){
  const result=spawnSync(process.execPath,[script,target,baseline],{input:JSON.stringify({...packet(input),observedAt:new Date().toISOString()}),
   encoding:'utf8',timeout:10_000,maxBuffer:16384,windowsHide:true});
  assert.equal(result.error,undefined);assert.equal(result.status,exit);assert.equal(result.stderr,'');
  const report=JSON.parse(result.stdout);assert.equal(report.history,history);noAuthority(report);
 }
});
