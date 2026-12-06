import {assertTemplate270Approval,assertTemplate270ClosureReceipt,needTemplate270,TEMPLATE270_PRODUCTION_BINDING} from './ordinary-unpublished-template-closure-policy.mjs';
import {assertTemplate270IsolatedRoot,readTemplate270IsolatedObservation,template270FileIdentity,template270Parse,template270Path,template270Read} from './ordinary-unpublished-template-closure-fs.mjs';
import {readTemplate270IsolatedApproval} from './ordinary-unpublished-template-closure-bootstrap.mjs';
import {readdirSync} from 'node:fs';
import {isDeepStrictEqual as same} from 'node:util';
export {TEMPLATE270_TARGET} from './ordinary-unpublished-template-closure-policy.mjs';

export function readTemplate270ClosureReceipt(){
 needTemplate270(arguments.length===0,'invocation_invalid');
 assertTemplate270Approval(TEMPLATE270_PRODUCTION_BINDING);
 // This guard is ahead of every gate consumer's read path. Local fixtures or
 // caller-provided observer/proof/flags cannot populate a production binding.
 needTemplate270(false,'production_reader_not_qualified');
}
export function readTemplate270IsolatedClosureReceipt(root){
 assertTemplate270IsolatedRoot(root);
 const dir=root+'/terminal',identity=template270FileIdentity(template270Path(dir,{directory:true})),names=readdirSync(dir);
 needTemplate270(names.length===1&&names[0]==='receipt.json','terminal_namespace_unclean');
 const bytes=template270Read(dir+'/receipt.json'),approval=readTemplate270IsolatedApproval(root);
 const receipt=template270Parse(bytes),current=readTemplate270IsolatedObservation(root);
 assertTemplate270ClosureReceipt({receipt,current,approval,isolated:true});
 needTemplate270(template270Read(dir+'/receipt.json').equals(bytes)&&readdirSync(dir).join(',')==='receipt.json'&&
  same(readTemplate270IsolatedApproval(root),approval)&&same(readTemplate270IsolatedObservation(root),current)&&
  same(template270FileIdentity(template270Path(dir,{directory:true})),identity),'readback_changed');
 return receipt;
}
