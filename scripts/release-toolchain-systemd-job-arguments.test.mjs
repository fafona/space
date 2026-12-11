import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {completeSystemdJobArguments} from './release-toolchain-systemd-job-arguments.mjs';
import {bookingHostRun} from './booking-handoff-host-io.mjs';
import {maintenanceSystemdJobs} from './application-release-maintenance-window-policy.mjs';
import {template270PublisherJob} from './application-release-template270-native-job.mjs';
import {toolOnlySourcePath} from './release-toolchain-source.mjs';

const binary='/usr/bin/systemctl',legacy=['list-jobs','--no-legend','--no-pager'];
const target='a'.repeat(40),unit='faolla-application-publish-'+target+'.service',context={lane:'stage-application',target};
const source=name=>readFileSync(new URL('./'+name,import.meta.url),'utf8');

test('only the exact legacy systemctl job request obtains complete output, without mutating arguments',()=>{
 const input=Object.freeze([...legacy]),actual=completeSystemdJobArguments(binary,input);
 assert.deepEqual(actual,[...legacy,'--full']);assert.deepEqual(input,legacy);assert.notEqual(actual,input);
 for(const other of ['systemctl','/bin/systemctl','/usr/bin/systemctl.other',null])assert.equal(completeSystemdJobArguments(other,input),input);
 for(const args of [[],['list-jobs'],[...legacy,'foreign.service'],[...legacy,'--full'],[...legacy,'--all'],
  ['list-jobs','--no-pager','--no-legend'],['list-units','--no-legend','--no-pager'],null,'list-jobs',Object.assign([...legacy],{extra:true})])
  assert.equal(completeSystemdJobArguments(binary,args),args);
 actual.push('changed-after-return');assert.deepEqual(completeSystemdJobArguments(binary,input),[...legacy,'--full']);
});

// Test-only transcription of upstream v239's output_jobs_list width decision
// and ascii_ellipsize_mem for ASCII unit names. This is NOT a v239 CLI/daemon
// execution. Both upstream routines affect non-TTY output on that version.
// https://github.com/systemd/systemd/blob/v239/src/systemctl/systemctl.c#L2051-L2075
// https://github.com/systemd/systemd/blob/v239/src/basic/string-util.c#L432-L480
function v239JobTable({full=false,columns=80,utf8=true,foreign=false}={}){
 const rows=[['123456',unit,'start','running'],...(foreign?[['123457','foreign.service','start','waiting']]:[])];
 const widths=[3,4,4,5].map((minimum,index)=>Math.max(minimum,...rows.map(row=>row[index].length)));
 const shorten=!full&&widths[0]+1+widths[1]+widths[2]+1+widths[3]>columns;
 if(shorten)widths[1]=Math.max(33,columns-widths[0]-widths[2]-widths[3]-3);
 return rows.map(row=>{
  let name=row[1];
  if(shorten&&name.length>widths[1]){
   const space=utf8?1:3,prefix=Math.floor(((widths[1]-space)*33+50)/100),suffix=widths[1]-prefix-space;
   name=name.slice(0,prefix)+(utf8?'\u2026':'...')+name.slice(-suffix);
  }
  return row[0].padStart(widths[0])+' '+name.padEnd(widths[1])+' '+row[2].padEnd(widths[2])+' '+row[3].padEnd(widths[3])+'\n';
 }).join('');
}

