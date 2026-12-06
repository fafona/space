import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {RELEASE_REPOSITORY,parseSourceTree} from './release-toolchain-source.mjs';
import {TEMPLATE270_TARGET,needTemplate270,template270Canonical,template270Hash} from './ordinary-unpublished-template-closure-policy.mjs';
import {TEMPLATE270_STANDALONE_FILES,TEMPLATE270_STANDALONE_SCOPE} from './ordinary-unpublished-template-standalone-trust.mjs';

const exactSha=s=>typeof s==='string'&&/^[a-f0-9]{40}(?![\s\S])/.test(s);
const canonical=x=>Buffer.from(template270Canonical(x)+'\n');
const gitObjectId=(kind,bytes)=>createHash('sha1').update(kind+' '+bytes.length+'\0').update(bytes).digest('hex');

// Package creation is reproducible and offline. It is not approval; no
// Git ref or worktree content supplied by the caller is used as authority.
function template270PackageGit(directory,args){
 const nullPath=process.platform==='win32'?'NUL':'/dev/null';
 const environment={PATH:process.env.PATH,LANG:'C',LC_ALL:'C',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:nullPath,
  GIT_OPTIONAL_LOCKS:'0',GIT_TERMINAL_PROMPT:'0',GIT_NO_REPLACE_OBJECTS:'1',GIT_NO_LAZY_FETCH:'1',GIT_ALLOW_PROTOCOL:''};
 const result=spawnSync('git',['--no-replace-objects','-c','core.hooksPath='+nullPath,'-c','core.fsmonitor=false',...args],{
  cwd:directory,env:environment,windowsHide:true,stdio:['ignore','pipe','pipe'],timeout:10000,maxBuffer:2*1024*1024,
 });
 needTemplate270(result.status===0&&!result.error&&!result.signal,'standalone_package_git_unconfirmed');
 return result.stdout;
}

export function buildTemplate270StandaloneGitBundle(directory,revision,{isolated=false}={}){
 needTemplate270(typeof directory==='string'&&directory.length>0&&exactSha(revision)&&revision!==TEMPLATE270_TARGET&&typeof isolated==='boolean',
  'standalone_package_revision_invalid');
 const git=args=>template270PackageGit(directory,args);
 const gitType=git(['cat-file','-t',revision]).toString('ascii');
 needTemplate270(gitType==='commit\n','standalone_package_revision_invalid');
 const commitBytes=git(['cat-file','commit',revision]);
 needTemplate270(gitObjectId('commit',commitBytes)===revision,'standalone_package_revision_invalid');
 const tree=/^tree ([a-f0-9]{40})\n/.exec(commitBytes.subarray(0,46).toString('latin1'))?.[1];
 needTemplate270(exactSha(tree)&&tree!==revision&&gitObjectId('tree',git(['cat-file','tree',tree]))===tree,'standalone_package_tree_invalid');
 const rows=parseSourceTree(git(['ls-tree','-r','-z','--full-tree',tree,'--',...TEMPLATE270_STANDALONE_FILES]));
 needTemplate270(rows.length===TEMPLATE270_STANDALONE_FILES.length,'standalone_package_inventory_invalid');
 const files=TEMPLATE270_STANDALONE_FILES.map(path=>{
  const row=rows.find(candidate=>candidate.file===path);
  needTemplate270(row?.mode==='100644','standalone_package_inventory_invalid');
  const bytes=git(['cat-file','blob',row.oid]);
  needTemplate270(bytes.length>0&&bytes.length<=256*1024&&gitObjectId('blob',bytes)===row.oid,'standalone_package_blob_invalid');
  return {path,mode:row.mode,gitBlob:row.oid,sha256:template270Hash(bytes),base64:bytes.toString('base64')};
 });
 return canonical({kind:isolated?'isolated-source-bytes-fixture':'packaged-template270-reviewed-source-v1',schemaVersion:1,
  repository:RELEASE_REPOSITORY,scope:TEMPLATE270_STANDALONE_SCOPE,historicalTarget:TEMPLATE270_TARGET,
  reviewedCommit:revision,reviewedTree:tree,files});
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 try{
  // No publishing, installation, or default directory; the caller explicitly
  // redirects stdout to a file outside the release server, if desired.
  needTemplate270(process.argv.length===5&&['package-source','package-isolated'].includes(process.argv[2]),'invocation_invalid');
  process.stdout.write(buildTemplate270StandaloneGitBundle(process.argv[3],process.argv[4],{isolated:process.argv[2]==='package-isolated'}));
 }catch(error){
  const reason=error?.message??'';
  console.error(/^template270_closure_[a-z_]+(?![\s\S])/.test(reason)?reason:'template270_closure_standalone_package_unconfirmed');
  process.exitCode=1;
 }
}
