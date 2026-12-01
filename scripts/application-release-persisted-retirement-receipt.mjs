import {isDeepStrictEqual} from 'node:util';
import {buildOnlineRetentionReceipt} from './online-release-retention.mjs';
import {retentionCanonicalText} from './online-release-retention-policy.mjs';
import {assertOnlineRetentionPersistedProcesses} from './online-release-retention-writer.mjs';

const partialNames = Object.freeze(['before.json', 'prepared.json', 'recovery-pm2.json']);
const reject = code => { throw Error(`persisted_retirement_receipt_${code}`); };

function parseCanonical(partial, name) {
  const text = partial.get(name);
  if (typeof text !== 'string') reject('partial_shape');
  let value;
  try { value = JSON.parse(text); } catch { reject('partial_shape'); }
  if (retentionCanonicalText(value) !== text) reject('partial_bytes');
  return value;
}

// Assembly only. A host controller must independently prove the interrupted
// operation's identity, hold the original gates and obtain both fresh full
// observations under those gates. This function neither samples the host nor
// fabricates observations, opens a lock, or writes any of the returned bytes.
export function assemblePersistedRetirementReceipt({prefix, partial, first, final, completedAt}) {
  if (!(partial instanceof Map) || partial.size !== partialNames.length ||
      !partialNames.every(name => partial.has(name))) reject('partial_shape');

  const before = parseCanonical(partial, 'before.json');
  const prepared = parseCanonical(partial, 'prepared.json');
  const recovery = parseCanonical(partial, 'recovery-pm2.json');
  if (before?.kind !== 'retire' || !before.victim || prepared?.status !== 'prepared' ||
      !first?.observation || !final?.observation ||
      !Array.isArray(first.registry) || !Array.isArray(final.registry) ||
      !Array.isArray(first.dump) || !Array.isArray(final.dump)) reject('observation_shape');
  if (!isDeepStrictEqual(first.dump, final.dump)) reject('dump_changed');

  const assemble = witness => {
    assertOnlineRetentionPersistedProcesses(witness.registry, witness.dump, witness.observation);
    return buildOnlineRetentionReceipt(before, witness.observation, recovery, prefix,
      {preparedAt: prepared.preparedAt, completedAt});
  };
  // Both observations must independently pass the original full completion
  // predicate; its established-connection exceptions are not expanded here.
  assemble(first);
  const receipt = assemble(final);
  for (const name of partialNames) {
    if (receipt.files.get(name) !== partial.get(name)) reject('partial_bytes');
  }
  return {
    certificate: receipt.certificate,
    missing: new Map(['after.json', 'certificate.json'].map(name => [name, receipt.files.get(name)])),
  };
}
