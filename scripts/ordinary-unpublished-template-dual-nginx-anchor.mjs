// This only evaluates the declared scope of the dual-master isolation lab.
// It neither discovers a production route nor supplies a production trust pin.
const SCOPE='isolated-dual-nginx-same-config-review';
const planKeys=['id','master','configSha256','listener','backend','priorWorkers'];
const captureKeys=['id','masterBefore','masterAfter','configBefore','configAfter','listener',
 'currentWorkers','priorStillPresent','reloadsObserved','newWorker','newBackend',
 'oldRequestsOpen','oldRequestsCompleted','oldRequestsExpected','complete'];
const obj=x=>x!==null&&typeof x==='object'&&Object.getPrototypeOf(x)===Object.prototype;
const exact=(x,keys)=>obj(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const text=x=>typeof x==='string'&&x.length>0&&x.length<=256&&!/[\x00-\x1f]/u.test(x);
const id=x=>typeof x==='string'&&/^[a-z][a-z0-9-]{0,40}(?![\s\S])/u.test(x);
const identity=x=>typeof x==='string'&&/^[1-9][0-9]{0,11}:[1-9][0-9]{0,18}(?![\s\S])/u.test(x);
const digest=x=>typeof x==='string'&&x.length===64&&!/[^a-f0-9]/u.test(x);
const unique=x=>new Set(x).size===x.length;
const cohort=(x,length=0)=>Array.isArray(x)&&x.length>=length&&x.length<=64&&
 [...x].every(identity)&&unique(x);
const count=x=>Number.isSafeInteger(x)&&x>=0&&x<=128;

export function assessTemplate270SameConfigAnchor(input){
 const result=reasons=>({qualified:reasons.length===0,reasons,scope:SCOPE,productionEligible:false});
 if(!exact(input,['plan','captures']))return result([{id:null,code:'scope_unconfirmed'}]);
 const {plan,captures}=input;
 if(!Array.isArray(plan)||plan.length!==2||![...plan].every(p=>exact(p,planKeys)&&id(p.id)&&
  identity(p.master)&&digest(p.configSha256)&&text(p.listener)&&text(p.backend)&&cohort(p.priorWorkers,1))||
  !['id','master','listener','backend'].every(k=>unique(plan.map(p=>p[k])))||
  !unique(plan.flatMap(p=>[p.master,...p.priorWorkers])))return result([{id:null,code:'plan_unconfirmed'}]);
 if(!Array.isArray(captures)||captures.length>2||![...captures].every(c=>exact(c,captureKeys)&&id(c.id))||
  !unique(captures.map(c=>c.id))||captures.some(c=>!plan.some(p=>p.id===c.id))){
  return result([{id:null,code:'coverage_unconfirmed'}]);
 }
 const reasons=[],observedIdentities=new Set(plan.flatMap(p=>[p.master,...p.priorWorkers]));
 for(const p of plan){
  const c=captures.find(row=>row.id===p.id);
  const fail=code=>reasons.push({id:p.id,code});
  if(!c||c.complete!==true){fail('coverage_unconfirmed');continue;}
  if(c.masterBefore!==p.master||c.masterAfter!==p.master||c.listener!==p.listener||
   c.configBefore!==p.configSha256||c.configAfter!==p.configSha256){fail('generation_identity_changed');continue;}
  if(c.reloadsObserved!==1||!cohort(c.currentWorkers,1)||!cohort(c.priorStillPresent)||
   c.priorStillPresent.some(w=>!p.priorWorkers.includes(w))||
   c.currentWorkers.some(w=>observedIdentities.has(w))||!c.currentWorkers.includes(c.newWorker)||
   c.newBackend!==p.backend){fail('loaded_generation_unconfirmed');continue;}
  for(const w of c.currentWorkers)observedIdentities.add(w);
  if(![c.oldRequestsOpen,c.oldRequestsCompleted,c.oldRequestsExpected].every(count)||c.oldRequestsExpected===0||
   c.oldRequestsOpen+c.oldRequestsCompleted!==c.oldRequestsExpected){fail('connection_accounting_unconfirmed');continue;}
  if(c.priorStillPresent.length>0||c.oldRequestsOpen>0){fail('prior_generation_not_drained');}
 }
 return result(reasons);
}
