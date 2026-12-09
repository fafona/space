// Offline triage only. Never imports a host controller, opens a lock, reads a
// production path, or supplies authority to the real, locked release preflight.
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {TextDecoder} from 'node:util';

const MAX_BYTES = 8192, MAX_AGE = 15 * 60_000;
const SHA = /^[a-f0-9]{40}(?![\s\S])/u;
const CTX = 'faolla-ordinary-prelaunch-transcript-v1';
const UTF8 = new TextDecoder('utf-8', {fatal:true, ignoreBOM:true});

const refusal = new Map([
  ['template270_closure_production_binding_missing', ['template270','review_independent_formal_source'] ],
  ['template270_closure_production_reader_not_qualified', ['template270','qualify_protected_production_reader'] ],
  ['online_tool_release_pending', ['historical_operation','review_first_unresolved_operation'] ],
  ['online_tool_maintenance_not_ended', ['maintenance','review_existing_maintenance'] ],
  ['online_tool_deploy_lock_busy', ['deploy_lock','wait_for_existing_operation'] ],
  ['application_history_baseline', ['baseline','confirm_exact_online_baseline'] ],
  ['application_history_baseline_changed', ['baseline','confirm_exact_online_baseline'] ],
]);

function exact(value, fields) {
  return value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype &&
    Reflect.ownKeys(value).length === fields.length && fields.every(field => {
      const property = Object.getOwnPropertyDescriptor(value,field);
      return property && property.enumerable && Object.hasOwn(property,'value');
    });
}
const sha = value => typeof value === 'string' && value.length === 40 && SHA.test(value);
function instant(value) {
  if(typeof value !== 'string' || value.length !== 24 || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u.test(value))return null;
  const parsed=Date.parse(value);
  return Number.isSafeInteger(parsed) && new Date(parsed).toISOString()===value ? parsed : null;
}

function projection(history, next, identity = {}, details = {}) {
  return Object.freeze({kind:'ordinary-application-prelaunch-report-v1',diagnosticOnly:true,publicationAuthority:false,
    publicationStarted:false,protectedRecheckRequired:true,...identity,history,next,
    candidatePort:Object.freeze({status:'not_evaluated'}),...details});
}

function uniquePacketKeys(source) {
  // Root and result keys are disjoint. Nested JSON in stdout/stderr is merely
  // a string token; it is not interpreted as part of this envelope.
  const keys=new Set();
  for(const match of source.matchAll(/"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[a-fA-F0-9]{4}))*"/gu)) {
    if(!source.slice(match.index+match[0].length).trimStart().startsWith(':'))continue;
    const key=JSON.parse(match[0]);
    if(keys.has(key))return false;
    keys.add(key);
  }
  return keys.size===8;
}

// Bytes must be a local transcript packet, not a purported authorization
// document. Even a matching success record is only a statement in those bytes.
export function reportApplicationPrelaunch(bytes, {target,baseline,nowMs=Date.now()} = {}) {
  if(!sha(target)||!sha(baseline)||target===baseline||!Number.isSafeInteger(nowMs)||nowMs<=0)
    return projection('unconfirmed','confirm_exact_release_identity');
  const identity={target,baseline};
  if(!(bytes instanceof Uint8Array)||bytes.byteLength<1||bytes.byteLength>MAX_BYTES)
    return projection('unconfirmed','provide_bounded_preflight_transcript',identity);
  let packet;
  try {
    const source=UTF8.decode(bytes);
    packet=JSON.parse(source);
    if(!uniquePacketKeys(source))return projection('unconfirmed','provide_bounded_preflight_transcript',identity);
  } catch {return projection('unconfirmed','provide_bounded_preflight_transcript',identity);}
  if(!exact(packet,['kind','target','baseline','observedAt','result'])||packet.kind!==CTX||packet.target!==target||packet.baseline!==baseline)
    return projection('unconfirmed','confirm_exact_release_identity',identity);
  const observed=instant(packet.observedAt);
  if(observed===null||observed>nowMs||nowMs-observed>MAX_AGE)
    return projection('unconfirmed','provide_current_preflight_evidence',identity);
  const record=packet.result;
  if(!exact(record,['exitCode','stdout','stderr'])||(record.exitCode!==0&&record.exitCode!==1)||
    typeof record.stdout!=='string'||typeof record.stderr!=='string')
    return projection('unconfirmed','provide_bounded_preflight_transcript',identity);
  const context={...identity,observedAt:packet.observedAt,source:'unverified_local_transcript'};
  // The actual locked CLI prints this one record. Accept neither extra stdout
  // lines nor a success token with other identity/exit status/stderr.
  const expected=JSON.stringify({kind:'ordinary-application-history-preflight',target,baseline,verified:true,publicationStarted:false});
  if(record.exitCode===0&&record.stderr===''&&(record.stdout===expected+'\n'||record.stdout===expected+'\r\n'))
    return projection('no_refusal_recorded','run_existing_protected_checks',context);
  if(record.exitCode===1&&record.stdout===''){
    const match=/^([a-z0-9_]{1,160})\r?\n(?![\s\S])/u.exec(record.stderr);
    const code=match?.[1], known=refusal.get(code);
    if(known)return projection('blocked',known[1],context,{blocker:known[0],code});
  }
  return projection('unconfirmed','review_existing_protected_preflight_result',context);
}

async function stdin() {
  const chunks=[];let total=0;
  for await(const data of process.stdin){
    total+=data.length;
    if(total>MAX_BYTES){process.stdin.destroy();return Buffer.alloc(0);}
    chunks.push(data);
  }
  return Buffer.concat(chunks,total);
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [target,baseline,...extra]=process.argv.slice(2);
  let report;
  try {report=reportApplicationPrelaunch(extra.length?null:await stdin(),{target,baseline});}
  catch {report=projection('unconfirmed','provide_bounded_preflight_transcript');}
  console.log(JSON.stringify(report));
  // Deliberately never act like a shell admission predicate. Callers must
  // display the advisory results, not chain a deployment after a zero exit.
  process.exitCode=report.history==='blocked'?2:3;
}
