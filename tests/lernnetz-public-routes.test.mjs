import test from 'node:test';
import assert from 'node:assert/strict';
import {networkEntryHref,networkReturnHref,markNetworkDeparture,carryNetworkOrigin} from '../modules/study/network-return-route.js';
import {carryFullSequencePreview} from '../modules/study/learning-sequence-navigation.js';
const origin='https://example.test/course/', map=origin+'faehigkeiten-baum.html';
const params=href=>Object.fromEntries(new URL(href,origin).searchParams);
const target='./faehigkeiten-baum.html#alle-kursinhalte';
test('bare map and ordinary home/bottom navigation choose full V2; explicit comparison modes survive',()=>{
 for(const suffix of ['', '#alle-kursinhalte', '?netz-gesten=b#faehigkeiten/bestellen-und-zutaten']){
   const result=new URL(networkEntryHref(map+suffix));assert.equal(result.searchParams.get('netz-v4'),'all');
   assert.equal(result.searchParams.get('netz-gruppen'),'v2-voll');
   assert.equal(result.hash,new URL(map+suffix).hash);
   assert.equal(networkEntryHref(result.href),result.href);
 }
 for(const mode of ['all','pilot','legacy','all&netz-gruppen=v2','all&netz-gruppen=v2-voll']){
   const href=map+'?netz-v4='+mode+'&netz-gesten=a';
   assert.equal(networkEntryHref(href),href);
   assert.deepEqual(params(networkReturnHref('./faehigkeiten-baum.html',href)),params(href));
 }
 for(const prefix of [origin+'#start',origin+'#fortschritt',origin+'uhr/',origin+'verben/']){
   const href=networkReturnHref(prefix.endsWith('/')&&prefix!==origin?'../faehigkeiten-baum.html':'./faehigkeiten-baum.html',prefix);
   assert.deepEqual(params(href),{'netz-v4':'all','netz-gruppen':'v2-voll'});
   assert.equal(new URL(href,origin).pathname,'/course/faehigkeiten-baum.html');
 }
});
test('explicit catalogue navigation retains valid full, pilot and comparison settings and never restores a stale frame',()=>{
 for(const mode of ['all','pilot'])for(const group of ['', 'v2','v2-voll'])for(const gesture of ['a','b']){
   const source=new URL(map);source.searchParams.set('netz-v4',mode);
   if(group)source.searchParams.set('netz-gruppen',group);source.searchParams.set('netz-gesten',gesture);
   const task=markNetworkDeparture('./#ueben/module-bestellen/bestellen-read',source.href,mode);
   const u=new URL(networkReturnHref(target,task,{restore:false}));
   assert.equal(u.hash,'#alle-kursinhalte');assert.equal(u.searchParams.get('netz-v4'),mode);
   assert.equal(u.searchParams.get('netz-gruppen'),group||null);assert.equal(u.searchParams.get('netz-gesten'),gesture);
   assert.equal(u.searchParams.has('netz-zurueck'),false);
   const back=new URL(networkReturnHref('./faehigkeiten-baum.html',task));
   assert.equal(back.searchParams.get('netz-zurueck'),'1');
   assert.equal(back.searchParams.get('netz-gruppen'),group||null);
   const explicit=new URL(networkReturnHref('./faehigkeiten-baum.html?netz-v4=legacy',task,{restore:false}));
   assert.equal(explicit.searchParams.get('netz-v4'),'legacy');assert.equal(explicit.searchParams.has('netz-gruppen'),false);
 }
});
test('markerless tracked sequence retains full V2 and its A/B choice on topic, ability and next task links',()=>{
 for(const g of ['a','b']){
   const src=origin+'?folge=bestellen-und-zutaten&netz-gruppen=v2-voll&netz-gesten='+g+'#lernweg/faehigkeiten/einkaufen/einkaufen-speisekarte';
   for(const hash of ['#alle-kursinhalte/module-bestellen','#faehigkeiten/bestellen-und-zutaten/folge','#faehigkeiten/bestellen-und-zutaten/abschluss','']){
     const output=new URL(networkReturnHref('./faehigkeiten-baum.html'+hash,src,{restore:false}));
     assert.equal(output.hash,hash);assert.deepEqual(params(output.href),{'netz-v4':'all','netz-gruppen':'v2-voll','netz-gesten':g});
     if(hash)assert.deepEqual(params(carryFullSequencePreview('./faehigkeiten-baum.html'+hash,src)),params(output.href));
   }
   const next=carryNetworkOrigin('./?folge=bestellen-und-zutaten#lernweg/faehigkeiten/einkaufen/einkaufen-transfer-ohne-milch',src);
   assert.deepEqual(params(next),{folge:'bestellen-und-zutaten','netz-gruppen':'v2-voll','netz-gesten':g});
   assert.equal(new URL(next).hash,'#lernweg/faehigkeiten/einkaufen/einkaufen-transfer-ohne-milch');
 }
});
test('untrusted params do not propagate; explicit external routes left unchanged',()=>{
 const src=origin+'?netz-ursprung=all&netz-gruppen=bad&netz-gesten=bad&answer=private#ueben/a/b';
 assert.deepEqual(params(networkReturnHref(target,src,{restore:false})),{'netz-v4':'all','netz-ursprung':'all'});
 assert.equal(networkReturnHref('https://outside.test/faehigkeiten-baum.html',src),'https://outside.test/faehigkeiten-baum.html');
 assert.equal(carryNetworkOrigin('/wrong/#ueben/a/b',src),'/wrong/#ueben/a/b');
 assert.equal(carryNetworkOrigin('https://outside.test/#lernweg/a/b',src),'https://outside.test/#lernweg/a/b');
});
