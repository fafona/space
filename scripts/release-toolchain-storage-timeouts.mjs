// Versioned generation-000001 scheduling budgets. The retained legacy unit
// template is immutable. No caller/CLI/environment override is accepted.
// These finite allowances are planning limits, not measured poll completion.
import {isDeepStrictEqual} from 'node:util';

export const STORAGE_GENERATION_TIMEOUT_SECONDS = Object.freeze({
  dailyStart: 1800,
  postStart: 3600,
  serviceStop: 90,
  drain: 4200,
  upgradeStart: 5400,
  upgradeStop: 5400,
});

export const STORAGE_SERVICE_TIMEOUT_PROPERTIES = Object.freeze(['TimeoutStartUSec', 'TimeoutStopUSec']);
const need = (value, code) => {if (!value) throw Error('storage_generation_' + code);};
export function storageServiceTimeouts(name, {generation = false} = {}) {
  need(['faolla-storage-daily.service', 'faolla-storage-post-release.service'].includes(name)
    && typeof generation === 'boolean', 'timeout_role');
  return {start: generation ? name === 'faolla-storage-daily.service'
    ? STORAGE_GENERATION_TIMEOUT_SECONDS.dailyStart : STORAGE_GENERATION_TIMEOUT_SECONDS.postStart : 600,
  stop: STORAGE_GENERATION_TIMEOUT_SECONDS.serviceStop};
}
// systemd 239 and 255 format these exact USec values with format_timespan(...,
// accuracy=0). This fixed vocabulary deliberately rejects infinity, rounded or
// alternate caller text. The command/Id is validated from the same show reply.
const duration = Object.freeze({'10min': 600, '30min': 1800, '1h': 3600, '1min 30s': 90});
export function assertStorageServiceTimeouts(values, context) {
  need(values && isDeepStrictEqual(Object.keys(values).sort(), [...STORAGE_SERVICE_TIMEOUT_PROPERTIES].sort()), 'loaded_timeout_fields');
  const expected = storageServiceTimeouts(context.name, {generation: context.generation});
  need(Object.hasOwn(duration, values.TimeoutStartUSec) && duration[values.TimeoutStartUSec] === expected.start
    && Object.hasOwn(duration, values.TimeoutStopUSec) && duration[values.TimeoutStopUSec] === expected.stop, 'loaded_timeout');
  return true;
}