test('the official 239 formatter model reproduces 80-column refusal and full exact-name acceptance',()=>{
 assert.equal(unit.length,75);
 const truncated=v239JobTable();
 assert.ok(truncated.includes('\u2026'));assert.equal(truncated.includes(unit),false);
 assert.throws(()=>maintenanceSystemdJobs(truncated),/application_window_job_observation/u);
 assert.throws(()=>template270PublisherJob(truncated,context),/template270_native_queued_systemd_job/u);
 const args=completeSystemdJobArguments(binary,legacy),full=v239JobTable({full:args.includes('--full')});
 assert.equal(maintenanceSystemdJobs(full)[0].unit,unit);assert.equal(template270PublisherJob(full,context).unit,unit);
 for(const columns of [40,80,200]){
  const exact=v239JobTable({full:true,columns});assert.equal(template270PublisherJob(exact,context).unit,unit);
 }
 // C locale uses three ASCII dots, which are valid name characters. Never
 // treat that lossy display as the actual publisher identity or reconstruct it.
 assert.equal(maintenanceSystemdJobs(v239JobTable({utf8:false}))[0].unit===unit,false);
 assert.throws(()=>template270PublisherJob(v239JobTable({utf8:false}),context),/queued_systemd_job/u);
});

test('complete job output retains foreign jobs and all strict publisher refusals',()=>{
 const text=v239JobTable({full:true,foreign:true});assert.equal(maintenanceSystemdJobs(text).length,2);
 assert.throws(()=>template270PublisherJob(text,context),/queued_systemd_job/u);
 const full=v239JobTable({full:true});
 for(const value of [full.replace('running','waiting'),full.replace('start','stop'),full.replace(target,'b'.repeat(40)),
  full+'123458 foreign.service start running\n',full+full,full.trimEnd()+' unexpected\n'])
  assert.throws(()=>template270PublisherJob(value,context),/queued_systemd_job/u);
 assert.equal(template270PublisherJob('',context),null);
});

test('shared IO preserves real child stdout, argument identity, options and failure behavior',()=>{
 const value=bookingHostRun(process.execPath,['-e',"process.stdout.write(JSON.stringify({args:process.argv.slice(1),value:process.env.FAOLLA_TEST_VALUE}))",'space argument','--full'],
  {env:{FAOLLA_TEST_VALUE:'synthetic-value'}});
 assert.deepEqual(JSON.parse(value),{args:['space argument','--full'],value:'synthetic-value'});
 const raw=Buffer.from(' \n123 exact.service start running\n\n');
 assert.deepEqual(bookingHostRun(process.execPath,['-e','process.stdout.write('+JSON.stringify(raw.toString())+')'],{encoding:null}),raw);
 assert.throws(()=>bookingHostRun(process.execPath,['-e','process.stdout.write("untrusted output");process.exit(17)']),
  {message:'booking_host_command_unconfirmed'});
});

test('the shared IO change is limited to real argv selection, with original options and output checks intact',()=>{
 const current=source('booking-handoff-host-io.mjs');
 const original=current.replace("import {completeSystemdJobArguments} from './release-toolchain-systemd-job-arguments.mjs';\n",'')
  .replace('spawnSync(bin,completeSystemdJobArguments(bin,args),','spawnSync(bin,args,');
 const bytes=Buffer.from(original),oid=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
 assert.equal(oid,'586d078c98d013184ac5b8212fc72f598b1c46c0');
 assert.ok(source('application-release-maintenance-window.mjs').includes("command('/usr/bin/systemctl',['list-jobs','--no-legend','--no-pager','--full'])"));
 assert.equal(toolOnlySourcePath('scripts/release-toolchain-systemd-job-arguments.mjs'),true);
});

test('all seven native issuer modules remain byte-identical to the already closed source',()=>{
 const pins={
  files:'85c0ee29614407f0c1f91d70e466344ad3f88945',job:'7bfa8207513f725e0545f97dbd75c3aa30d255aa',
  pm2:'3e2246a747de5df224afc7c3fac3ec084f0b4d05',policy:'63cd621e54cd63d051c0d3273f89ea74cc3a3f71',
  proc:'3e6431ed908e088bd5a179a92edaced9679e6a82',process:'244bbb8731c5bed04ee1f321def1b57eca2a7f54',
  main:'79ec39258746e7c78e137e9d0dcb3d16bd2bda26',
 };
 for(const [name,expected]of Object.entries(pins)){
  const file='application-release-template270-native'+(name==='main'?'':'-'+name)+'.mjs',bytes=Buffer.from(source(file));
  assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),expected,file);
 }
});
