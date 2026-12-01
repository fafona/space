import {pathToFileURL} from 'node:url';
import {withApplicationCliLifetime} from './application-release-cli-lifetime.mjs';
import {inspectReviewedCardRecoverySource,assertCardRecoveryReviewFresh} from './application-release-card-recovery-source.mjs';
import {readBoundCardRetirementClosure} from './application-release-card-standby-recovery-policy.mjs';

async function main() {
  const source=await inspectReviewedCardRecoverySource();
  assertCardRecoveryReviewFresh(source);
  if(source.action==='audit')return {kind:'card-standby-retirement-verified',...readBoundCardRetirementClosure(source),publicationAuthority:false};
  throw Error('card_standby_recovery_invocation');
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await withApplicationCliLifetime(main).then(
  result=>console.log(JSON.stringify(result)),error=>{
    console.error(JSON.stringify({kind:'card-standby-recovery-refused',code:/^[a-z_]{1,120}$/.test(error?.message??'')?error.message:'unconfirmed',publicationCompleted:false}));
    process.exitCode=1;
  });
