// Fixed evidence storage for the interrupted card standby retirement. This
// module does not own locks, authorize recovery, update the head, or call PM2.
import * as fs from 'node:fs';
import {posix as path} from 'node:path';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual as same} from 'node:util';
import {ONLINE_RETENTION_ROOT, buildOnlineRetentionPreparation, buildOnlineRetentionReceipt,
 readOnlineRetentionHistory} from './online-release-retention.mjs';
import {retentionCanonicalText, retentionHash} from './online-release-retention-policy.mjs';

const incident=Object.freeze({
 sequence:83, toolRevision:'ab73da04131a0f8075ca5e8d1382176f954f4f93',
 active:'b938dcc3d9d4f77d967592b4e7bbd6192bbb5638', rollback:'37854fc0ba8aebd923d6c189608304888fe40ae1',
 victim:'6d3144b6368531778112b209aedf23c3547550b3', victimName:'merchant-space-online-6d3144b63685', port:3108,
 startedAt:'2026-12-01T08:40:13.633Z', expiredBefore:'2026-12-01T08:50:14.000Z',
});
const originalNames=Object.freeze(['before.json','prepared.json','recovery-pm2.json']);
const lateNames=Object.freeze(['after.json','certificate.json']);
const branches=Object.freeze(Array.from({length:incident.sequence},(_,i)=>String(i+1).padStart(6,'0')));
const dirFields=['dev','ino','uid','mode','birthtimeNs'];
const fileFields=[...dirFields,'nlink','size','mtimeNs','ctimeNs'];
const fdFields=(stat,fields)=>fields.map(k=>String(stat[k]));
const maxBytes=32*1024**2;
const handles=new WeakMap();
const need=(ok,c)=>{if(!ok)throw Error('card_retirement_storage_'+c);};
const eq=(a,b,c)=>need(same(a,b),c);
const digest=text=>createHash('sha256').update(text).digest('hex');
const iso=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const incidentTime=value=>iso(value)&&value>=incident.startedAt&&value<incident.expiredBefore;
const absent=(io,p)=>{try{io.lstatSync(p);return false;}catch(e){if(e.code==='ENOENT')return true;throw e;}};

function parseCanonical(text){
 let value;try{value=JSON.parse(text);}catch{need(false,'invalid_json');}
 eq(retentionCanonicalText(value),text,'noncanonical');return value;
}
function gate(assertHeld){
 need(typeof assertHeld==='function','held_callback_required');const result=assertHeld();
 need(result!==false&&typeof result?.then!=='function','held_callback_invalid');
}

