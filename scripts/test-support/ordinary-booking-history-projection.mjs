import assert from 'node:assert/strict';

const ordinarySignature='checkPath = assertOnlineToolOwnedPath, builtPair, ordinaryHistory) {';
const originalSignature='checkPath = assertOnlineToolOwnedPath, builtPair) {';
const ordinaryBranch=`    // BEGIN exact ordinary history classifications; legacy callers do not present this sentinel.
    if (ordinaryHistory === ORDINARY_HISTORY) {
      if (name === APPLICATION) {
        verifyCertifiedBookingRollbackTerminal(stateText);
        continue;
      }
      if (name === TEMPLATE270_TARGET) {
        if (value.status !== 'preparing' || directory !== path.join(RELEASE_ROOT, TEMPLATE270_TARGET) || readTemplate270ClosureReceipt() !== true) fail('release_pending');
        continue;
      }
    }
    // END exact ordinary history classifications.
`;

export function projectLegacyBookingPendingBody(body){
  assert.equal(body.split(ordinarySignature).length,2);
  assert.equal(body.split(ordinaryBranch).length,2);
  return body.replace(ordinarySignature,originalSignature).replace(ordinaryBranch,'');
}
