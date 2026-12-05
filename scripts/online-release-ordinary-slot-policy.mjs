// The original rollout pool is unchanged for every lane. The final loopback
// slot is a fallback for an independently admitted ordinary application only.
export const STANDARD_ONLINE_CANDIDATE_PORTS = Object.freeze([3103, 3104, 3105, 3106, 3107, 3108, 3109, 3110]);
export const ORDINARY_RELEASE_RESERVED_PORT = 3111;

export const isStandardOnlineCandidatePort = port => STANDARD_ONLINE_CANDIDATE_PORTS.includes(port);

// For *readers*: retention observes the same port through active, rollback,
// reboot and retirement. This predicate does not authorize a new listener.
export const isManagedOnlineReleasePort = port =>
  isStandardOnlineCandidatePort(port) || port === ORDINARY_RELEASE_RESERVED_PORT;

export function selectOnlineCandidatePort({occupiedPorts, ordinary, allowReserved}) {
  if (!Array.isArray(occupiedPorts) && !(occupiedPorts instanceof Set)) {
    throw Error('online_candidate_port_observation_invalid');
  }
  const occupied = new Set(occupiedPorts);
  if ([...occupied].some(port => !Number.isSafeInteger(port) || port < 1 || port > 65535)) {
    throw Error('online_candidate_port_observation_invalid');
  }
  const standard = STANDARD_ONLINE_CANDIDATE_PORTS.find(port => !occupied.has(port));
  if (standard !== undefined) return standard;
  return ordinary === true && allowReserved === true && !occupied.has(ORDINARY_RELEASE_RESERVED_PORT)
    ? ORDINARY_RELEASE_RESERVED_PORT : null;
}
