import {readdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual as same} from 'node:util';
import {assertTemplate270IsolatedRoot,template270FileIdentity,template270Path,template270Read} from './ordinary-unpublished-template-closure-fs.mjs';
import {needTemplate270,template270Hash} from './ordinary-unpublished-template-closure-policy.mjs';
import {openTemplate270IsolatedStandaloneFixture,requireTemplate270StandaloneProductionPin} from './ordinary-unpublished-template-standalone-trust.mjs';

const INPUTS=Object.freeze({approvalBytes:'approval.json',bundleBytes:'bundle.json',pinBytes:'pin.json',reviewBytes:'review.json'});
const inputNames=Object.freeze(Object.values(INPUTS).sort());

export function inspectTemplate270ReviewedStandalone(){
 needTemplate270(arguments.length===0,'standalone_invocation_invalid');
 // The approved source anchor does not come from a package beside this
 // program. No path, digest, manifest, capability, or origin is accepted from
 // an operator argument, environment variable or an unverified repository.
 requireTemplate270StandaloneProductionPin();
 needTemplate270(false,'standalone_production_observer_not_qualified');
}

export function openTemplate270IsolatedStandalone(root,expectedPinSha256){
 needTemplate270(arguments.length===2&&typeof expectedPinSha256==='string'&&/^[a-f0-9]{64}(?![\s\S])/.test(expectedPinSha256),'standalone_invocation_invalid');
 assertTemplate270IsolatedRoot(root);
 const dir=root+'/standalone-source';
 const observation=()=>{
  const identity=template270FileIdentity(template270Path(dir,{directory:true})),names=readdirSync(dir).sort();
  needTemplate270(same(names,inputNames),'standalone_input_layout');
  const pinBytes=template270Read(dir+'/pin.json');
  needTemplate270(template270Hash(pinBytes)===expectedPinSha256,'standalone_isolated_anchor_mismatch');
  const inputs={pinBytes,...Object.fromEntries(Object.entries(INPUTS).filter(([field])=>field!=='pinBytes').map(([field,file])=>[field,template270Read(dir+'/'+file)]))};
  needTemplate270(same(identity,template270FileIdentity(template270Path(dir,{directory:true})))&&
   same(names,readdirSync(dir).sort()),'standalone_source_drift');
  return {identity,names,inputs};
 };
 const initial=observation(),verified=openTemplate270IsolatedStandaloneFixture(initial.inputs,{expectedPinSha256});
 needTemplate270(same(observation(),initial),'standalone_source_drift');
 return verified;
}

export function inspectTemplate270IsolatedStandalone(root,expectedPinSha256){
 needTemplate270(arguments.length===2,'standalone_invocation_invalid');
 return openTemplate270IsolatedStandalone(root,expectedPinSha256).proof;
}

export function template270StandaloneTrustMain(argv=process.argv.slice(2)){
 if(argv.length===1&&argv[0]==='inspect-reviewed')return inspectTemplate270ReviewedStandalone();
 if(argv.length===3&&argv[0]==='inspect-isolated')return inspectTemplate270IsolatedStandalone(argv[1],argv[2]);
 needTemplate270(false,'standalone_invocation_invalid');
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 try{console.log(JSON.stringify(template270StandaloneTrustMain()));}
 catch(error){console.error(/^template270_closure_[a-z_]+(?![\s\S])/.test(error?.message??'')?error.message:'template270_closure_standalone_unconfirmed');process.exitCode=1;}
}
