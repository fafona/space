// Terminal classification of ONE managed preparation whose exact focused-test
// journal failed before the historical controller could build or start it.
// This is not the V1 empty-port protocol or the V2 universal non-use proposal.
import {isDeepStrictEqual as same} from 'node:util';
import {TEMPLATE270_TARGET,TEMPLATE270_BASELINE,TEMPLATE270_STATE_SHA256,template270Hash,template270Canonical} from './ordinary-unpublished-template-closure-policy.mjs';
export const TEMPLATE270_NATIVE=Object.freeze({
 target:TEMPLATE270_TARGET,baseline:TEMPLATE270_BASELINE,
 kind:'template270-managed-prebuild-test-failure-closure-v1',
 directory:'/www/wwwroot/merchant-space.web-releases/2b1716c08a0f-online',
 name:'merchant-space-online-2b1716c08a0f',port:3108,
 operation:'/var/lib/faolla-online-release/'+TEMPLATE270_TARGET,
 publication:'/var/lib/faolla-application-publications/'+TEMPLATE270_TARGET,
 terminal:'/var/lib/faolla-managed-preparation-closures/'+TEMPLATE270_TARGET,
 attempt:'attempt-50a2bccd-94ef-4faf-87bd-5f1a1993f517',
 owner:'c2c8e09ef6addb662c4dab278f27e49526e16424',
 ownerName:'merchant-space-online-c2c8e09ef6ad',
 ownerDirectory:'/www/wwwroot/merchant-space.web-releases/c2c8e09ef6ad-online',
 ownerStateSha256:'16f38ca53fb9434745f41f36854a640d46c7af7dcfe29f5245b6c492cf3e2cd2',
 ownerBuild:'SRWYu6OdhhrVyHvGV1yft',
 originalController:'9df8546f2dfa3afede7285055726dc691daf9fb0aa362262b79bfce40212b9ee',
 originalPublisher:'2972ef524e321752af4625d92d2f440fd5469edb0b7801af3aaabca1ce6c6149',
});
const P=TEMPLATE270_NATIVE;
export const TEMPLATE270_NATIVE_FILES=Object.freeze({
 [P.operation+'/state.json']:TEMPLATE270_STATE_SHA256,
 [P.operation+'/runtime.json']:'6ceec02fffc5fceb3fc1c11a1faca2d4657f6e13f6b0480243be14c5069bef74',
 [P.operation+'/after-e6718553d7a03bef1e991fe6b6898cab_www.faolla.com.conf']:'244bb56328a1f194581c0aea4f1af269152486e80b2b073d55047808e049cb25',
 [P.operation+'/after-faolla_contact_card_release.conf']:'15ae1ebb05aa78c5f2b2fcd444f80fb61bb833ba5c6d70fe260240fc8fdb63ae',
 [P.operation+'/after-no_store_entries_www.faolla.com.conf']:'0f893361148760c8ae38d11576c3bc16d3ffe131a15ea3179b7fe628f9a3475e',
 [P.operation+'/before-e6718553d7a03bef1e991fe6b6898cab_www.faolla.com.conf']:'1ac93af0e65c0e32f178328e4258c64decd98942ef57929dfcb1b0f9e344f784',
 [P.operation+'/before-faolla_contact_card_release.conf']:'6b783dea333782ab4b055cbbf925b63de26baa2bb29ca0c6b43ac51895984cc6',
 [P.operation+'/before-no_store_entries_www.faolla.com.conf']:'be998eb2357c21e1499aa0b67ae181ebe35fd0735606e23ba2d3c56ddf5cd41a',
 [P.directory+'/.env.local']:'450d1acb8247b4c0fac62a19b318aaf3683abe48d57880eede33155cd7bcbd13',
 [P.publication+'/'+P.attempt+'/admission.json']:'db2cb407b61eb61e1beebeedb4dcca9c845d6036c918ea0197dd8c43c87ba088',
 [P.publication+'/'+P.attempt+'/controller-failure.json']:'8e921f214f6c4b93a51195760e5d0f87b422a36a55be4d6ed1a2affdf7900017',
 [P.publication+'/'+P.attempt+'/controller-recovery.log']:'7778761de8a70260b4bc8876e77b3c1681f1878de246a7189d4c68d89d6f4588',
 [P.publication+'/'+P.attempt+'/host-boot.log']:'c1b7640d3b263f3eaa07a03d0b293c70869e9e0ac93e9ed72a1ebef28713448e',
 [P.publication+'/'+P.attempt+'/stage.log']:'8f23b894fe1e27c28cec007833b37689f8befbd849cab3f2968b796ab58d54bf',
 [P.publication+'/controller.lock']:'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
 [P.publication+'/recovery-02cd2488-6c80-45b8-8542-6428c0cbd710.json']:'e007e45cfaa9677f5b03e61cc1567a34f2f7621d49fb41c62508f805fa111036',
 [P.publication+'/recovery-60280885-bb6a-42f5-8982-0722d0398c6e.json']:'f851dd7f2b1f98bc19e2f582a96dd10770900ccbe265370fbaa147a6a229dc61',
});
export const nativeNeed=(ok,code)=>{if(!ok)throw Error('template270_native_'+code);};
const hash=v=>typeof v==='string'&&/^[a-f0-9]{64}(?![\s\S])/u.test(v);
const revision=v=>typeof v==='string'&&/^[a-f0-9]{40}(?![\s\S])/u.test(v);
export const nativeDigest=value=>template270Hash(template270Canonical(value));
export function assertTemplate270NativeObservation(value){
 nativeNeed(value?.kind===P.kind&&value.target===P.target&&value.baseline===P.baseline,'observation_identity');
 nativeNeed(same(Object.keys(value.artifacts??{}).sort(),Object.keys(TEMPLATE270_NATIVE_FILES).sort()),'artifact_inventory');
 for(const [file,pin]of Object.entries(TEMPLATE270_NATIVE_FILES)){
  const entry=value.artifacts[file];nativeNeed(entry?.sha256===pin&&typeof entry.identity==='string'&&/^\d+(?::\d+){7}(?![\s\S])/u.test(entry.identity),'original_artifact_changed');
 }
 nativeNeed(revision(value.sourceRevision)&&value.sourceRevision!==P.target&&hash(value.sourceInventorySha256)&&hash(value.lockWindowSha256),'source_or_lock');
 nativeNeed(typeof value.bootId==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u.test(value.bootId),'boot_identity');
 nativeNeed(value.sourceHead===P.target&&value.prebuildFailure===true&&value.buildAbsent===true&&
  value.managedReferencesAbsent===true&&value.scope==='exact-managed-preparation-only','prebuild_or_reference');
 const w=value.window;
 nativeNeed(w&&revision(w.active)&&revision(w.rollback)&&w.active!==w.rollback&&
  ![w.active,w.rollback].includes(P.target)&&hash(w.head)&&hash(w.activeState)&&hash(w.rollbackState)&&
  hash(w.processes)&&hash(w.saved)&&hash(w.worker)&&w.phase==='stable'&&w.maintenanceEnded===true,'current_window');
 const owner=value.owner;
 nativeNeed(owner?.target===P.owner&&owner.directory===P.ownerDirectory&&owner.name===P.ownerName&&owner.buildId===P.ownerBuild&&
  owner.stateSha256===P.ownerStateSha256&&Number.isSafeInteger(owner.pid)&&owner.pid>0&&
  typeof owner.birth==='string'&&/^[1-9][0-9]*(?![\s\S])/u.test(owner.birth)&&hash(owner.identity)&&hash(owner.environment),'owner_changed');
 nativeNeed(Array.isArray(value.sockets)&&value.sockets.length>0&&value.sockets.length<=16&&
  new Set(value.sockets.map(s=>s.netns+':'+s.inode)).size===value.sockets.length,'socket_inventory');
 for(const s of value.sockets)nativeNeed(['tcp','tcp6'].includes(s.family)&&/^[1-9][0-9]*$/u.test(s.netns)&&/^[1-9][0-9]*$/u.test(s.inode)&&
  s.pid===owner.pid&&s.birth===owner.birth&&s.port===3108,'socket_owner');
 nativeNeed(hash(value.declarations)&&Number.isSafeInteger(value.processesScanned)&&value.processesScanned>0,'managed_inventory');
 return true;
}
// Ephemeral process counts and the lock nonce are not persistent host facts.
// Original file metadata IS retained, including the old empty controller lock.
export function template270NativeStable(value){
 assertTemplate270NativeObservation(value);
 const {processesScanned,lockWindowSha256,...stable}=value;void processesScanned;void lockWindowSha256;
 return stable;
}
export function assertTemplate270NativeReceipt(receipt,current){
 assertTemplate270NativeObservation(current);
 nativeNeed(receipt?.kind===P.kind&&receipt.schemaVersion===1&&receipt.target===P.target&&receipt.originalStatePreserved===true&&
  receipt.publicationAuthorized===false&&receipt.processControlPerformed===false&&receipt.claim==='abandoned-before-build-after-focused-test-failure','receipt_scope');
 assertTemplate270NativeObservation(receipt.observation);
 nativeNeed(receipt.observation.target===current.target&&same(receipt.observation.artifacts,current.artifacts),'receipt_originals_changed');
 nativeNeed(typeof receipt.observedAt==='string'&&Number.isFinite(Date.parse(receipt.observedAt))&&new Date(receipt.observedAt).toISOString()===receipt.observedAt&&Date.parse(receipt.observedAt)<=Date.now(),'receipt_time');
 nativeNeed(receipt.observationSha256===nativeDigest(receipt.observation),'receipt_digest');
 return true;
}
