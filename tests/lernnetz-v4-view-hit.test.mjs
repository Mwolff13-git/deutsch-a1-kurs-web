import {test} from 'node:test';
import assert from 'node:assert/strict';
import {hitNetworkTarget} from '../modules/study/network-v4-view.js';

test('G03 whole-branch tap resolves exact and clearly nearer centres in the two reproduced dense sections',()=>{
 // Measured CSS coordinates in the 286×384 whole-branch view.
 for(const [a,b] of [
   [{id:'package:set:finder-07',x:136.85568,y:194.33031,hit:14},
    {id:'finder-07/a1-alltag-k04',x:137.95798,y:201.18858,hit:8}],
   [{id:'t:reisen',x:143.35170,y:187.96095,hit:14},
    {id:'sub:reisen:directions-transport',x:143.35170,y:201.62950,hit:14}]
 ]){
   const drawn=new Map([[a.id,a],[b.id,b]]);
   assert.equal(hitNetworkTarget(drawn,a),a.id);
   assert.equal(hitNetworkTarget(drawn,b),b.id);
   assert.equal(hitNetworkTarget(drawn,{x:a.x*.8+b.x*.2,y:a.y*.8+b.y*.2}),a.id);
   assert.equal(hitNetworkTarget(drawn,{x:(a.x+b.x)/2,y:(a.y+b.y)/2}),null);
   assert.equal(hitNetworkTarget(drawn,{x:0,y:0}),null);
 }
});

test('G03 exact marker centre wins over foreign label; unique labels remain tappable, ties remain ambiguous',()=>{
 const marker={x:16,y:20,hit:8};
 const labelled={x:30,y:35,hit:8,label:{x:9,y:12,w:29,h:13}};
 const drawn=new Map([['marker',marker],['labelled',labelled]]);
 assert.equal(hitNetworkTarget(drawn,marker),'marker');
 assert.equal(hitNetworkTarget(drawn,{x:12,y:14}),'labelled');
 assert.equal(hitNetworkTarget(drawn,{x:30,y:21}),'labelled');
 drawn.set('same',{...marker});
 assert.equal(hitNetworkTarget(drawn,marker),null);
});
