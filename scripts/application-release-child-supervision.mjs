// Bounded observation of a child already started by the protected publisher.
// Failure never authorizes a signal without the original root-owned birth
// identity, or a retry. The publisher's existing independent recovery remains
// responsible for uncertain outcomes and systemd owns its control group.
export function waitForApplicationReleaseChild(actor,{captureIdentity,timeoutMs,terminateGraceMs=15000,exitGraceMs=1000}){
 if(!actor||typeof actor.on!=='function'||typeof actor.once!=='function'||typeof actor.removeListener!=='function'||typeof actor.kill!=='function'||typeof actor.unref!=='function'||
  typeof captureIdentity!=='function'||![timeoutMs,terminateGraceMs,exitGraceMs].every(value=>Number.isSafeInteger(value)&&value>0&&value<=2147483647))
  throw Error('application_publication_controller_supervision_invalid');
 return new Promise((resolve,reject)=>{
  let settled=false,expired=false,original,identityError,deadline,killer,exitDeadline;
  const expiresAt=performance.now()+timeoutMs;
  const failure=(reason,cause)=>Error('application_publication_'+reason,{cause});
  const clear=()=>{clearTimeout(deadline);clearTimeout(killer);clearTimeout(exitDeadline);};
  const finish=(error,result)=>{
   if(settled)return;settled=true;clear();
   if(error){
    // Drop only this ChildProcess handle's event-loop reference. This neither
    // signals nor detaches it from the service's cgroup. Otherwise an unknown
    // live child can postpone parent exit even after independent recovery
    // refuses, preventing systemd's existing stop/recovery fallback from running.
    try{actor.unref();}catch(cause){reject(failure('controller_detach_unconfirmed',cause));return;}
    reject(error);
   }else resolve(result);
  };
  // Keep the error handler until close even after rejecting. A late child
  // error must not become an uncaught exception during independent recovery.
  const onError=error=>finish(failure('controller_start_failed',error));
  const onClose=(code,signal)=>{
   actor.removeListener('error',onError);actor.removeListener('close',onClose);
   if(settled)return;
   if(!original)return finish(identityError??failure('controller_identity_unconfirmed'));
   if(expired||performance.now()>=expiresAt)return finish(failure('controller_timeout'));
   if(code!==0||signal)return finish(failure('controller_refused'));
   finish(null,{code,signal});
  };
  const signal=value=>{
   try{
    const current=captureIdentity(actor.pid);
    if(current?.pid!==original.pid||current.startTicks!==original.startTicks||current.uid!==0){
     finish(failure('controller_identity_changed'));return false;
    }
    if(actor.kill(value)!==true){finish(failure('controller_signal_unconfirmed'));return false;}
    return !settled;
   }catch(error){finish(failure('controller_identity_unconfirmed',error));return false;}
  };
  actor.on('error',onError);actor.once('close',onClose);
  // Establish the deadline before the first /proc witness. If that read
  // fails, wait only this bounded interval, never signal an unverified PID,
  // and never turn a later zero exit into a successful stage.
  deadline=setTimeout(()=>{
   expired=true;
   if(!original){finish(identityError);return;}
   if(!signal('SIGTERM'))return;
   killer=setTimeout(()=>{
    if(!signal('SIGKILL'))return;
    exitDeadline=setTimeout(()=>finish(failure('controller_timeout')),exitGraceMs);
   },terminateGraceMs);
  },timeoutMs);
  try{
   const captured=captureIdentity(actor.pid);
   if(captured?.pid!==actor.pid||!Number.isSafeInteger(captured.pid)||captured.pid<=0||captured.uid!==0||
    typeof captured.startTicks!=='string'||!/^[1-9][0-9]*(?![\s\S])/.test(captured.startTicks))throw Error('invalid_controller_identity');
   // Copy only the facts used to authorize a later signal; callers cannot
   // replace the captured object between the two observations.
   original=Object.freeze({pid:captured.pid,startTicks:captured.startTicks,uid:captured.uid});
  }catch(error){identityError=failure('controller_identity_unconfirmed',error);}
 });
}
