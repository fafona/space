import test from 'node:test';
import assert from 'node:assert/strict';
import {storageGenerationFixtureUnitState as parse} from './release-toolchain-storage-generation-kernel.mjs';

const name='faolla-generation-ci-fixture.service';
const base='Id='+name+'\nLoadState=not-found\nActiveState=inactive\nSubState=dead\n';
test('systemd unloaded service accepts exact four or six fields with zero process identities',()=>{
 const four=parse(base,name),six=parse(base+'MainPID=0\nControlPID=0\n',name);
 assert.deepEqual(four,six);assert.equal(four.settled,true);assert.equal(four.MainPID,'0');assert.equal(four.ControlPID,'0');
});
test('loaded services cannot borrow the unloaded-property exception',()=>{
 const loaded=base.replace('not-found','loaded');
 assert.throws(()=>parse(loaded,name),/storage_generation_ci_shape/);
 assert.throws(()=>parse(loaded+'MainPID=0\n',name),/storage_generation_ci_shape/);
 assert.equal(parse(loaded+'MainPID=0\nControlPID=0\n',name).settled,true);
 const stopping=loaded.replace('inactive','deactivating').replace('dead','stop-post')+'MainPID=0\nControlPID=123\n';
 assert.equal(parse(stopping,name).settled,false);
});
test('unloaded processes, unknown properties, duplicates and malformed identities remain refused',()=>{
 for(const text of [base+'MainPID=0\n',base+'Unknown=secret\n',base+'Id='+name+'\n',base+'MainPID=1\nControlPID=0\n',
  base.replace('inactive','active'),base.replace('dead','running'),base.replace(name,'other.service'),
  base+'MainPID=00\nControlPID=0\n',base+'MainPID=9007199254740992\nControlPID=0\n'])
  assert.throws(()=>parse(text,name),/storage_generation_ci_shape/);
});
test('timer queries retain their exact four-field shape',()=>{
 const timer=name.replace('.service','.timer'),text=base.replace(name,timer);
 assert.equal(parse(text,timer).settled,true);
 assert.throws(()=>parse(text+'MainPID=0\nControlPID=0\n',timer),/storage_generation_ci_shape/);
});
