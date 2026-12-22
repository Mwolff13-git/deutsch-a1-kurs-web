import assert from 'node:assert/strict';
import {test} from 'node:test';
import {catalogFilterKey,catalogViewState} from '../modules/study/skill-network-catalog.js';
import {findCapabilities} from '../modules/study/skill-network-capabilities-ui.js';

test('catalogue view-state reads the old schema and limits queries and entry filters',()=>{
 assert.deepEqual(catalogViewState({group:'unterwegs',set:'module-wege'}),{group:'unterwegs',set:'module-wege',queries:{},filters:{}});
 const key=catalogFilterKey('unterwegs','module-wege');
 const filters=Object.fromEntries(Array.from({length:25},(_,i)=>[catalogFilterKey('unterwegs','module-'+i),'write']));
 const result=catalogViewState({group:'unterwegs',set:'module-wege',queries:{unterwegs:'W'.repeat(85),__proto__:'ignored',nowhere:'invalid'},
   filters:{...filters,'constructor|module-wege':'listen','unterwegs|module-gesundheit|extra':'write',[key]:'listen','unterwegs|illegal':'other'}});
 assert.deepEqual(result.queries,{unterwegs:'W'.repeat(80)});
 assert.equal(Object.keys(result.filters).length,24);
 assert.equal(result.filters[key],'listen');
 assert.ok(!Object.hasOwn(result.filters,'unterwegs|module-0'));
});

test('capability directory uses the same German spelling aliases as graph search',()=>{
 const exact=findCapabilities('höflich',Infinity);
 assert.ok(exact.count>0);
 assert.deepEqual(findCapabilities('hoeflich',Infinity),exact);
 assert.deepEqual(findCapabilities('für',Infinity),findCapabilities('fuer',Infinity));
});
