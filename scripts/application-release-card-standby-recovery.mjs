import {spawnSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {bookingHostEnvironment} from './booking-handoff-host-io.mjs';
import {withApplicationCliLifetime} from './application-release-cli-lifetime.mjs';
import {inspectReviewedCardRecoverySource,assertCardRecoveryReviewFresh} from './application-release-card-recovery-source.mjs';
import {completeCardStandbyRetirementEvidence} from './online-release-retention-writer.mjs';
import {newCardRecoveryServicePlan,readCardRetirementClosure} from './application-release-card-standby-recovery-policy.mjs';

async function main() {
  if(process.argv[2]==='run')return completeCardStandbyRetirementEvidence();
  const source=await inspectReviewedCardRecoverySource();
  assertCardRecoveryReviewFresh(source);
  if(source.action==='audit')return {kind:'card-standby-retirement-verified',...readCardRetirementClosure(source.toolRevision),publicationAuthority:false};
  if(source.action!=='start')throw Error('card_standby_recovery_invocation');
  const plan=newCardRecoveryServicePlan(source.toolRevision);
  if(fileURLToPath(import.meta.url)!==plan.argv[1])throw Error('card_standby_recovery_invocation');
  const invoked=spawnSync('/usr/bin/systemd-run',['--no-block','--collect','--unit',plan.unit,
    ...plan.properties.flatMap(x=>['--property',x]),'--setenv=HOME=/root','--setenv=PM2_HOME=/root/.pm2','--',...plan.argv],
    {cwd:plan.cwd,env:bookingHostEnvironment(),stdio:['ignore','pipe','pipe'],timeout:20000,maxBuffer:65536});
  if(invoked.status!==0||invoked.signal||invoked.error)throw Error('card_standby_recovery_start_unconfirmed');
  return {kind:'card-standby-recovery-service-started',unit:plan.unit,publicationCompleted:false};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await withApplicationCliLifetime(main).then(
  result=>console.log(JSON.stringify(result)),error=>{
    console.error(JSON.stringify({kind:'card-standby-recovery-refused',code:/^[a-z_]{1,120}$/.test(error?.message??'')?error.message:'unconfirmed',publicationCompleted:false}));
    process.exitCode=1;
  });
