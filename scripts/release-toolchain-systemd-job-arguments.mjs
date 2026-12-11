import {isDeepStrictEqual} from 'node:util';

// systemd 239 truncates list-jobs unit names even on a pipe. Request the real
// complete table; do not reconstruct names, filter jobs or alter command output.
// No other invocation or spawn option is changed by this compatibility adapter.
const LEGACY_JOB_ARGUMENTS=Object.freeze(['list-jobs','--no-legend','--no-pager']);
export function completeSystemdJobArguments(binary,args){
 return binary==='/usr/bin/systemctl'&&isDeepStrictEqual(args,LEGACY_JOB_ARGUMENTS)?[...args,'--full']:args;
}
