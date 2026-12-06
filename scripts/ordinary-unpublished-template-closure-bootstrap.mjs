import {readFileSync} from 'node:fs';
import {isDeepStrictEqual as same} from 'node:util';
import {assertTemplate270IsolatedRoot,template270Parse,template270Read} from './ordinary-unpublished-template-closure-fs.mjs';
import {assertTemplate270Approval,needTemplate270,template270Hash,TEMPLATE270_ISOLATED_KIND,TEMPLATE270_PRODUCTION_BINDING,TEMPLATE270_TARGET} from './ordinary-unpublished-template-closure-policy.mjs';

const MODULES=Object.freeze([
 'ordinary-unpublished-template-closure-bootstrap.mjs','ordinary-unpublished-template-closure-fs.mjs',
 'ordinary-unpublished-template-closure-policy.mjs','ordinary-unpublished-template-closure-reader.mjs','ordinary-unpublished-template-closure.mjs',
]);
const toolRevision='c'.repeat(40); // fixture only, cannot satisfy production binding

export function inspectTemplate270StandaloneBootstrap(){
 needTemplate270(arguments.length===0,'invocation_invalid');
 // No install is permitted by inspection. There is intentionally no host
 // source-copy/bootstrap read path before a distinct reviewed source binding.
 assertTemplate270Approval(TEMPLATE270_PRODUCTION_BINDING);
 needTemplate270(false,'production_bootstrap_not_qualified');
}
export function template270IsolatedBootstrapManifest(root){
 assertTemplate270IsolatedRoot(root);
 return {kind:TEMPLATE270_ISOLATED_KIND,target:TEMPLATE270_TARGET,toolRevision,
  files:Object.fromEntries(MODULES.map(f=>[f,template270Hash(readFileSync(new URL('./'+f,import.meta.url)))]))};
}
export function readTemplate270IsolatedApproval(root){
 const expected=template270IsolatedBootstrapManifest(root),bytes=template270Read(root+'/bootstrap.json');
 needTemplate270(same(template270Parse(bytes),expected),'bootstrap_bytes_changed');
 const approval=assertTemplate270Approval(template270Parse(template270Read(root+'/approval.json')),{isolated:true});
 needTemplate270(approval.toolRevision===expected.toolRevision&&approval.bootstrapSha256===template270Hash(bytes),'isolated_approval_unbound');
 return approval;
}
