import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import * as vm from 'node:vm';
import {template270Hash, needTemplate270} from './ordinary-unpublished-template-closure-policy.mjs';
import {assertTemplate270IsolatedRoot} from './ordinary-unpublished-template-closure-fs.mjs';
import {openTemplate270IsolatedStandalone} from './ordinary-unpublished-template-standalone-launcher.mjs';

const entry='scripts/ordinary-unpublished-template-closure.mjs';
const natives=new Map([
 ['node:fs',['closeSync','constants','fstatSync','fsyncSync','linkSync','lstatSync','mkdirSync','openSync','readdirSync','readFileSync','readlinkSync','readSync','realpathSync','rmdirSync','unlinkSync','writeFileSync']],
 ['node:crypto',['createHash','randomUUID']],['node:child_process',['spawnSync']],['node:util',['isDeepStrictEqual']],
 ['node:url',['pathToFileURL']],['node:path',['default']],
]);
const decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});

// Isolation-only handoff. Compile the exact verified byte snapshots and link
// only those snapshots: the loader cannot reopen executable files, import a
// production entry, or use package paths to select a different command.
export async function closeVerifiedTemplate270Isolated(root,expectedPinSha256){
 assertTemplate270IsolatedRoot(root);
 needTemplate270(typeof vm.SourceTextModule==='function','isolated_module_runtime_missing');
 const payload=openTemplate270IsolatedStandalone(root,expectedPinSha256);
 // This dispatcher is not a security sandbox for untrusted JS. Only the
 // externally pinned lab bundle runs, behind the existing OS isolation gate.
 const workerProcess=Object.freeze({argv:Object.freeze([]),platform:process.platform,getuid:()=>process.getuid(),env:Object.freeze({
  FAOLLA_TEMPLATE270_OUTER_NETNS:process.env.FAOLLA_TEMPLATE270_OUTER_NETNS,
  FAOLLA_TEMPLATE270_OUTER_MNTNS:process.env.FAOLLA_TEMPLATE270_OUTER_MNTNS,
 })});
 const context=vm.createContext({Buffer,URL,process:workerProcess,TextDecoder});
 // The historical worker only clones schema-checked JSON observations. Keep
 // that clone in the same realm: host object prototypes fail strict readback.
 vm.runInContext('globalThis.structuredClone = value => JSON.parse(JSON.stringify(value))',context);
 const modules=new Map(),builtinModules=new Map();
 for(const name of payload.filenames){
  const bytes=payload.readBytes(name);
  needTemplate270(/^scripts\/ordinary-unpublished-template-closure(?:-(?:bootstrap|fs|policy|reader))?\.mjs$/.test(name),'standalone_payload_path_invalid');
  const url=new URL('./'+name.slice('scripts/'.length),import.meta.url);
  // The older isolated worker also compares the seeded fixture to its own
  // source inventory. Check the scratch source mirror before evaluating. It
  // serves that read-only inventory check, never as the executable payload.
  needTemplate270(template270Hash(readFileSync(url))===template270Hash(bytes),'standalone_runtime_source_changed');
  modules.set(name,new vm.SourceTextModule(decoder.decode(bytes),{
   context,identifier:name,initializeImportMeta(meta){meta.url=url.href;},
  }));
 }
 needTemplate270(modules.size===5&&modules.has(entry),'standalone_payload_path_invalid');
 const linker=async(specifier,referring)=>{
  needTemplate270(modules.get(referring.identifier)===referring,'standalone_payload_import_invalid');
  if(natives.has(specifier)){
   const promise=builtinModules.get(specifier)??(async()=>{
    const binding=await import(specifier),names=natives.get(specifier);
    return new vm.SyntheticModule(names,function(){for(const name of names)this.setExport(name,specifier==='node:child_process'
     ? (file,args,options)=>{
      needTemplate270(file==='/usr/bin/flock'||file==='/usr/sbin/ip','standalone_payload_command_invalid');
      return binding.spawnSync(file,args,options);
     } : binding[name]);},{context,identifier:specifier});
   })();
   builtinModules.set(specifier,promise);return promise;
  }
  needTemplate270(/^\.\/ordinary-unpublished-template-closure-(?:bootstrap|fs|policy|reader)\.mjs$/.test(specifier),'standalone_payload_import_invalid');
  const dependency=modules.get('scripts/'+specifier.slice(2));
  needTemplate270(dependency!==undefined,'standalone_payload_import_invalid');return dependency;
 };
 const worker=modules.get(entry);
 await worker.link(linker);await worker.evaluate({timeout:3000});
 const result=worker.namespace.executeTemplate270IsolatedClosure(root,{mode:'close'});
 needTemplate270(result.productionEligible===false&&result.isolated===true,'standalone_payload_result_invalid');
 return Object.freeze({...result,payloadExecuted:true,reviewedCommit:payload.proof.reviewedCommit,
  artifactSha256:payload.proof.artifactSha256,isolatedAnchorSha256:expectedPinSha256});
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 try{
  needTemplate270(process.argv.length===4,'invocation_invalid');
  console.log(JSON.stringify(await closeVerifiedTemplate270Isolated(process.argv[2],process.argv[3])));
 }catch(error){
  const reason=error?.message??'';
  console.error(/^template270_(?:closure|standalone)_[a-z_]+(?![\s\S])/.test(reason)?reason:'template270_closure_standalone_execution_unconfirmed');
  process.exitCode=1;
 }
}