function makeStorage({root,io,readHistory,prepare,buildReceipt,assertHeld}){
 if(assertHeld!==undefined)gate(assertHeld);
 const head=root+'.head.json', tail=root+'/'+branches.at(-1), pending=head+'.pending';
 const owned=(name,{file=false,privateMode=true}={})=>{
  const stat=io.lstatSync(name,{bigint:true});
  need(!stat.isSymbolicLink()&&Number(stat.uid)===0&&io.realpathSync(name)===name&&
   (file?stat.isFile()&&Number(stat.nlink)===1&&Number(stat.size)>0&&Number(stat.size)<=maxBytes:stat.isDirectory())&&
   (Number(stat.mode)&(privateMode?0o7777:0o022))===(privateMode?(file?0o600:0o700):0),'unsafe_path');
  return stat;
 };
 const read=name=>{
  const id=fdFields(owned(name,{file:true}),fileFields), fd=io.openSync(name,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);
  try{
   eq(fdFields(io.fstatSync(fd,{bigint:true}),fileFields),id,'read_changed');
   const bytes=io.readFileSync(fd);
   need(Buffer.isBuffer(bytes)&&String(bytes.length)===id[fileFields.indexOf('size')],'read_changed');
   eq(fdFields(io.fstatSync(fd,{bigint:true}),fileFields),id,'read_changed');
   eq(fdFields(owned(name,{file:true}),fileFields),id,'read_changed');
   let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{need(false,'invalid_utf8');}
   need(Buffer.from(text).equals(bytes),'invalid_utf8');
   return {id,text,value:parseCanonical(text)};
  }finally{io.closeSync(fd);}
 };
 const parents=new Map();
 for(let dir=root;;dir=path.dirname(dir)){
  parents.set(dir,fdFields(owned(dir,{privateMode:dir===root}),dirFields));if(dir==='/')break;
 }
 const tailId=fdFields(owned(tail),dirFields), headFile=read(head);
 const tailListing=files=>{
  for(const [dir,stamp] of parents)eq(fdFields(owned(dir,{privateMode:dir===root}),dirFields),stamp,'parent_changed');
  eq(fdFields(owned(tail),dirFields),tailId,'tail_identity_changed');
  eq(io.readdirSync(root).sort(),branches,'history_listing_changed');
  eq(io.readdirSync(tail).sort(),files,'tail_listing_changed');
  need(absent(io,pending),'unexpected_pending_head');
 };
 tailListing(originalNames);
 const originals=new Map(originalNames.map(name=>[name,read(tail+'/'+name)]));
 const [before,prepared,recovery]=[...originals.values()].map(item=>item.value);
 // The historical view masks only the known final directory, for this reader
 // call only. The real strict reader still refuses the current incomplete tail.
 // Record all of its observed path metadata/listings to cheaply detect drift
 // while the actual writer lock is held, without repeated full historical scans.
 const capturedPaths=new Map(),capturedListings=new Map(),view=Object.create(io);
 view.lstatSync=(name,...args)=>{
  const stat=io.lstatSync(name,...args), full=io.lstatSync(name,{bigint:true});
  const fields=full.isDirectory()?dirFields:fileFields, record=fdFields(full,fields);
  need(record[0]===String(stat.dev)&&record[1]===String(stat.ino),'history_identity_changed');
  if(capturedPaths.has(name))eq(record,capturedPaths.get(name).record,'history_identity_changed');
  else capturedPaths.set(name,{fields,record});
  return stat;
 };
 view.readdirSync=(name,...args)=>{
  const names=io.readdirSync(name,...args).sort();
  if(name===root){eq(names,branches,'history_listing_changed');return names.slice(0,-1);}
  if(capturedListings.has(name))eq(names,capturedListings.get(name),'history_listing_changed');
  else capturedListings.set(name,names.slice());
  return names;
 };
 const prefix=readHistory(root,view), previous=prefix.entries.at(-1);
 need(prefix.entries.length===incident.sequence-1&&previous?.sequence===incident.sequence-1&&
  previous.active.target===incident.active&&previous.rollback.target===incident.rollback&&
  headFile.value.sequence===incident.sequence-1&&headFile.value.headSha256===prefix.headSha256,'head_scope');
 // The actual strict history reader validates the complete historical chain and
 // canonical pinned head; additionally require the precise frozen incident.
 need(before.kind==='retire'&&before.sequence===incident.sequence&&before.toolRevision===incident.toolRevision&&
  before.previousSha256===prefix.headSha256&&before.active.target===incident.active&&before.rollback.target===incident.rollback&&
  before.victim?.target===incident.victim&&before.victim.process?.name===incident.victimName&&before.victim.process.port===incident.port&&
  incidentTime(prepared.preparedAt),'incident_scope');
 eq(before.active,previous.active,'prior_active');eq(before.rollback,previous.rollback,'prior_rollback');
 eq(before.processes,previous.processes,'prior_registry');
 const expected=prepare(before,recovery,prefix,prepared.preparedAt);
 for(const [name,key] of [['before.json','beforeText'],['prepared.json','preparedText'],['recovery-pm2.json','recoveryText']]){
  const item=originals.get(name);
  eq(item.text,expected[key],'original_preparation_changed');
  for(const key of ['birthtimeNs','mtimeNs']){
   const milliseconds=Number(BigInt(item.id[fileFields.indexOf(key)])/1000000n);
   need(Number.isFinite(milliseconds)&&incidentTime(new Date(milliseconds).toISOString()),'original_time_scope');
  }
 }
 const written=new Map();
 function recheck(files=originalNames){
  tailListing(files);
  for(const [name,{fields,record}] of capturedPaths)eq(fdFields(io.lstatSync(name,{bigint:true}),fields),record,'history_identity_changed');
  for(const [name,names] of capturedListings)eq(io.readdirSync(name).sort(),names,'history_listing_changed');
  eq(read(head),headFile,'original_head_changed');
  for(const [name,item] of [...originals,...written])eq(read(tail+'/'+name),item,'retained_evidence_changed');
  tailListing(files);return true;
 }
 recheck();if(assertHeld!==undefined)gate(assertHeld);
 // Explicit private accessors avoid accidentally serializing raw PM2 evidence.
 const descriptor=value=>({get:()=>structuredClone(value)});
 const handle=Object.freeze(Object.defineProperties({}, {
  prefix:descriptor(prefix), history:descriptor(prefix), before:descriptor(before),
  prepared:descriptor(prepared), recovery:descriptor(recovery),
  partial:{get:()=>new Map([...originals].map(([name,item])=>[name,item.text]))},
  originals:{get:()=>Object.fromEntries([...originals].map(([name,item])=>[name,{identity:item.id.slice(),sha256:digest(item.text)}]))},
  head:{get:()=>({identity:headFile.id.slice(),sha256:digest(headFile.text),headSha256:prefix.headSha256})},
  recheck:{value:()=>{if(assertHeld!==undefined)gate(assertHeld);return recheck();}},
 }));
 function append(receipt,assertWriteHeld){
  gate(assertWriteHeld);
  need(assertHeld!==undefined&&assertWriteHeld===assertHeld,'different_held_callback');
  need(receipt?.missing instanceof Map&&receipt.missing.size===lateNames.length&&lateNames.every(name=>receipt.missing.has(name)),'receipt_shape');
  const after=parseCanonical(receipt.missing.get(lateNames[0]));
  const certificate=parseCanonical(receipt.missing.get(lateNames[1]));
  need(iso(certificate?.completedAt)&&certificate.completedAt>=incident.expiredBefore,'completion_time_scope');
  const derived=buildReceipt(before,after,recovery,prefix,{preparedAt:prepared.preparedAt,completedAt:certificate.completedAt});
  eq(derived.certificate,receipt.certificate,'receipt_changed');eq(derived.certificate,certificate,'receipt_changed');
  for(const [name,item] of originals)eq(derived.files.get(name),item.text,'original_preparation_changed');
  for(const name of lateNames)eq(derived.files.get(name),receipt.missing.get(name),'receipt_changed');
  recheck();
  for(const name of lateNames){
   gate(assertWriteHeld);recheck([...originalNames,...written.keys()].sort());
   const file=tail+'/'+name,text=derived.files.get(name), bytes=Buffer.from(text);
   need(bytes.length>0&&bytes.length<=maxBytes,'file_size');
   const fd=io.openSync(file,fs.constants.O_WRONLY|fs.constants.O_CREAT|fs.constants.O_EXCL|fs.constants.O_NOFOLLOW,0o600);
   try{io.writeFileSync(fd,bytes);io.fsyncSync(fd);}finally{io.closeSync(fd);}
   const saved=read(file);eq(saved.text,text,'write_changed');written.set(name,saved);
   const folder=io.openSync(tail,fs.constants.O_RDONLY|fs.constants.O_DIRECTORY|fs.constants.O_NOFOLLOW);
   try{eq(fdFields(io.fstatSync(folder,{bigint:true}),dirFields),tailId,'tail_identity_changed');io.fsyncSync(folder);}
   finally{io.closeSync(folder);}
   gate(assertWriteHeld);recheck([...originalNames,...written.keys()].sort());
  }
  const all=[...originalNames,...lateNames].sort();
  return Object.freeze({certificate:structuredClone(certificate),headSha256:retentionHash(certificate),
   recheck:()=>{gate(assertWriteHeld);return recheck(all);}});
 }
 handles.set(handle,{append,used:false});return handle;
}

// Host parameters are fixed; only the held-writer callback may be supplied.
export function readCardRetirementStorage({assertHeld}={}){
 need(process.platform==='linux'&&process.getuid?.()===0,'host_required');
 return makeStorage({root:ONLINE_RETENTION_ROOT,io:fs,readHistory:readOnlineRetentionHistory,
  prepare:buildOnlineRetentionPreparation,buildReceipt:buildOnlineRetentionReceipt,assertHeld});
}

export function appendCardRetirementEvidence({storage,receipt,assertHeld}){
 const handle=handles.get(storage);need(handle&&!handle.used,'single_use_handle_required');
 handle.used=true;return handle.append(receipt,assertHeld);
}

// Synthetic tests cannot select a real production pathname or authority API.
export function readIsolatedCardRetirementStorageForTest({io,readHistory,prepare,buildReceipt,assertHeld}){
 need(io!==fs&&readHistory!==readOnlineRetentionHistory,'isolated_fixture_required');
 return makeStorage({root:'/isolated/card-retirement',io,readHistory,prepare,buildReceipt,assertHeld});
}
