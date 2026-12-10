// Pure acceptance of one independently observed, already-running publisher
// ancestor. This cannot authorize a queued job or construct a lock capability.
import {isDeepStrictEqual} from 'node:util';
import {nativeNeed as need,nativeDigest} from './application-release-template270-native-policy.mjs';
import {assertNoTemplate270Reference} from './application-release-template270-native-proc.mjs';
const same=(a,b,code)=>need(isDeepStrictEqual(a,b),code);
const sha=v=>typeof v==='string'&&/^[a-f0-9]{40}$/u.test(v);
export const TEMPLATE270_UNIT_INVENTORY_ARGS=Object.freeze(['show','--all','--no-pager','--property=Id','*.service','*.timer','*.path','*.socket']);
export const TEMPLATE270_UNIT_DECLARATION_PROPERTIES=Object.freeze(['Id','Description','ExecStart','ExecStartPre','ExecStartPost','ExecStop','ExecStopPost','ExecReload',
 'WorkingDirectory','RootDirectory','Environment','EnvironmentFiles','FragmentPath','DropInPaths','ActiveState','SubState']);
export function template270UnitInventory(text){
 need(typeof text==='string'&&text.length<=32*1024**2,'unit_inventory');assertNoTemplate270Reference(text);
 // show separates units with empty lines. Never trim or discard a nonempty
 // line: list-units Description continuations are not unit identifiers.
 const rows=text.split('\n').filter(row=>row!=='');need(rows.length>0&&rows.length<4096,'unit_inventory');
 const units=rows.map(row=>{
  const match=/^Id=([A-Za-z0-9@_.:\\-]+\.(?:service|timer|path|socket))(?![\s\S])/u.exec(row);
  need(match,'unit_inventory');return match[1];
 });
 need(new Set(units).size===units.length,'unit_inventory');Object.freeze(units.sort());
 return Object.freeze({units,sha256:nativeDigest(units)});
}
export function template270SystemdCgroup(text){
 need(typeof text==='string'&&text.length>0&&text.length<65536,'systemd_cgroup');
 const rows=text.trimEnd().split('\n').map(line=>{
  const m=/^(0|[1-9][0-9]*):([^:]*):(\/[^\0\r\n]*)$/u.exec(line);need(m,'systemd_cgroup');return {id:m[1],controllers:m[2].split(','),path:m[3]};
 });
 const selected=rows.filter(r=>r.controllers.length===1&&(r.id==='0'&&r.controllers[0]===''||r.id!=='0'&&r.controllers[0]==='name=systemd'));
 need(selected.length===1,'systemd_cgroup');return selected[0].path;
}
export function template270PublisherJob(text,{lane,target}){
 need(typeof text==='string'&&text.length<65536,'queued_systemd_job');
 if(!text.trim())return null;
 const rows=text.trim().split('\n').map(row=>row.trim().split(/\s+/u));
 need(lane==='stage-application'&&sha(target)&&rows.length===1,'queued_systemd_job');
 const [id,unit,type,state,...extra]=rows[0];need(/^[1-9][0-9]*$/u.test(id)&&unit==='faolla-application-publish-'+target+'.service'&&type==='start'&&state==='running'&&!extra.length,'queued_systemd_job');
 return {id,unit,type,state};
}
export const TEMPLATE270_PUBLISHER_PROPERTIES=Object.freeze(['Id','LoadState','Type','ActiveState','SubState','Transient','MainPID','ControlPID','ControlGroup',
 'WorkingDirectory','RootDirectory','User','Group','Restart','KillMode','EnvironmentFiles','ExecStart','ExecStartPre','ExecStartPost','ExecStop','ExecStopPost','ExecReload']);
function properties(text){
 need(typeof text==='string'&&text.length<256*1024,'publisher_unit');const result=Object.create(null);
 for(const line of text.trimEnd().split('\n')){const i=line.indexOf('=');need(i>0&&!Object.hasOwn(result,line.slice(0,i)),'publisher_unit');result[line.slice(0,i)]=line.slice(i+1);}
 // systemctl 239/255 omit empty structured arrays even with --all. Only
 // these five properties are required to be empty below; every scalar and
 // both required commands must still be present, with no unknown fields.
 for(const name of ['EnvironmentFiles','ExecStartPre','ExecStartPost','ExecStop','ExecReload'])if(!Object.hasOwn(result,name))result[name]='';
 same(Object.keys(result).sort(),[...TEMPLATE270_PUBLISHER_PROPERTIES].sort(),'publisher_unit_fields');return result;
}
function command(text,argv,pid){
 need(typeof text==='string'&&text.startsWith('{ ')&&text.endsWith(' }')&&!/[\r\n{}]/u.test(text.slice(2,-2)),'publisher_unit_command');
 const fields=Object.create(null);for(const item of text.slice(2,-2).split(' ; ')){const at=item.indexOf('=');need(at>0&&!Object.hasOwn(fields,item.slice(0,at)),'publisher_unit_command');fields[item.slice(0,at)]=item.slice(at+1);}
 same(Object.keys(fields).sort(),['path','argv[]','ignore_errors','start_time','stop_time','pid','code','status'].sort(),'publisher_command_fields');
 need(fields.path==='/usr/bin/node'&&fields['argv[]']===argv.join(' ')&&fields.ignore_errors==='no'&&fields.pid===String(pid)&&fields.code==='(null)'&&fields.status==='0/0','publisher_unit_command');
 need(/^\[[^\r\n]*\]$/u.test(fields.start_time)&&fields.stop_time==='[n/a]','publisher_unit_command');
}
export function assertTemplate270PublisherJob({context,baseline,source,jobs,unitText,caller,parent,callerCgroup,parentCgroup}){
 const job=template270PublisherJob(jobs,context);need(job&&sha(baseline)&&baseline!==context.target&&source==='/var/lib/faolla-online-code/'+context.target,'publisher_job_context');
 const entry=source+'/scripts/application-release-publish.mjs',run=['/usr/bin/node',entry,'run',context.target,baseline],recover=['/usr/bin/node',entry,'recover',context.target,baseline];
 const stage=['/usr/bin/node',source+'/scripts/online-traffic-release.mjs','stage-application',context.target,baseline];
 for(const process of [caller,parent])need(process&&Number.isSafeInteger(process.pid)&&process.pid>1&&process.uid===0&&process.executable==='/usr/bin/node'&&process.cwd===source&&/^[1-9][0-9]*$/u.test(process.startTicks),'publisher_process');
 need(caller.pid!==parent.pid&&caller.parentPid===parent.pid&&parent.parentPid===1,'publisher_ancestry');
 same(caller.commandLine,stage,'publisher_caller_command');same(parent.commandLine,run,'publisher_parent_command');
 const unit=properties(unitText),cgroup='/system.slice/'+job.unit;
 for(const [key,value]of Object.entries({Id:job.unit,LoadState:'loaded',Type:'oneshot',ActiveState:'activating',SubState:'start',Transient:'yes',MainPID:String(parent.pid),ControlPID:'0',ControlGroup:cgroup,
  WorkingDirectory:source,RootDirectory:'',User:'',Group:'',Restart:'no',KillMode:'control-group',EnvironmentFiles:'',ExecStartPre:'',ExecStartPost:'',ExecStop:'',ExecReload:''}))need(unit[key]===value,'publisher_unit');
 need(template270SystemdCgroup(callerCgroup)===cgroup&&template270SystemdCgroup(parentCgroup)===cgroup,'publisher_cgroup');
 command(unit.ExecStart,run,parent.pid);command(unit.ExecStopPost,recover,0);
 return job;
}
